/** All balance values: times, targets, cooldowns, delays. */
export const config = {
  minPlayers: 3,
  maxPlayers: 8,
  /** How many players must be able to become the saboteur, so that nobody knows who it is. */
  minSaboteurCandidates: 2,
  rounds: 3,
  /** Characters to pick from. Never fewer than maxPlayers, so that everyone gets one. */
  characters: 8,
  maxNameLength: 12,
  /** How long each timed phase lasts, at most. */
  phaseMs: {
    role: 20_000,
    work: 75_000,
    meeting: 45_000,
    vote: 30_000,
    reveal: 8_000,
  },
  /** The sleigh's target is this many tasks per player, over the whole game. */
  tasksPerPlayer: 25,
  score: {
    task: 1,
    correctVote: 5,
  },
  /** One phone's tasks count at most this often, after a burst of the size below. */
  taskEveryMs: 1000,
  /** So that tasks finished while the TV was away count when it is back. */
  taskBurst: 5,
  /** How often a phone asks to join until the TV answers. */
  joinRetryMs: 2000,
  /** While a name is typed, the phone sends it at most this often. */
  nameSendMs: 300,
  /** How long a TV tab waits for another one before it says that the game is already open. */
  otherTvMs: 500,
}
