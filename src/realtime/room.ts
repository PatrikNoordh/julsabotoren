// Room codes, secrets and the channel names made from them.

/** No I or O: they look like 1 and 0 on a TV. */
const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ'

function randomBytes(length: number): number[] {
  return [...crypto.getRandomValues(new Uint8Array(length))]
}

export function isRoomCode(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Z]{4}$/.test(value)
}

export function newRoomCode(): string {
  return randomBytes(4)
    .map((byte) => letters[byte % letters.length])
    .join('')
}

/** 128 random bits. getRandomValues also works over plain http, randomUUID does not. */
export function newSecret(): string {
  return randomBytes(16)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

export function isSecret(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{32}$/.test(value)
}

/** Only the TV listens here. */
export function inboxTopic(room: string): string {
  return `jul:${room}:inbox`
}

/** Named by the secret, so only that player and the TV know it. */
export function playerTopic(room: string, secret: string): string {
  return `jul:${room}:player:${secret}`
}
