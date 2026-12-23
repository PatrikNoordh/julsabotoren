// What leaves the TV's state. Every field is picked by name, so nothing new in the state
// reaches a screen by accident. Score and log stay on the TV: a point for a correct vote
// would tell who the saboteur is.

import type { Difficulty, GameState, Phase } from './game.ts'

export type Role = 'elf' | 'saboteur'

export interface Reveal {
  pointedOut: number | null
  wasSaboteur: boolean
}
export interface Result {
  winner: 'elves' | 'saboteur'
  saboteur: number
}

/** What the TV and every phone may all know. */
interface Shared {
  phase: Phase
  /** A phone sends both back with each event, so that a late one cannot count later. */
  game: number
  round: number
  /** Left, not a clock time, because phone clocks differ. */
  timeLeftMs: number | null
  /** Set during the reveal only. */
  reveal: Reveal | null
  /** Set when the game is over. */
  result: Result | null
}

export interface TvView extends Shared {
  /** `done`: has looked at the role, or has voted. */
  players: { id: number; done: boolean }[]
  sleigh: number
  target: number
  /** Tasks finished this round, by everyone together. */
  roundTasks: number
}

export interface PlayerView extends Shared {
  id: number
  /** Null before the game has started. */
  role: Role | null
  /** Who can be voted for. */
  players: number[]
  difficulty: Difficulty
  done: boolean
  /** The ids of this player's events that counted this round. */
  seen: string[]
}

function result({ phase, saboteur, pointedOut, sleigh, target }: GameState): Result | null {
  if (phase !== 'result' || saboteur === null) return null
  const elvesWon = pointedOut === saboteur || sleigh >= target
  return { winner: elvesWon ? 'elves' : 'saboteur', saboteur }
}

function shared(state: GameState, now: number): Shared {
  const { phase, game, round, endsAt, pointedOut, saboteur } = state
  return {
    phase,
    game,
    round,
    timeLeftMs: endsAt === null ? null : Math.max(0, endsAt - now),
    reveal:
      phase === 'reveal'
        ? { pointedOut, wasSaboteur: pointedOut !== null && pointedOut === saboteur }
        : null,
    result: result(state),
  }
}

function done(state: GameState, player: GameState['players'][number]): boolean {
  if (state.phase === 'role') return player.looked
  return state.phase === 'vote' && player.vote !== null
}

export function tvView(state: GameState, now: number): TvView {
  return {
    ...shared(state, now),
    players: state.players.map((player) => ({ id: player.id, done: done(state, player) })),
    sleigh: state.sleigh,
    target: state.target,
    roundTasks: state.log.filter((entry) => entry.type === 'task' && entry.round === state.round)
      .length,
  }
}

/** Null when there is no such player. */
export function playerView(state: GameState, id: number, now: number): PlayerView | null {
  const player = state.players.find((p) => p.id === id)
  if (!player) return null
  const role = id === state.saboteur ? 'saboteur' : 'elf'
  return {
    ...shared(state, now),
    id,
    role: state.saboteur === null ? null : role,
    players: state.players.map((p) => p.id),
    difficulty: player.difficulty,
    done: done(state, player),
    seen: [...player.seen],
  }
}
