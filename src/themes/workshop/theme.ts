import { texts } from './texts.ts'

/** Santa's workshop. Plain for now: gingerbread graphics and sound come later. */
export const theme = {
  colors: {
    background: '#3b2416',
    card: '#543521',
    text: '#fff8ef',
    action: '#2f7d3a',
    actionOff: '#6d5a4d',
  },
  pictures: {
    present: '🎁',
    connecting: '⏳',
    notConnected: '🔌',
    scan: '📺',
    online: '📱',
    offline: '💤',
  },
  /** A player's color always comes with its symbol. Index 0 is player 1. */
  marks: [
    { symbol: '★', color: '#ffd23f' },
    { symbol: '●', color: '#4cc9f0' },
    { symbol: '▲', color: '#80ed99' },
    { symbol: '■', color: '#ff6b6b' },
    { symbol: '♥', color: '#ff8fd0' },
    { symbol: '◆', color: '#c8a2ff' },
    { symbol: '✚', color: '#ff9f45' },
    { symbol: '☾', color: '#e8e8e8' },
  ],
  texts,
}
