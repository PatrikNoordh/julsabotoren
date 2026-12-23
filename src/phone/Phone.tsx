import { useEffect, useRef, useState } from 'react'
import { Notice } from '../Notice.tsx'
import { joinRoom, type PlayerState } from '../realtime/player.ts'
import { isRoomCode } from '../realtime/room.ts'
import type { Connect } from '../realtime/transport.ts'
import { theme } from '../themes/workshop/theme.ts'
import { loadSecret } from './secret.ts'

const text = theme.texts.sv

export function Phone({ connect, search }: { connect: Connect | null; search: string }) {
  if (!connect) return <Notice picture={theme.pictures.notConnected} text={text.notConnected} />
  const room = new URLSearchParams(search).get('rum')?.toUpperCase()
  if (!isRoomCode(room)) return <Notice picture={theme.pictures.scan} text={text.scanTheTv} />
  return <Player connect={connect} room={room} />
}

function Player({ connect, room }: { connect: Connect; room: string }) {
  const [state, setState] = useState<PlayerState>({ connected: false, view: null })
  const session = useRef<ReturnType<typeof joinRoom>>(null)

  useEffect(() => {
    const joined = joinRoom(connect(), room, loadSecret(() => window.localStorage), setState)
    session.current = joined
    return () => joined.leave()
  }, [connect, room])

  return <PlayerScreen state={state} onTap={() => session.current?.tap()} />
}

export function PlayerScreen({ state, onTap }: { state: PlayerState; onTap: () => void }) {
  const { view, connected } = state
  if (!view) return <Notice picture={theme.pictures.connecting} text={text.connecting} />
  const mark = theme.marks[view.publicId - 1]
  return (
    <div className="phone">
      <span className="mark" style={{ color: mark?.color }} aria-label={`${text.player} ${view.publicId}`}>
        {mark?.symbol}
      </span>
      <button type="button" data-testid="tap" disabled={!connected} onClick={onTap}>
        <span className="picture" role="img" aria-label={text.tap}>
          {connected ? theme.pictures.present : theme.pictures.connecting}
        </span>
        <span>{connected ? text.tap : text.connecting}</span>
      </button>
      <p aria-label={text.taps}>
        {theme.pictures.present} <strong data-testid="taps">{view.taps}</strong>
      </p>
    </div>
  )
}
