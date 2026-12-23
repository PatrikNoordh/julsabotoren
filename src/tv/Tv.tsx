import { useEffect, useState } from 'react'
import { Notice } from '../Notice.tsx'
import { hostRoom, type HostState } from '../realtime/host.ts'
import { newRoomCode } from '../realtime/room.ts'
import type { Connect } from '../realtime/transport.ts'
import { theme } from '../themes/workshop/theme.ts'

const text = theme.texts.sv

export function Tv({ connect, origin }: { connect: Connect | null; origin: string }) {
  if (!connect) return <Notice picture={theme.pictures.notConnected} text={text.notConnected} />
  return <Room connect={connect} origin={origin} />
}

function Room({ connect, origin }: { connect: Connect; origin: string }) {
  const [room] = useState(newRoomCode)
  const [state, setState] = useState<HostState>({ ready: false, players: [] })

  useEffect(() => hostRoom(connect(), room, setState), [connect, room])

  if (!state.ready) return <Notice picture={theme.pictures.connecting} text={text.connecting} />
  return (
    <div className="tv">
      <h1>{text.title}</h1>
      <p>
        {text.room} <strong data-testid="room-code">{room}</strong>
      </p>
      <p>
        {text.openOnPhone}: {origin}/spela?rum={room}
      </p>
      <ul className="players">
        {state.players.map((player) => {
          const mark = theme.marks[player.publicId - 1]
          const status = player.online ? text.online : text.offline
          return (
            <li key={player.publicId} data-testid="player" aria-label={`${text.player} ${player.publicId}`}>
              <span className="mark" style={{ color: mark?.color }}>
                {mark?.symbol}
              </span>
              <span role="img" aria-label={status}>
                {player.online ? theme.pictures.online : theme.pictures.offline}
              </span>
              <span aria-label={text.taps}>
                {theme.pictures.present} <strong data-testid="taps">{player.taps}</strong>
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
