import { describe, expect, it } from 'vitest'
import { routeFor } from './route.ts'

describe('routeFor', () => {
  it('shows the TV at the root', () => {
    expect(routeFor('/')).toBe('tv')
  })

  it('shows the phone view at /spela', () => {
    expect(routeFor('/spela')).toBe('phone')
    expect(routeFor('/spela/')).toBe('phone')
  })
})
