import type { Difficulty, Size } from '../game/game.ts'

/** What every minigame takes. It calls onComplete once, and is then replaced by a new one. */
export interface MinigameProps {
  difficulty: Difficulty
  size: Size
  onComplete(): void
}
