import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Character } from '../Character.tsx'
import { config } from '../game/config.ts'
import type { Size } from '../game/game.ts'
import type { PlayerView } from '../game/view.ts'
import { nameOf } from '../names.ts'
import { Notice } from '../Notice.tsx'
import type { Action, Choice } from '../realtime/messages.ts'
import { joinRoom, notJoined, type PlayerState } from '../realtime/player.ts'
import { isRoomCode } from '../realtime/room.ts'
import type { Connect } from '../realtime/transport.ts'
import type { Texts } from '../themes/workshop/texts.ts'
import { theme } from '../themes/workshop/theme.ts'
import { useWakeLock } from '../wakeLock.ts'
import { Game } from './Game.tsx'
import { nameDraft } from './nameDraft.ts'
import { loadSecret } from './secret.ts'

export function Phone({ connect, search }: { connect: Connect | null; search: string }) {
  const text = theme.texts.sv
  if (!connect) return <Notice picture={theme.pictures.notConnected} text={text.notConnected} />
  const room = new URLSearchParams(search).get('rum')?.toUpperCase()
  if (!isRoomCode(room)) return <Notice picture={theme.pictures.scan} text={text.scanTheTv} />
  return <Player connect={connect} room={room} />
}

function Player({ connect, room }: { connect: Connect; room: string }) {
  const [state, setState] = useState<PlayerState>(notJoined)
  const session = useRef<ReturnType<typeof joinRoom>>(null)
  useWakeLock()

  useEffect(() => {
    const joined = joinRoom(connect(), room, loadSecret(() => window.localStorage), setState)
    session.current = joined
    return () => joined.leave()
  }, [connect, room])

  return (
    <PlayerScreen
      state={state}
      onChoose={(choice) => session.current?.choose(choice)}
      onRejoin={() => session.current?.rejoin()}
      onSend={(action) => session.current?.send(action)}
    />
  )
}

interface Props {
  state: PlayerState
  onChoose(choice: Choice): void
  onRejoin(): void
  onSend(action: Action): void
}

export function PlayerScreen({ state, onChoose, onRejoin, onSend }: Props) {
  const { view, connected, refused, waiting, pending } = state
  if (refused) {
    const text = theme.texts[refused.language]
    return (
      <Notice picture={theme.pictures[refused.reason]} text={text[refused.reason]}>
        {refused.reason === 'removed' && (
          <button type="button" className="again" onClick={onRejoin} aria-label={text.joinAgain}>
            <span className="picture">{theme.pictures.joinAgain}</span>
            {text.joinAgain}
          </button>
        )}
      </Notice>
    )
  }
  if (!view) {
    return <Notice picture={theme.pictures.connecting} text={theme.texts.sv.connecting} />
  }
  const me = view.players.find((player) => player.id === view.id)
  if (!me) return null
  const text = theme.texts[view.language]
  const sizeChoice = view.phase === 'lobby' || view.phase === 'role' || view.phase === 'meeting'
  return (
    <div className="phone" data-phase={view.phase} data-size={view.size} lang={view.language}>
      {(!connected || waiting) && (
        <p className="lost" role="status">
          <span aria-hidden="true">
            {theme.pictures.waiting} {theme.pictures.scan}
          </span>{' '}
          {connected ? text.waitingForTv : text.connecting}
        </p>
      )}
      {view.phase === 'lobby' ? (
        <Lobby view={view} text={text} connected={connected} onChoose={onChoose} />
      ) : (
        <Game view={view} text={text} pending={pending} onSend={onSend} />
      )}
      {/* Not while tapping or voting, where a stray thumb would hit it. */}
      {sizeChoice && (
        <Sizes size={view.size} text={text} disabled={!connected} onChoose={onChoose} />
      )}
    </div>
  )
}

function Me({ view, text, children }: { view: PlayerView; text: Texts; children: ReactNode }) {
  const me = view.players.find((player) => player.id === view.id)
  if (!me) return null
  return (
    <div className="me">
      <Character character={me.character} label={text.characterNames[me.character] ?? ''} />
      {children}
    </div>
  )
}

interface LobbyProps {
  view: PlayerView
  text: Texts
  connected: boolean
  onChoose(choice: Choice): void
}

function Lobby({ view, text, connected, onChoose }: LobbyProps) {
  /** The character last tapped: if someone else got it, it shakes. */
  const [wanted, setWanted] = useState<number | null>(null)
  const me = view.players.find((player) => player.id === view.id)
  const myName = me?.name ?? ''

  const [draft, setDraft] = useState<string | null>(null)
  // The first onChoose will do: it always reaches the current session.
  const [field] = useState(() =>
    nameDraft((name) => onChoose({ type: 'name', name }), setDraft),
  )
  // Every new view counts, also one with the same name: the TV may have missed the last one.
  useEffect(() => field.tv(myName, connected), [field, view, myName, connected])
  useEffect(() => () => field.stop(), [field])

  if (!me) return null
  const disabled = !connected
  return (
    <>
      <Me view={view} text={text}>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            const field = event.currentTarget.elements.namedItem('name')
            if (field instanceof HTMLInputElement) field.blur()
          }}
        >
          <label>
            <span aria-hidden="true">{theme.pictures.name}</span>
            {/* Stays usable without a connection: the draft is sent when it is back. */}
            <input
              name="name"
              aria-label={text.yourName}
              value={draft ?? me.name}
              placeholder={nameOf({ id: me.id, name: '' }, text)}
              maxLength={config.maxNameLength}
              autoComplete="off"
              enterKeyHint="done"
              onFocus={() => field.focus()}
              onChange={(event) => field.type(event.currentTarget.value)}
              onBlur={() => field.blur()}
            />
          </label>
        </form>
      </Me>
      <div className="characters" role="group" aria-label={text.chooseCharacter}>
        {Array.from({ length: config.characters }, (_, character) => {
          const owner = view.players.find((player) => player.character === character)
          const mine = character === me.character
          const taken = owner !== undefined && !mine
          const label = text.characterNames[character] ?? ''
          return (
            <button
              key={character}
              type="button"
              data-testid={`character-${character}`}
              className={taken && wanted === character ? 'lost-it' : undefined}
              aria-label={taken ? `${label}, ${text.taken}` : label}
              aria-pressed={mine}
              disabled={disabled || taken}
              onClick={() => {
                setWanted(character)
                onChoose({ type: 'character', character })
              }}
            >
              <Character character={character} label="" />
              {taken && <span className="lock">{theme.pictures.taken}</span>}
            </button>
          )
        })}
      </div>
    </>
  )
}

const sizes: Size[] = ['small', 'medium', 'large']

interface SizesProps {
  size: Size
  text: Texts
  disabled: boolean
  onChoose(choice: Choice): void
}

function Sizes({ size, text, disabled, onChoose }: SizesProps) {
  return (
    <div className="sizes" role="group" aria-label={text.chooseSize}>
      {sizes.map((option) => (
        <button
          key={option}
          type="button"
          data-testid={`size-${option}`}
          className={option}
          aria-label={text.sizes[option]}
          aria-pressed={size === option}
          disabled={disabled}
          onClick={() => onChoose({ type: 'size', size: option })}
        >
          {theme.pictures.size}
        </button>
      ))}
    </div>
  )
}
