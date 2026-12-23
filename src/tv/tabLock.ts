// Only one tab may host: two would share the saved game and give the phones different roles.
// The browser lets the lock go when its tab closes or reloads, and the next in line gets it.

import { config } from '../game/config.ts'

export type TvTab = 'host' | 'busy'

export interface Locks {
  request(name: string, options: { signal: AbortSignal }, callback: () => unknown): Promise<unknown>
}

const lockName = 'julsabotoren.tv'

/** `locks` is missing over plain http. The tab then hosts without it. */
export function holdTvLock(locks: Locks | undefined, change: (state: TvTab) => void): () => void {
  if (!locks) {
    change('host')
    return () => {}
  }
  const abort = new AbortController()
  let release: (() => void) | undefined
  // A reload waits a moment for the page before it to let go. That is not another tab.
  const waiting = setTimeout(() => change('busy'), config.otherTvMs)

  function host() {
    clearTimeout(waiting)
    change('host')
  }

  locks
    .request(lockName, { signal: abort.signal }, () => {
      if (abort.signal.aborted) return
      host()
      return new Promise<void>((resolve) => (release = resolve))
    })
    .catch(() => {
      // Refused by the browser: better to host than to leave the TV waiting.
      if (!abort.signal.aborted) host()
    })

  return () => {
    clearTimeout(waiting)
    abort.abort()
    release?.()
  }
}
