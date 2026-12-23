import type { Language, Size } from '../../game/game.ts'

export interface Texts {
  title: string
  notConnected: string
  connecting: string
  scanTheTv: string
  room: string
  scanToJoin: string
  online: string
  offline: string
  emptySeat: string
  start: string
  needPlayers: string
  needCandidates: string
  alreadyOpen: string
  canBeSaboteur: string
  cannotBeSaboteur: string
  remove: string
  language: string
  yourName: string
  chooseCharacter: string
  taken: string
  chooseSize: string
  sizes: Record<Size, string>
  full: string
  started: string
  removed: string
  moved: string
  joinAgain: string
  gameStarted: string
  lookAtTv: string
  newRoom: string
  /** One per public id: the name of a player who has not written one. */
  readyNames: string[]
  /** One per character, for those who cannot see it. */
  characterNames: string[]
}

/** The same key in both, so that the TV's buttons can name each language in itself. */
export const languageNames: Record<Language, string> = { sv: 'Svenska', en: 'English' }

export const texts: Record<Language, Texts> = {
  sv: {
    title: 'Julsabotören',
    notConnected: 'Spelet är inte anslutet',
    connecting: 'Ansluter …',
    scanTheTv: 'Skanna koden på TV:n',
    room: 'Rum',
    scanToJoin: 'Skanna för att vara med',
    online: 'Ansluten',
    offline: 'Borta',
    emptySeat: 'Ledig plats',
    start: 'Starta spelet',
    needPlayers: 'Minst {n} spelare behövs',
    needCandidates: 'Minst {n} måste kunna bli sabotör',
    alreadyOpen: 'Spelet är redan öppet i en annan flik',
    canBeSaboteur: 'Kan bli sabotör',
    cannotBeSaboteur: 'Blir inte sabotör',
    remove: 'Ta bort',
    language: 'Språk',
    yourName: 'Ditt namn',
    chooseCharacter: 'Välj figur',
    taken: 'Upptagen',
    chooseSize: 'Välj storlek',
    sizes: { small: 'Liten', medium: 'Mellan', large: 'Stor' },
    full: 'Det finns ingen plats',
    started: 'Spelet har redan börjat',
    removed: 'Du är inte med längre',
    moved: 'Nytt rum: skanna koden på TV:n igen',
    joinAgain: 'Gå med igen',
    gameStarted: 'Spelet har börjat',
    lookAtTv: 'Titta på TV:n',
    newRoom: 'Nytt rum',
    readyNames: [
      'Pepparkaka',
      'Lussekatt',
      'Knäck',
      'Clementin',
      'Polkagris',
      'Julgröt',
      'Skumtomte',
      'Nejlika',
    ],
    characterNames: [
      'Stjärnan',
      'Ringen',
      'Triangeln',
      'Fyrkanten',
      'Hjärtat',
      'Romben',
      'Korset',
      'Månen',
    ],
  },
  en: {
    title: 'Julsabotören',
    notConnected: 'The game is not connected',
    connecting: 'Connecting …',
    scanTheTv: 'Scan the code on the TV',
    room: 'Room',
    scanToJoin: 'Scan to join',
    online: 'Connected',
    offline: 'Away',
    emptySeat: 'Free seat',
    start: 'Start the game',
    needPlayers: 'At least {n} players are needed',
    needCandidates: 'At least {n} must be able to be the saboteur',
    alreadyOpen: 'The game is already open in another tab',
    canBeSaboteur: 'Can be saboteur',
    cannotBeSaboteur: 'Will not be saboteur',
    remove: 'Remove',
    language: 'Language',
    yourName: 'Your name',
    chooseCharacter: 'Pick a character',
    taken: 'Taken',
    chooseSize: 'Pick a size',
    sizes: { small: 'Small', medium: 'Medium', large: 'Large' },
    full: 'There is no room',
    started: 'The game has already started',
    removed: 'You are no longer in',
    moved: 'New room: scan the code on the TV again',
    joinAgain: 'Join again',
    gameStarted: 'The game has started',
    lookAtTv: 'Look at the TV',
    newRoom: 'New room',
    readyNames: [
      'Gingerbread',
      'Saffron Bun',
      'Toffee',
      'Clementine',
      'Candy Cane',
      'Porridge',
      'Marshmallow',
      'Clove',
    ],
    characterNames: [
      'Star',
      'Circle',
      'Triangle',
      'Square',
      'Heart',
      'Diamond',
      'Cross',
      'Moon',
    ],
  },
}
