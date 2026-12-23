// The TV's side. It owns the state: phones only send events, and the rules check every one.

import { config } from '../game/config.ts'
import { apply, canStart, newGame, type GameEvent, type Language } from '../game/game.ts'
import { playerView, tvView, type TvView } from '../game/view.ts'
import { loadHost, saveHost } from './hostSave.ts'
import { parseChoice, parseJoin, type Refused } from './messages.ts'
import { inboxTopic, newRoomCode, playerTopic } from './room.ts'
import type { Channel, Transport } from './transport.ts'

export interface HostState {
  ready: boolean
  room: string
  view: TvView
  /** The public ids of the players whose phone is connected. */
  online: number[]
  canStart: boolean
}

export interface Store {
  load(): string | null
  save(text: string): void
}

interface Link {
  /** Null once the host has removed the player. */
  id: number | null
  channel: Channel | null
  subscribed: boolean
  online: boolean
}

/** How often a running timer is checked and saved. */
const tickMs = 1000

export function hostRoom(
  transport: Transport,
  store: Store,
  onChange: (state: HostState) => void,
  random: () => number = Math.random,
) {
  const saved = loadHost(store.load(), Date.now())
  const room = saved?.room ?? newRoomCode()
  let state = saved?.state ?? newGame()
  const links = new Map<string, Link>()
  /** Kept by secret, so that a removed player who joins again is still protected. */
  const marked = new Set(saved?.marked)
  let ready = false
  let closed = false

  function save() {
    if (closed) return
    const seats: [string, number][] = []
    for (const [secret, { id }] of links) if (id !== null) seats.push([secret, id])
    store.save(saveHost({ room, seats, state, marked: [...marked] }, Date.now()))
  }

  function changed() {
    if (closed) return
    const online = [...links.values()].flatMap((link) =>
      link.id !== null && link.online ? [link.id] : [],
    )
    onChange({ ready, room, view: tvView(state, Date.now()), online, canStart: canStart(state) })
  }

  function sendView(link: Link) {
    if (!link.subscribed || link.id === null) return
    const view = playerView(state, link.id, Date.now())
    if (view) link.channel?.send('view', view)
  }

  /** Saves, then tells the phones, then the screen. False when the events changed nothing. */
  function act(...events: GameEvent[]): boolean {
    let next = state
    for (const event of events) next = apply(next, event, { now: Date.now(), random })
    if (next === state) return false
    state = next
    save()
    links.forEach(sendView)
    changed()
    return true
  }

  function openLink(secret: string, id: number | null): Link {
    const link: Link = { id, channel: null, subscribed: false, online: false }
    links.set(secret, link)
    link.channel = transport.open(playerTopic(room, secret), {
      onStatus(subscribed) {
        link.subscribed = subscribed
        sendView(link)
      },
      onPresence(present) {
        link.online = present
        changed()
      },
      onMessage(event, payload) {
        const choice = parseChoice(event, payload)
        if (!choice || link.id === null) return
        // A refused choice, such as a taken character, is answered with how things are.
        if (!act({ ...choice, player: link.id })) sendView(link)
      },
    })
    return link
  }

  function freeId(): number | null {
    for (let id = 1; id <= config.maxPlayers; id++) {
      if (!state.players.some((player) => player.id === id)) return id
    }
    return null
  }

  function join(secret: string) {
    let link = links.get(secret)
    if (link && link.id !== null) return sendView(link)
    const id = freeId()
    if (state.phase === 'lobby' && id !== null) {
      // The seat is taken before the rules act, so that the save has it.
      if (link) link.id = id
      else link = openLink(secret, id)
      const events: GameEvent[] = [{ type: 'join', player: id }]
      if (marked.delete(secret)) events.push({ type: 'exclude', player: id, excluded: true })
      act(...events)
      return
    }
    const refused: Refused = {
      reason: state.phase === 'lobby' ? 'full' : 'started',
      language: state.language,
    }
    if (link) link.channel?.send('refused', refused)
    else transport.post(playerTopic(room, secret), 'refused', refused)
  }

  for (const [secret, id] of saved?.seats ?? []) openLink(secret, id)
  transport.open(inboxTopic(room), {
    onStatus(subscribed) {
      ready = subscribed
      changed()
    },
    onMessage(event, payload) {
      const message = event === 'join' ? parseJoin(payload) : null
      if (message) join(message.secret)
    },
  })
  save()
  changed()

  const timer = setInterval(() => {
    if (state.endsAt === null) return
    if (!act({ type: 'tick' })) save()
  }, tickMs)

  return {
    start: () => void act({ type: 'start' }),
    exclude: (player: number, excluded: boolean) =>
      void act({ type: 'exclude', player, excluded }),
    setLanguage: (language: Language) => void act({ type: 'language', language }),
    remove(player: number) {
      const entry = [...links].find(([, { id }]) => id === player)
      if (!entry) return
      const [secret, link] = entry
      // The seat is given up before the rules act, so that the save is without it.
      link.id = null
      if (state.players.some((p) => p.id === player && p.excluded)) marked.add(secret)
      if (act({ type: 'remove', player })) {
        const refused: Refused = { reason: 'removed', language: state.language }
        if (link.subscribed) link.channel?.send('refused', refused)
      } else {
        link.id = player
        marked.delete(secret)
      }
    },
    /** For when the page is hidden or closed. */
    save,
    stop() {
      closed = true
      clearInterval(timer)
      transport.close()
    },
  }
}
