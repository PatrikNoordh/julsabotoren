import { isSecret, newSecret } from '../realtime/room.ts'

const key = 'julsabotoren.secret'

/** The same phone gets the same secret, and so the same player, after a reload. */
export function loadSecret(storage: () => Pick<Storage, 'getItem' | 'setItem'>): string {
  try {
    const saved = storage().getItem(key)
    if (isSecret(saved)) return saved
    const made = newSecret()
    storage().setItem(key, made)
    return made
  } catch {
    // Storage is blocked: the phone can still play, but not come back as the same player.
    return newSecret()
  }
}
