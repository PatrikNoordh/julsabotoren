// Whether the numbers in config.ts give both sides a chance. A simulation on the real rules,
// with guessed players. Only a real game can tell whether the guesses are right.
//
// What it assumes:
// - A present takes a fast player 1.7 s, a normal one 2.3 s and a slow one 4 s, give or take
//   30 %. Every game has at least one slow player: the 6-year-old.
// - Each player taps presents for 75 to 100 % of each round's work, and looks around the rest.
// - The saboteur fills the sleigh like everyone else, and is never voted out.
// - "Often": the saboteur taps the globe within 10 s of it being ready, about 3 times a round.
//   "Hardly": once in the whole game, or never.

import { describe, expect, it } from 'vitest'
import { config } from './config.ts'
import { apply, newGame, type GameEvent } from './game.ts'

const games = 300
const paceMs = { fast: 1700, normal: 2300, slow: 4000 }
const paces = Object.values(paceMs)

type Use = 'often' | 'hardly'

/** The same numbers every run, so that the test cannot pass on some runs only. */
function seeded(seed: number) {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647
}

function play(players: number, use: Use, random: () => number) {
  let state = newGame()
  let now = 0
  let ids = 0
  const send = (event: GameEvent) => {
    state = apply(state, event, { now, random })
  }
  const timeUp = () => {
    now = state.endsAt ?? now
    send({ type: 'tick' })
  }
  const act = (player: number, type: 'task' | 'globe') =>
    send({ type, player, id: String(++ids), game: state.game, round: state.round })

  for (let player = 1; player <= players; player++) send({ type: 'join', player })
  send({ type: 'start' })
  const pace = state.players.map((_, index) =>
    index === 0 ? paceMs.slow : paces[Math.floor(random() * paces.length)]!,
  )
  const present = (index: number) => pace[index]! * (0.7 + 0.6 * random())
  const onlyRound = random() < 0.5 ? 0 : 1 + Math.floor(random() * config.rounds)
  let fullEarly = false

  for (let round = 1; round <= config.rounds; round++) {
    timeUp() // the role is over
    const start = now
    const end = state.endsAt!
    const busy = state.players.map(() => start + config.phaseMs.work * (0.75 + 0.25 * random()))
    const next = state.players.map((_, index) => start + present(index))
    let globe = Infinity
    if (use === 'often') globe = start + random() * 10_000
    else if (onlyRound === round) globe = start + random() * config.phaseMs.work

    // Bounded, so that a broken rule fails the test instead of hanging it.
    for (let steps = 0; ; steps++) {
      if (steps > 10_000) throw new Error('work never ended')
      const due = Math.min(...state.drops)
      const task = Math.min(...next)
      now = Math.min(task, globe, due)
      if (now >= end) break
      if (now === due) send({ type: 'tick' })
      else if (now === globe) {
        act(state.saboteur!, 'globe')
        globe = use === 'often' ? now + config.sabotage.waitMs + random() * 10_000 : Infinity
      } else {
        const index = next.indexOf(task)
        act(state.players[index]!.id, 'task')
        const after = now + present(index)
        next[index] = after <= busy[index]! ? after : Infinity
      }
    }
    timeUp() // work is over
    if (round < config.rounds) fullEarly ||= state.sleigh >= state.target
    for (const _ of ['meeting', 'vote', 'reveal']) timeUp()
  }
  expect(state.phase).toBe('result')
  return { saboteurWon: state.sleigh < state.target, fullEarly }
}

/** The share of games the saboteur won, and of games with a full sleigh before round 3. */
function share(players: number, use: Use) {
  const random = seeded(players * 1000 + (use === 'often' ? 1 : 2))
  let saboteur = 0
  let early = 0
  for (let game = 0; game < games; game++) {
    const result = play(players, use, random)
    if (result.saboteurWon) saboteur++
    if (result.fullEarly) early++
  }
  return { saboteur: saboteur / games, early: early / games }
}

describe.each([3, 5, 8])('the balance with %i players', (players) => {
  it('lets an unnoticed saboteur who uses the globe often usually win', () => {
    const { saboteur, early } = share(players, 'often')
    expect(saboteur).toBeGreaterThan(0.75)
    expect(early).toBeLessThan(0.15)
  })

  it('lets the elves usually win when the saboteur hardly uses it', () => {
    const { saboteur, early } = share(players, 'hardly')
    expect(saboteur).toBeLessThan(0.35)
    expect(early).toBeLessThan(0.15)
  })
})
