import { describe, expect, it } from 'vitest'
import { config } from './config.ts'
import { loadGame, saveGame } from './save.ts'
import { picking, table, type Table } from './testing.ts'
import { playerView, tvView } from './view.ts'

const players = 4
const saboteur = 2
const elf = 3
const { waitMs, delayMs } = config.sabotage
const takes = () => Math.round(config.sabotage.takesPerPlayer * players)

/** A game at work with this much in the sleigh. */
function working(sleigh = 50): Table {
  const game = table(players)
  game.send({ type: 'start' }, picking(saboteur, players))
  game.to('work')
  game.state = { ...game.state, sleigh }
  return game
}

function after(game: Table, ms: number) {
  game.now += ms
  return game.send({ type: 'tick' })
}

describe('the snow globe', () => {
  it('lowers the sleigh after the delay when the saboteur taps it', () => {
    const game = working()
    game.act(saboteur, { type: 'globe' })
    expect(game.state.sleigh).toBe(50)
    after(game, delayMs.min - 1)
    expect(game.state.sleigh).toBe(50)
    after(game, 1)
    expect(game.state.sleigh).toBe(50 - takes())
    after(game, 10_000)
    expect(game.state.sleigh).toBe(50 - takes())
  })

  it('takes the delay from the random number passed in, never longer than the longest', () => {
    const game = working()
    const tapped = game.now
    game.act(saboteur, { type: 'globe' }, 0.999999)
    expect(game.state.drops).toEqual([tapped + delayMs.max])
  })

  it('does nothing for an elf but start the same wait', () => {
    const mine = working()
    const theirs = working()
    mine.act(elf, { type: 'globe' })
    theirs.act(saboteur, { type: 'globe' })
    expect(playerView(mine.state, elf, mine.now)?.globeWaitMs).toBe(waitMs)
    expect(playerView(theirs.state, saboteur, theirs.now)?.globeWaitMs).toBe(waitMs)
    expect(mine.state.drops).toEqual([])
    expect(mine.state.log).toEqual([])
    after(mine, delayMs.max)
    expect(mine.state.sleigh).toBe(50)
  })

  it.each([elf, saboteur])('waits for player %i, whatever the role', (player) => {
    const game = working()
    game.act(player, { type: 'globe' })
    game.now += waitMs - 1
    const before = game.state
    expect(game.act(player, { type: 'globe' })).toBe(before)
    game.now += 1
    expect(game.act(player, { type: 'globe' })).not.toBe(before)
  })

  it('never takes the sleigh below zero', () => {
    const game = working(3)
    game.act(saboteur, { type: 'globe' })
    after(game, delayMs.max)
    expect(game.state.sleigh).toBe(0)
  })

  it('works only while at work, and only once per event', () => {
    const game = working()
    game.send({ type: 'globe', player: saboteur, id: 'one', game: 1, round: 1 })
    game.now += waitMs
    const once = game.state
    expect(game.send({ type: 'globe', player: saboteur, id: 'one', game: 1, round: 1 })).toBe(once)
    game.to('meeting')
    const meeting = game.state
    expect(game.act(saboteur, { type: 'globe' })).toBe(meeting)
  })

  it('drops what still waits when work ends, before the meeting', () => {
    const game = working()
    game.now = (game.state.endsAt ?? 0) - 1
    game.act(saboteur, { type: 'globe' })
    game.timeUp()
    expect(game.state).toMatchObject({ phase: 'meeting', sleigh: 50 - takes(), drops: [] })
    expect(tvView(game.state, game.now).sabotages).toBe(1)
  })

  it('tells the TV of a sabotage only once it has dropped, and counts each round on its own', () => {
    const game = working()
    game.act(saboteur, { type: 'globe' })
    const elfs = working()
    elfs.act(elf, { type: 'globe' })
    expect(tvView(game.state, game.now)).toEqual(tvView(elfs.state, elfs.now))
    after(game, delayMs.max)
    expect(tvView(game.state, game.now).sabotages).toBe(1)
    game.now += waitMs
    game.act(saboteur, { type: 'globe' })
    game.to('meeting')
    expect(tvView(game.state, game.now).sabotages).toBe(2)
    game.to('work')
    expect(tvView(game.state, game.now).sabotages).toBe(0)
  })

  it('sends every other phone the same, whoever tapped', () => {
    for (const player of [elf, saboteur]) {
      const quiet = working()
      const game = working()
      game.act(player, { type: 'globe' })
      after(game, delayMs.max)
      quiet.now = game.now
      for (let other = 1; other <= players; other++) {
        if (other === player) continue
        expect(playerView(game.state, other, game.now)).toEqual(
          playerView(quiet.state, other, quiet.now),
        )
      }
    }
  })

  it('is ready again in the next round', () => {
    const game = working()
    game.now = (game.state.endsAt ?? 0) - 1
    game.act(elf, { type: 'globe' })
    game.to('role')
    game.to('work')
    expect(playerView(game.state, elf, game.now)?.globeWaitMs).toBe(0)
  })

  it('keeps the drop and the wait over a TV reload, once', () => {
    const game = working()
    game.act(saboteur, { type: 'globe' })
    game.now += 1000
    const saved = saveGame(game.state, game.now)
    const later = game.now + 600_000
    const loaded = loadGame(saved, later)
    expect(loaded).not.toBeNull()
    game.state = loaded!
    game.now = later
    expect(playerView(game.state, saboteur, later)?.globeWaitMs).toBe(waitMs - 1000)
    after(game, delayMs.min - 1000 - 1)
    expect(game.state.sleigh).toBe(50)
    after(game, 1)
    expect(game.state.sleigh).toBe(50 - takes())
    game.state = loadGame(saveGame(game.state, game.now), game.now)!
    after(game, delayMs.max)
    expect(game.state.sleigh).toBe(50 - takes())
    expect(tvView(game.state, game.now).sabotages).toBe(1)
  })

  it('refuses a saved game with a broken drop or wait', () => {
    const game = working()
    game.act(saboteur, { type: 'globe' })
    const saved = saveGame(game.state, game.now)
    for (const text of [
      saved.replace(/"drops":\[\d+\]/, '"drops":[null]'),
      saved.replace(/"drops":\[\d+\]/, '"drops":5'),
      saved.replace('"globeAt":0', '"globeAt":null'),
      saved.replace('"phase":"work"', '"phase":"vote"'),
    ]) {
      expect(text).not.toBe(saved)
      expect(loadGame(text, game.now), text).toBeNull()
    }
  })
})
