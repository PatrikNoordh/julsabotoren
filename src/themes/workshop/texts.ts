export interface Texts {
  title: string
  notConnected: string
  connecting: string
  scanTheTv: string
  room: string
  openOnPhone: string
  tap: string
  taps: string
  online: string
  offline: string
  player: string
}

export type Language = 'sv' | 'en'

export const texts: Record<Language, Texts> = {
  sv: {
    title: 'Julsabotören',
    notConnected: 'Spelet är inte anslutet',
    connecting: 'Ansluter …',
    scanTheTv: 'Skanna koden på TV:n',
    room: 'Rum',
    openOnPhone: 'Öppna på telefonen',
    tap: 'Tryck på paketet',
    taps: 'Tryck',
    online: 'Ansluten',
    offline: 'Borta',
    player: 'Spelare',
  },
  en: {
    title: 'Julsabotören',
    notConnected: 'The game is not connected',
    connecting: 'Connecting …',
    scanTheTv: 'Scan the code on the TV',
    room: 'Room',
    openOnPhone: 'Open on the phone',
    tap: 'Tap the present',
    taps: 'Taps',
    online: 'Connected',
    offline: 'Away',
    player: 'Player',
  },
}
