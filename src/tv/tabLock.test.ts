import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { config } from '../game/config.ts'
import { holdTvLock, type Locks, type TvTab } from './tabLock.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

/** One lock with a queue, as the browser's: held until the callback's promise ends. */
function fakeLocks(): Locks {
  let tail: Promise<unknown> = Promise.resolve()
  return {
    request(_name, { signal }, callback) {
      const turn = tail.then(() => {
        if (signal.aborted) throw new Error('aborted')
        return callback()
      })
      tail = turn.catch(() => {})
      return new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('aborted')))
        turn.then(resolve, reject)
      })
    },
  }
}

const settle = () => vi.advanceTimersByTimeAsync(0)

function tab(locks: Locks | undefined) {
  const states: TvTab[] = []
  return { states, close: holdTvLock(locks, (state) => states.push(state)) }
}

describe('the TV tab', () => {
  it('lets one tab host, and tells the next that the game is open', async () => {
    const locks = fakeLocks()
    const first = tab(locks)
    const second = tab(locks)
    await vi.advanceTimersByTimeAsync(config.otherTvMs)
    expect(first.states).toEqual(['host'])
    expect(second.states).toEqual(['busy'])

    first.close()
    await settle()
    expect(second.states).toEqual(['busy', 'host'])
  })

  it('takes over at once after a reload, without saying that the game is open', async () => {
    const locks = fakeLocks()
    const before = tab(locks)
    await settle()
    const after = tab(locks)
    before.close()
    await vi.advanceTimersByTimeAsync(config.otherTvMs * 2)
    expect(after.states).toEqual(['host'])
  })

  it('leaves the queue when closed while waiting', async () => {
    const locks = fakeLocks()
    const first = tab(locks)
    const second = tab(locks)
    const third = tab(locks)
    second.close()
    await settle()
    first.close()
    await vi.advanceTimersByTimeAsync(config.otherTvMs)
    expect(second.states).toEqual([])
    expect(third.states).toEqual(['host'])
  })

  it('does not host when the lock is granted just after the tab was closed', () => {
    let grant = () => {}
    const late = tab({
      request: (_name, _options, callback) => {
        grant = () => void callback()
        return new Promise(() => {})
      },
    })
    late.close()
    grant()
    expect(late.states).toEqual([])
  })

  it('hosts as before where the browser has no locks or refuses them', async () => {
    expect(tab(undefined).states).toEqual(['host'])
    const refusing = tab({ request: () => Promise.reject(new Error('no')) })
    await vi.advanceTimersByTimeAsync(config.otherTvMs)
    expect(refusing.states).toEqual(['host'])
  })
})
