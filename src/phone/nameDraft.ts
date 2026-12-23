// The name field in the lobby. What is typed is kept until the TV has it, so that a lost
// connection, a reload of the TV or the host pressing Start does not lose it. It lives only as
// long as the lobby does: the rules take no name later.

import { config } from '../game/config.ts'
import { cleanName } from '../game/game.ts'

export function nameDraft(send: (name: string) => void, show: (draft: string | null) => void) {
  /** Null when the field shows the TV's name. */
  let draft: string | null = null
  let tvName = ''
  let connected = false
  let focused = false
  let timer: ReturnType<typeof setTimeout> | undefined

  function set(next: string | null) {
    draft = next
    show(next)
  }

  const waiting = () => draft !== null && cleanName(draft) !== tvName

  function sendNow() {
    clearTimeout(timer)
    timer = undefined
    if (draft !== null && waiting() && connected) send(cleanName(draft))
  }

  function sync() {
    if (waiting()) {
      // Not restarted by more typing: the TV gets the name while it is typed.
      if (connected) timer ??= setTimeout(sendNow, config.nameSendMs)
    } else if (!focused && draft !== null) {
      // The TV has it. Kept longer, it could later overwrite a newer name.
      set(null)
    }
  }

  return {
    focus() {
      focused = true
    },
    type(value: string) {
      set(value)
      sync()
    },
    blur() {
      focused = false
      if (draft === null) return
      set(cleanName(draft))
      sendNow()
      sync()
    },
    /** Called with every view from the TV. */
    tv(name: string, isConnected: boolean) {
      tvName = name
      connected = isConnected
      sync()
    },
    stop() {
      clearTimeout(timer)
      timer = undefined
    },
  }
}
