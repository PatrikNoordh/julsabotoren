import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useRef, useState } from 'react'
import { Character } from '../Character.tsx'
import { config } from '../game/config.ts'
import type { Language } from '../game/game.ts'
import type { TvView } from '../game/view.ts'
import { nameOf } from '../names.ts'
import { Notice } from '../Notice.tsx'
import { hostRoom, type HostState, type Store } from '../realtime/host.ts'
import type { Connect } from '../realtime/transport.ts'
import { languageNames, type Texts } from '../themes/workshop/texts.ts'
import { theme } from '../themes/workshop/theme.ts'
import { useWakeLock } from '../wakeLock.ts'
import { holdTvLock, type TvTab } from './tabLock.ts'

const storageKey = 'julsabotoren.tv'

/** The TV's own storage. When it is blocked or full, a reload starts over. */
const store: Store = {
  load() {
    try {
      return window.localStorage.getItem(storageKey)
    } catch {
      return null
    }
  },
  save(text) {
    try {
      window.localStorage.setItem(storageKey, text)
    } catch {
      // Nothing to do: the game goes on without being saved.
    }
  },
}

export function Tv({ connect, origin }: { connect: Connect | null; origin: string }) {
  if (!connect) {
    const picture = theme.pictures.notConnected
    return <Notice picture={picture} text={theme.texts.sv.notConnected} />
  }
  return <Room connect={connect} origin={origin} />
}

function Room({ connect, origin }: { connect: Connect; origin: string }) {
  const [state, setState] = useState<HostState | null>(null)
  /** Goes up when the host asks for a new room. */
  const [opened, setOpened] = useState(0)
  const host = useRef<ReturnType<typeof hostRoom>>(null)
  const [tab, setTab] = useState<TvTab | null>(null)
  useWakeLock()

  useEffect(() => holdTvLock(navigator.locks, setTab), [])

  useEffect(() => {
    if (tab !== 'host') return
    const room = hostRoom(connect(), store, setState)
    host.current = room
    window.addEventListener('pagehide', room.save)
    return () => {
      window.removeEventListener('pagehide', room.save)
      room.stop()
    }
  }, [connect, opened, tab])

  if (tab === 'busy') {
    return (
      <Notice picture={theme.pictures.alreadyOpen} text={theme.texts.sv.alreadyOpen}>
        <p lang="en">{theme.texts.en.alreadyOpen}</p>
      </Notice>
    )
  }

  if (!state?.ready) {
    const text = theme.texts[state?.view.language ?? 'sv']
    return <Notice picture={theme.pictures.connecting} text={text.connecting} />
  }
  return (
    <TvScreen
      state={state}
      origin={origin}
      actions={{
        start: () => host.current?.start(),
        exclude: (player, excluded) => host.current?.exclude(player, excluded),
        remove: (player) => host.current?.remove(player),
        setLanguage: (language) => host.current?.setLanguage(language),
        newRoom: () => {
          host.current?.stop()
          store.save('')
          setState(null)
          setOpened((n) => n + 1)
        },
      }}
    />
  )
}

export interface TvActions {
  start(): void
  exclude(player: number, excluded: boolean): void
  remove(player: number): void
  setLanguage(language: Language): void
  newRoom(): void
}

interface Props {
  state: HostState
  origin: string
  actions: TvActions
}

export function TvScreen({ state, origin, actions }: Props) {
  const { view, online } = state
  const text = theme.texts[view.language]
  if (view.phase !== 'lobby') {
    // The phases get their own screens later. Until then, a way back to a new lobby.
    return (
      <div className="tv" lang={view.language}>
        <h1>{text.gameStarted}</h1>
        <ul className="seats">
          {view.players.map((player) => (
            <li key={player.id} data-testid="player">
              <Face player={player} online={online} text={text} />
            </li>
          ))}
        </ul>
        <button type="button" className="quiet" onClick={actions.newRoom}>
          {theme.pictures.newRoom} {text.newRoom}
        </button>
      </div>
    )
  }

  const address = `${origin}/spela?rum=${state.room}`
  const missing =
    view.players.length < config.minPlayers
      ? text.needPlayers.replace('{n}', String(config.minPlayers))
      : text.needCandidates.replace('{n}', String(config.minSaboteurCandidates))
  return (
    <div className="tv lobby" lang={view.language}>
      <section className="join">
        <h1>{text.title}</h1>
        <p>{text.scanToJoin}</p>
        <QRCodeSVG className="qr" value={address} size={512} marginSize={4} title={address} />
        <p>
          {text.room} <strong className="code" data-testid="room-code">{state.room}</strong>
        </p>
        <p className="address">{address}</p>
      </section>
      <section className="table">
        <ul className="seats">
          {Array.from({ length: config.maxPlayers }, (_, index) => {
            const player = view.players[index]
            if (!player) {
              return (
                <li key={`empty${index}`} className="empty">
                  {text.emptySeat}
                </li>
              )
            }
            const excluded = player.excluded === true
            return (
              <li key={player.id} data-testid="player">
                <Face player={player} online={online} text={text} />
                <button
                  type="button"
                  className="mark"
                  aria-pressed={excluded}
                  onClick={() => actions.exclude(player.id, !excluded)}
                >
                  <span>
                    {excluded ? theme.pictures.cannotBeSaboteur : theme.pictures.canBeSaboteur}
                  </span>
                  {excluded ? text.cannotBeSaboteur : text.canBeSaboteur}
                </button>
                <button type="button" className="quiet" onClick={() => actions.remove(player.id)}>
                  {theme.pictures.remove} {text.remove}
                </button>
              </li>
            )
          })}
        </ul>
        <button type="button" className="start" disabled={!state.canStart} onClick={actions.start}>
          {theme.pictures.start} {text.start}
        </button>
        <p className="hint">{state.canStart ? '' : missing}</p>
        <div className="languages" role="group" aria-label={text.language}>
          {(['sv', 'en'] as const).map((language) => (
            <button
              key={language}
              type="button"
              lang={language}
              aria-pressed={view.language === language}
              onClick={() => actions.setLanguage(language)}
            >
              {theme.flags[language]} {languageNames[language]}
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}

interface FaceProps {
  player: TvView['players'][number]
  online: number[]
  text: Texts
}

function Face({ player, online, text }: FaceProps) {
  const connected = online.includes(player.id)
  return (
    <div className={connected ? 'face' : 'face away'}>
      <Character character={player.character} label={text.characterNames[player.character] ?? ''} />
      <strong className="name">{nameOf(player, text)}</strong>
      <span className="status" role="img" aria-label={connected ? text.online : text.offline}>
        {connected ? theme.pictures.online : `${theme.pictures.offline} ${text.offline}`}
      </span>
    </div>
  )
}
