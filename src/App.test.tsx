import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { App } from './App.tsx'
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
    expect(Object.keys(theme.texts.en)).toEqual(Object.keys(theme.texts.sv))
  })
})
