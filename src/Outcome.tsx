// What the reveal and the result show. The same on the TV and on every phone.

import { Character } from './Character.tsx'
import type { Result, Reveal, Seat } from './game/view.ts'
import { nameOf } from './names.ts'
import { RolePicture } from './RolePicture.tsx'
import type { Texts } from './themes/workshop/texts.ts'
import { theme } from './themes/workshop/theme.ts'

function Who({ player, text }: { player: Seat; text: Texts }) {
  return <Character character={player.character} label={text.characterNames[player.character] ?? ''} />
}

export function RevealCard({ reveal, players, text }: { reveal: Reveal; players: Seat[]; text: Texts }) {
  const player = players.find(({ id }) => id === reveal.pointedOut)
  if (!player) {
    return (
      <div className="outcome">
        <span className="picture" aria-hidden="true">
          {theme.pictures.skip}
        </span>
        <p>{text.nobody}</p>
      </div>
    )
  }
  const role = reveal.wasSaboteur ? 'saboteur' : 'elf'
  const words = reveal.wasSaboteur ? text.wasSaboteur : text.wasElf
  return (
    <div className="outcome">
      <div className="suspects">
        <span className="suspect">
          <Who player={player} text={text} />
        </span>
        <span className="verdict">
          <RolePicture role={role} label={text.roles[role]} />
        </span>
      </div>
      <p className="verdict">{words.replace('{name}', nameOf(player, text))}</p>
    </div>
  )
}

export function ResultCard({ result, players, text }: { result: Result; players: Seat[]; text: Texts }) {
  const saboteur = players.find(({ id }) => id === result.saboteur)
  const winner = result.winner === 'elves' ? 'elf' : 'saboteur'
  return (
    <div className="outcome">
      <div className="suspects">
        <RolePicture role={winner} label={text.roles[winner]} />
        <span className="picture" aria-hidden="true">
          {theme.pictures.elvesWin}
        </span>
      </div>
      <p className="winner">{result.winner === 'elves' ? text.elvesWin : text.saboteurWins}</p>
      {saboteur && (
        <div className="suspects">
          <span className="suspect">
            <Who player={saboteur} text={text} />
          </span>
          <RolePicture role="saboteur" label={text.roles.saboteur} />
        </div>
      )}
      {saboteur && <p>{text.theSaboteur.replace('{name}', nameOf(saboteur, text))}</p>}
    </div>
  )
}
