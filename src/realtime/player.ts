// The phone's side. It joins through the TV's inbox and then talks on its own channel.

import { config } from '../game/config.ts'
import { parseView, type View } from './messages.ts'
import { inboxTopic, newSecret, playerTopic } from './room.ts'
import type { Transport } from './transport.ts'

export interface PlayerState {
  /** The TV has answered since the channel was last (re)subscribed. */
  connected: boolean
  view: View | null
}

export function joinRoom(
  transport: Transport,
  room: string,
  secret: string,
  onChange: (state: PlayerState) => void,
) {
  let state: PlayerState = { connected: false, view: null }
  let retry: ReturnType<typeof setInterval> | undefined

  let closed = false

  function update(next: PlayerState) {
    if (closed) return
    state = next
    onChange(state)
  }

  function ask() {
    transport.post(inboxTopic(room), 'join', { secret })
  }

  const channel = transport.open(playerTopic(room, secret), {
    onStatus(subscribed) {
      clearInterval(retry)
      update({ ...state, connected: false })
      if (!subscribed) return
      channel.announce()
      ask()
      retry = setInterval(ask, config.joinRetryMs)
    },
    onMessage(event, payload) {
      const view = event === 'view' ? parseView(payload) : null
      if (!view) return
      clearInterval(retry)
      update({ connected: true, view })
    },
  })

  return {
    tap() {
      if (state.connected) channel.send('tap', { id: newSecret() })
    },
    leave() {
      closed = true
      clearInterval(retry)
      transport.close()
    },
  }
}
