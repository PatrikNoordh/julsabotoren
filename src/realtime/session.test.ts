import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { config } from '../game/config.ts'
import { fakeNetwork } from './fakeTransport.ts'
import { hostRoom, type HostState, type Store } from './host.ts'
import { joinRoom, notJoined, type PlayerState } from './player.ts'
import { inboxTopic, playerTopic } from './room.ts'

const secretOf = (n: number) => String(n).repeat(32)
const quiet = { onMessage: () => {}, onStatus: () => {} }

function memory(): Store & { text: string | null; saves: number } {
  const store = {
    text: null as string | null,
    saves: 0,
    load: () => store.text,
    save: (text: string) => {
      store.text = text
      store.saves += 1
    },
  }
  return store
}

function setup() {
  const network = fakeNetwork()
  const store = memory()
  const tv = { state: null as HostState | null }

  function startTv() {
    const device = network.device()
    const host = hostRoom(device, store, (state) => (tv.state = state), () => 0)
    network.flush()
    return { device, ...host }
  }

  const host = startTv()
  const room = tv.state?.room ?? ''

  function phone(n: number) {
    const device = network.device()
    const seen = { state: notJoined as PlayerState }
    const session = joinRoom(device, room, secretOf(n), (state) => (seen.state = state))
    network.flush()
    return { device, seen, ...session }
  }

  const players = () => tv.state?.view.players ?? []
  return { network, store, tv, host, startTv, room, phone, players }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('joining', () => {
  it('gives the phone a view and shows the player on the TV', () => {
    const { tv, players, phone } = setup()
    const a = phone(1)
    expect(a.seen.state).toMatchObject({ connected: true, view: { id: 1 } })
    expect(a.seen.state.view?.players).toEqual([{ id: 1, name: '', character: 0 }])
    expect(players()).toMatchObject([{ id: 1, character: 0 }])
    expect(tv.state).toMatchObject({ ready: true, online: [1], canStart: false })
  })

  it('goes through an inbox that only the TV listens to', () => {
    const { network, host, room, phone } = setup()
    const a = phone(1)
    phone(2)
    expect(network.topics(host.device)).toContain(inboxTopic(room))
    expect(network.topics(a.device)).toEqual([playerTopic(room, secretOf(1))])
  })

  it('never lets one phone receive what belongs to another, and never says a secret in a view', () => {
    const { network, phone } = setup()
    const a = phone(1)
    const b = phone(2)
    network.received.get(a.device)?.splice(0)
    b.choose({ type: 'size', size: 'large' })
    network.flush()
    const heard = network.received.get(a.device) ?? []
    expect(heard).toHaveLength(1)
    expect(heard[0]?.payload).toMatchObject({ id: 1, size: 'medium' })
    expect(network.topics(a.device)[0]).toContain(secretOf(1))
    expect(network.topics(b.device)[0]).not.toBe(network.topics(a.device)[0])
    const views = network.sent.filter((m) => m.event === 'view')
    expect(views.length).toBeGreaterThan(0)
    expect(JSON.stringify(views.map((m) => m.payload))).not.toMatch(/1{32}|2{32}|excluded/)
  })

  it('asks again until the TV is there', () => {
    const network = fakeNetwork()
    const store = memory()
    const first = hostRoom(network.device(), store, () => {})
    first.stop()
    const room = (JSON.parse(store.text ?? '') as { room: string }).room
    const seen = { state: notJoined as PlayerState }
    joinRoom(network.device(), room, secretOf(1), (state) => (seen.state = state))
    network.flush()
    expect(seen.state.view).toBeNull()

    hostRoom(network.device(), store, () => {})
    network.flush()
    vi.advanceTimersByTime(config.joinRetryMs)
    network.flush()
    expect(seen.state.view?.id).toBe(1)
  })

  it('stops asking once the TV has answered, and when the phone leaves', () => {
    const { network, room, phone } = setup()
    phone(1)
    const asked = network.sent.length
    vi.advanceTimersByTime(config.joinRetryMs * 3)
    expect(network.sent).toHaveLength(asked)

    const lonely = fakeNetwork()
    const session = joinRoom(lonely.device(), room, secretOf(2), () => {})
    lonely.flush()
    session.leave()
    const sent = lonely.sent.length
    vi.advanceTimersByTime(config.joinRetryMs * 3)
    expect(lonely.sent).toHaveLength(sent)
  })

  it('gives one seat per secret and ignores a broken join', () => {
    const { network, room, players } = setup()
    const stranger = network.device()
    stranger.post(inboxTopic(room), 'join', { secret: 'nope' })
    stranger.post(inboxTopic(room), 'other', { secret: secretOf(1) })
    network.flush()
    expect(players()).toEqual([])
    stranger.post(inboxTopic(room), 'join', { secret: secretOf(1) })
    stranger.post(inboxTopic(room), 'join', { secret: secretOf(1) })
    network.flush()
    expect(players()).toHaveLength(1)
    // One view, sent once the channel was ready and not before.
    expect(network.sent.filter((m) => m.event === 'view')).toHaveLength(1)
  })

  it('tells a ninth phone that there is no room, until there is one', () => {
    const { network, host, players, phone } = setup()
    for (let n = 1; n <= config.maxPlayers; n++) phone(n)
    const extra = phone(9)
    expect(players()).toHaveLength(config.maxPlayers)
    expect(extra.seen.state).toEqual({
      connected: false,
      view: null,
      refused: { reason: 'full', language: 'sv' },
    })
    host.remove(3)
    network.flush()
    vi.advanceTimersByTime(config.joinRetryMs)
    network.flush()
    expect(extra.seen.state).toMatchObject({ connected: true, view: { id: 3 }, refused: null })
  })

  it('tells a late phone that the game has started, in the chosen language', () => {
    const { host, network, players, phone } = setup()
    for (let n = 1; n <= 3; n++) phone(n)
    host.setLanguage('en')
    host.start()
    network.flush()
    const late = phone(4)
    expect(late.seen.state.refused).toEqual({ reason: 'started', language: 'en' })
    expect(players()).toHaveLength(3)
  })
})

describe('choosing', () => {
  it('shows a name, a character and a size on the TV and the phone', () => {
    const { network, players, phone } = setup()
    const a = phone(1)
    a.choose({ type: 'name', name: ' Nisse ' })
    a.choose({ type: 'character', character: 6 })
    a.choose({ type: 'size', size: 'large' })
    network.flush()
    expect(players()).toMatchObject([{ name: 'Nisse', character: 6 }])
    expect(a.seen.state.view).toMatchObject({ size: 'large' })
    expect(a.seen.state.view?.players).toEqual([{ id: 1, name: 'Nisse', character: 6 }])
  })

  it('gives a character to the first that asks, and tells the other at once', () => {
    const { network, players, phone } = setup()
    const a = phone(1)
    const b = phone(2)
    a.choose({ type: 'character', character: 5 })
    b.choose({ type: 'character', character: 5 })
    network.received.get(b.device)?.splice(0)
    network.flush()
    expect(players().map((p) => p.character)).toEqual([5, 1])
    expect(b.seen.state.view?.players.map((p) => p.character)).toEqual([5, 1])
    // One view for the winner's change, one as the answer to the refused choice.
    expect(network.received.get(b.device)).toHaveLength(2)
  })

  it('ignores junk on a player channel', () => {
    const { network, room, players, phone } = setup()
    phone(1)
    const forger = network.device()
    const channel = forger.open(playerTopic(room, secretOf(1)), quiet)
    channel.send('name', { name: 7 })
    channel.send('name', { name: 'x'.repeat(10_000) })
    channel.send('character', { character: '3' })
    channel.send('size', { size: 'huge' })
    channel.send('start', {})
    channel.send('exclude', { player: 1, excluded: true })
    network.flush()
    expect(players()).toMatchObject([{ name: '', character: 0, excluded: false }])
  })
})

describe('the host', () => {
  it('marks who cannot be the saboteur, and can start only when the rules allow it', () => {
    const { network, tv, host, players, phone } = setup()
    for (let n = 1; n <= 3; n++) phone(n)
    expect(tv.state?.canStart).toBe(true)
    host.exclude(1, true)
    host.exclude(2, true)
    expect(tv.state?.canStart).toBe(false)
    host.start()
    expect(tv.state?.view.phase).toBe('lobby')
    host.exclude(2, false)
    host.start()
    network.flush()
    expect(tv.state?.view.phase).toBe('role')
    expect(JSON.stringify(players())).not.toContain('excluded')
  })

  it('removes a player, who stays out until they ask to come back', () => {
    const { network, tv, host, players, phone } = setup()
    const a = phone(1)
    phone(2)
    host.remove(1)
    network.flush()
    expect(players().map((p) => p.id)).toEqual([2])
    // Its phone is still there, but is no player.
    expect(tv.state?.online).toEqual([2])
    expect(a.seen.state.refused?.reason).toBe('removed')
    vi.advanceTimersByTime(config.joinRetryMs * 3)
    network.connection(a.device, true)
    a.choose({ type: 'size', size: 'large' })
    network.flush()
    expect(players().map((p) => p.id)).toEqual([2])

    a.rejoin()
    network.flush()
    expect(players().map((p) => p.id)).toEqual([1, 2])
    expect(a.seen.state).toMatchObject({ connected: true, view: { id: 1 }, refused: null })
  })

  it('keeps "cannot be saboteur" for a removed player who joins again, also after a reload', () => {
    const { network, host, startTv, players, phone } = setup()
    const a = phone(1)
    phone(2)
    host.exclude(1, true)
    host.remove(1)
    network.flush()
    phone(3)
    expect(players().map((p) => [p.id, p.excluded])).toEqual([
      [1, false],
      [2, false],
    ])
    host.stop()
    network.flush()

    startTv()
    a.rejoin()
    network.flush()
    expect(players().map((p) => [p.id, p.excluded])).toEqual([
      [1, false],
      [2, false],
      [3, true],
    ])
    expect(JSON.stringify(network.sent)).not.toContain('excluded')
  })

  it('forgets the marking when the host takes it back before removing', () => {
    const { network, host, players, phone } = setup()
    const a = phone(1)
    host.exclude(1, true)
    host.remove(1)
    network.flush()
    a.rejoin()
    network.flush()
    host.exclude(1, false)
    host.remove(1)
    network.flush()
    a.rejoin()
    network.flush()
    expect(players()).toMatchObject([{ id: 1, excluded: false }])
  })

  it('cannot remove a player once the game has started', () => {
    const { network, host, players, phone } = setup()
    const a = phone(1)
    phone(2)
    phone(3)
    host.start()
    host.remove(1)
    network.flush()
    expect(players()).toHaveLength(3)
    expect(a.seen.state.refused).toBeNull()
    a.choose({ type: 'size', size: 'large' })
    network.flush()
    expect(a.seen.state.view?.size).toBe('large')
  })
})

describe('coming back', () => {
  it('gives a reloaded phone the same player', () => {
    const { network, tv, players, phone } = setup()
    const a = phone(1)
    a.choose({ type: 'character', character: 4 })
    network.flush()
    a.leave()
    network.flush()
    expect(tv.state?.online).toEqual([])
    expect(players()).toHaveLength(1)

    const again = phone(1)
    expect(again.seen.state.view).toMatchObject({ id: 1, players: [{ id: 1, character: 4 }] })
    expect(tv.state?.online).toEqual([1])
  })

  it('keeps the room, the players and their seats over a TV reload', () => {
    const { network, tv, host, startTv, players, room, phone } = setup()
    const a = phone(1)
    phone(2)
    host.exclude(2, true)
    a.choose({ type: 'name', name: 'Nisse' })
    network.flush()
    host.stop()
    network.flush()

    const next = startTv()
    expect(tv.state).toMatchObject({ room, online: [1, 2] })
    expect(players()).toMatchObject([
      { id: 1, name: 'Nisse', excluded: false },
      { id: 2, excluded: true },
    ])
    a.choose({ type: 'size', size: 'small' })
    network.flush()
    expect(a.seen.state.view).toMatchObject({ id: 1, size: 'small' })
    next.stop()
  })

  it('goes on with a started game and its timer after a TV reload', () => {
    const { network, tv, host, startTv, store, phone } = setup()
    const a = phone(1)
    phone(2)
    phone(3)
    host.start()
    network.flush()
    const before = store.saves
    vi.advanceTimersByTime(5000)
    expect(store.saves).toBe(before + 5)
    host.stop()
    vi.advanceTimersByTime(60_000)
    startTv()
    expect(tv.state?.view).toMatchObject({ phase: 'role', timeLeftMs: config.phaseMs.role - 5000 })
    network.flush()
    expect(a.seen.state.view).toMatchObject({ phase: 'role', id: 1 })
    vi.advanceTimersByTime(config.phaseMs.role)
    expect(tv.state?.view.phase).toBe('work')
  })

  it('saves nothing while nothing happens in the lobby', () => {
    const { store, phone } = setup()
    phone(1)
    const before = store.saves
    vi.advanceTimersByTime(10_000)
    expect(store.saves).toBe(before)
  })

  it('saves before it tells the phones', () => {
    const network = fakeNetwork()
    const order: string[] = []
    const store = memory()
    const device = network.device()
    const wrapped = {
      ...device,
      open: (...args: Parameters<typeof device.open>) => {
        const channel = device.open(...args)
        return {
          ...channel,
          send: (event: string, payload: object) => {
            order.push(event)
            channel.send(event, payload)
          },
        }
      },
    }
    const host = hostRoom(
      wrapped,
      { load: store.load, save: (text) => (order.push('save'), store.save(text)) },
      () => {},
    )
    const room = (JSON.parse(store.text ?? '') as { room: string }).room
    const session = joinRoom(network.device(), room, secretOf(1), () => {})
    network.flush()
    order.length = 0
    session.choose({ type: 'size', size: 'large' })
    network.flush()
    expect(order).toEqual(['save', 'view'])
    host.stop()
  })
})

describe('a lost connection', () => {
  it('shows on the phone, stops its choices and its questions, and ends with a fresh view', () => {
    const { network, phone } = setup()
    const a = phone(1)
    network.connection(a.device, false)
    network.flush()
    expect(a.seen.state).toMatchObject({ connected: false, view: { id: 1 } })

    const before = network.sent.length
    a.choose({ type: 'size', size: 'large' })
    a.rejoin()
    vi.advanceTimersByTime(config.joinRetryMs * 3)
    expect(network.sent).toHaveLength(before)

    network.connection(a.device, true)
    network.flush()
    expect(a.seen.state.connected).toBe(true)
  })

  it('stops a phone that is still asking from asking', () => {
    const network = fakeNetwork()
    const device = network.device()
    joinRoom(device, 'ABCD', secretOf(1), () => {})
    network.flush()
    network.connection(device, false)
    network.flush()
    const asked = network.sent.length
    vi.advanceTimersByTime(config.joinRetryMs * 3)
    expect(network.sent).toHaveLength(asked)
  })

  it('shows on the TV until its inbox is back', () => {
    const { network, host, tv } = setup()
    network.connection(host.device, false)
    network.flush()
    expect(tv.state?.ready).toBe(false)
  })

  it('takes a view and a refusal only as such', () => {
    const { network, room, phone } = setup()
    const a = phone(1)
    const good = a.seen.state
    const forger = network.device()
    const channel = forger.open(playerTopic(room, secretOf(1)), quiet)
    channel.send('other', { ...good.view, id: 1, size: 'large' })
    channel.send('view', { ...good.view, size: 'huge' })
    channel.send('view', { ...good.view, id: 2 })
    channel.send('view', { ...good.view, players: [{ id: 1, name: 'x'.repeat(99), character: 0 }] })
    channel.send('refused', { reason: 'bored', language: 'sv' })
    network.flush()
    expect(a.seen.state).toBe(good)
  })

  it('reports and saves nothing once closed, so an old session cannot overwrite a new one', () => {
    const network = fakeNetwork()
    const onTv = vi.fn()
    const onPhone = vi.fn()
    const store = memory()
    const device = network.device()
    const host = hostRoom(device, store, onTv)
    const room = (JSON.parse(store.text ?? '') as { room: string }).room
    const session = joinRoom(network.device(), room, secretOf(1), onPhone)
    network.flush()
    onTv.mockClear()
    onPhone.mockClear()
    const saves = store.saves

    session.leave()
    host.stop()
    host.save()
    network.flush()
    expect(onTv).not.toHaveBeenCalled()
    expect(onPhone).not.toHaveBeenCalled()
    expect(store.saves).toBe(saves)
    expect(network.topics(device)).toEqual([])
  })
})
