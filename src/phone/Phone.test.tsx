import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { theme } from '../themes/workshop/theme.ts'
import { PlayerScreen } from './Phone.tsx'

const view = { publicId: 1, taps: 2 }
const screen = (connected: boolean) =>
  renderToStaticMarkup(<PlayerScreen state={{ connected, view }} onTap={() => {}} />)

describe('PlayerScreen', () => {
  it('can be tapped when connected', () => {
    expect(screen(true)).not.toContain('disabled')
    expect(screen(true)).toContain(theme.pictures.present)
  })

  it('cannot be tapped while the connection is lost, and shows it', () => {
    expect(screen(false)).toContain('disabled')
    expect(screen(false)).toContain(theme.pictures.connecting)
  })
})
