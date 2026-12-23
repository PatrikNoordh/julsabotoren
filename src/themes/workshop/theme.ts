import { texts } from './texts.ts'

/** Santa's workshop. Plain for now: gingerbread graphics and sound come later. */
export const theme = {
  colors: {
    background: '#3b2416',
    card: '#543521',
    text: '#fff8ef',
    ink: '#24140a',
    action: '#2f7d3a',
    actionOff: '#6d5a4d',
    warning: '#ff6b6b',
  },
  pictures: {
    connecting: '⏳',
    alreadyOpen: '📺✋',
    notConnected: '🔌',
    scan: '📺',
    online: '📱',
    offline: '💤',
    full: '🪑🚫',
    started: '🛷💨',
    removed: '👋',
    moved: '📷📺',
    joinAgain: '🔁',
    start: '▶️',
    canBeSaboteur: '🎭',
    cannotBeSaboteur: '😇',
    remove: '✕',
    taken: '🔒',
    size: '🎁',
    name: '✏️',
    newRoom: '🔄',
  },
  flags: { sv: '🇸🇪', en: '🇬🇧' },
  /** A character's color always comes with its symbol, drawn in a box of 100 by 100. */
  characters: [
    { color: '#ffd23f', symbol: 'M50 2 62 36 98 37 69 59 80 95 50 74 20 95 31 59 2 37 38 36Z' },
    { color: '#4cc9f0', symbol: 'M50 6a44 44 0 1 0 .1 0ZM50 28a22 22 0 1 1-.1 0Z' },
    { color: '#80ed99', symbol: 'M50 6 96 90H4Z' },
    { color: '#ff6b6b', symbol: 'M10 10H90V90H10Z' },
    {
      color: '#ff8fd0',
      symbol: 'M50 92C10 62 2 44 6 28C12 6 40 4 50 26C60 4 88 6 94 28C98 44 90 62 50 92Z',
    },
    { color: '#c8a2ff', symbol: 'M50 0 88 50 50 100 12 50Z' },
    { color: '#ff9f45', symbol: 'M35 4H65V35H96V65H65V96H35V65H4V35H35Z' },
    { color: '#f2f2f2', symbol: 'M62 4A48 48 0 1 0 96 70A38 38 0 0 1 62 4Z' },
  ],
  texts,
}
