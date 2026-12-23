// The TV saves its state so that a reload does not end the game. A loaded phase gets back the
// time that was left when it was saved, and so do the waits and drops. So the TV saves on every change, and about once a
// second while a timer runs: what passed since the last save is given back.

import { config } from './config.ts'
import { cleanName } from './game.ts'
import type { Difficulty, GameState, Language, LogEntry, Phase, Player, Size } from './game.ts'

/** Raise when the state changes shape, so that an old save is not loaded. */
const version = 4

const phases: Record<Phase, { timed: boolean }> = {
  lobby: { timed: false },
  role: { timed: true },
  work: { timed: true },
  meeting: { timed: true },
  vote: { timed: true },
  reveal: { timed: true },
  result: { timed: false },
}
const difficulties: Record<Difficulty, true> = { easy: true, normal: true, hard: true }
const sizes: Record<Size, true> = { small: true, medium: true, large: true }
const languages: Record<Language, true> = { sv: true, en: true }
const logTypes: Record<LogEntry['type'], true> = {
  task: true,
  correctVote: true,
  sabotage: true,
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isKey<T extends object>(keys: T, value: unknown): value is keyof T {
  return typeof value === 'string' && Object.hasOwn(keys, value)
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function isId(value: unknown): value is number {
  return isCount(value) && value >= 1 && value <= config.maxPlayers
}

function isPlayer(value: unknown): value is Player {
  return (
    isObject(value) &&
    isId(value.id) &&
    typeof value.name === 'string' &&
    cleanName(value.name) === value.name &&
    isCount(value.character) &&
    value.character < config.characters &&
    isKey(sizes, value.size) &&
    typeof value.excluded === 'boolean' &&
    isKey(difficulties, value.difficulty) &&
    isCount(value.score) &&
    typeof value.looked === 'boolean' &&
    (value.vote === null || value.vote === 'skip' || isId(value.vote)) &&
    Array.isArray(value.seen) &&
    value.seen.every((id) => typeof id === 'string') &&
    Number.isFinite(value.taskAt) &&
    Number.isFinite(value.globeAt)
  )
}

function isLogEntry(value: unknown): value is LogEntry {
  return isObject(value) && isKey(logTypes, value.type) && isId(value.player) && isCount(value.round)
}

function isGameState(value: unknown): value is GameState {
  if (!isObject(value)) return false
  const { phase, players, saboteur, pointedOut, endsAt, drops, log } = value
  if (!isKey(phases, phase) || !Array.isArray(players) || !players.every(isPlayer)) return false
  const ids = new Set(players.map((player) => player.id))
  const isPlayerId = (id: unknown) => isId(id) && ids.has(id)
  return (
    ids.size === players.length &&
    new Set(players.map((player) => player.character)).size === players.length &&
    isKey(languages, value.language) &&
    (phase === 'lobby' ? saboteur === null : isPlayerId(saboteur)) &&
    (pointedOut === null || isPlayerId(pointedOut)) &&
    (phases[phase].timed ? Number.isFinite(endsAt) : endsAt === null) &&
    isCount(value.game) &&
    isCount(value.round) &&
    isCount(value.sleigh) &&
    isCount(value.target) &&
    Array.isArray(drops) &&
    drops.every((at) => Number.isFinite(at)) &&
    // Work ends with every drop made, so none can wait in another phase.
    (phase === 'work' || drops.length === 0) &&
    Array.isArray(log) &&
    log.every(isLogEntry)
  )
}

export function saveGame(state: GameState, now: number): string {
  return JSON.stringify({ version, savedAt: now, state })
}

/** Null when the text is not a saved game. */
export function loadGame(text: string, now: number): GameState | null {
  let saved: unknown
  try {
    saved = JSON.parse(text)
  } catch {
    return null
  }
  if (!isObject(saved) || saved.version !== version) return null
  const { savedAt, state } = saved
  if (typeof savedAt !== 'number' || !Number.isFinite(savedAt) || !isGameState(state)) return null
  if (state.endsAt === null) return state
  // The waits and the drops move with the time, so that they have as much left as the phase.
  const away = now - savedAt
  return {
    ...state,
    endsAt: now + Math.max(0, state.endsAt - savedAt),
    players: state.players.map((player) => ({ ...player, globeAt: player.globeAt + away })),
    drops: state.drops.map((at) => at + away),
  }
}
