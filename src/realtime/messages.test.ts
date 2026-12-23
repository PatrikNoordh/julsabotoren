import { describe, expect, it } from 'vitest'
import { table } from '../game/testing.ts'
import { playerView } from '../game/view.ts'
import { config } from '../game/config.ts'
import { parseChoice, parseEvent, parseJoin, parseRefused, parseView } from './messages.ts'
import { isRoomCode, isSecret, newRoomCode, newSecret } from './room.ts'

const junk = [null, undefined, 7, 'x', [], {}]
const secret = 'a'.repeat(32)

function started() {
  const game = table(3)
  game.send({ type: 'start' })
  game.to('vote')
  game.act(1, { type: 'vote', target: 2 })
  return playerView(game.state, 1, game.now)!
}

describe('messages', () => {
  it('reads a join', () => {
    expect(parseJoin({ secret, extra: 1 })).toEqual({ secret })
  })

  it('refuses a join without one', () => {
    const wrong = [{ secret: 7 }, { secret: 'a' }, { secret: `${secret}a` }]
    for (const bad of [...junk, ...wrong, { secret: 'G'.repeat(32) }, { secret: ` ${secret}` }]) {
      expect(parseJoin(bad)).toBeNull()
    }
  })

  it('reads a choice, and only what the choice holds', () => {
    expect(parseChoice('name', { name: 'Nisse', player: 9 })).toEqual({
      type: 'name',
      name: 'Nisse',
    })
    expect(parseChoice('character', { character: 7, player: 9 })).toEqual({
      type: 'character',
      character: 7,
    })
    expect(parseChoice('size', { size: 'small' })).toEqual({ type: 'size', size: 'small' })
  })

  it('refuses a broken choice', () => {
    for (const bad of junk) {
      for (const event of ['name', 'character', 'size', 'start']) {
        expect(parseChoice(event, bad)).toBeNull()
      }
    }
    expect(parseChoice('name', { name: 'x'.repeat(201) })).toBeNull()
    for (const character of [-1, 8, 1.5, '1', null]) {
      expect(parseChoice('character', { character })).toBeNull()
    }
    expect(parseChoice('size', { size: 'toString' })).toBeNull()
    expect(parseChoice('exclude', { name: 'x', character: 1, size: 'small' })).toBeNull()
  })

  it('reads a view in the lobby and in a game', () => {
    const lobby = playerView(table(3).state, 2, 0)
    expect(parseView(lobby)).toEqual(lobby)
    expect(parseView(started())).toEqual(started())
  })

  it('refuses a broken view', () => {
    const view = started()
    const broken: Partial<Record<keyof typeof view, unknown>>[] = [
      { globeWaitMs: -1 },
      { globeWaitMs: null },
      { phase: 'party' },
      { language: 'de' },
      { game: -1 },
      { round: 1.5 },
      { timeLeftMs: -1 },
      { reveal: {} },
      { result: { winner: 'nobody', saboteur: 1 } },
      { id: 9 },
      { id: 4 },
      { role: 'king' },
      { players: null },
      { players: [...view.players, { id: 4, name: '', character: 8 }] },
      { players: [...view.players, { id: 4, name: 5, character: 4 }] },
      { players: [...view.players, { id: 0, name: '', character: 4 }] },
      { size: 'huge' },
      { difficulty: 'epic' },
      { done: 1 },
      { seen: [1] },
    ]
    for (const bad of junk) expect(parseView(bad)).toBeNull()
    for (const change of broken) {
      expect(parseView({ ...view, ...change }), JSON.stringify(change)).toBeNull()
    }
  })

  it('reads why a phone is not in the game', () => {
    expect(parseRefused({ reason: 'full', language: 'en' })).toEqual({
      reason: 'full',
      language: 'en',
    })
    for (const bad of [...junk, { reason: 'x', language: 'sv' }, { reason: 'full' }]) {
      expect(parseRefused(bad)).toBeNull()
    }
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

describe('phone events', () => {
  const sent = { id: 'abc', game: 1, round: 2 }

  it('are read, holding only what the rules know', () => {
    expect(parseEvent('looked', { ...sent, player: 9 })).toEqual({ ...sent, type: 'looked' })
    expect(parseEvent('task', { ...sent, type: 'vote' })).toEqual({ ...sent, type: 'task' })
    expect(parseEvent('globe', { ...sent, role: 'saboteur' })).toEqual({ ...sent, type: 'globe' })
    for (const target of ['skip', 1, config.maxPlayers]) {
      expect(parseEvent('vote', { ...sent, target })).toEqual({ ...sent, type: 'vote', target })
    }
  })

  it('are refused when broken', () => {
    const broken = [
      { ...sent, id: 7 },
      { ...sent, id: ['a'] },
      { ...sent, id: '' },
      { ...sent, id: 'x'.repeat(config.maxIdLength + 1) },
      { ...sent, game: -1 },
      { ...sent, game: '1' },
      { ...sent, round: 1.5 },
      { id: 'abc', game: 1 },
    ]
    for (const bad of [...junk, ...broken]) expect(parseEvent('task', bad)).toBeNull()
    for (const target of [undefined, null, 0, config.maxPlayers + 1, '2', 1.5]) {
      expect(parseEvent('vote', { ...sent, target })).toBeNull()
    }
    for (const type of ['tick', 'start', 'join', 'name', 'playAgain']) {
      expect(parseEvent(type, sent)).toBeNull()
      expect(parseEvent(type, { ...sent, target: 'skip' })).toBeNull()
    }
  })
})
