import { describe, expect, it, vi } from 'vitest'
import { config } from '../game/config.ts'
import { hideWhenAway, holdToLook, pressGuard } from './hold.ts'

function held() {
  const show = vi.fn<(held: boolean) => void>()
  const looked = vi.fn()
  const clock = { now: 1000 }
  const button = holdToLook(show, looked, () => clock.now)
  const up = () => show.mock.lastCall?.[0]
  return { button, looked, clock, up }
}

describe('holding the role button', () => {
  it('shows the role only while held', () => {
    const { button, up } = held()
    button.hold()
    expect(up()).toBe(true)
    button.release()
    expect(up()).toBe(false)
  })

  it('counts as looked on letting go, after a real hold', () => {
    const { button, looked, clock } = held()
    button.hold()
    clock.now += config.lookMs
    expect(looked).not.toHaveBeenCalled()
    button.release()
    expect(looked).toHaveBeenCalledTimes(1)
    // The pointer leaving after it was lifted is a second release.
    button.release()
    expect(looked).toHaveBeenCalledTimes(1)
  })

  it('does not count a brush', () => {
    const { button, looked, clock } = held()
    button.hold()
    clock.now += config.lookMs - 1
    button.release()
    expect(looked).not.toHaveBeenCalled()
  })

  it('hides, and counts nothing, when the app is left', () => {
    const { button, looked, clock, up } = held()
    const win = new EventTarget()
    const doc = new EventTarget()
    const stop = hideWhenAway(win, doc, button.hide)
    for (const [target, type] of [
      [win, 'blur'],
      [doc, 'visibilitychange'],
    ] as const) {
      button.hold()
      clock.now += config.lookMs
      target.dispatchEvent(new Event(type))
      expect(up()).toBe(false)
      button.release()
    }
    expect(looked).not.toHaveBeenCalled()

    stop()
    button.hold()
    win.dispatchEvent(new Event('blur'))
    doc.dispatchEvent(new Event('visibilitychange'))
    expect(up()).toBe(true)
  })
})

describe('a press that must start on its own button', () => {
  it('counts a tap that began there, once', () => {
    const guard = pressGuard<number | 'skip'>()
    guard.press(2)
    expect(guard.take(2, 1)).toBe(true)
    expect(guard.take(2, 1)).toBe(false)
  })

  it('does not count a finger that was already on the screen, or came from another button', () => {
    const guard = pressGuard<number | 'skip'>()
    expect(guard.take(2, 1)).toBe(false)
    guard.press(3)
    expect(guard.take('skip', 1)).toBe(false)
  })

  it('counts a key press, which has no finger', () => {
    expect(pressGuard<number>().take(2, 0)).toBe(true)
  })
})
