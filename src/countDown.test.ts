import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { countDown } from './countDown.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('counting down', () => {
  it('starts from what is left, whatever the clock says, and ends at zero', () => {
    const show = vi.fn()
    const clock = { now: 9_000_000 }
    const stop = countDown(500, show, () => clock.now)
    const after = (ms: number) => {
      clock.now += ms
      vi.advanceTimersByTime(200)
      return show.mock.lastCall?.[0]
    }
    expect(after(200)).toBe(300)
    expect(after(1000)).toBe(0)
    stop()
    show.mockClear()
    vi.advanceTimersByTime(1000)
    expect(show).not.toHaveBeenCalled()
  })
})
