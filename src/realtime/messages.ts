// Everything that arrives over the network is unknown until one of these says otherwise.

import { config } from '../game/config.ts'
import type { Language, LobbyEvent, Phase, PhoneEvent, Size } from '../game/game.ts'
import type { PlayerView, Result, Reveal, Role, Seat } from '../game/view.ts'
import { isSecret } from './room.ts'

export interface Join {
  secret: string
}
/** A player's own choice. The TV fills in who sent it, from the channel it came on. */
export type Choice = LobbyEvent extends infer E ? (E extends unknown ? Omit<E, 'player'> : never) : never
/** What a player does in a game, without who and when: the phone and the TV add those. */
export type Action =
  | { type: 'looked' }
  | { type: 'task' }
  | { type: 'globe' }
  | { type: 'vote'; target: number | 'skip' }
/** A phone event as it arrives. The TV fills in the player. */
export type SentEvent = PhoneEvent extends infer E
  ? E extends unknown
    ? Omit<E, 'player'>
    : never
  : never
/** Why a phone is not in the game. */
export interface Refused {
  reason: 'full' | 'started' | 'removed' | 'moved'
  language: Language
}

/** Far longer than a name may be. The rules shorten it. */
const maxNameSent = 200

const sizes: Record<Size, true> = { small: true, medium: true, large: true }
const languages: Record<Language, true> = { sv: true, en: true }
const reasons: Record<Refused['reason'], true> = { full: true, started: true, removed: true, moved: true }
const roles: Record<Role, true> = { elf: true, saboteur: true }
const winners: Record<Result['winner'], true> = { elves: true, saboteur: true }
const difficulties: Record<PlayerView['difficulty'], true> = { easy: true, normal: true, hard: true }
const phases: Record<Phase, true> = {
  lobby: true,
  role: true,
  work: true,
  meeting: true,
  vote: true,
  reveal: true,
  result: true,
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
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

function isCharacter(value: unknown): value is number {
  return isCount(value) && value < config.characters
}

function isSeat(value: unknown): value is Seat {
  return (
    isObject(value) &&
    isId(value.id) &&
    typeof value.name === 'string' &&
    [...value.name].length <= config.maxNameLength &&
    isCharacter(value.character)
  )
}

function isReveal(value: unknown): value is Reveal {
  return (
    isObject(value) &&
    (value.pointedOut === null || isId(value.pointedOut)) &&
    typeof value.wasSaboteur === 'boolean'
  )
}

function isResult(value: unknown): value is Result {
  return isObject(value) && isKey(winners, value.winner) && isId(value.saboteur)
}

export function parseJoin(payload: unknown): Join | null {
  if (!isObject(payload)) return null
  return isSecret(payload.secret) ? { secret: payload.secret } : null
}

/** The id a phone sends with a message, so that the TV can say that it has it. */
export function parseId(payload: unknown): string | null {
  if (!isObject(payload)) return null
  const { id } = payload
  return typeof id === 'string' && id.length > 0 && id.length <= config.maxIdLength ? id : null
}

/** A phone event, holding only what the rules know. Null for everything else. */
export function parseEvent(type: string, payload: unknown): SentEvent | null {
  const id = parseId(payload)
  if (id === null || !isObject(payload)) return null
  const { game, round, target } = payload
  if (!isCount(game) || !isCount(round)) return null
  const sent = { id, game, round }
  if (type === 'looked' || type === 'task' || type === 'globe') return { ...sent, type }
  if (type !== 'vote' || !(target === 'skip' || isId(target))) return null
  return { ...sent, type, target }
}

export function parseChoice(event: string, payload: unknown): Choice | null {
  if (!isObject(payload)) return null
  const { name, character, size } = payload
  if (event === 'name') {
    return typeof name === 'string' && name.length <= maxNameSent ? { type: 'name', name } : null
  }
  if (event === 'character') {
    return isCharacter(character) ? { type: 'character', character } : null
  }
  if (event === 'size') return isKey(sizes, size) ? { type: 'size', size } : null
  return null
}

export function parseRefused(payload: unknown): Refused | null {
  if (!isObject(payload)) return null
  const { reason, language } = payload
  return isKey(reasons, reason) && isKey(languages, language) ? { reason, language } : null
}

function isView(value: unknown): value is PlayerView {
  if (!isObject(value)) return false
  const { phase, language, game, round, timeLeftMs, reveal, result } = value
  const { id, role, players, size, difficulty, done, seen, globeWaitMs } = value
  return (
    isKey(phases, phase) &&
    isKey(languages, language) &&
    isCount(game) &&
    isCount(round) &&
    (timeLeftMs === null || (typeof timeLeftMs === 'number' && timeLeftMs >= 0)) &&
    (reveal === null || isReveal(reveal)) &&
    (result === null || isResult(result)) &&
    (role === null || isKey(roles, role)) &&
    Array.isArray(players) &&
    players.every(isSeat) &&
    players.some((player) => player.id === id) &&
    isKey(sizes, size) &&
    isKey(difficulties, difficulty) &&
    typeof done === 'boolean' &&
    typeof globeWaitMs === 'number' &&
    globeWaitMs >= 0 &&
    Array.isArray(seen) &&
    seen.every((entry) => typeof entry === 'string')
  )
}

/** All that one player may know. */
export function parseView(payload: unknown): PlayerView | null {
  return isView(payload) ? payload : null
}
