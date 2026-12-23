import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { config } from '../game/config.ts'
import { presentOpening } from './present.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('a present', () => {
  it('opens after enough taps, and only once', () => {
    const show = vi.fn()
    const opened = vi.fn()
    const present = presentOpening(3, show)
    present.tap(opened)
    present.tap(opened)
    vi.advanceTimersByTime(config.presentNextMs * 2)
    expect(opened).not.toHaveBeenCalled()
    present.tap(opened)
    present.tap(opened)
    expect(show.mock.calls).toEqual([[1], [2], [3]])
    vi.advanceTimersByTime(config.presentNextMs - 1)
    expect(opened).not.toHaveBeenCalled()
    vi.advanceTimersByTime(config.presentNextMs)
    expect(opened).toHaveBeenCalledTimes(1)
  })

  it('does not count once the screen is gone', () => {
    const opened = vi.fn()
    const present = presentOpening(1, () => {})
    present.tap(opened)
    present.stop()
    vi.advanceTimersByTime(config.presentNextMs * 2)
    expect(opened).not.toHaveBeenCalled()
  })
})
