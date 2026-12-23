import { describe, expect, it } from 'vitest'
import { table } from '../game/testing.ts'
import { loadHost, saveHost } from './hostSave.ts'

const secretOf = (n: number) => String(n).repeat(32)
const hosted = () => ({
  room: 'ABCD',
  seats: [
    [secretOf(1), 1],
    [secretOf(2), 2],
  ] as [string, number][],
  state: table(2).state,
  marked: [secretOf(9)],
})

describe('the saved room', () => {
  it('comes back as it was', () => {
    expect(loadHost(saveHost(hosted(), 5), 5)).toEqual(hosted())
  })

  it('is not taken unless every player has exactly one secret', () => {
    const { room, seats, state, marked } = hosted()
    const [one, two] = seats
    const broken: unknown[] = [
      null,
      '',
      'null',
      '{}',
      saveHost({ room: 'abc', seats, state, marked }, 5),
      saveHost({ room, seats: [one!], state, marked }, 5),
      saveHost({ room, seats: [one!, two!, [secretOf(3), 3]], state, marked }, 5),
      saveHost({ room, seats: [one!, [secretOf(2), 1]], state, marked }, 5),
      saveHost({ room, seats: [one!, [secretOf(1), 2]], state, marked }, 5),
      saveHost({ room, seats: [one!, ['short', 2]], state, marked }, 5),
      saveHost({ room, seats, state, marked }, 5).replace('"game":"', '"game":"x'),
      saveHost({ room, seats, state, marked: ['short'] }, 5),
      saveHost({ room, seats, state, marked: [secretOf(1)] }, 5),
      saveHost({ room, seats, state, marked }, 5).replace('"marked":[', '"other":['),
    ]
    for (const text of broken) {
      expect(loadHost(text as string | null, 5), String(text)).toBeNull()
    }
  })
})
