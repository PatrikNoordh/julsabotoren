import { describe, expect, it } from 'vitest'
import { config } from './config.ts'
import { canStart, cleanName, type GameState, type Phase } from './game.ts'
import { picking, table, type Table } from './testing.ts'

function started(saboteur = 2, players = 4): Table {
  const game = table(players)
  game.send({ type: 'start' }, picking(saboteur, players))
  return game
}

function voteAll(game: Table, target: number | 'skip') {
  for (const player of game.state.players) game.act(player.id, { type: 'vote', target })
}

function fillSleigh(game: Table) {
  game.tasks(1, game.state.target)
}

describe('phases', () => {
  it('goes through three rounds and ends in the result', () => {
    const game = started()
    const seen: string[] = []
    const round = ['role', 'work', 'meeting', 'vote', 'reveal']
    for (let steps = 0; steps < round.length * config.rounds; steps++) {
      seen.push(`${game.state.round} ${game.state.phase}`)
      game.timeUp()
    }
    expect(game.state.phase).toBe('result')
    expect(seen).toEqual([1, 2, 3].flatMap((n) => round.map((phase) => `${n} ${phase}`)))
    expect(game.state.endsAt).toBeNull()
  })

  it('takes each phase length from the config, counted from the time passed in', () => {
    const game = started()
    for (const phase of ['role', 'work', 'meeting', 'vote', 'reveal'] as const) {
      expect(game.state.phase).toBe(phase)
      expect(game.state.endsAt).toBe(game.now + config.phaseMs[phase])
      game.timeUp()
    }
  })

  it('does not move on before the time is up', () => {
    const game = started()
    const before = game.state
    game.now = (before.endsAt ?? 0) - 1
    expect(game.send({ type: 'tick' })).toBe(before)
  })

  it('leaves role when everyone has looked', () => {
    const game = started()
    for (const player of [1, 2, 3]) game.act(player, { type: 'looked' })
    expect(game.state.phase).toBe('role')
    game.act(4, { type: 'looked' })
    expect(game.state.phase).toBe('work')
  })

  it('counts a look once per player and round', () => {
    const game = started()
    game.act(1, { type: 'looked' })
    const before = game.state
    expect(game.act(1, { type: 'looked' })).toBe(before)
  })

  it('starts over in the lobby with the same players', () => {
    const game = table()
    game.send({ type: 'exclude', player: 3, excluded: true })
    game.send({ type: 'start' })
    game.to('work')
    game.act(1, { type: 'task' })
    game.to('result')
    game.send({ type: 'playAgain' })
    expect(game.state).toMatchObject({ phase: 'lobby', round: 0, saboteur: null, sleigh: 0 })
    expect(game.state.players.map((player) => player.id)).toEqual([1, 2, 3, 4])
    expect(game.state.players[2]).toMatchObject({ excluded: true, score: 0 })
    expect(game.state.log).toEqual([])
  })
})

describe('the saboteur', () => {
  it('can be any player, and stays the same for the whole game', () => {
    for (const saboteur of [1, 2, 3, 4]) {
      const game = started(saboteur)
      for (const phase of ['work', 'role', 'work', 'result'] as const) {
        expect(game.to(phase).saboteur).toBe(saboteur)
      }
    }
  })

  it('is never an excluded player', () => {
    for (const random of [0, 0.25, 0.5, 0.75, 0.999999]) {
      const game = table(5)
      for (const player of [1, 3, 5]) game.send({ type: 'exclude', player, excluded: true })
      game.send({ type: 'start' }, random)
      expect([2, 4]).toContain(game.state.saboteur)
    }
  })

  it('needs at least 3 players', () => {
    const game = table(2)
    const before = game.state
    expect(canStart(before)).toBe(false)
    expect(game.send({ type: 'start' })).toBe(before)
    game.send({ type: 'join', player: 3 })
    expect(canStart(game.state)).toBe(true)
  })

  it('needs two players who can be the saboteur', () => {
    const game = table(3)
    game.send({ type: 'exclude', player: 1, excluded: true })
    expect(canStart(game.state)).toBe(true)
    game.send({ type: 'exclude', player: 2, excluded: true })
    const before = game.state
    expect(canStart(before)).toBe(false)
    expect(game.send({ type: 'start' })).toBe(before)
    game.send({ type: 'exclude', player: 2, excluded: false })
    expect(canStart(game.state)).toBe(true)
  })
})

describe('the vote', () => {
  function voted(votes: (number | 'skip' | null)[]): GameState {
    const game = started(2)
    game.to('vote')
    votes.forEach((target, index) => {
      if (target !== null) game.act(index + 1, { type: 'vote', target })
    })
    if (game.state.phase === 'vote') game.timeUp()
    return game.state
  }

  it('points out the player with the most votes', () => {
    expect(voted([3, 3, 4, 'skip'])).toMatchObject({ phase: 'reveal', pointedOut: 3 })
    expect(voted([3, null, null, null])).toMatchObject({ pointedOut: 3 })
  })

  it('points out nobody on a tie, on most skips or without votes', () => {
    expect(voted([3, 3, 4, 4]).pointedOut).toBeNull()
    expect(voted([3, 3, 'skip', 'skip']).pointedOut).toBeNull()
    expect(voted([3, 'skip', 'skip', 'skip']).pointedOut).toBeNull()
    expect(voted([null, null, null, null]).pointedOut).toBeNull()
  })

  it('ends as soon as everyone has voted', () => {
    const game = started()
    game.to('vote')
    voteAll(game, 'skip')
    expect(game.state.phase).toBe('reveal')
  })

  it('counts once per player and round', () => {
    const game = started()
    game.to('vote')
    game.act(1, { type: 'vote', target: 3 })
    const before = game.state
    expect(game.act(1, { type: 'vote', target: 4 })).toBe(before)
    game.to('role')
    game.to('vote')
    game.act(1, { type: 'vote', target: 4 })
    expect(game.state.players[0]?.vote).toBe(4)
  })

  it('ends the game for the elves as soon as the saboteur is voted out', () => {
    const game = started(2)
    game.to('vote')
    voteAll(game, 2)
    expect(game.state).toMatchObject({ phase: 'reveal', round: 1, pointedOut: 2 })
    game.timeUp()
    expect(game.state).toMatchObject({ phase: 'result', round: 1 })
  })

  it('goes on after a wrong vote', () => {
    const game = started(2)
    game.to('vote')
    voteAll(game, 3)
    game.timeUp()
    expect(game.state).toMatchObject({ phase: 'role', round: 2, pointedOut: null })
  })
})

describe('the sleigh', () => {
  it('has a target that follows the number of players', () => {
    expect(started(1, 3).state.target).toBe(3 * config.tasksPerPlayer)
    expect(started(1, 8).state.target).toBe(8 * config.tasksPerPlayer)
  })

  it('is filled by everyone, the saboteur too, and kept between rounds', () => {
    const game = started(2)
    game.to('work')
    game.act(1, { type: 'task' })
    game.act(2, { type: 'task' })
    expect(game.state.sleigh).toBe(2)
    game.to('role')
    game.to('work')
    game.act(1, { type: 'task' })
    expect(game.state.sleigh).toBe(3)
  })

  it('never holds more than the target', () => {
    const game = started()
    game.to('work')
    fillSleigh(game)
    game.act(1, { type: 'task' })
    expect(game.state.sleigh).toBe(game.state.target)
  })
})

describe('score and log', () => {
  it('gives every player the difficulty normal', () => {
    expect(table().state.players.map((player) => player.difficulty)).toEqual(
      Array(4).fill('normal'),
    )
  })

  it('logs and scores completed tasks and correct votes', () => {
    const game = started(2)
    game.to('work')
    game.act(1, { type: 'task' })
    game.to('vote')
    game.act(1, { type: 'vote', target: 2 })
    game.act(3, { type: 'vote', target: 4 })
    game.timeUp()
    expect(game.state.log).toEqual([
      { type: 'task', player: 1, round: 1 },
      { type: 'correctVote', player: 1, round: 1 },
    ])
    const score = config.score.task + config.score.correctVote
    expect(game.state.players.map((player) => player.score)).toEqual([score, 0, 0, 0])
  })
})

describe('a saboteur voting for themselves', () => {
  it('gets no point for a correct vote', () => {
    const game = started(2)
    game.to('vote')
    game.act(2, { type: 'vote', target: 2 })
    game.timeUp()
    expect(game.state.log).toEqual([])
    expect(game.state.players[1]?.score).toBe(0)
  })
})

describe('events that do not fit change nothing', () => {
  const phases: Phase[] = ['role', 'work', 'meeting', 'vote', 'reveal', 'result']
  const wanted = { looked: 'role', task: 'work', vote: 'vote' } as const

  it.each(phases)('in the wrong phase: %s', (phase) => {
    const game = started()
    game.to(phase)
    const before = game.state
    for (const type of ['looked', 'task', 'vote'] as const) {
      if (wanted[type] === phase) continue
      expect(game.act(1, type === 'vote' ? { type, target: 2 } : { type })).toBe(before)
    }
  })

  it('in the lobby', () => {
    const game = table()
    const before = game.state
    expect(game.act(1, { type: 'looked' })).toBe(before)
    expect(game.act(1, { type: 'task' })).toBe(before)
    expect(game.act(1, { type: 'vote', target: 2 })).toBe(before)
    expect(game.send({ type: 'playAgain' })).toBe(before)
    expect(game.send({ type: 'tick' })).toBe(before)
  })

  it('changes the players only in the lobby', () => {
    const game = started()
    const before = game.state
    expect(game.send({ type: 'join', player: 5 })).toBe(before)
    expect(game.send({ type: 'remove', player: 1 })).toBe(before)
    expect(game.send({ type: 'exclude', player: 1, excluded: true })).toBe(before)
    expect(game.send({ type: 'start' })).toBe(before)
    expect(game.send({ type: 'playAgain' })).toBe(before)
  })

  it('from unknown players, and votes for unknown players', () => {
    const game = started()
    game.to('work')
    const working = game.state
    expect(game.act(5, { type: 'task' })).toBe(working)
    game.to('vote')
    const before = game.state
    expect(game.act(5, { type: 'vote', target: 1 })).toBe(before)
    expect(game.act(1, { type: 'vote', target: 5 })).toBe(before)
  })

  it('sent twice', () => {
    const game = started()
    game.to('work')
    const event = { type: 'task', player: 1, id: 'same', game: 1, round: 1 } as const
    game.send(event)
    const before = game.state
    expect(before.sleigh).toBe(1)
    expect(game.send(event)).toBe(before)
  })

  it('meant for another round', () => {
    const game = started()
    game.to('vote')
    game.to('role')
    game.to('vote')
    const before = game.state
    expect(game.send({ type: 'vote', target: 3, player: 1, id: 'late', game: 1, round: 1 })).toBe(before)
  })

  it('meant for an earlier game, in the same round and phase', () => {
    const game = started()
    game.to('vote')
    const vote = { type: 'vote', target: 3, player: 1, id: 'old', game: 1, round: 1 } as const
    game.send(vote)
    expect(game.state.players[0]?.vote).toBe(3)
    game.to('result')
    game.send({ type: 'playAgain' })
    game.send({ type: 'start' })
    game.to('vote')
    const before = game.state
    expect(game.send(vote)).toBe(before)
  })

  it('after the time is up, before the TV has moved on', () => {
    const game = started()
    game.to('work')
    const before = game.state
    game.now = before.endsAt ?? 0
    expect(game.act(1, { type: 'task' })).toBe(before)
  })

  it('a join with a taken or impossible id, and a removal of nobody', () => {
    const game = table(3)
    const before = game.state
    for (const player of [1, 0, config.maxPlayers + 1, 4.5]) {
      expect(game.send({ type: 'join', player })).toBe(before)
    }
    expect(game.send({ type: 'remove', player: 7 })).toBe(before)
    expect(game.send({ type: 'exclude', player: 7, excluded: true })).toBe(before)
    expect(game.send({ type: 'exclude', player: 1, excluded: false })).toBe(before)
  })

  it('lets the host remove a player in the lobby and another take the place', () => {
    const game = table(3)
    game.send({ type: 'remove', player: 2 })
    expect(game.state.players.map((player) => player.id)).toEqual([1, 3])
    game.send({ type: 'join', player: 2 })
    expect(game.state.players.map((player) => player.id)).toEqual([1, 2, 3])
  })
})

describe('the lobby', () => {
  const player = (game: ReturnType<typeof table>, id: number) =>
    game.state.players.find((p) => p.id === id)

  it('gives each player that joins a ready-made name and a free character', () => {
    const game = table(3)
    expect(game.state.players.map((p) => p.name)).toEqual(['', '', ''])
    expect(game.state.players.map((p) => p.character)).toEqual([0, 1, 2])
    game.send({ type: 'character', player: 1, character: 3 })
    game.send({ type: 'join', player: 4 })
    expect(player(game, 4)?.character).toBe(0)
  })

  it('never gives two players the same character: the first to the TV gets it', () => {
    const game = table(3)
    game.send({ type: 'character', player: 1, character: 5 })
    const after = game.state
    expect(game.send({ type: 'character', player: 2, character: 5 })).toBe(after)
    expect(player(game, 1)?.character).toBe(5)
    expect(player(game, 2)?.character).toBe(1)
  })

  it('takes only characters that exist', () => {
    const game = table(3)
    const before = game.state
    for (const character of [-1, 8, 1.5, Number.NaN]) {
      expect(game.send({ type: 'character', player: 1, character })).toBe(before)
    }
  })

  it('cleans and shortens a name, and takes an empty one as the ready-made one', () => {
    const game = table(3)
    game.send({ type: 'name', player: 1, name: '  Lilla \n\t tomten\u202E\u0007  ' })
    expect(player(game, 1)?.name).toBe('Lilla tomten')
    game.send({ type: 'name', player: 1, name: 'x'.repeat(500) })
    expect(player(game, 1)?.name).toBe('x'.repeat(config.maxNameLength))
    game.send({ type: 'name', player: 1, name: '🎅'.repeat(20) })
    expect(player(game, 1)?.name).toBe('🎅'.repeat(config.maxNameLength))
    game.send({ type: 'name', player: 1, name: ' \u200B ' })
    expect(player(game, 1)?.name).toBe('')
  })

  it('cleans a name in one go, so that a saved game with it still loads', () => {
    for (const name of ['a \u200B b', ' \u0007 a \uFEFF\u2028 b \u0007 ', 'abcdefghijk \u200B l']) {
      expect(cleanName(cleanName(name))).toBe(cleanName(name))
    }
    expect(cleanName('a \u200B b')).toBe('a b')
    expect(cleanName('a\nb')).toBe('a b')
  })

  it('changes a size at any time, but a name and a character only in the lobby', () => {
    const game = table(3)
    game.send({ type: 'size', player: 1, size: 'large' })
    expect(player(game, 1)?.size).toBe('large')
    game.send({ type: 'start' })
    const started = game.state
    expect(game.send({ type: 'name', player: 1, name: 'Ny' })).toBe(started)
    expect(game.send({ type: 'character', player: 1, character: 7 })).toBe(started)
    game.send({ type: 'size', player: 1, size: 'small' })
    expect(player(game, 1)?.size).toBe('small')
  })

  it('changes nothing for unknown players or for what is already so', () => {
    const game = table(3)
    const before = game.state
    expect(game.send({ type: 'name', player: 9, name: 'A' })).toBe(before)
    expect(game.send({ type: 'size', player: 9, size: 'large' })).toBe(before)
    expect(game.send({ type: 'size', player: 1, size: 'medium' })).toBe(before)
    expect(game.send({ type: 'name', player: 1, name: '   ' })).toBe(before)
    expect(game.send({ type: 'character', player: 1, character: 0 })).toBe(before)
    expect(game.send({ type: 'language', language: 'sv' })).toBe(before)
  })

  it('starts in Swedish, and keeps the language and the players to the next game', () => {
    const game = table(3)
    expect(game.state.language).toBe('sv')
    game.send({ type: 'language', language: 'en' })
    game.send({ type: 'name', player: 2, name: 'Nisse' })
    game.send({ type: 'character', player: 2, character: 6 })
    game.send({ type: 'size', player: 2, size: 'large' })
    game.send({ type: 'start' })
    game.to('result')
    game.send({ type: 'playAgain' })
    expect(game.state.language).toBe('en')
    expect(player(game, 2)).toMatchObject({ name: 'Nisse', character: 6, size: 'large' })
  })
})

describe('how fast one phone can finish tasks', () => {
  function working() {
    const game = table(3)
    game.send({ type: 'start' })
    game.to('work')
    return game
  }

  it('counts a short burst, as after a lost connection, and then one per pause', () => {
    const game = working()
    for (let n = 0; n < config.taskBurst + 20; n++) game.act(1, { type: 'task' })
    expect(game.state.sleigh).toBe(config.taskBurst)
    game.now += config.taskEveryMs - 1
    game.act(1, { type: 'task' })
    expect(game.state.sleigh).toBe(config.taskBurst)
    game.now += 1
    game.act(1, { type: 'task' })
    expect(game.state.sleigh).toBe(config.taskBurst + 1)
  })

  it('counts each player on their own, and can count the same event later', () => {
    const game = working()
    for (let n = 0; n < config.taskBurst; n++) game.act(1, { type: 'task' })
    game.act(2, { type: 'task' })
    expect(game.state.sleigh).toBe(config.taskBurst + 1)
    const { game: number, round } = game.state
    const event = { type: 'task' as const, player: 1, id: 'held-back', game: number, round }
    const limited = game.state
    expect(game.send(event)).toBe(limited)
    game.now += config.taskEveryMs
    expect(game.send(event).sleigh).toBe(config.taskBurst + 2)
  })
})
