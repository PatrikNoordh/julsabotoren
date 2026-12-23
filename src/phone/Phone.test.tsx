import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { picking, table } from '../game/testing.ts'
import { playerView } from '../game/view.ts'
import { notJoined, type PlayerState } from '../realtime/player.ts'
import { theme } from '../themes/workshop/theme.ts'
import { PlayerScreen } from './Phone.tsx'

const screen = (state: PlayerState) =>
  renderToStaticMarkup(<PlayerScreen state={state} onChoose={() => {}} onRejoin={() => {}} />)

function joined(prepare?: (game: ReturnType<typeof table>) => void, id = 1): PlayerState {
  const game = table(3)
  prepare?.(game)
  return { connected: true, refused: null, view: playerView(game.state, id, game.now) }
}

const button = (html: string, testId: string) =>
  html.match(new RegExp(`<button[^>]*data-testid="${testId}"[^>]*>`))?.[0] ?? ''

describe('PlayerScreen in the lobby', () => {
  it('shows the ready-made name, the own character, the others taken and the size', () => {
    const html = screen(joined())
    expect(html).toContain(`placeholder="${theme.texts.sv.readyNames[0]}"`)
    expect(button(html, 'character-0')).toContain('aria-pressed="true"')
    expect(button(html, 'character-0')).not.toContain('disabled')
    expect(button(html, 'character-1')).toContain('disabled')
    expect(button(html, 'character-1')).toContain(theme.texts.sv.taken)
    expect(button(html, 'character-5')).not.toContain('disabled')
    expect(button(html, 'size-medium')).toContain('aria-pressed="true"')
    expect(html).toContain('data-size="medium"')
  })

  it('follows the size and the language of the TV', () => {
    const html = screen(
      joined((game) => {
        game.send({ type: 'size', player: 1, size: 'large' })
        game.send({ type: 'language', language: 'en' })
      }),
    )
    expect(html).toContain('data-size="large"')
    expect(html).toContain(theme.texts.en.chooseCharacter)
    expect(html).toContain(`placeholder="${theme.texts.en.readyNames[0]}"`)
  })

  it('cannot be used while the connection is lost, and shows it', () => {
    const html = screen({ ...joined(), connected: false })
    expect(html).toContain(theme.pictures.connecting)
    expect(button(html, 'character-5')).toContain('disabled')
    expect(button(html, 'size-small')).toContain('disabled')
    // A name can still be typed: it is sent when the connection is back.
    expect(html.match(/<input[^>]*>/)?.[0]).not.toContain('disabled')
  })
})

describe('PlayerScreen without a place', () => {
  it.each(['full', 'started', 'removed'] as const)('shows with a picture: %s', (reason) => {
    for (const language of ['sv', 'en'] as const) {
      const html = screen({ ...notJoined, refused: { reason, language } })
      expect(html).toContain(theme.pictures[reason])
      expect(html).toContain(theme.texts[language][reason])
      expect(html.includes('<button')).toBe(reason === 'removed')
    }
  })
})

describe('PlayerScreen once the game has started', () => {
  it('is the same for the saboteur as for an elf', () => {
    const as = (saboteur: number) =>
      screen(joined((game) => game.send({ type: 'start' }, picking(saboteur, 3))))
    expect(as(1)).toBe(as(2))
    expect(as(1)).toContain(theme.texts.sv.gameStarted)
  })
})
