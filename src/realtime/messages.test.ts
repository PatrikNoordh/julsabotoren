import { describe, expect, it } from 'vitest'
import { parseJoin, parseTap, parseView } from './messages.ts'
import { isRoomCode, isSecret, newRoomCode, newSecret } from './room.ts'

const secret = 'a'.repeat(32)
const junk: unknown[] = [null, undefined, 1, 'x', true, [], {}]

describe('messages', () => {
  it('reads a join with a long secret', () => {
    expect(parseJoin({ secret, extra: 1 })).toEqual({ secret })
  })

  it('refuses a join without one', () => {
    for (const bad of [...junk, { secret: 'short' }, { secret: 'G'.repeat(32) }, { secret: 'a'.repeat(33) }, { secret: ` ${secret}` }, { secret: 5 }]) {
      expect(parseJoin(bad)).toBeNull()
    }
  })

  it('reads a tap', () => {
    expect(parseTap({ id: secret })).toEqual({ id: secret })
  })

  it('refuses a broken tap', () => {
    for (const bad of [...junk, { id: '' }, { id: 7 }, { id: 'x'.repeat(5000) }]) {
      expect(parseTap(bad)).toBeNull()
    }
  })

  it('reads a view', () => {
    expect(parseView({ publicId: 1, taps: 0, extra: 1 })).toEqual({ publicId: 1, taps: 0 })
  })

  it('refuses a broken view', () => {
    const bad = [{ publicId: 0, taps: 0 }, { publicId: 9, taps: 0 }, { publicId: 1, taps: -1 }, { publicId: 1.5, taps: 0 }, { publicId: 1, taps: 1.5 }, { publicId: '1', taps: 1 }]
    for (const value of [...junk, ...bad]) expect(parseView(value)).toBeNull()
  })
})

describe('room codes and secrets', () => {
  it('makes a room code of four letters', () => {
    expect(newRoomCode()).toMatch(/^[A-Z]{4}$/)
    expect(isRoomCode(newRoomCode())).toBe(true)
  })

  it('refuses other room codes', () => {
    for (const bad of [null, '', 'ABC', 'ABCDE', 'abcd', 'AB:D']) expect(isRoomCode(bad)).toBe(false)
  })

  it('makes a long secret that differs every time', () => {
    const made = newSecret()
    expect(isSecret(made)).toBe(true)
    expect(newSecret()).not.toBe(made)
  })
})
