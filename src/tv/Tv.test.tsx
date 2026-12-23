import { isValidElement, useState, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { picking, table } from '../game/testing.ts'
import { config } from '../game/config.ts'
import { canStart } from '../game/game.ts'
import { tvView, type TvView } from '../game/view.ts'
import { theme } from '../themes/workshop/theme.ts'
import { Game } from './Game.tsx'
import { TvScreen } from './Tv.tsx'

const actions = {
  start: () => {},
  exclude: () => {},
  remove: () => {},
  setLanguage: () => {},
  newRoom: () => {},
  playAgain: () => {},
}

function screen(game: ReturnType<typeof table>, online = [1, 2]) {
  const state = {
    ready: true,
    room: 'ABCD',
    view: tvView(game.state, game.now),
    online,
    canStart: canStart(game.state),
  }
  return renderToStaticMarkup(<TvScreen state={state} origin="http://x" actions={actions} />)
}

const startButton = (html: string) => html.match(/<button[^>]*class="start"[^>]*>/)?.[0] ?? ''

/** The sleigh among what the TV renders. React keeps its state while its key is the same. */
function sleighIn(node: ReactNode): ReactElement | null {
  if (Array.isArray(node)) return node.map(sleighIn).find((found) => found !== null) ?? null
  if (!isValidElement<{ children?: ReactNode }>(node)) return null
  if (typeof node.type === 'function' && node.type.name === 'Sleigh') return node
  return sleighIn(node.props.children)
}

describe('TvScreen', () => {
  const text = theme.texts.sv

  it('shows the room code, a QR code for the phone view and the players', () => {
    const html = screen(table(3))
    expect(html).toContain('>ABCD</strong>')
    expect(html).toContain('<title>http://x/spela?rum=ABCD</title>')
    for (const name of text.readyNames.slice(0, 3)) expect(html).toContain(name)
    expect(html.match(/data-testid="player"/g)).toHaveLength(3)
  })

  it('shows who has lost the connection', () => {
    expect(screen(table(3), [1, 2, 3])).not.toContain(theme.pictures.offline)
    expect(screen(table(3), [1, 2])).toContain(theme.pictures.offline)
  })

  it('has start off until the rules allow it, and says what is missing', () => {
    expect(startButton(screen(table(2)))).toContain('disabled')
    expect(screen(table(2))).toContain(`Minst ${config.minPlayers} spelare`)
    const marked = table(3)
    marked.send({ type: 'exclude', player: 1, excluded: true })
    marked.send({ type: 'exclude', player: 2, excluded: true })
    expect(startButton(screen(marked))).toContain('disabled')
    expect(screen(marked)).toContain(`Minst ${config.minSaboteurCandidates} måste`)
    expect(startButton(screen(table(3)))).not.toContain('disabled')
  })

  it('says the number that the config asks for', () => {
    const was = config.minPlayers
    config.minPlayers = 5
    try {
      expect(screen(table(3))).toContain('Minst 5 spelare')
    } finally {
      config.minPlayers = was
    }
  })

  it('shows each phase of a game, the same whoever is the saboteur', () => {
    const as = (saboteur: number, phase: 'role' | 'work' | 'meeting' | 'vote' | 'reveal') => {
      const game = table(3)
      game.send({ type: 'start' }, picking(saboteur, 3))
      game.to(phase)
      return screen(game)
    }
    for (const phase of ['role', 'work', 'meeting', 'vote', 'reveal'] as const) {
      expect(as(1, phase)).toContain(theme.pictures.phases[phase])
      expect(as(1, phase)).toContain('data-testid="sleigh"')
      expect(as(1, phase)).toBe(as(2, phase))
    }
  })

  it('shows what happened in the round at the meeting, and who has voted', () => {
    const game = table(3)
    game.send({ type: 'start' })
    game.to('work')
    game.tasks(1, 4)
    game.to('meeting')
    expect(screen(game)).toContain(text.roundPresents.replace('{n}', '4'))
    game.to('vote')
    expect(screen(game)).not.toContain(theme.pictures.voteIn)
    game.act(2, { type: 'vote', target: 'skip' })
    expect(screen(game).split(theme.pictures.voteIn)).toHaveLength(2)
  })

  it('shows at the meeting how many sabotages there were, as pictures and a number', () => {
    const meeting = (taps: number) => {
      const game = table(3)
      game.send({ type: 'start' }, picking(2, 3))
      game.to('work')
      for (let tap = 0; tap < taps; tap++) {
        game.act(2, { type: 'globe' })
        game.now += config.sabotage.waitMs
        game.send({ type: 'tick' })
      }
      game.to('meeting')
      return screen(game)
    }
    for (const taps of [0, 1, 3]) {
      const html = meeting(taps)
      expect(html).toContain(text.roundSabotages.replace('{n}', String(taps)))
      expect(html).toContain(`<strong>${taps}</strong>`)
      expect(html.split(theme.pictures.sabotage)).toHaveLength(Math.max(1, taps) + 1)
    }
  })

  it('shows one row of presents at most at the meeting, and the whole number', () => {
    const game = table(3)
    game.send({ type: 'start' })
    game.to('work')
    game.tasks(1, 40)
    game.to('meeting')
    const row = screen(game).match(/<p class="made">.*?<\/p>/)?.[0] ?? ''
    expect(row.split(theme.pictures.present)).toHaveLength(25 + 1)
    expect(screen(game)).toContain(text.roundPresents.replace('{n}', '40'))
  })

  it('starts the sleigh over each round, so that a reload cannot mute a later drop', () => {
    const game = table(3)
    game.send({ type: 'start' })
    const actions = { onPlayAgain: () => {}, onNewRoom: () => {} }
    const key = () =>
      sleighIn(Game({ view: tvView(game.state, game.now), online: [], text, ...actions }))?.key
    game.to('work')
    const first = key()
    game.to('meeting')
    expect(key()).toBe(first)
    game.to('role')
    expect(key()).not.toBe(first)
  })

  it('shows a drop that happens in front of it, and none from before', () => {
    const game = table(3)
    game.send({ type: 'start' }, picking(2, 3))
    game.to('work')
    const before = tvView(game.state, game.now)
    game.act(2, { type: 'globe' })
    game.now += config.sabotage.delayMs.max
    game.send({ type: 'tick' })
    const after = tvView(game.state, game.now)
    const actions = { onPlayAgain: () => {}, onNewRoom: () => {} }
    const sleigh = sleighIn(Game({ view: before, online: [], text, ...actions }))!
    const Sleigh = sleigh.type as (props: { view: TvView; text: typeof text }) => ReactNode
    /** The same sleigh, first given one view and then the next. */
    function Watching({ views }: { views: TvView[] }) {
      const [step, setStep] = useState(0)
      const shown = Sleigh({ view: views[step]!, text })
      if (step < views.length - 1) setStep(step + 1)
      return shown
    }
    const watched = (...views: TvView[]) => renderToStaticMarkup(<Watching views={views} />)
    expect(watched(before, after)).toContain('data-testid="crash"')
    expect(watched(after)).not.toContain('data-testid="crash"')
  })

  it('shows nothing of a tap on the snow globe until the sleigh drops', () => {
    const tapped = (player: number | null) => {
      const game = table(3)
      game.send({ type: 'start' }, picking(2, 3))
      game.to('work')
      if (player) game.act(player, { type: 'globe' })
      return screen(game)
    }
    expect(tapped(2)).toBe(tapped(null))
    expect(tapped(1)).toBe(tapped(null))
  })

  it('reveals who was pointed out, and at the end offers to play again', () => {
    const game = table(3)
    game.send({ type: 'start' }, picking(2, 3))
    game.to('vote')
    game.act(1, { type: 'vote', target: 2 })
    game.act(3, { type: 'vote', target: 2 })
    game.to('reveal')
    const name = text.readyNames[1] ?? ''
    expect(screen(game)).toContain(text.wasSaboteur.replace('{name}', name))
    expect(screen(game)).not.toContain('data-testid="play-again"')
    game.to('result')
    expect(screen(game)).toContain(text.elvesWin)
    expect(screen(game)).toContain('data-testid="play-again"')
    expect(screen(game)).toContain(text.newRoom)
  })

  it('shows who is away during a game, and nobody in particular at the reveal', () => {
    const game = table(3)
    game.send({ type: 'start' })
    expect(screen(game, [1, 2])).toContain(theme.pictures.offline)
    expect(screen(game, [1, 2, 3])).not.toContain(theme.pictures.offline)
    game.to('reveal')
    expect(screen(game)).not.toContain('data-testid="player"')
  })

  it('shows the picture that fits the verdict', () => {
    const label = (role: 'elf' | 'saboteur') => `aria-label="${text.roles[role]}"`
    const game = table(3)
    game.send({ type: 'start' }, picking(2, 3))
    game.to('vote')
    game.act(1, { type: 'vote', target: 3 })
    game.act(2, { type: 'vote', target: 3 })
    game.to('reveal')
    expect(screen(game)).toContain(label('elf'))
    expect(screen(game)).not.toContain(label('saboteur'))
    game.to('result')
    expect(screen(game)).toContain(text.saboteurWins)
    expect(screen(game)).not.toContain(label('elf'))
  })

  it('shows the excluded marking in the lobby only', () => {
    const game = table(3)
    game.send({ type: 'exclude', player: 1, excluded: true })
    expect(screen(game)).toContain(text.cannotBeSaboteur)
    game.send({ type: 'start' })
    const html = screen(game)
    for (const hint of [
      text.cannotBeSaboteur,
      text.canBeSaboteur,
      theme.pictures.cannotBeSaboteur,
      theme.pictures.canBeSaboteur,
      'aria-pressed',
    ]) {
      expect(html).not.toContain(hint)
    }
  })
})
