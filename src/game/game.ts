// The rules. Pure: the TV passes in every event, the time and the randomness.

import { config } from './config.ts'

export type Phase = 'lobby' | 'role' | 'work' | 'meeting' | 'vote' | 'reveal' | 'result'
export type Difficulty = 'easy' | 'normal' | 'hard'
/** The size of text and buttons on a phone. */
export type Size = 'small' | 'medium' | 'large'
export type Language = 'sv' | 'en'

export interface Player {
  /** The public id, 1 to config.maxPlayers. */
  id: number
  /** Empty until the player writes one: the screens then show a ready-made name. */
  name: string
  /** 0 to config.characters - 1. No two players have the same. */
  character: number
  size: Size
  /** Cannot become the saboteur. Never leaves the TV once the game has started. */
  excluded: boolean
  difficulty: Difficulty
  score: number
  looked: boolean
  vote: number | 'skip' | null
  /** Ids of this player's events that counted this round. */
  seen: string[]
  /** When this player's allowance of tasks is full again, on the TV's clock. */
  taskAt: number
  /** When this player may tap the snow globe again, on the TV's clock. */
  globeAt: number
}

export interface LogEntry {
  type: 'task' | 'correctVote' | 'sabotage'
  player: number
  round: number
}

/** The TV's state. It holds every secret: only the views in view.ts may leave it. */
export interface GameState {
  phase: Phase
  /** Chosen on the TV, for every screen. */
  language: Language
  /** Counts the games started on this TV. Rounds start over in each, this does not. */
  game: number
  round: number
  /** When the phase ends, on the TV's clock. Null when it has no timer. */
  endsAt: number | null
  players: Player[]
  saboteur: number | null
  sleigh: number
  target: number
  /** When each sabotage that has not dropped yet does so, on the TV's clock. */
  drops: number[]
  pointedOut: number | null
  log: LogEntry[]
}

/**
 * Sent by a phone. The TV fills in `player` from the channel the event came on, never from
 * what the phone wrote. `id` stays the same when the phone sends the event again.
 */
export type PhoneEvent = { player: number; id: string; game: number; round: number } & (
  | { type: 'looked' }
  | { type: 'task' }
  | { type: 'globe' }
  | { type: 'vote'; target: number | 'skip' }
)

export type GameEvent =
  | PhoneEvent
  | LobbyEvent
  | { type: 'join'; player: number }
  | { type: 'remove'; player: number }
  | { type: 'exclude'; player: number; excluded: boolean }
  | { type: 'language'; language: Language }
  | { type: 'start' }
  | { type: 'playAgain' }
  | { type: 'tick' }

/** What a player chooses about themselves. Setting it twice changes nothing. */
export type LobbyEvent = { player: number } & (
  | { type: 'name'; name: string }
  | { type: 'character'; character: number }
  | { type: 'size'; size: Size }
)

export interface Context {
  now: number
  /** From 0 up to, but not including, 1. */
  random: () => number
}

export function newGame(): GameState {
  return {
    phase: 'lobby',
    language: 'sv',
    game: 0,
    round: 0,
    endsAt: null,
    players: [],
    saboteur: null,
    sleigh: 0,
    target: 0,
    drops: [],
    pointedOut: null,
    log: [],
  }
}

export function canStart(state: GameState): boolean {
  return (
    state.phase === 'lobby' &&
    state.players.length >= config.minPlayers &&
    candidates(state).length >= config.minSaboteurCandidates
  )
}

function candidates(state: GameState): Player[] {
  return state.players.filter((player) => !player.excluded)
}

/** A name from a phone is untrusted: one line, no invisible characters, not too long. */
export function cleanName(name: string): string {
  // Whitespace first, so that a line break becomes a space, and again after what was between.
  const spaced = name.replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cf}]/gu, '')
  const visible = spaced.replace(/ +/g, ' ').trim()
  return [...visible].slice(0, config.maxNameLength).join('').trim()
}

function freeCharacter(players: Player[]): number {
  let character = 0
  while (players.some((player) => player.character === character)) character++
  return character
}

function newPlayer(id: number, character: number): Player {
  return {
    id,
    name: '',
    character,
    size: 'medium',
    excluded: false,
    difficulty: 'normal',
    score: 0,
    looked: false,
    vote: null,
    seen: [],
    taskAt: 0,
    globeAt: 0,
  }
}

function withPlayer(state: GameState, id: number, change: Partial<Player>): GameState {
  const players = state.players.map((player) =>
    player.id === id ? { ...player, ...change } : player,
  )
  return { ...state, players }
}

function enter(state: GameState, phase: keyof typeof config.phaseMs, now: number): GameState {
  return { ...state, phase, endsAt: now + config.phaseMs[phase] }
}

function startRound(state: GameState, round: number, now: number): GameState {
  const players = state.players.map((player) => ({
    ...player,
    looked: false,
    vote: null,
    seen: [],
    globeAt: 0,
  }))
  return enter({ ...state, round, players, pointedOut: null }, 'role', now)
}

/** Nobody is pointed out on a tie, or when skips are as many as the most votes for a player. */
function mostVoted(players: Player[]): number | null {
  const count = (target: number | 'skip') => players.filter((p) => p.vote === target).length
  const most = Math.max(...players.map((player) => count(player.id)))
  const top = players.filter((player) => count(player.id) === most)
  return top.length === 1 && most > count('skip') ? top[0].id : null
}

function closeVote(state: GameState, now: number): GameState {
  const correct = state.players.filter(
    (player) => player.vote === state.saboteur && player.id !== state.saboteur,
  )
  const players = state.players.map((player) =>
    correct.includes(player)
      ? { ...player, score: player.score + config.score.correctVote }
      : player,
  )
  const log: LogEntry[] = [
    ...state.log,
    ...correct.map(({ id }) => ({ type: 'correctVote' as const, player: id, round: state.round })),
  ]
  return enter({ ...state, players, log, pointedOut: mostVoted(state.players) }, 'reveal', now)
}

/** Lets the sleigh drop for every sabotage that is due by then. */
function drop(state: GameState, by: number): GameState {
  const drops = state.drops.filter((at) => at > by)
  const due = state.drops.length - drops.length
  if (due === 0) return state
  const takes = due * Math.round(config.sabotage.takesPerPlayer * state.players.length)
  return { ...state, drops, sleigh: Math.max(0, state.sleigh - takes) }
}

function nextPhase(state: GameState, now: number): GameState {
  switch (state.phase) {
    case 'role':
      return enter(state, 'work', now)
    case 'work':
      // What still waits drops now, before the meeting shows its numbers.
      return enter(drop(state, Infinity), 'meeting', now)
    case 'meeting':
      return enter(state, 'vote', now)
    case 'vote':
      return closeVote(state, now)
    case 'reveal': {
      const caught = state.pointedOut !== null && state.pointedOut === state.saboteur
      return caught || state.round >= config.rounds
        ? { ...state, phase: 'result', endsAt: null }
        : startRound(state, state.round + 1, now)
    }
    case 'lobby':
    case 'result':
      return state
  }
}

function start(state: GameState, { now, random }: Context): GameState {
  if (!canStart(state)) return state
  const able = candidates(state)
  const saboteur = able[Math.floor(random() * able.length)].id
  const fresh: GameState = {
    ...state,
    game: state.game + 1,
    saboteur,
    sleigh: 0,
    target: config.tasksPerPlayer * state.players.length,
    log: [],
    players: state.players.map((player) => ({ ...player, score: 0 })),
  }
  return startRound(fresh, 1, now)
}

function act(state: GameState, event: PhoneEvent, { now, random }: Context): GameState {
  const player = state.players.find(({ id }) => id === event.player)
  if (!player || event.game !== state.game || event.round !== state.round) return state
  if (player.seen.includes(event.id)) return state
  if (state.endsAt === null || now >= state.endsAt) return state
  const seen = [...player.seen, event.id]

  switch (event.type) {
    case 'looked': {
      if (state.phase !== 'role' || player.looked) return state
      const next = withPlayer(state, player.id, { looked: true, seen })
      return next.players.every((p) => p.looked) ? nextPhase(next, now) : next
    }
    case 'task': {
      // Too soon after the others: not counted now, so the phone's next try can.
      const tooFast = player.taskAt - now > (config.taskBurst - 1) * config.taskEveryMs
      if (state.phase !== 'work' || tooFast) return state
      const taskAt = Math.max(player.taskAt, now) + config.taskEveryMs
      const score = player.score + config.score.task
      return {
        ...withPlayer(state, player.id, { score, seen, taskAt }),
        sleigh: Math.min(state.target, state.sleigh + 1),
        log: [...state.log, { type: 'task', player: player.id, round: state.round }],
      }
    }
    case 'globe': {
      if (state.phase !== 'work' || now < player.globeAt) return state
      // Every player's tap is taken and starts the same wait. Only the saboteur's drops.
      const globeAt = now + config.sabotage.waitMs
      const next = withPlayer(state, player.id, { globeAt, seen })
      if (player.id !== state.saboteur) return next
      const { min, max } = config.sabotage.delayMs
      return {
        ...next,
        drops: [...state.drops, now + min + Math.floor(random() * (max - min + 1))],
        log: [...state.log, { type: 'sabotage', player: player.id, round: state.round }],
      }
    }
    case 'vote': {
      if (state.phase !== 'vote' || player.vote !== null) return state
      const known = event.target === 'skip' || state.players.some((p) => p.id === event.target)
      if (!known) return state
      const next = withPlayer(state, player.id, { vote: event.target, seen })
      return next.players.every((p) => p.vote !== null) ? nextPhase(next, now) : next
    }
  }
}

/** A player's own choices. Name and character are fixed once the game has started. */
function choose(state: GameState, event: LobbyEvent): GameState {
  const player = state.players.find(({ id }) => id === event.player)
  if (!player) return state
  if (event.type === 'size') {
    return player.size === event.size ? state : withPlayer(state, player.id, { size: event.size })
  }
  if (state.phase !== 'lobby') return state
  if (event.type === 'name') {
    const name = cleanName(event.name)
    return player.name === name ? state : withPlayer(state, player.id, { name })
  }
  const { character } = event
  const possible =
    Number.isInteger(character) && character >= 0 && character < config.characters
  const taken = state.players.some((p) => p.character === character)
  return possible && !taken ? withPlayer(state, player.id, { character }) : state
}

/** Returns the same object when the event changes nothing. */
export function apply(state: GameState, event: GameEvent, context: Context): GameState {
  const inLobby = state.phase === 'lobby'
  switch (event.type) {
    case 'join': {
      const { player: id } = event
      const free = !state.players.some((player) => player.id === id)
      const possible = Number.isInteger(id) && id >= 1 && id <= config.maxPlayers
      if (!inLobby || !free || !possible) return state
      const players = [...state.players, newPlayer(id, freeCharacter(state.players))].sort((a, b) => a.id - b.id)
      return { ...state, players }
    }
    case 'remove': {
      const players = state.players.filter((player) => player.id !== event.player)
      return inLobby && players.length < state.players.length ? { ...state, players } : state
    }
    case 'exclude': {
      const player = state.players.find(({ id }) => id === event.player)
      if (!inLobby || !player || player.excluded === event.excluded) return state
      return withPlayer(state, player.id, { excluded: event.excluded })
    }
    case 'name':
    case 'character':
    case 'size':
      return choose(state, event)
    case 'language':
      return state.language === event.language ? state : { ...state, language: event.language }
    case 'start':
      return start(state, context)
    case 'playAgain': {
      if (state.phase !== 'result') return state
      const players = state.players.map((player) => ({
        ...newPlayer(player.id, player.character),
        name: player.name,
        size: player.size,
        excluded: player.excluded,
        difficulty: player.difficulty,
      }))
      return { ...newGame(), language: state.language, game: state.game, players }
    }
    case 'tick': {
      const due = drop(state, context.now)
      return due.endsAt !== null && context.now >= due.endsAt ? nextPhase(due, context.now) : due
    }
    default:
      return act(state, event, context)
  }
}
