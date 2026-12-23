// Keeps the screen on where Wake Lock is supported. The browser drops the lock when the page is
// hidden, so it is asked for again on the way back.

import { useEffect } from 'react'

interface Lock {
  released: boolean
  release(): Promise<void>
}
interface Nav {
  wakeLock?: { request(type: 'screen'): Promise<Lock> }
}
interface Doc {
  visibilityState: string
  addEventListener(type: string, listener: () => void): void
  removeEventListener(type: string, listener: () => void): void
}

/** Some browsers only allow it after a touch, so a touch asks too. */
const moments = ['visibilitychange', 'pointerdown']

export function keepAwake(nav: Nav, doc: Doc): () => void {
  let lock: Lock | null = null
  let stopped = false

  function ask() {
    if (stopped || doc.visibilityState !== 'visible' || (lock && !lock.released)) return
    nav.wakeLock?.request('screen').then(
      (next) => {
        if (stopped || (lock && !lock.released)) void next.release()
        else lock = next
      },
      // Refused, for example on low battery: the game goes on without it.
      () => {},
    )
  }

  for (const moment of moments) doc.addEventListener(moment, ask)
  ask()
  return () => {
    stopped = true
    for (const moment of moments) doc.removeEventListener(moment, ask)
    if (lock && !lock.released) void lock.release()
  }
}

export function useWakeLock() {
  useEffect(() => keepAwake(navigator, document), [])
}
