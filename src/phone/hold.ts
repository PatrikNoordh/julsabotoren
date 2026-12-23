// Holding the role button. The picture is up only while it is held.

import { config } from '../game/config.ts'

export function holdToLook(
  show: (held: boolean) => void,
  looked: () => void,
  now: () => number = () => performance.now(),
) {
  /** When the hold began. Null when nobody holds. */
  let began: number | null = null

  function hide() {
    began = null
    show(false)
  }

  return {
    hold() {
      began = now()
      show(true)
    },
    /** Counted on letting go: the last to look would otherwise lose the picture at once. */
    release() {
      const since = began
      hide()
      if (since !== null && now() - since >= config.lookMs) looked()
    },
    hide,
  }
}

interface Source {
  addEventListener(type: string, listener: () => void): void
  removeEventListener(type: string, listener: () => void): void
}

/** A call, a locked screen or another app: the picture must not stay up. */
export function hideWhenAway(win: Source, doc: Source, hide: () => void): () => void {
  win.addEventListener('blur', hide)
  doc.addEventListener('visibilitychange', hide)
  return () => {
    win.removeEventListener('blur', hide)
    doc.removeEventListener('visibilitychange', hide)
  }
}
