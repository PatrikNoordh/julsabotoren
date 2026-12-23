// The phone's side. It joins through the TV's inbox and then talks on its own channel.

import { config } from '../game/config.ts'
import type { Phase } from '../game/game.ts'
import type { PlayerView } from '../game/view.ts'
import { parseRefused, parseView, type Action, type Choice, type Refused } from './messages.ts'
import { inboxTopic, newSecret, playerTopic } from './room.ts'
import type { Transport } from './transport.ts'

export interface PlayerState {
  /** The TV has answered since the channel was last (re)subscribed. */
  connected: boolean
  view: PlayerView | null
  /** Set while the TV has no place for this phone. */
  refused: Refused | null
  /** The TV has not answered for a while. */
  waiting: boolean
  /** What was done on this phone that no view has confirmed yet. */
  pending: Action['type'][]
}

export const notJoined: PlayerState = {
  connected: false,
  view: null,
  refused: null,
  waiting: false,
  pending: [],
}

/** An event or a choice on its way to the TV. */
type Outgoing = { id: string; since: number; sentAt: number } & (
  | { kind: 'event'; event: Action; game: number; round: number }
  | { kind: 'choice'; choice: Choice }
)

const phaseOf: Record<Action['type'], Phase> = {
  looked: 'role',
  task: 'work',
  globe: 'work',
  vote: 'vote',
}

/** How often the phone looks at what is waiting. */
const pulseMs = 500

/** True while it still makes sense to send it: not confirmed, and its moment is not over. */
function stillWanted(item: Outgoing, view: PlayerView): boolean {
  if (view.seen.includes(item.id)) return false
  if (item.kind === 'choice') return item.choice.type === 'size' || view.phase === 'lobby'
  const { event, game, round } = item
  if (view.game !== game || view.round !== round || view.phase !== phaseOf[event.type]) return false
  // Refused: sent again, it would count when the wait is over, long after the tap.
  if (event.type === 'globe') return view.globeWaitMs === 0
  return event.type === 'task' || !view.done
}

export function joinRoom(
  transport: Transport,
  room: string,
  secret: string,
  onChange: (state: PlayerState) => void,
) {
  let state = notJoined
  let retry: ReturnType<typeof setInterval> | undefined
  let subscribed = false
  let closed = false
  let outbox: Outgoing[] = []
  /** When the oldest unanswered question was asked. Null once the TV has answered. */
  let askedAt: number | null = null
  let lastAsk = 0

  function update(next: PlayerState) {
    if (closed) return
    const now = Date.now()
    const late = (since: number) => now - since >= config.waitingAfterMs
    const waiting =
      subscribed &&
      next.view !== null &&
      ((askedAt !== null && late(askedAt)) || outbox.some((item) => late(item.since)))
    const pending = outbox.flatMap((item) => (item.kind === 'event' ? [item.event.type] : []))
    const same =
      next.connected === state.connected &&
      next.view === state.view &&
      next.refused === state.refused &&
      waiting === state.waiting &&
      pending.join() === state.pending.join()
    if (same) return
    state = { ...next, waiting, pending }
    onChange(state)
  }

  /**
   * Anyone with the room code could listen on the inbox, so the secret goes there only to
   * join, or when the TV has long not answered on the phone's own channel.
   */
  function ask() {
    lastAsk = Date.now()
    askedAt ??= lastAsk
    if (state.view) channel.send('ask', {})
    const silent = lastAsk - askedAt >= config.inboxAfterMs
    if (!state.view || silent) transport.post(inboxTopic(room), 'join', { secret })
  }

  function keepAsking() {
    clearInterval(retry)
    retry = setInterval(ask, config.joinRetryMs)
  }

  /** A player the host removed, or whose TV moved to a new room, stops asking. */
  function out(refused: Refused | null) {
    return refused?.reason === 'removed' || refused?.reason === 'moved'
  }

  function send(item: Outgoing) {
    if (!subscribed) return
    item.sentAt = Date.now()
    if (item.kind === 'choice') {
      const { type, ...payload } = item.choice
      channel.send(type, { ...payload, id: item.id })
    } else {
      const { type, ...payload } = item.event
      channel.send(type, { ...payload, id: item.id, game: item.game, round: item.round })
    }
  }

  function queue(item: Outgoing) {
    outbox.push(item)
    send(item)
    update(state)
  }

  function stamp() {
    return { id: newSecret().slice(0, 12), since: Date.now(), sentAt: 0 }
  }

  const channel = transport.open(playerTopic(room, secret), {
    onStatus(ready) {
      subscribed = ready
      askedAt = null
      clearInterval(retry)
      update({ ...state, connected: false })
      if (!ready) return
      channel.announce()
      if (out(state.refused)) return
      ask()
      keepAsking()
    },
    onMessage(event, payload) {
      const view = event === 'view' ? parseView(payload) : null
      if (view) {
        clearInterval(retry)
        askedAt = null
        outbox = outbox.filter((item) => stillWanted(item, view))
        update({ ...state, connected: true, view, refused: null })
        return
      }
      const refused = event === 'refused' ? parseRefused(payload) : null
      if (!refused) return
      askedAt = null
      outbox = []
      // A full or started game may open up again, so the phone goes on asking.
      if (out(refused)) clearInterval(retry)
      else keepAsking()
      update({ ...state, connected: false, view: null, refused })
    },
  })

  const pulse = setInterval(() => {
    const now = Date.now()
    if (subscribed && state.view) {
      // A view can get lost on the way, and only asking shows that the TV is away.
      if (now - lastAsk >= config.askEveryMs) ask()
      outbox
        .filter((item) => now - item.sentAt >= config.resendMs)
        .slice(0, config.resendBatch)
        .forEach(send)
    }
    update(state)
  }, pulseMs)

  return {
    /** Kept until a view confirms it, also while the TV is away. The latest of a kind wins. */
    choose(choice: Choice) {
      if (!state.view) return
      outbox = outbox.filter((item) => item.kind !== 'choice' || item.choice.type !== choice.type)
      queue({ ...stamp(), kind: 'choice', choice })
    },
    send(event: Action) {
      const view = state.view
      if (!view || view.phase !== phaseOf[event.type]) return
      // Any number of tasks may wait. One look, one globe tap and one vote are enough.
      const waits = outbox.some((item) => item.kind === 'event' && item.event.type === event.type)
      if (event.type !== 'task' && (waits || view.done)) return
      queue({ ...stamp(), kind: 'event', event, game: view.game, round: view.round })
    },
    rejoin() {
      if (state.refused?.reason !== 'removed') return
      // Without a connection it is asked for as soon as there is one.
      update(notJoined)
      if (!subscribed) return
      ask()
      keepAsking()
    },
    leave() {
      closed = true
      clearInterval(retry)
      clearInterval(pulse)
      transport.close()
    },
  }
}
