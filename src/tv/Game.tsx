// The TV during a game. It knows no roles until the rules say so at the reveal and the result.

import { useState } from 'react'
import { Character } from '../Character.tsx'
import type { TvView } from '../game/view.ts'
import { nameOf } from '../names.ts'
import { ResultCard, RevealCard } from '../Outcome.tsx'
import { Countdown, Rounds } from '../Status.tsx'
import type { Texts } from '../themes/workshop/texts.ts'
import { theme } from '../themes/workshop/theme.ts'

/** As many present pictures as fit in one row at the meeting. */
const maxPresents = 25

interface Props {
  view: TvView
  online: number[]
  text: Texts
  onPlayAgain(): void
  onNewRoom(): void
}

export function Game({ view, online, text, onPlayAgain, onNewRoom }: Props) {
  const { phase } = view
  if (phase === 'lobby') return null
  return (
    <div className="tv game" data-phase={phase} lang={view.language}>
      <header>
        <Rounds round={view.round} text={text} />
        <h1>
          <span aria-hidden="true">{theme.pictures.phases[phase]}</span> {text.phases[phase]}
        </h1>
        <Countdown view={view} label={text.timeLeft} />
      </header>
      <main>
        {phase === 'role' && (
          <>
            <span className="picture talking" aria-hidden="true">
              {theme.pictures.online}
              {theme.pictures.phases.role}
            </span>
            <p>{text.lookAtPhone}</p>
          </>
        )}
        {phase === 'meeting' && (
          <>
            <p className="big">{text.talk}</p>
            <p className="made">
              <span aria-hidden="true">
                {/* One row of them: the number below says how many there were. */}
                {Array.from({ length: Math.min(view.roundTasks, maxPresents) }, (_, n) => (
                  <span key={n}>{theme.pictures.present}</span>
                ))}
              </span>
            </p>
            <p>{text.roundPresents.replace('{n}', String(view.roundTasks))}</p>
            <p className={view.sabotages > 0 ? 'sabotages' : 'sabotages none'}>
              <span aria-hidden="true">
                {theme.pictures.sabotage.repeat(Math.max(1, view.sabotages))}
              </span>{' '}
              <strong>{view.sabotages}</strong>
            </p>
            <p>{text.roundSabotages.replace('{n}', String(view.sabotages))}</p>
          </>
        )}
        {view.reveal && <RevealCard reveal={view.reveal} players={view.players} text={text} />}
        {view.result && <ResultCard result={view.result} players={view.players} text={text} />}
        {/* A new one each round, so that it knows which drops are new. */}
        <Sleigh key={`${view.game}-${view.round}`} view={view} text={text} />
      </main>
      {phase === 'result' ? (
        <div className="next">
          <button type="button" className="start" data-testid="play-again" onClick={onPlayAgain}>
            {theme.pictures.playAgain} {text.playAgain}
          </button>
          <button type="button" className="quiet" onClick={onNewRoom}>
            {theme.pictures.newRoom} {text.newRoom}
          </button>
        </div>
      ) : (
        phase !== 'reveal' && (
          <ul className="players">
            {view.players.map((player) => {
              const connected = online.includes(player.id)
              return (
                <li key={player.id} data-testid="player" className={connected ? '' : 'away'}>
                  <Character
                    character={player.character}
                    label={text.characterNames[player.character] ?? ''}
                  />
                  <strong className="name">{nameOf(player, text)}</strong>
                  <span className="status">
                    {player.done && (
                      <span role="img" aria-label={text.done}>
                        {theme.pictures.voteIn}
                      </span>
                    )}
                    {!connected && (
                      <span role="img" aria-label={text.offline}>
                        {theme.pictures.offline}
                      </span>
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
        )
      )}
    </div>
  )
}

/** How full the sleigh is. */
function Sleigh({ view, text }: { view: TvView; text: Texts }) {
  const share = view.target > 0 ? view.sleigh / view.target : 0
  // Only a drop that happens in front of this screen is shown, not one from before a reload.
  const [before] = useState(view.sabotages)
  const dropped = view.sabotages > before ? view.sabotages : 0
  return (
    <div
      className="sleigh"
      data-testid="sleigh"
      role="meter"
      aria-label={text.sleigh}
      aria-valuenow={view.sleigh}
      aria-valuemin={0}
      aria-valuemax={view.target}
    >
      <span className="track">
        <span className="load" style={{ width: `${share * 100}%` }} />
        {dropped > 0 && <span key={dropped} className="flash" />}
        <span className="ride" style={{ left: `${share * 100}%` }}>
          {theme.pictures.sleigh}
          {/* A new key for each drop, so that it bursts again. */}
          {dropped > 0 && (
            <span key={dropped} className="crash" data-testid="crash" aria-hidden="true">
              {theme.pictures.sabotage}
            </span>
          )}
        </span>
      </span>
      <span className="amount">
        {theme.pictures.present} <strong data-testid="sleigh-count">{view.sleigh}</strong> /{' '}
        {view.target}
      </span>
    </div>
  )
}
