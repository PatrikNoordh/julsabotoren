import { beforeEach, describe, expect, it, vi } from 'vitest'
import { supabaseConnector } from './supabase.ts'

// A stand-in for the client, so that the adapter can be tested without a network.
const fake = vi.hoisted(() => ({
  status: (_status: string) => {},
  sync: () => {},
  present: {} as Record<string, unknown>,
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    channel: () => ({
      on(type: string, _filter: unknown, callback: () => void) {
        if (type === 'presence') fake.sync = callback
      },
      subscribe(callback: (status: string) => void) {
        fake.status = callback
      },
      presenceState: () => fake.present,
    }),
  }),
}))

beforeEach(() => {
  fake.present = {}
})

function open() {
  const connect = supabaseConnector('https://example.supabase.co', 'key')
  if (!connect) throw new Error('expected a connector')
  const onStatus = vi.fn()
  const onPresence = vi.fn()
  connect().open('topic', { onMessage: () => {}, onStatus, onPresence })
  return { onStatus, onPresence }
}

describe('supabaseConnector', () => {
  it('is not connected without keys, or with an address that is not one', () => {
    expect(supabaseConnector(undefined, undefined)).toBeNull()
    expect(supabaseConnector('https://example.supabase.co', '')).toBeNull()
    expect(supabaseConnector('', 'key')).toBeNull()
    expect(supabaseConnector('not an address', 'key')).toBeNull()
    expect(supabaseConnector('https://', 'key')).toBeNull()
    expect(supabaseConnector('ftp://example.com', 'key')).toBeNull()
  })

  it('is ready only while subscribed', () => {
    const { onStatus } = open()
    for (const status of ['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED']) fake.status(status)
    expect(onStatus.mock.calls).toEqual([[true], [false], [false], [false]])
  })

  it('says a phone is there only when someone is tracked', () => {
    const { onPresence } = open()
    fake.sync()
    fake.present = { a: [] }
    fake.sync()
    expect(onPresence.mock.calls).toEqual([[false], [true]])
  })
})
