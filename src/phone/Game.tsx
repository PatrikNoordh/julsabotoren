// The phone during a game. Apart from the role picture while it is held, nothing here looks at
// the role, so the saboteur's phone is the same as an elf's.

import { useEffect, useState } from 'react'
import { Character } from '../Character.tsx'
import { config } from '../game/config.ts'
import type { PlayerView, Role as RoleName } from '../game/view.ts'
import { PresentTap } from '../minigames/PresentTap.tsx'
import { nameOf } from '../names.ts'
import { ResultCard, RevealCard } from '../Outcome.tsx'
import type { Action } from '../realtime/messages.ts'
import { RolePicture } from '../RolePicture.tsx'
import { SnowGlobe } from '../SnowGlobe.tsx'
import { Countdown, Rounds } from '../Status.tsx'
import type { Texts } from '../themes/workshop/texts.ts'
import { useTimeLeft } from '../useTimeLeft.ts'
import { hideWhenAway, holdToLook, pressGuard } from './hold.ts'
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
      {phase === 'work' && (
        <Work view={view} text={text} sending={pending.includes('globe')} onSend={onSend} />
      )}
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
  const [held, setHeld] = useState(false)
  // The first onSend will do: it always reaches the current session.
  const [button] = useState(() => holdToLook(setHeld, () => onSend({ type: 'looked' })))
  useEffect(() => hideWhenAway(window, document, button.hide), [button])

  const role = held ? view.role : null
  return (
    <>
      <button
        type="button"
        className="hold"
        data-testid="hold"
        aria-label={text.holdToLook}
        onPointerDown={button.hold}
        onPointerUp={button.release}
        onPointerCancel={button.release}
        onPointerLeave={button.release}
        onContextMenu={(event) => event.preventDefault()}
      >
        {role ? (
          <RoleShown role={role} text={text} />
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

/**
 * What the held button shows. Below the picture, in pictures, what the role does with the
 * sleigh: only here is the snow globe explained. Both roles get three, so that they glow alike.
 */
export function RoleShown({ role, text }: { role: RoleName; text: Texts }) {
  const saboteur = role === 'saboteur'
  return (
    <span className="shown" data-role={role}>
      <RolePicture role={role} label={text.roles[role]} />
      <span className="does" role="img" aria-label={text.roleHints[role]}>
        {saboteur ? <SnowGlobe /> : <span>{theme.pictures.present}</span>}
        <span>{saboteur ? theme.pictures.down : theme.pictures.up}</span>
        <span>{theme.pictures.sleigh}</span>
      </span>
      <strong>{text.roles[role]}</strong>
    </span>
  )
}

/** The same on every phone, before and after a tap. Only the TV knows whether it did anything. */
export function Globe({ view, text, sending, onSend }: PartProps & { sending: boolean }) {
  const [guard] = useState(() => pressGuard<'globe'>())
  const left = useTimeLeft(view, view.globeWaitMs) ?? 0
  const { waitMs } = config.sabotage
  // The whole wait from the tap on, so that nothing changes when the TV answers.
  const wait = sending ? waitMs : left
  return (
    <button
      type="button"
      className="globe"
      data-testid="globe"
      aria-label={text.globe}
      disabled={wait > 0}
      onPointerDown={() => guard.press('globe')}
      onClick={(event) => {
        if (guard.take('globe', event.detail)) onSend({ type: 'globe' })
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <SnowGlobe />
      {wait > 0 && (
        <>
          <span className="wait" style={{ height: `${Math.min(1, wait / waitMs) * 100}%` }} />
          <span className="seconds">{Math.ceil(wait / 1000)}</span>
        </>
      )}
    </button>
  )
}

/** One task after another. It gets nothing about the role. */
function Work({ view, text, sending, onSend }: PartProps & { sending: boolean }) {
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
      <Globe view={view} text={text} sending={sending} onSend={onSend} />
    </div>
  )
}

export function Vote({ view, text, sending, onSend }: PartProps & { sending: boolean }) {
  const [guard] = useState(() => pressGuard<number | 'skip'>())
  const vote = (target: number | 'skip') => ({
    onPointerDown: () => guard.press(target),
    onClick: (event: { detail: number }) => {
      if (guard.take(target, event.detail)) onSend({ type: 'vote', target })
    },
  })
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
            {...vote(player.id)}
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
        {...vote('skip')}
      >
        <span aria-hidden="true">{theme.pictures.skip}</span>
        {text.skip}
      </button>
    </div>
  )
}
