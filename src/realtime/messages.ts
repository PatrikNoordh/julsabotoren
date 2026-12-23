// Everything that arrives over the network is unknown until one of these says otherwise.

import { config } from '../game/config.ts'
import { isSecret } from './room.ts'

export interface Join {
  secret: string
}
export interface Tap {
  id: string
}
/** All that one player may know. */
export interface View {
  publicId: number
  taps: number
}

function isObject(value: unknown): value is object {
  return typeof value === 'object' && value !== null
}

function isWhole(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value)
}

export function parseJoin(payload: unknown): Join | null {
  if (!isObject(payload) || !('secret' in payload)) return null
  return isSecret(payload.secret) ? { secret: payload.secret } : null
}

export function parseTap(payload: unknown): Tap | null {
  if (!isObject(payload) || !('id' in payload)) return null
  return isSecret(payload.id) ? { id: payload.id } : null
}

export function parseView(payload: unknown): View | null {
  if (!isObject(payload) || !('publicId' in payload) || !('taps' in payload)) return null
  const { publicId, taps } = payload
  if (!isWhole(publicId) || publicId < 1 || publicId > config.maxPlayers) return null
  if (!isWhole(taps) || taps < 0) return null
  return { publicId, taps }
}
