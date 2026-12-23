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
  /** The sleigh's target is this many tasks per player, over the whole game. balance.test.ts
   *  shows what it rests on. */
  tasksPerPlayer: 60,
  sabotage: {
    /** What one drop takes, per player in the game, so that it weighs the same at any size. */
    takesPerPlayer: 2.5,
    /** Every player waits this long between two taps on the snow globe. */
    waitMs: 20_000,
    /** The sleigh drops this long after the tap, so that the TV does not point at anyone. */
    delayMs: { min: 3_000, max: 6_000 },
  },
  score: {
    task: 1,
    correctVote: 5,
  },
  /** One phone's tasks count at most this often, after a burst of the size below. */
  taskEveryMs: 1000,
  /** So that tasks finished while the TV was away count when it is back. */
  taskBurst: 5,
  /** The TV sends one phone at most one view in this time, and gathers what changes in between. */
  viewEveryMs: 300,
  /** A phone sends an event or a choice again this often until a view confirms it. */
  resendMs: 2000,
  /** At most this many at a time, so that a long wait does not end in a flood. */
  resendBatch: 5,
  /** With no answer for this long, the phone shows that it is waiting for the TV. */
  waitingAfterMs: 2000,
  /** How often a phone asks for its view, in case one was lost or the TV is away. */
  askEveryMs: 10_000,
  /** Unanswered on its own channel this long, a phone asks on the inbox, as when joining. */
  inboxAfterMs: 20_000,
  /** The longest event id the TV takes. */
  maxIdLength: 32,
  /** The role has to be held this long to count as looked at, so that a brush does not. */
  lookMs: 600,
  /** How many taps the placeholder task takes to open a present. */
  presentTaps: { easy: 3, normal: 5, hard: 7 },
  /** How long an opened present flies off before the next one. */
  presentNextMs: 700,
  /** How often a phone asks to join until the TV answers. */
  joinRetryMs: 2000,
  /** While a name is typed, the phone sends it at most this often. */
  nameSendMs: 300,
  /** How long a TV tab waits for another one before it says that the game is already open. */
  otherTvMs: 500,
}
