// The phone during a game. Apart from the role picture while it is held, nothing here looks at
// the role, so the saboteur's phone is the same as an elf's.

import { useEffect, useRef, useState } from 'react'
import { Character } from '../Character.tsx'
import { config } from '../game/config.ts'
import type { PlayerView } from '../game/view.ts'
import { PresentTap } from '../minigames/PresentTap.tsx'
import { nameOf } from '../names.ts'
import { ResultCard, RevealCard } from '../Outcome.tsx'
import type { Action } from '../realtime/messages.ts'
import { RolePicture } from '../RolePicture.tsx'
import { Countdown, Rounds } from '../Status.tsx'
import type { Texts } from '../themes/workshop/texts.ts'
import { theme } from '../themes/workshop/theme.ts'

interface Props {
  view: PlayerView
  text: Texts
  /** Actions that no view has confirmed yet. */
  pending: Action['type'][]
  onSend(action: Action): void
}

export function Game({ view, text, pending, onSend }: Props) {
  const { phase } = view
  const me = view.players.find((player) => player.id === view.id)
  if (phase === 'lobby' || !me) return null
  return (
    <>
      <header>
        <Rounds round={view.round} text={text} />
        <div className="who">
          <Character character={me.character} label={text.characterNames[me.character] ?? ''} />
          <strong className="name">{nameOf(me, text)}</strong>
        </div>
        <h1>
          <span aria-hidden="true">{theme.pictures.phases[phase]}</span> {text.phases[phase]}
        </h1>
        <Countdown view={view} label={text.timeLeft} />
      </header>
      {phase === 'role' && (
        // A new one each round, so that nothing is held over from the last.
        <Role key={`${view.game}-${view.round}`} view={view} text={text} onSend={onSend} />
      )}
      {phase === 'work' && <Work view={view} text={text} onSend={onSend} />}
      {phase === 'meeting' && (
        <div className="outcome">
          <span className="picture talking" aria-hidden="true">
            {theme.pictures.phases.meeting}
          </span>
          <p>{text.talk}</p>
          <span className="picture" role="img" aria-label={text.lookAtTv}>
            {theme.pictures.scan}
          </span>
        </div>
      )}
      {phase === 'vote' && (
        <Vote view={view} text={text} sending={pending.includes('vote')} onSend={onSend} />
      )}
      {view.reveal && <RevealCard reveal={view.reveal} players={view.players} text={text} />}
      {view.result && <ResultCard result={view.result} players={view.players} text={text} />}
    </>
  )
}

type PartProps = Pick<Props, 'view' | 'text' | 'onSend'>

/** The role shows only while the button is held. Until then every phone looks the same. */
function Role({ view, text, onSend }: PartProps) {
  /** When the hold began. Null when nobody holds. */
  const [since, setSince] = useState<number | null>(null)
  const start = useRef<number | null>(null)

  function hold() {
    start.current = performance.now()
    setSince(start.current)
  }

  /** Counted on letting go: the last to look would otherwise lose the picture at once. */
  function release() {
    const began = start.current
    start.current = null
    setSince(null)
    if (began !== null && performance.now() - began >= config.lookMs) onSend({ type: 'looked' })
  }

  // A call, a locked screen or another app: the picture must not stay up.
  useEffect(() => {
    const hide = () => {
      start.current = null
      setSince(null)
    }
    window.addEventListener('blur', hide)
    document.addEventListener('visibilitychange', hide)
    return () => {
      window.removeEventListener('blur', hide)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [])

  const role = since === null ? null : view.role
  return (
    <>
      <button
        type="button"
        className="hold"
        data-testid="hold"
        aria-label={text.holdToLook}
        onPointerDown={hold}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={release}
        onContextMenu={(event) => event.preventDefault()}
      >
        {role ? (
          <span className="shown" data-role={role}>
            <RolePicture role={role} label={text.roles[role]} />
            <strong>{text.roles[role]}</strong>
          </span>
        ) : (
          <span className="covered">
            <span className="picture">{theme.pictures.hidden}</span>
            <span className="press" aria-hidden="true">
              {theme.pictures.finger}
            </span>
            {text.holdToLook}
          </span>
        )}
      </button>
      <p className="done-mark" role="status">
        {view.done ? `${theme.pictures.voteIn} ${text.done}` : ''}
      </p>
    </>
  )
}

/** One task after another. It gets nothing about the role. */
function Work({ view, text, onSend }: PartProps) {
  const [finished, setFinished] = useState(0)
  return (
    <div className="work">
      <p id="task-hint">{text.tapPresent}</p>
      <PresentTap
        key={finished}
        difficulty={view.difficulty}
        size={view.size}
        onComplete={() => {
          onSend({ type: 'task' })
          setFinished((n) => n + 1)
        }}
      />
    </div>
  )
}

function Vote({ view, text, sending, onSend }: PartProps & { sending: boolean }) {
  if (view.done || sending) {
    return (
      <div className="outcome" role="status">
        <span className="picture">{view.done ? theme.pictures.voteIn : theme.pictures.waiting}</span>
        <p>{view.done ? text.voteIn : text.sending}</p>
      </div>
    )
  }
  return (
    <div className="votes">
      {view.players
        .filter((player) => player.id !== view.id)
        .map((player) => (
          <button
            key={player.id}
            type="button"
            data-testid={`vote-${player.id}`}
            onClick={() => onSend({ type: 'vote', target: player.id })}
          >
            <Character
              character={player.character}
              label={text.characterNames[player.character] ?? ''}
            />
            <span className="name">{nameOf(player, text)}</span>
          </button>
        ))}
      <button
        type="button"
        className="skip"
        data-testid="vote-skip"
        onClick={() => onSend({ type: 'vote', target: 'skip' })}
      >
        <span aria-hidden="true">{theme.pictures.skip}</span>
        {text.skip}
      </button>
    </div>
  )
}
