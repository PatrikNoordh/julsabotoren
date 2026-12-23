// What the TV keeps over a reload: the room, which secret is which player, and the game.
// It holds every secret, so it stays in the TV's own storage.

import type { GameState } from '../game/game.ts'
import { loadGame, saveGame } from '../game/save.ts'
import { isRoomCode, isSecret } from './room.ts'

export interface Hosted {
  room: string
  /** The public id of each player, by secret. */
  seats: [secret: string, id: number][]
  state: GameState
}

export function saveHost({ room, seats, state }: Hosted, now: number): string {
  return JSON.stringify({ room, seats, game: saveGame(state, now) })
}

/** Null when the text is not a saved room in which every player has exactly one secret. */
export function loadHost(text: string | null, now: number): Hosted | null {
  let saved: unknown
  try {
    saved = JSON.parse(text ?? '')
  } catch {
    return null
  }
  if (typeof saved !== 'object' || saved === null) return null
  if (!('room' in saved && 'seats' in saved && 'game' in saved)) return null
  const { room, seats, game } = saved
  if (!isRoomCode(room) || !Array.isArray(seats) || typeof game !== 'string') return null
  const state = loadGame(game, now)
  if (!state) return null

  const ids = new Set(state.players.map((player) => player.id))
  const checked: Hosted['seats'] = []
  const secrets = new Set<string>()
  for (const seat of seats) {
    if (!Array.isArray(seat)) return null
    const [secret, id] = seat as unknown[]
    if (!isSecret(secret) || secrets.has(secret)) return null
    if (typeof id !== 'number' || !ids.delete(id)) return null
    secrets.add(secret)
    checked.push([secret, id])
  }
  return ids.size === 0 ? { room, seats: checked, state } : null
}
