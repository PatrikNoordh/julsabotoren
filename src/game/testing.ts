// Plays the rules in tests.

import { config } from './config.ts'
import { apply, newGame, type GameEvent, type GameState, type PhoneEvent } from './game.ts'

type Action =
  | { type: 'looked' }
  | { type: 'task' }
  | { type: 'globe' }
  | { type: 'vote'; target: number | 'skip' }

export interface Table {
  state: GameState
  now: number
  send(event: GameEvent, random?: number): GameState
  /** A phone event with a fresh id, in the current game and round. */
  act(player: number, action: Action, random?: number): GameState
  /** Many tasks at once, past the limit on how fast one phone can finish them. */
  tasks(player: number, count: number): GameState
  /** Lets the current phase's timer run out. */
  timeUp(): GameState
  /** Times out phases until this one. */
  to(phase: GameState['phase']): GameState
}

export function table(players = 4): Table {
  let next = 0
  const self: Table = {
    state: newGame(),
    now: 1000,
    send(event, random = 0) {
      self.state = apply(self.state, event, { now: self.now, random: () => random })
      return self.state
    },
    act(player, action, random) {
      const { game, round } = self.state
      const event: PhoneEvent = { ...action, player, id: `event-${++next}`, game, round }
      return self.send(event, random)
    },
    tasks(player, count) {
      for (let task = 0; task < count; task++) {
        const players = self.state.players.map((p) => ({ ...p, taskAt: 0 }))
        self.state = { ...self.state, players }
        self.act(player, { type: 'task' })
      }
      return self.state
    },
    timeUp() {
      self.now = self.state.endsAt ?? self.now
      return self.send({ type: 'tick' })
    },
    to(phase) {
      for (let steps = 0; self.state.phase !== phase; steps++) {
        if (steps > config.rounds * 5) throw new Error(`never reached ${phase}`)
        self.timeUp()
      }
      return self.state
    },
  }
  for (let player = 1; player <= players; player++) self.send({ type: 'join', player })
  return self
}

/** The random number that makes `start` pick this player, when nobody is excluded. */
export function picking(player: number, players: number): number {
  return (player - 0.5) / players
}
