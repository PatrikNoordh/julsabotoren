import { describe, expect, it, vi } from 'vitest'
import { keepAwake } from './wakeLock.ts'

function fake() {
  const listeners = new Map<string, () => void>()
  const locks: { released: boolean; release: () => Promise<void> }[] = []
  const nav = {
    wakeLock: {
      request: vi.fn(async () => {
        const lock = {
          released: false,
          release: async () => {
            lock.released = true
          },
        }
        locks.push(lock)
        return lock
      }),
    },
  }
  const doc = {
    visibilityState: 'visible',
    addEventListener: (type: string, listener: () => void) => void listeners.set(type, listener),
    removeEventListener: (type: string) => void listeners.delete(type),
  }
  const fire = async (type: string) => {
    listeners.get(type)?.()
    await Promise.resolve()
  }
  return { nav, doc, locks, listeners, fire }
}

describe('keeping the screen awake', () => {
  it('asks at once, and again after coming back to the page', async () => {
    const { nav, doc, locks, fire } = fake()
    keepAwake(nav, doc)
    await Promise.resolve()
    expect(locks).toHaveLength(1)

    doc.visibilityState = 'hidden'
    locks[0]!.released = true
    await fire('visibilitychange')
    expect(locks).toHaveLength(1)

    doc.visibilityState = 'visible'
    await fire('visibilitychange')
    expect(locks).toHaveLength(2)
  })

  it('asks on a touch only when it holds no lock', async () => {
    const { nav, doc, locks, fire } = fake()
    keepAwake(nav, doc)
    await Promise.resolve()
    await fire('pointerdown')
    expect(locks).toHaveLength(1)
    locks[0]!.released = true
    await fire('pointerdown')
    expect(locks).toHaveLength(2)
  })

  it('lets go when stopped, also of a lock that arrives late', async () => {
    const { nav, doc, locks, listeners } = fake()
    const stop = keepAwake(nav, doc)
    stop()
    await Promise.resolve()
    expect(locks[0]?.released).toBe(true)
    expect(listeners.size).toBe(0)
  })

  it('lets go of a lock it holds when stopped', async () => {
    const { nav, doc, locks } = fake()
    const stop = keepAwake(nav, doc)
    await Promise.resolve()
    expect(locks[0]?.released).toBe(false)
    stop()
    expect(locks[0]?.released).toBe(true)
  })

  it('does nothing where Wake Lock is missing or refused', async () => {
    const { doc } = fake()
    expect(() => keepAwake({}, doc)()).not.toThrow()
    const refused = { wakeLock: { request: () => Promise.reject(new Error('no')) } }
    keepAwake(refused, doc)
    await Promise.resolve()
  })
})
