import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { App } from './App.tsx'
import { config } from './game/config.ts'
import { cleanName } from './game/game.ts'
import { theme } from './themes/workshop/theme.ts'

const at = (pathname: string, search = '') => ({ pathname, search, origin: 'http://localhost' })
const never = () => {
  throw new Error('rendering must not connect')
}

describe('App', () => {
  it('says with a picture and text that the game is not connected, on both views', () => {
    for (const location of [at('/'), at('/spela', '?rum=ABCD')]) {
      const html = renderToStaticMarkup(<App connect={null} location={location} />)
      expect(html).toContain(theme.pictures.notConnected)
      expect(html).toContain(theme.texts.sv.notConnected)
    }
  })

  it('asks a phone without a room code to scan the TV', () => {
    for (const search of ['', '?rum=12', '?rum=ABCDE']) {
      const html = renderToStaticMarkup(<App connect={never} location={at('/spela', search)} />)
      expect(html).toContain(theme.texts.sv.scanTheTv)
    }
  })

  it('has every text in both languages', () => {
    const { sv, en } = theme.texts
    expect(Object.keys(en)).toEqual(Object.keys(sv))
    for (const { readyNames, characterNames } of [sv, en]) {
      expect(new Set(readyNames).size).toBe(config.maxPlayers)
      expect(new Set(characterNames).size).toBe(config.characters)
      for (const name of readyNames) expect(cleanName(name)).toBe(name)
    }
  })

  it('takes the numbers in its texts from the config', () => {
    for (const { needPlayers, needCandidates } of [theme.texts.sv, theme.texts.en]) {
      for (const hint of [needPlayers, needCandidates]) {
        expect(hint).toContain('{n}')
        expect(hint).not.toMatch(/\d/)
      }
    }
  })

  it('has a look of its own for every character: its own color and symbol', () => {
    expect(theme.characters).toHaveLength(config.characters)
    expect(new Set(theme.characters.map((c) => c.color)).size).toBe(config.characters)
    expect(new Set(theme.characters.map((c) => c.symbol)).size).toBe(config.characters)
  })
})
