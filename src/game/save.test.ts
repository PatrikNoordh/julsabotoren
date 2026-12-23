import { describe, expect, it } from 'vitest'
import { loadGame, saveGame } from './save.ts'
import { picking, table, type Table } from './testing.ts'
import type { Phase } from './game.ts'

/** A game that has something in every field by the time it is in the phase. */
function playedTo(phase: Phase): Table {
  const game = table(4)
  game.send({ type: 'name', player: 2, name: 'Nisse' })
  game.send({ type: 'size', player: 3, size: 'large' })
  game.send({ type: 'exclude', player: 4, excluded: true })
  if (phase === 'lobby') return game
  game.send({ type: 'start' }, picking(2, 3))
  game.act(1, { type: 'looked' })
  if (phase === 'role') return game
  game.to('work')
  game.act(1, { type: 'task' })
  game.act(2, { type: 'globe' })
  if (phase === 'work') return game
  game.to('vote')
  game.act(1, { type: 'vote', target: 2 })
  game.act(3, { type: 'vote', target: 'skip' })
  game.to(phase)
  return game
}

const phases: Phase[] = ['lobby', 'role', 'work', 'meeting', 'vote', 'reveal', 'result']

describe('saving', () => {
  it.each(phases)('gives the same state back in %s', (phase) => {
    const { state, now } = playedTo(phase)
    expect(state.phase).toBe(phase)
    expect(loadGame(saveGame(state, now), now)).toEqual(state)
  })

  it('keeps the time that was left when saved, however long the reload takes', () => {
    const game = playedTo('work')
    const saved = saveGame(game.state, game.now + 5000)
    const later = game.now + 600_000
    const left = (game.state.endsAt ?? 0) - (game.now + 5000)
    expect(loadGame(saved, later)?.endsAt).toBe(later + left)
  })

  it('leaves no time when the save was made after the end', () => {
    const game = playedTo('work')
    const saved = saveGame(game.state, (game.state.endsAt ?? 0) + 1000)
    expect(loadGame(saved, 5)?.endsAt).toBe(5)
  })

  it('does not take what is not a saved game', () => {
    const { state } = playedTo('reveal')
    const saved = saveGame(state, 1000)
    const broken = [
      '',
      'nonsense',
      'null',
      '[]',
      '{}',
      saved.slice(0, -1),
      saved.replace('"version":4', '"version":3'),
      saved.replace('"taskAt":0', '"taskAt":null'),
      saved.replace('"language":"sv"', '"language":"de"'),
      saved.replace('"name":""', '"name":5'),
      saved.replace('"name":""', `"name":"${'x'.repeat(13)}"`),
      saved.replace('"character":0', '"character":8'),
      saved.replace('"character":0', '"character":1'),
      saved.replace('"size":"medium"', '"size":"huge"'),
      saved.replace('"savedAt":1000', '"savedAt":null'),
      saved.replace('"game":1', '"game":-1'),
      saved.replace('"phase":"reveal"', '"phase":"party"'),
      saved.replace('"sleigh":0', '"sleigh":"0"'),
      saved.replace('"players":[', '"players":[null,'),
      saved.replace('"looked":true', '"looked":1'),
      saved.replace('"vote":"skip"', '"vote":"no"'),
      saved.replace('"seen":[', '"seen":[5,'),
      saved.replace('"type":"task"', '"type":"nap"'),
      saved.replace('"saboteur":2', '"saboteur":9'),
      saved.replace('"saboteur":2', '"saboteur":null'),
      saved.replace('"id":4', '"id":9'),
      saved.replace('"id":4', '"id":3'),
      saved.replace('"excluded":true', '"excluded":1'),
      saved.replace('"difficulty":"normal"', '"difficulty":"epic"'),
      saved.replace('"score":0', '"score":-1'),
      saved.replace('"type":"task","player":1', '"type":"task","player":0'),
      saved.replace('"player":1,"round":1}', '"player":1,"round":-1}'),
      saved.replace('"pointedOut":null', '"pointedOut":9'),
      saved.replace(/"endsAt":\d+/, '"endsAt":null'),
      saved.replace('"round":1,"endsAt"', '"round":1.5,"endsAt"'),
      saved.replace('"target":240', '"target":-1'),
    ]
    for (const text of broken) {
      expect(text).not.toBe(saved)
      expect(loadGame(text, 1000), text).toBeNull()
    }
  })
})
