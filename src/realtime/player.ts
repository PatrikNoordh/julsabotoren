// The phone's side. It joins through the TV's inbox and then talks on its own channel.

import { config } from '../game/config.ts'
import type { PlayerView } from '../game/view.ts'
import { parseRefused, parseView, type Choice, type Refused } from './messages.ts'
import { inboxTopic, playerTopic } from './room.ts'
import type { Transport } from './transport.ts'

export interface PlayerState {
  /** The TV has answered since the channel was last (re)subscribed. */
  connected: boolean
  view: PlayerView | null
  /** Set while the TV has no place for this phone. */
  refused: Refused | null
}

export const notJoined: PlayerState = { connected: false, view: null, refused: null }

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

  function update(next: PlayerState) {
    if (closed) return
    state = next
    onChange(state)
  }

  function ask() {
    transport.post(inboxTopic(room), 'join', { secret })
  }

  function keepAsking() {
    clearInterval(retry)
    retry = setInterval(ask, config.joinRetryMs)
  }

  const channel = transport.open(playerTopic(room, secret), {
    onStatus(ready) {
      subscribed = ready
      clearInterval(retry)
      update({ ...state, connected: false })
      // A removed player stays out until they ask to come back.
      if (!ready) return
      channel.announce()
      if (state.refused?.reason === 'removed') return
      ask()
      keepAsking()
    },
    onMessage(event, payload) {
      const view = event === 'view' ? parseView(payload) : null
      if (view) {
        clearInterval(retry)
        update({ connected: true, view, refused: null })
        return
      }
      const refused = event === 'refused' ? parseRefused(payload) : null
      if (!refused) return
      // A full or started game may open up again, so the phone goes on asking.
      if (refused.reason === 'removed') clearInterval(retry)
      else keepAsking()
      update({ connected: false, view: null, refused })
    },
  })

  return {
    choose({ type, ...payload }: Choice) {
      if (state.connected) channel.send(type, payload)
    },
    rejoin() {
      if (!subscribed) return
      update(notJoined)
      ask()
      keepAsking()
    },
    leave() {
      closed = true
      clearInterval(retry)
      transport.close()
    },
  }
}
