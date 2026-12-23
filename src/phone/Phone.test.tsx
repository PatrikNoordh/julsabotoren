import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { picking, table } from '../game/testing.ts'
import { playerView } from '../game/view.ts'
import { notJoined, type PlayerState } from '../realtime/player.ts'
import { theme } from '../themes/workshop/theme.ts'
import { RoleShown } from './Game.tsx'
import { PlayerScreen } from './Phone.tsx'

const screen = (state: PlayerState) =>
  renderToStaticMarkup(
    <PlayerScreen state={state} onChoose={() => {}} onRejoin={() => {}} onSend={() => {}} />,
  )

function joined(prepare?: (game: ReturnType<typeof table>) => void, id = 1): PlayerState {
  const game = table(3)
  prepare?.(game)
  return { ...notJoined, connected: true, view: playerView(game.state, id, game.now) }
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
  it.each(['full', 'started', 'removed', 'moved'] as const)('shows with a picture: %s', (reason) => {
    for (const language of ['sv', 'en'] as const) {
      const html = screen({ ...notJoined, refused: { reason, language } })
      expect(html).toContain(theme.pictures[reason])
      expect(html).toContain(theme.texts[language][reason])
      expect(html.includes('<button')).toBe(reason === 'removed')
    }
  })
})

const phasesInGame = ['role', 'work', 'meeting', 'vote', 'reveal', 'result'] as const

/** Player 1's screen in a phase of a game where this player is the saboteur. */
function inPhase(phase: (typeof phasesInGame)[number], saboteur: number, id = 1) {
  return screen(
    joined((game) => {
      game.send({ type: 'start' }, picking(saboteur, 3))
      game.to(phase)
    }, id),
  )
}

describe('PlayerScreen during a game', () => {
  const text = theme.texts.sv

  it.each(['role', 'work', 'meeting', 'vote', 'reveal'] as const)(
    'is the same for the saboteur as for an elf: %s',
    (phase) => {
      expect(inPhase(phase, 1)).toBe(inPhase(phase, 2))
      expect(inPhase(phase, 1)).toContain(theme.pictures.phases[phase])
    },
  )

  it('does not hold the role until the button is held', () => {
    const html = inPhase('role', 1)
    expect(html).toContain('data-testid="hold"')
    expect(html).not.toContain(text.roles.saboteur)
    expect(html).not.toContain(text.roles.elf)
    expect(html).not.toContain('data-role')
  })

  it('offers the sizes only where a stray thumb does no harm', () => {
    for (const phase of ['role', 'meeting'] as const) {
      expect(inPhase(phase, 1)).toContain('data-testid="size-small"')
    }
    for (const phase of ['work', 'vote', 'reveal', 'result'] as const) {
      expect(inPhase(phase, 1)).not.toContain('data-testid="size-small"')
    }
  })

  it('has a present to tap while working', () => {
    expect(inPhase('work', 1)).toContain('data-testid="present"')
  })

  it('offers every other player and skipping in the vote', () => {
    const html = inPhase('vote', 1)
    expect(button(html, 'vote-1')).toBe('')
    for (const id of ['vote-2', 'vote-3', 'vote-skip']) expect(button(html, id)).not.toBe('')
  })

  it('shows that the vote is in', () => {
    const state = joined((game) => {
      game.send({ type: 'start' })
      game.to('vote')
      game.act(1, { type: 'vote', target: 2 })
    })
    const html = screen(state)
    expect(html).toContain(theme.pictures.voteIn)
    expect(html).not.toContain('data-testid="vote-')
  })

  it('shows that a vote is on its way, and takes no second one', () => {
    const state = joined((game) => {
      game.send({ type: 'start' })
      game.to('vote')
    })
    const html = screen({ ...state, pending: ['vote'] })
    expect(html).toContain(theme.pictures.waiting)
    expect(html).not.toContain('data-testid="vote-')
  })

  it('shows with a picture that it waits for the TV', () => {
    const state = joined((game) => game.send({ type: 'start' }))
    expect(screen(state)).not.toContain(text.waitingForTv)
    const html = screen({ ...state, waiting: true })
    expect(html).toContain(theme.pictures.waiting)
    expect(html).toContain(text.waitingForTv)
  })

  it('names the saboteur at the result', () => {
    const html = inPhase('result', 2)
    expect(html).toContain(theme.pictures.phases.result)
    expect(html).toContain(text.saboteurWins)
    expect(html).toContain(text.theSaboteur.replace('{name}', text.readyNames[1] ?? ''))
  })
})

describe('the snow globe on a phone', () => {
  const text = theme.texts.sv
  const globe = (html: string) => button(html, 'globe')

  /** Player 1 at work, before a tap, with one on its way and after the TV has taken it. */
  function atWork(saboteur: number) {
    const game = table(3)
    game.send({ type: 'start' }, picking(saboteur, 3))
    game.to('work')
    const state = (): PlayerState => ({
      ...notJoined,
      connected: true,
      view: playerView(game.state, 1, game.now),
    })
    const before = screen(state())
    const onItsWay = screen({ ...state(), pending: ['globe'] })
    game.act(1, { type: 'globe' })
    return { before, onItsWay, after: screen(state()) }
  }

  it('is on every work screen, with the same markup for the saboteur as for an elf', () => {
    const saboteur = atWork(1)
    expect(saboteur).toEqual(atWork(2))
    expect(globe(saboteur.before)).not.toBe('')
    expect(globe(saboteur.before)).not.toContain('disabled')
  })

  it('waits the same way from the tap on', () => {
    const { onItsWay, after } = atWork(2)
    for (const html of [onItsWay, after]) {
      expect(globe(html)).toContain('disabled')
      expect(html).toContain('class="wait"')
    }
    expect(onItsWay).toBe(after)
  })

  it('is explained in the saboteur’s held role picture, and nowhere else', () => {
    const shown = (role: 'elf' | 'saboteur') =>
      renderToStaticMarkup(<RoleShown role={role} text={text} />)
    expect(shown('saboteur')).toContain('snow-globe')
    expect(shown('saboteur')).toContain(`aria-label="${text.roleHints.saboteur}"`)
    expect(shown('elf')).not.toContain('snow-globe')
    expect(shown('elf')).toContain(`aria-label="${text.roleHints.elf}"`)
    for (const phase of ['role', 'meeting', 'vote', 'reveal', 'result'] as const) {
      expect(inPhase(phase, 1)).not.toContain('snow-globe')
    }
  })
})
