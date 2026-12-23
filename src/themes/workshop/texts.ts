import type { Language, Phase, Size } from '../../game/game.ts'
import type { Role } from '../../game/view.ts'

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
  lookAtTv: string
  phases: Record<Exclude<Phase, 'lobby'>, string>
  round: string
  timeLeft: string
  holdToLook: string
  lookAtPhone: string
  roles: Record<Role, string>
  tapPresent: string
  globe: string
  /** What the picture in a held role says: what that role does with the sleigh. */
  roleHints: Record<Role, string>
  roundSabotages: string
  talk: string
  sleigh: string
  roundPresents: string
  skip: string
  voteIn: string
  sending: string
  done: string
  waitingForTv: string
  nobody: string
  wasSaboteur: string
  wasElf: string
  elvesWin: string
  saboteurWins: string
  theSaboteur: string
  playAgain: string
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
    lookAtTv: 'Titta på TV:n',
    phases: {
      role: 'Vem är du?',
      work: 'Fyll släden!',
      meeting: 'Prata ihop er!',
      vote: 'Rösta!',
      reveal: 'Nu får vi se …',
      result: 'Slut!',
    },
    round: 'Runda {n}',
    timeLeft: 'Tid kvar',
    holdToLook: 'Håll för att titta',
    lookAtPhone: 'Titta i smyg på din telefon',
    roles: { elf: 'Snäll tomtenisse', saboteur: 'Busig tomtenisse' },
    tapPresent: 'Tryck på paketet',
    globe: 'Snöklot',
    roleHints: { elf: 'Paketen fyller släden', saboteur: 'Snöklotet tömmer släden' },
    roundSabotages: 'Sabotage den här rundan: {n}',
    talk: 'Vem har varit busig?',
    sleigh: 'Släden',
    roundPresents: 'Paket den här rundan: {n}',
    skip: 'Hoppa över',
    voteIn: 'Din röst är inne',
    sending: 'Skickar …',
    done: 'Klar',
    waitingForTv: 'Väntar på TV:n …',
    nobody: 'Ingen pekades ut',
    wasSaboteur: '{name} var sabotören!',
    wasElf: '{name} var en snäll tomtenisse',
    elvesWin: 'Tomtenissarna vann!',
    saboteurWins: 'Sabotören vann!',
    theSaboteur: 'Sabotören var {name}',
    playAgain: 'Spela igen',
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
    lookAtTv: 'Look at the TV',
    phases: {
      role: 'Who are you?',
      work: 'Fill the sleigh!',
      meeting: 'Talk it over!',
      vote: 'Vote!',
      reveal: 'Let us see …',
      result: 'The end!',
    },
    round: 'Round {n}',
    timeLeft: 'Time left',
    holdToLook: 'Hold to look',
    lookAtPhone: 'Take a secret look at your phone',
    roles: { elf: 'Nice elf', saboteur: 'Mischievous elf' },
    tapPresent: 'Tap the present',
    globe: 'Snow globe',
    roleHints: { elf: 'Presents fill the sleigh', saboteur: 'The snow globe empties the sleigh' },
    roundSabotages: 'Sabotages this round: {n}',
    talk: 'Who has been up to mischief?',
    sleigh: 'The sleigh',
    roundPresents: 'Presents this round: {n}',
    skip: 'Skip',
    voteIn: 'Your vote is in',
    sending: 'Sending …',
    done: 'Done',
    waitingForTv: 'Waiting for the TV …',
    nobody: 'Nobody was pointed out',
    wasSaboteur: '{name} was the saboteur!',
    wasElf: '{name} was a nice elf',
    elvesWin: 'The elves won!',
    saboteurWins: 'The saboteur won!',
    theSaboteur: 'The saboteur was {name}',
    playAgain: 'Play again',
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
