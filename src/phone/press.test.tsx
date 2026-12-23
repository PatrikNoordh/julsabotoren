// The vote and the snow globe, pressed. There is no DOM here: the part is rendered once and the
// handlers of its buttons are called as a browser would.

import { isValidElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { table } from '../game/testing.ts'
import { playerView, type PlayerView } from '../game/view.ts'
import { theme } from '../themes/workshop/theme.ts'
import { Globe, Vote } from './Game.tsx'

interface Pressable {
  'data-testid'?: string
  children?: ReactNode
  onPointerDown(): void
  onClick(event: { detail: number }): void
}

function find(node: ReactNode, testId: string): Pressable | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = find(child, testId)
      if (found) return found
    }
    return null
  }
  if (!isValidElement<Pressable>(node)) return null
  return node.props['data-testid'] === testId ? node.props : find(node.props.children, testId)
}

/** The buttons of a part, as it is when it first shows. */
function buttons(part: () => ReactNode) {
  let tree: ReactNode = null
  function Probe() {
    tree = part()
    return tree
  }
  renderToStaticMarkup(<Probe />)
  return (testId: string) => {
    const button = find(tree, testId)
    if (!button) throw new Error(`no button ${testId}`)
    return button
  }
}

function view(phase: 'work' | 'vote'): PlayerView {
  const game = table(3)
  game.send({ type: 'start' })
  game.to(phase)
  return playerView(game.state, 1, game.now)!
}

const text = theme.texts.sv

describe('the vote buttons', () => {
  function vote() {
    const onSend = vi.fn()
    const at = view('vote')
    const button = buttons(() => Vote({ view: at, text, sending: false, onSend }))
    return { onSend, button }
  }

  it.each([
    ['vote-2', 2],
    ['vote-skip', 'skip'],
  ] as const)('count a press that began there: %s', (testId, target) => {
    const { onSend, button } = vote()
    button(testId).onPointerDown()
    button(testId).onClick({ detail: 1 })
    expect(onSend.mock.calls).toEqual([[{ type: 'vote', target }]])
  })

  it.each(['vote-2', 'vote-skip'])('count no finger that was already down: %s', (testId) => {
    const { onSend, button } = vote()
    button(testId).onClick({ detail: 1 })
    button('vote-3').onPointerDown()
    button(testId).onClick({ detail: 1 })
    expect(onSend).not.toHaveBeenCalled()
  })
})

describe('the snow globe button', () => {
  it('counts only a press that began on it', () => {
    const onSend = vi.fn()
    const at = view('work')
    const button = buttons(() => Globe({ view: at, text, sending: false, onSend }))
    button('globe').onClick({ detail: 1 })
    expect(onSend).not.toHaveBeenCalled()
    button('globe').onPointerDown()
    button('globe').onClick({ detail: 1 })
    expect(onSend.mock.calls).toEqual([[{ type: 'globe' }]])
  })
})
