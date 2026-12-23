import { describe, expect, it } from 'vitest'
import { config } from './config.ts'
import { picking, table, type Table } from './testing.ts'
import { playerView, tvView, type PlayerView, type TvView } from './view.ts'

const players = 5

/**
 * One whole game in which every round's vote lands on player 1, a nice elf. Returns what the
 * TV and every phone were sent after each step, until the result.
 */
function record(saboteur: number, excluded: number[] = []) {
  const game = table(players)
  for (const player of excluded) game.send({ type: 'exclude', player, excluded: true })
  const able = [1, 2, 3, 4, 5].filter((player) => !excluded.includes(player))
  game.send({ type: 'start' }, picking(able.indexOf(saboteur) + 1, able.length))
  expect(game.state.saboteur).toBe(saboteur)

  const tv: TvView[] = []
  const phones = new Map<number, (PlayerView | null)[]>(game.state.players.map((p) => [p.id, []]))
  function step(change: () => void) {
    change()
    if (game.state.phase === 'result') return
    tv.push(tvView(game.state, game.now))
    for (const [id, views] of phones) views.push(playerView(game.state, id, game.now))
  }

  step(() => {})
  for (let round = 0; game.state.phase !== 'result'; round++) {
    if (round === config.rounds) throw new Error('the game never ended')
    for (let id = 1; id <= players; id++) step(() => game.act(id, { type: 'looked' }))
    for (let id = 1; id <= players; id++) step(() => game.act(id, { type: 'task' }))
    step(() => game.timeUp())
    step(() => game.timeUp())
    // Some votes hit the saboteur, too few to point them out: score and log now differ.
    const votes = [3, 1, 1, 1, 2]
    votes.forEach((target, index) =>
      step(() => game.act(index + 1, { type: 'vote', target })),
    )
    step(() => game.timeUp())
  }
  return { tv, phones, game }
}

function playing(saboteur = 2): Table {
  const game = table(players)
  game.send({ type: 'start' }, picking(saboteur, players))
  return game
}

describe('nothing tells who the saboteur is before the reveal', () => {
  const others = [2, 3, 4, 5]
  const records = new Map(others.map((saboteur) => [saboteur, record(saboteur)]))
  const first = record(2)

  it.each(others)('the TV is sent the same whether or not player %i is it', (saboteur) => {
    expect(records.get(saboteur)?.tv).toEqual(first.tv)
  })

  it('an elf is sent the same whoever of the others is the saboteur', () => {
    for (let elf = 1; elf <= players; elf++) {
      const views = others
        .filter((saboteur) => saboteur !== elf)
        .map((saboteur) => records.get(saboteur)?.phones.get(elf))
      for (const view of views) expect(view).toEqual(views[0])
    }
  })

  it('differs for the saboteur only in the role', () => {
    const asSaboteur = records.get(2)?.phones.get(2) ?? []
    const asElf = records.get(3)?.phones.get(2) ?? []
    expect(asSaboteur.map((view) => view?.role)).toContain('saboteur')
    expect(asElf.map((view) => view?.role)).not.toContain('saboteur')
    const withoutRole = (views: (PlayerView | null)[]) =>
      views.map((view) => ({ ...view, role: undefined }))
    expect(withoutRole(asSaboteur)).toEqual(withoutRole(asElf))
  })

  it('or who was excluded', () => {
    const marked = record(2, [1, 4])
    expect(marked.tv).toEqual(first.tv)
    expect(marked.phones).toEqual(first.phones)
    expect(JSON.stringify([marked.tv, [...marked.phones.values()]])).not.toContain('excluded')
  })

  it('the TV is sent no role, score or log at any point before the result', () => {
    const sent = JSON.stringify(first.tv)
    for (const word of ['role":', 'saboteur', 'score', '"log', 'excluded', 'seen']) {
      expect(sent).not.toContain(word)
    }
  })

  it('and the result tells', () => {
    const { game } = first
    const result = { winner: 'saboteur', saboteur: 2 }
    expect(tvView(game.state, game.now).result).toEqual(result)
    expect(playerView(game.state, 3, game.now)?.result).toEqual(result)
  })
})

describe('a player is sent', () => {
  it('nothing when unknown', () => {
    expect(playerView(playing().state, 6, 1000)).toBeNull()
  })

  it('the own role, the others only theirs', () => {
    const game = playing(2)
    expect(playerView(game.state, 2, game.now)?.role).toBe('saboteur')
    expect(playerView(game.state, 3, game.now)?.role).toBe('elf')
    expect(playerView(table().state, 1, 1000)?.role).toBeNull()
  })

  it('the time left, not a clock time', () => {
    const game = playing()
    expect(playerView(game.state, 1, game.now + 5000)?.timeLeftMs).toBe(config.phaseMs.role - 5000)
    expect(tvView(game.state, game.now + 999_999).timeLeftMs).toBe(0)
    expect(tvView(table().state, 1000).timeLeftMs).toBeNull()
  })

  it('the ids of its own events that counted, so the phone can stop sending them', () => {
    const game = playing()
    game.to('work')
    game.send({ type: 'task', player: 1, id: 'mine', game: 1, round: 1 })
    expect(playerView(game.state, 1, game.now)?.seen).toContain('mine')
    expect(playerView(game.state, 2, game.now)?.seen).not.toContain('mine')
  })

  it('no ids from an earlier round', () => {
    const game = playing()
    game.act(1, { type: 'looked' })
    expect(playerView(game.state, 1, game.now)?.seen).toHaveLength(1)
    game.to('work')
    game.to('role')
    expect(playerView(game.state, 1, game.now)?.seen).toEqual([])
  })

  it('the number of the game, which goes up with each start', () => {
    const game = playing()
    expect(playerView(game.state, 1, game.now)?.game).toBe(1)
    game.to('result')
    game.send({ type: 'playAgain' })
    game.send({ type: 'start' })
    expect(playerView(game.state, 1, game.now)?.game).toBe(2)
    expect(tvView(game.state, game.now).game).toBe(2)
  })

  it('its difficulty and whether it has looked or voted', () => {
    const game = playing()
    expect(playerView(game.state, 1, game.now)).toMatchObject({ difficulty: 'normal', done: false })
    game.act(1, { type: 'looked' })
    expect(playerView(game.state, 1, game.now)?.done).toBe(true)
    game.to('vote')
    expect(playerView(game.state, 1, game.now)?.done).toBe(false)
    game.act(1, { type: 'vote', target: 'skip' })
    expect(playerView(game.state, 1, game.now)?.done).toBe(true)
    expect(tvView(game.state, game.now).players.map((p) => p.done)).toEqual([
      true,
      false,
      false,
      false,
      false,
    ])
  })
})

describe('the TV shows', () => {
  it('the sleigh, and what happened this round but not who did it', () => {
    const game = playing()
    game.to('work')
    game.act(1, { type: 'task' })
    game.to('role')
    game.to('work')
    game.act(2, { type: 'task' })
    game.act(3, { type: 'task' })
    game.to('meeting')
    expect(tvView(game.state, game.now)).toMatchObject({
      sleigh: 3,
      target: players * config.tasksPerPlayer,
      roundTasks: 2,
    })
  })

  it('at the reveal who was pointed out, and whether that was the saboteur', () => {
    for (const [target, wasSaboteur] of [[2, true], [3, false]] as const) {
      const game = playing(2)
      game.to('vote')
      expect(tvView(game.state, game.now).reveal).toBeNull()
      for (let id = 1; id <= players; id++) game.act(id, { type: 'vote', target })
      expect(tvView(game.state, game.now).reveal).toEqual({ pointedOut: target, wasSaboteur })
      expect(playerView(game.state, 4, game.now)?.reveal).toEqual({
        pointedOut: target,
        wasSaboteur,
      })
    }
  })

  it('who won', () => {
    const caught = playing(2)
    caught.to('vote')
    for (let id = 1; id <= players; id++) caught.act(id, { type: 'vote', target: 2 })
    caught.to('result')
    expect(tvView(caught.state, caught.now).result?.winner).toBe('elves')

    const full = playing(2)
    full.to('work')
    for (let task = 0; task < full.state.target; task++) full.act(1, { type: 'task' })
    full.to('result')
    expect(tvView(full.state, full.now).result?.winner).toBe('elves')

    const short = playing(2)
    short.to('work')
    for (let task = 1; task < short.state.target; task++) short.act(1, { type: 'task' })
    short.to('result')
    expect(tvView(short.state, short.now).result?.winner).toBe('saboteur')
  })
})

describe('the excluded marking', () => {
  it('is shown to the host in the lobby, and nowhere once the game has started', () => {
    const game = table(players)
    game.send({ type: 'exclude', player: 4, excluded: true })
    expect(tvView(game.state, game.now).players.map((p) => p.excluded)).toEqual([
      false, false, false, true, false,
    ])
    game.send({ type: 'start' }, 0)
    for (const phase of ['role', 'work', 'meeting', 'vote', 'reveal', 'result'] as const) {
      game.to(phase)
      expect(tvView(game.state, game.now).players.map((p) => p.excluded)).toEqual(
        Array(players).fill(undefined),
      )
    }
  })

  it('is never in what a phone is sent, not even in the lobby', () => {
    const game = table(players)
    game.send({ type: 'exclude', player: 4, excluded: true })
    for (let id = 1; id <= players; id++) {
      expect(JSON.stringify(playerView(game.state, id, game.now))).not.toContain('excluded')
    }
  })
})
