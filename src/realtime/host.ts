// The TV's side. It owns the state: phones only send events, and the rules check every one.

import { config } from '../game/config.ts'
import { apply, canStart, newGame, type GameEvent, type Language } from '../game/game.ts'
import { playerView, tvView, type TvView } from '../game/view.ts'
import { loadHost, saveHost } from './hostSave.ts'
import { parseChoice, parseEvent, parseId, parseJoin, type Refused } from './messages.ts'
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
  /** The last view sent, without the time left. */
  sent: string
  sentAt: number
  /** Set while the next view waits its turn. */
  timer?: ReturnType<typeof setTimeout>
  /** The next view goes out also when nothing changed: the phone asked, or sent something. */
  answer: boolean
  /** Ids of the choices received lately, so that the view can confirm them. */
  heard: string[]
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
  /** Phones without a seat, so that they too hear of a new room. */
  const turnedAway = new Set<string>()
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

  function deliver(link: Link) {
    link.timer = undefined
    if (closed || !link.subscribed || link.id === null) return
    const view = playerView(state, link.id, Date.now())
    if (!view) return
    const next = { ...view, seen: [...view.seen, ...link.heard] }
    // What only counts down is no change: the phone counts that itself.
    const sent = JSON.stringify({ ...next, timeLeftMs: null, globeWaitMs: null })
    if (!link.answer && sent === link.sent) return
    link.channel?.send('view', next)
    Object.assign(link, { sent, sentAt: Date.now(), answer: false })
  }

  /** Quick changes are gathered, so that eight phones stay far below the service's limit. */
  function sendView(link: Link) {
    if (link.timer !== undefined) return
    const wait = link.sentAt + config.viewEveryMs - Date.now()
    if (wait > 0) link.timer = setTimeout(() => deliver(link), wait)
    else deliver(link)
  }

  /** For a phone that asked, or sent something: it gets a view even when nothing changed. */
  function answer(link: Link) {
    link.answer = true
    sendView(link)
  }

  let dropTimer: ReturnType<typeof setTimeout> | undefined

  /** The sleigh drops when it is due, not at the next whole second. */
  function awaitDrop() {
    clearTimeout(dropTimer)
    if (closed || state.drops.length === 0) return
    const wait = Math.max(0, Math.min(...state.drops) - Date.now())
    dropTimer = setTimeout(() => {
      // A timer can fire a moment early. Then nothing was due yet, and it waits again.
      if (!act({ type: 'tick' })) awaitDrop()
    }, wait)
  }

  /** Saves, then tells the phones, then the screen. False when the events changed nothing. */
  function act(...events: GameEvent[]): boolean {
    let next = state
    for (const event of events) next = apply(next, event, { now: Date.now(), random })
    if (next === state) return false
    state = next
    save()
    awaitDrop()
    links.forEach(sendView)
    changed()
    return true
  }

  function openLink(secret: string, id: number | null): Link {
    const link: Link = {
      id,
      channel: null,
      subscribed: false,
      online: false,
      sent: '',
      sentAt: 0,
      answer: false,
      heard: [],
    }
    links.set(secret, link)
    link.channel = transport.open(playerTopic(room, secret), {
      onStatus(subscribed) {
        link.subscribed = subscribed
        if (subscribed) answer(link)
      },
      onPresence(present) {
        link.online = present
        changed()
      },
      onMessage(event, payload) {
        // The same as joining, without the secret going past the inbox.
        if (event === 'ask') return join(secret)
        if (link.id === null) return
        const sent = parseEvent(event, payload)
        const choice = sent ? null : parseChoice(event, payload)
        if (choice) {
          const id = parseId(payload)
          // Heard before the rules act, so that the view that answers it says so.
          if (id !== null) link.heard = [...link.heard, id].slice(-config.resendBatch)
        }
        const change = sent ?? choice
        // What changes nothing, such as a taken character, is answered with how things are.
        if (change && !act({ ...change, player: link.id })) answer(link)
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
    if (link && link.id !== null) return answer(link)
    const id = freeId()
    if (state.phase === 'lobby' && id !== null) {
      // The seat is taken before the rules act, so that the save has it.
      if (link) link.id = id
      else link = openLink(secret, id)
      // Its phone has asked, so it gets the view even if it is the same as one before.
      link.answer = true
      const events: GameEvent[] = [{ type: 'join', player: id }]
      if (marked.delete(secret)) events.push({ type: 'exclude', player: id, excluded: true })
      act(...events)
      return
    }
    const refused: Refused = {
      reason: state.phase === 'lobby' ? 'full' : 'started',
      language: state.language,
    }
    if (link) return link.channel?.send('refused', refused)
    turnedAway.add(secret)
    transport.post(playerTopic(room, secret), 'refused', refused)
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
  awaitDrop()

  const timer = setInterval(() => {
    if (state.endsAt === null) return
    if (!act({ type: 'tick' })) save()
  }, tickMs)

  return {
    start: () => void act({ type: 'start' }),
    playAgain: () => void act({ type: 'playAgain' }),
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
    /** Before a new room is opened: the phones here are told to scan again. */
    moveOut() {
      const refused: Refused = { reason: 'moved', language: state.language }
      for (const link of links.values()) {
        if (link.subscribed) link.channel?.send('refused', refused)
      }
      for (const secret of turnedAway) {
        if (!links.has(secret)) transport.post(playerTopic(room, secret), 'refused', refused)
      }
    },
    /** For when the page is hidden or closed. */
    save,
    stop() {
      closed = true
      clearInterval(timer)
      clearTimeout(dropTimer)
      transport.close()
    },
  }
}
