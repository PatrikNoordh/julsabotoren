// How far the game is: the round, and the time left in the phase.

import { useEffect, useState } from 'react'
import { config } from './game/config.ts'
import type { Phase } from './game/game.ts'
import type { Texts } from './themes/workshop/texts.ts'

interface Timed {
  phase: Phase
  /** Left, from the TV: phone clocks differ, so no clock time is ever compared. */
  timeLeftMs: number | null
}

/** Counts down from what the TV last said. Each new view from it starts over. */
function useTimeLeft(view: Timed): number | null {
  const [counted, setCounted] = useState<{ view: Timed; left: number } | null>(null)
  useEffect(() => {
    const { timeLeftMs } = view
    if (timeLeftMs === null) return
    const end = performance.now() + timeLeftMs
    const timer = setInterval(
      () => setCounted({ view, left: Math.max(0, end - performance.now()) }),
      200,
    )
    return () => clearInterval(timer)
  }, [view])
  return counted?.view === view ? counted.left : view.timeLeftMs
}

/** A shrinking bar, with the seconds for those who read numbers. */
export function Countdown({ view, label }: { view: Timed; label: string }) {
  const left = useTimeLeft(view)
  if (left === null || view.phase === 'lobby' || view.phase === 'result') return null
  const share = Math.min(1, left / config.phaseMs[view.phase])
  return (
    <div className="countdown" role="timer" aria-label={label}>
      <span className="bar">
        <span style={{ width: `${share * 100}%` }} />
      </span>
      <span className="seconds">{Math.ceil(left / 1000)}</span>
    </div>
  )
}

/** One dot per round, filled up to this one. */
export function Rounds({ round, text }: { round: number; text: Texts }) {
  return (
    <div className="rounds" role="img" aria-label={text.round.replace('{n}', String(round))}>
      {Array.from({ length: config.rounds }, (_, n) => (
        <span key={n} className={n < round ? 'on' : undefined} />
      ))}
    </div>
  )
}
