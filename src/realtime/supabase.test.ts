import { describe, expect, it } from 'vitest'
import { supabaseConnector } from './supabase.ts'

describe('supabaseConnector', () => {
  it('is not connected without keys, or with an address that is not one', () => {
    expect(supabaseConnector(undefined, undefined)).toBeNull()
    expect(supabaseConnector('https://example.supabase.co', '')).toBeNull()
    expect(supabaseConnector('', 'key')).toBeNull()
    expect(supabaseConnector('not an address', 'key')).toBeNull()
    expect(supabaseConnector('https://', 'key')).toBeNull()
    expect(supabaseConnector('ftp://example.com', 'key')).toBeNull()
  })

  it('can connect with both', () => {
    expect(supabaseConnector('https://example.supabase.co', 'key')).toBeTypeOf('function')
  })
})
