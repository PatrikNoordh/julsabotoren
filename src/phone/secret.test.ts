import { describe, expect, it } from 'vitest'
import { isSecret } from '../realtime/room.ts'
import { loadSecret } from './secret.ts'

function memory() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  }
}

describe('loadSecret', () => {
  it('is the same after a reload', () => {
    const storage = memory()
    const first = loadSecret(() => storage)
    expect(isSecret(first)).toBe(true)
    expect(loadSecret(() => storage)).toBe(first)
  })

  it('still gives one when storage is blocked', () => {
    const blocked = () => {
      throw new Error('blocked')
    }
    expect(isSecret(loadSecret(blocked))).toBe(true)
  })
})
