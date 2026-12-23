// What leaves the TV's state. Every field is picked by name, so nothing new in the state
// reaches a screen by accident. Score and log stay on the TV: a point for a correct vote
// would tell who the saboteur is.

import type { Difficulty, GameState, Language, LogEntry, Phase, Player, Size } from './game.ts'

export type Role = 'elf' | 'saboteur'

export interface Reveal {
  pointedOut: number | null
  wasSaboteur: boolean
}
export interface Result {
  winner: 'elves' | 'saboteur'
  saboteur: number
}

/** Who a player is, as everyone sees them. */
export interface Seat {
  id: number
  /** Empty for a ready-made name. */
  name: string
  character: number
}

/** What the TV and every phone may all know. */
interface Shared {
  phase: Phase
  language: Language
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
  /**
   * `done`: has looked at the role, or has voted. `excluded`: cannot be the saboteur, for the
   * host. There in the lobby only, and in no view that is sent to a phone.
   */
  players: (Seat & { done: boolean; excluded?: boolean })[]
  sleigh: number
  target: number
  /** Tasks finished this round, by everyone together. */
  roundTasks: number
  /** Sabotages this round that have dropped. All of them once work is over. */
  sabotages: number
}

export interface PlayerView extends Shared {
  id: number
  /** Null before the game has started. */
  role: Role | null
  /** Everyone in the game, this player too: who can be voted for, and which characters are taken. */
  players: Seat[]
  size: Size
  difficulty: Difficulty
  done: boolean
  /** The ids of this player's events that counted this round. */
  seen: string[]
  /** Left of this player's wait for the snow globe. The same for every role. */
  globeWaitMs: number
}

function result({ phase, saboteur, pointedOut, sleigh, target }: GameState): Result | null {
  if (phase !== 'result' || saboteur === null) return null
  const elvesWon = pointedOut === saboteur || sleigh >= target
  return { winner: elvesWon ? 'elves' : 'saboteur', saboteur }
}

function shared(state: GameState, now: number): Shared {
  const { phase, language, game, round, endsAt, pointedOut, saboteur } = state
  return {
    phase,
    language,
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

function seat({ id, name, character }: Player): Seat {
  return { id, name, character }
}

function done(state: GameState, player: GameState['players'][number]): boolean {
  if (state.phase === 'role') return player.looked
  return state.phase === 'vote' && player.vote !== null
}

function thisRound({ log, round }: GameState, type: LogEntry['type']): number {
  return log.filter((entry) => entry.type === type && entry.round === round).length
}

export function tvView(state: GameState, now: number): TvView {
  return {
    ...shared(state, now),
    players: state.players.map((player) => ({
      ...seat(player),
      done: done(state, player),
      ...(state.phase === 'lobby' ? { excluded: player.excluded } : {}),
    })),
    sleigh: state.sleigh,
    target: state.target,
    roundTasks: thisRound(state, 'task'),
    // A sabotage that still waits is not told: it would point at who just tapped.
    sabotages: thisRound(state, 'sabotage') - state.drops.length,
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
    players: state.players.map(seat),
    size: player.size,
    difficulty: player.difficulty,
    done: done(state, player),
    seen: [...player.seen],
    globeWaitMs: state.phase === 'work' ? Math.max(0, player.globeAt - now) : 0,
  }
}
