// How a present opens: after enough taps, and then once.

import { config } from '../game/config.ts'

export function presentOpening(needed: number, show: (taps: number) => void) {
  let taps = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  return {
    /** `opened` of the last tap is the one that is called. */
    tap(opened: () => void) {
      if (taps >= needed) return
      show(++taps)
      // It flies off first.
      if (taps === needed) timer = setTimeout(opened, config.presentNextMs)
    },
    stop() {
      clearTimeout(timer)
    },
  }
}
