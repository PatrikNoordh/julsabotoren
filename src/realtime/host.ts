// The TV's side. It owns the state: phones only send events, and it checks every one.

import { config } from '../game/config.ts'
import { parseJoin, parseTap, type View } from './messages.ts'
import { inboxTopic, playerTopic } from './room.ts'
import type { Channel, Transport } from './transport.ts'

export interface HostPlayer {
  publicId: number
  online: boolean
  taps: number
}
export interface HostState {
  ready: boolean
  players: HostPlayer[]
}

interface Seat extends HostPlayer {
  channel: Channel | null
  subscribed: boolean
  seenTaps: Set<string>
}

export function hostRoom(transport: Transport, room: string, onChange: (state: HostState) => void) {
  const seats = new Map<string, Seat>()
  let ready = false
  let closed = false

  function changed() {
    if (closed) return
    const players = [...seats.values()].map(({ publicId, online, taps }) => ({ publicId, online, taps }))
    onChange({ ready, players })
  }

  function sendView(seat: Seat) {
    if (!seat.subscribed) return
    const view: View = { publicId: seat.publicId, taps: seat.taps }
    seat.channel?.send('view', view)
  }

  function addSeat(secret: string) {
    const seat: Seat = {
      publicId: seats.size + 1,
      online: false,
      taps: 0,
      channel: null,
      subscribed: false,
      seenTaps: new Set(),
    }
    seats.set(secret, seat)
    seat.channel = transport.open(playerTopic(room, secret), {
      onStatus(subscribed) {
        seat.subscribed = subscribed
        sendView(seat)
      },
      onPresence(present) {
        const cameBack = present && !seat.online
        seat.online = present
        if (cameBack) sendView(seat)
        changed()
      },
      onMessage(event, payload) {
        const tap = event === 'tap' ? parseTap(payload) : null
        if (!tap || seat.seenTaps.has(tap.id)) return
        seat.seenTaps.add(tap.id)
        seat.taps += 1
        sendView(seat)
        changed()
      },
    })
    changed()
  }

  transport.open(inboxTopic(room), {
    onStatus(subscribed) {
      ready = subscribed
      changed()
    },
    onMessage(event, payload) {
      const join = event === 'join' ? parseJoin(payload) : null
      if (!join) return
      const seat = seats.get(join.secret)
      if (seat) sendView(seat)
      else if (seats.size < config.maxPlayers) addSeat(join.secret)
    },
  })

  return () => {
    closed = true
    transport.close()
  }
}
