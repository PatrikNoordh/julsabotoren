import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { config } from '../game/config.ts'
import { nameDraft } from './nameDraft.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const pause = () => vi.advanceTimersByTime(config.nameSendMs)

function setup() {
  const sent: string[] = []
  const shown = { value: null as string | null }
  const field = nameDraft(
    (name) => sent.push(name),
    (draft) => (shown.value = draft),
  )
  field.tv('', true)
  field.focus()
  return { field, sent, shown }
}

describe('a name being typed', () => {
  it('reaches the TV while it is typed, so that it counts when the host presses Start', () => {
    const { field, sent } = setup()
    field.type('Ni')
    field.type('Nis')
    expect(sent).toEqual([])
    pause()
    expect(sent).toEqual(['Nis'])
  })

  it('is sent at most once per pause, however fast the typing is', () => {
    const { field, sent } = setup()
    for (let length = 1; length <= 10; length++) {
      field.type('abcdefghij'.slice(0, length))
      vi.advanceTimersByTime(config.nameSendMs / 5)
    }
    // Typing for two pauses: two names have gone, without waiting for the typing to stop.
    expect(sent).toHaveLength(2)
    pause()
    expect(sent.at(-1)).toBe('abcdefghij')
  })

  it('is kept while the connection is lost, and sent when it is back', () => {
    const { field, sent, shown } = setup()
    field.tv('', false)
    field.type('Nisse')
    field.blur()
    vi.advanceTimersByTime(config.nameSendMs * 3)
    expect(sent).toEqual([])
    expect(shown.value).toBe('Nisse')
    field.tv('', true)
    pause()
    expect(sent).toEqual(['Nisse'])
  })

  it('is sent again when a view from the TV does not have it, as after a TV reload', () => {
    const { field, sent } = setup()
    field.type('Nisse')
    field.blur()
    expect(sent).toEqual(['Nisse'])
    field.tv('', true)
    pause()
    expect(sent).toEqual(['Nisse', 'Nisse'])
  })

  it('is let go once the TV has it, so that an older one is never sent again', () => {
    const { field, sent, shown } = setup()
    field.type('Nisse')
    field.blur()
    field.tv('Nisse', true)
    expect(shown.value).toBeNull()
    // Another tab of this phone renames the player.
    field.tv('Tomte', true)
    pause()
    expect(sent).toEqual(['Nisse'])
  })

  it('stays as typed in the field until the player leaves it', () => {
    const { field, sent, shown } = setup()
    field.type('Lilla ')
    pause()
    field.tv('Lilla', true)
    expect(shown.value).toBe('Lilla ')
    field.blur()
    expect(shown.value).toBeNull()
    expect(sent).toEqual(['Lilla'])
  })

  it('can be emptied, and nothing is sent for a field that was only visited', () => {
    const { field, sent } = setup()
    field.blur()
    field.tv('Nisse', true)
    field.focus()
    field.blur()
    pause()
    expect(sent).toEqual([])
    field.focus()
    field.type('')
    field.blur()
    expect(sent).toEqual([''])
  })

  it('sends nothing once the lobby is gone', () => {
    const { field, sent } = setup()
    field.type('Nisse')
    field.stop()
    pause()
    expect(sent).toEqual([])
  })
})
