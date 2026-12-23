import type { Seat } from './game/view.ts'
import type { Texts } from './themes/workshop/texts.ts'

/** A player's own name, or the ready-made one in the chosen language. */
export function nameOf({ id, name }: Pick<Seat, 'id' | 'name'>, text: Texts): string {
  return name || (text.readyNames[id - 1] ?? '')
}
