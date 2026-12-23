// The simplest task: tap the present until it opens. A finger taps along above it, to show
// what to do without words.

import { useEffect, useRef, useState } from 'react'
import { config } from '../game/config.ts'
import { theme } from '../themes/workshop/theme.ts'
import { presentOpening } from './present.ts'
import type { MinigameProps } from './types.ts'

export function PresentTap({ difficulty, size, onComplete }: MinigameProps) {
  const needed = config.presentTaps[difficulty]
  const [taps, setTaps] = useState(0)
  const complete = useRef(onComplete)
  useEffect(() => {
    complete.current = onComplete
  })
  const [present] = useState(() => presentOpening(needed, setTaps))
  useEffect(() => () => present.stop(), [present])
  const open = taps >= needed

  return (
    <button
      type="button"
      className={open ? `present ${size} open` : `present ${size}`}
      data-testid="present"
      aria-labelledby="task-hint"
      disabled={open}
      onClick={() => present.tap(() => complete.current())}
    >
      {/* A new key on each tap, so that the shake starts over. */}
      <span key={taps} className={taps > 0 ? 'box shake' : 'box'}>
        {theme.pictures.present}
      </span>
      <span className="finger" aria-hidden="true">
        {theme.pictures.finger}
      </span>
      <span className="taps" aria-hidden="true">
        {Array.from({ length: needed }, (_, n) => (
          <span key={n} className={n < taps ? 'tap on' : 'tap'} />
        ))}
      </span>
    </button>
  )
}
