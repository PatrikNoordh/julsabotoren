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

/** Delivers, and lets the TV send what it has gathered. */
function settle(network: ReturnType<typeof fakeNetwork>) {
  network.flush()
  vi.advanceTimersByTime(config.viewEveryMs)
  network.flush()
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
    settle(network)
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
    b.choose({ type: 'character', character: 6 })
    settle(network)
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
    settle(network)
    expect(seen.state.view).toBeNull()

    hostRoom(network.device(), store, () => {})
    settle(network)
    vi.advanceTimersByTime(config.joinRetryMs)
    settle(network)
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
    settle(network)
    expect(players()).toEqual([])
    stranger.post(inboxTopic(room), 'join', { secret: secretOf(1) })
    stranger.post(inboxTopic(room), 'join', { secret: secretOf(1) })
    settle(network)
    expect(players()).toHaveLength(1)
    // One view, sent once the channel was ready and not before.
    expect(network.sent.filter((m) => m.event === 'view')).toHaveLength(1)
  })

  it('tells a ninth phone that there is no room, until there is one', () => {
    const { network, host, players, phone } = setup()
    for (let n = 1; n <= config.maxPlayers; n++) phone(n)
    const extra = phone(9)
    expect(players()).toHaveLength(config.maxPlayers)
    expect(extra.seen.state).toMatchObject({
      connected: false,
      view: null,
      refused: { reason: 'full', language: 'sv' },
    })
    host.remove(3)
    settle(network)
    vi.advanceTimersByTime(config.joinRetryMs)
    settle(network)
    expect(extra.seen.state).toMatchObject({ connected: true, view: { id: 3 }, refused: null })
  })

  it('tells a late phone that the game has started, in the chosen language', () => {
    const { host, network, players, phone } = setup()
    for (let n = 1; n <= 3; n++) phone(n)
    host.setLanguage('en')
    host.start()
    settle(network)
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
    settle(network)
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
    settle(network)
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
    settle(network)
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
    settle(network)
    expect(tv.state?.view.phase).toBe('role')
    expect(JSON.stringify(players())).not.toContain('excluded')
  })

  it('removes a player, who stays out until they ask to come back', () => {
    const { network, tv, host, players, phone } = setup()
    const a = phone(1)
    phone(2)
    host.remove(1)
    settle(network)
    expect(players().map((p) => p.id)).toEqual([2])
    // Its phone is still there, but is no player.
    expect(tv.state?.online).toEqual([2])
    expect(a.seen.state.refused?.reason).toBe('removed')
    vi.advanceTimersByTime(config.joinRetryMs * 3)
    network.connection(a.device, true)
    a.choose({ type: 'size', size: 'large' })
    settle(network)
    expect(players().map((p) => p.id)).toEqual([2])

    a.rejoin()
    settle(network)
    expect(players().map((p) => p.id)).toEqual([1, 2])
    expect(a.seen.state).toMatchObject({ connected: true, view: { id: 1 }, refused: null })
  })

  it('keeps "cannot be saboteur" for a removed player who joins again, also after a reload', () => {
    const { network, host, startTv, players, phone } = setup()
    const a = phone(1)
    phone(2)
    host.exclude(1, true)
    host.remove(1)
    settle(network)
    phone(3)
    expect(players().map((p) => [p.id, p.excluded])).toEqual([
      [1, false],
      [2, false],
    ])
    host.stop()
    settle(network)

    startTv()
    a.rejoin()
    settle(network)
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
    settle(network)
    a.rejoin()
    settle(network)
    host.exclude(1, false)
    host.remove(1)
    settle(network)
    a.rejoin()
    settle(network)
    expect(players()).toMatchObject([{ id: 1, excluded: false }])
  })

  it('cannot remove a player once the game has started', () => {
    const { network, host, players, phone } = setup()
    const a = phone(1)
    phone(2)
    phone(3)
    host.start()
    host.remove(1)
    settle(network)
    expect(players()).toHaveLength(3)
    expect(a.seen.state.refused).toBeNull()
    a.choose({ type: 'size', size: 'large' })
    settle(network)
    expect(a.seen.state.view?.size).toBe('large')
  })
})

describe('coming back', () => {
  it('gives a reloaded phone the same player', () => {
    const { network, tv, players, phone } = setup()
    const a = phone(1)
    a.choose({ type: 'character', character: 4 })
    settle(network)
    a.leave()
    settle(network)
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
    settle(network)
    host.stop()
    settle(network)

    const next = startTv()
    expect(tv.state).toMatchObject({ room, online: [1, 2] })
    expect(players()).toMatchObject([
      { id: 1, name: 'Nisse', excluded: false },
      { id: 2, excluded: true },
    ])
    a.choose({ type: 'size', size: 'small' })
    settle(network)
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
    // What passed since the last save, at most a second, is given back.
    expect(tv.state?.view.phase).toBe('role')
    expect(tv.state?.view.timeLeftMs).toBeGreaterThanOrEqual(config.phaseMs.role - 5000)
    expect(tv.state?.view.timeLeftMs).toBeLessThanOrEqual(config.phaseMs.role - 4000)
    settle(network)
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
    settle(network)
    order.length = 0
    session.choose({ type: 'size', size: 'large' })
    settle(network)
    expect(order).toEqual(['save', 'view'])
    host.stop()
  })
})

describe('a lost connection', () => {
  it('shows on the phone, stops its choices and its questions, and ends with a fresh view', () => {
    const { network, phone } = setup()
    const a = phone(1)
    network.connection(a.device, false)
    settle(network)
    expect(a.seen.state).toMatchObject({ connected: false, view: { id: 1 } })

    const before = network.sent.length
    a.choose({ type: 'size', size: 'large' })
    a.rejoin()
    vi.advanceTimersByTime(config.joinRetryMs * 3)
    expect(network.sent).toHaveLength(before)

    network.connection(a.device, true)
    settle(network)
    expect(a.seen.state.connected).toBe(true)
  })

  it('stops a phone that is still asking from asking', () => {
    const network = fakeNetwork()
    const device = network.device()
    joinRoom(device, 'ABCD', secretOf(1), () => {})
    settle(network)
    network.connection(device, false)
    settle(network)
    const asked = network.sent.length
    vi.advanceTimersByTime(config.joinRetryMs * 3)
    expect(network.sent).toHaveLength(asked)
  })

  it('shows on the TV until its inbox is back', () => {
    const { network, host, tv } = setup()
    network.connection(host.device, false)
    settle(network)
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
    settle(network)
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
    settle(network)
    onTv.mockClear()
    onPhone.mockClear()
    const saves = store.saves

    session.leave()
    host.stop()
    host.save()
    settle(network)
    expect(onTv).not.toHaveBeenCalled()
    expect(onPhone).not.toHaveBeenCalled()
    expect(store.saves).toBe(saves)
    expect(network.topics(device)).toEqual([])
  })
})

/** A game with three phones, in the work phase. */
function atWork() {
  const made = setup()
  const phones = [made.phone(1), made.phone(2), made.phone(3)]
  made.host.start()
  settle(made.network)
  vi.advanceTimersByTime(config.phaseMs.role)
  settle(made.network)
  return { ...made, phones }
}

describe('events from phones', () => {
  it('reach the rules, and count once', () => {
    const { network, tv, phones } = atWork()
    phones[0].send({ type: 'task' })
    settle(network)
    expect(tv.state?.view.sleigh).toBe(1)
    vi.advanceTimersByTime(config.resendMs * 3)
    network.flush()
    expect(tv.state?.view.sleigh).toBe(1)
    expect(network.sent.filter((m) => m.event === 'task')).toHaveLength(1)
  })

  it('are kept while the TV is away, and count once when it is back', () => {
    const { network, tv, host, startTv, phones } = atWork()
    const [a] = phones
    host.stop()
    network.flush()
    a.send({ type: 'task' })
    a.send({ type: 'task' })
    network.flush()
    vi.advanceTimersByTime(config.waitingAfterMs + 500)
    network.flush()
    expect(a.seen.state.waiting).toBe(true)

    startTv()
    network.flush()
    vi.advanceTimersByTime(config.resendMs)
    settle(network)
    expect(tv.state?.view.sleigh).toBe(2)
    vi.advanceTimersByTime(config.resendMs * 3)
    network.flush()
    expect(tv.state?.view.sleigh).toBe(2)
    expect(a.seen.state.waiting).toBe(false)
  })

  it('end the vote when everyone has voted, and are dropped once their phase is over', () => {
    const { network, tv, phones } = atWork()
    vi.advanceTimersByTime(config.phaseMs.work + config.phaseMs.meeting)
    settle(network)
    expect(tv.state?.view.phase).toBe('vote')
    for (const phone of phones) phone.send({ type: 'vote', target: 'skip' })
    settle(network)
    expect(tv.state?.view.phase).toBe('reveal')
    const sent = network.sent.length
    phones[0].send({ type: 'task' })
    vi.advanceTimersByTime(config.resendMs * 2)
    network.flush()
    expect(network.sent.slice(sent).filter((m) => m.event === 'task')).toHaveLength(0)
  })

  it('are ignored when broken', () => {
    const { network, tv, room } = atWork()
    const channel = network.device().open(playerTopic(room, secretOf(1)), quiet)
    const good = { id: 'a', game: 1, round: 1 }
    channel.send('task', { ...good, id: '' })
    channel.send('task', { ...good, id: 'x'.repeat(config.maxIdLength + 1) })
    channel.send('task', { ...good, game: 1.5 })
    channel.send('task', { ...good, round: '1' })
    channel.send('tick', good)
    channel.send('task', null as unknown as object)
    settle(network)
    expect(tv.state?.view.sleigh).toBe(0)
    channel.send('task', good)
    settle(network)
    expect(tv.state?.view.sleigh).toBe(1)
  })

  it('tell a phone that has heard nothing that it waits for the TV', () => {
    const { network, host, phone } = setup()
    const a = phone(1)
    host.stop()
    network.flush()
    vi.advanceTimersByTime(config.askEveryMs + config.waitingAfterMs + 1000)
    network.flush()
    expect(a.seen.state.waiting).toBe(true)
  })

  it('bring back a view that was lost', () => {
    const { network, host, phone } = setup()
    const a = phone(1)
    network.connection(a.device, false)
    network.flush()
    network.connection(a.device, true)
    network.flush()
    host.setLanguage('en')
    vi.advanceTimersByTime(config.viewEveryMs)
    // Nothing is delivered: the view is lost.
    network.drop()
    expect(a.seen.state.view?.language).toBe('sv')
    vi.advanceTimersByTime(config.askEveryMs)
    settle(network)
    expect(a.seen.state.view?.language).toBe('en')
  })
})

/** At work with something in the sleigh, and phone 1 the saboteur: the host's random is 0. */
function withPresents() {
  const made = atWork()
  for (let n = 0; n < config.taskBurst; n++) {
    for (const phone of made.phones) phone.send({ type: 'task' })
  }
  settle(made.network)
  vi.advanceTimersByTime(config.viewEveryMs)
  settle(made.network)
  const takes = Math.round(config.sabotage.takesPerPlayer * 3)
  return { ...made, takes, full: config.taskBurst * 3 }
}

describe('the snow globe over the network', () => {
  it('sends the same kinds of messages for the saboteur as for an elf', () => {
    /** All that went over the network around one phone's tap, or around none. */
    function traffic(tapper: number | null) {
      const { network, phones, room } = withPresents()
      const before = network.sent.length
      if (tapper) phones[tapper - 1]!.send({ type: 'globe' })
      settle(network)
      vi.advanceTimersByTime(config.sabotage.delayMs.max + 2000)
      settle(network)
      const messages = network.sent.slice(before).map(({ topic, event, payload: sent }) => {
        const payload = sent as { globeWaitMs?: number }
        const to = [1, 2, 3].find((n) => topic === playerTopic(room, secretOf(n)))
        const who = to === (tapper ?? 0) ? 'tapper' : 'other'
        const wait = (payload.globeWaitMs ?? 0) > 0
        return `${who} ${event} ${Object.keys(payload).sort().join()} ${wait}`
      })
      return messages.sort()
    }
    const saboteur = traffic(1)
    expect(saboteur).toEqual(traffic(2))
    // Without a tap there are only the phones' regular questions. A tap adds itself and one
    // answer to it, and the drop that follows adds nothing.
    const quiet = traffic(null)
    expect(saboteur).toHaveLength(quiet.length + 2)
    expect(saboteur.filter((m) => m.includes(' globe '))).toHaveLength(1)
  })

  it('drops the sleigh after the delay, without waiting for the next second', () => {
    const { network, tv, phones, takes, full } = withPresents()
    vi.advanceTimersByTime(137)
    phones[0].send({ type: 'globe' })
    network.flush()
    vi.advanceTimersByTime(config.sabotage.delayMs.min - 1)
    network.flush()
    expect(tv.state?.view.sleigh).toBe(full)
    vi.advanceTimersByTime(1)
    expect(tv.state?.view).toMatchObject({ sleigh: full - takes, sabotages: 1 })
  })

  it('still drops on time when the timer fires a moment early', () => {
    const { network, tv, phones, takes, full } = withPresents()
    vi.advanceTimersByTime(137)
    phones[0].send({ type: 'globe' })
    network.flush()
    // The clock is now a moment behind the timers, as a real clock can be.
    vi.setSystemTime(Date.now() - 2)
    vi.advanceTimersByTime(config.sabotage.delayMs.min + 2)
    expect(tv.state?.view.sleigh).toBe(full - takes)
  })

  it('drops once when the TV is reloaded while it waits', () => {
    const { network, tv, host, startTv, phones, takes, full } = withPresents()
    phones[0].send({ type: 'globe' })
    settle(network)
    host.stop()
    network.flush()
    vi.advanceTimersByTime(60_000)
    startTv()
    network.flush()
    expect(tv.state?.view.sleigh).toBe(full)
    vi.advanceTimersByTime(config.sabotage.delayMs.max)
    network.flush()
    expect(tv.state?.view.sleigh).toBe(full - takes)
    startTv()
    network.flush()
    vi.advanceTimersByTime(config.sabotage.delayMs.max)
    expect(tv.state?.view.sleigh).toBe(full - takes)
  })

  it('drops on time after a TV reload, between two of its seconds', () => {
    const { network, tv, host, startTv, phones, takes, full } = withPresents()
    phones[0].send({ type: 'globe' })
    settle(network)
    host.save()
    host.stop()
    network.flush()
    // What the drop had left when the TV saved: not a whole number of seconds.
    const left = config.sabotage.delayMs.min - config.viewEveryMs
    startTv()
    network.flush()
    vi.advanceTimersByTime(left)
    expect(tv.state?.view.sleigh).toBe(full - takes)
  })

  it('keeps one timer for the drop, however much happens while it waits', () => {
    const { network, phones } = withPresents()
    phones[0].send({ type: 'globe' })
    settle(network)
    vi.advanceTimersByTime(config.viewEveryMs)
    const timers = vi.getTimerCount()
    for (const phone of phones) phone.send({ type: 'task' })
    settle(network)
    vi.advanceTimersByTime(config.viewEveryMs)
    expect(vi.getTimerCount()).toBe(timers)
  })

  it('leaves no timer behind once the TV has stopped', () => {
    const { network, host, phones } = withPresents()
    phones[0].send({ type: 'globe' })
    settle(network)
    vi.advanceTimersByTime(config.viewEveryMs)
    for (const phone of phones) phone.leave()
    host.stop()
    network.flush()
    expect(vi.getTimerCount()).toBe(0)
    // A click that was on its way changes nothing that lasts.
    host.setLanguage('en')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('tells a phone how long is left, also after a reload of the phone', () => {
    const { network, phones, phone } = withPresents()
    phones[1].send({ type: 'globe' })
    settle(network)
    expect(phones[1].seen.state.view?.globeWaitMs).toBeGreaterThan(0)
    expect(phones[1].seen.state.pending).toEqual([])
    phones[1].leave()
    vi.advanceTimersByTime(5000)
    const again = phone(2)
    const left = again.seen.state.view?.globeWaitMs ?? 0
    expect(left).toBeGreaterThan(0)
    expect(left).toBeLessThanOrEqual(config.sabotage.waitMs - 5000)
  })

  it('is not sent again once the TV has said to wait', () => {
    const { network, host, room, phones } = withPresents()
    const [a] = phones
    host.stop()
    network.flush()
    a.send({ type: 'globe' })
    a.send({ type: 'globe' })
    expect(network.sent.filter((m) => m.event === 'globe')).toHaveLength(1)
    const forger = network.device().open(playerTopic(room, secretOf(1)), quiet)
    forger.send('view', { ...a.seen.state.view, globeWaitMs: 4000 })
    network.flush()
    expect(a.seen.state.pending).toEqual([])
  })

  it('sends a tap made while the TV was away when it is back', () => {
    const { network, tv, host, startTv, phones, takes, full } = withPresents()
    host.stop()
    network.flush()
    phones[0].send({ type: 'globe' })
    network.flush()
    startTv()
    network.flush()
    vi.advanceTimersByTime(config.resendMs)
    settle(network)
    vi.advanceTimersByTime(config.sabotage.delayMs.max)
    expect(tv.state?.view.sleigh).toBe(full - takes)
  })
})

describe('lobby choices while the TV is away', () => {
  it('arrive when it is back, the latest of each', () => {
    const { network, host, startTv, players, phone } = setup()
    const a = phone(1)
    host.stop()
    network.flush()
    a.choose({ type: 'character', character: 2 })
    a.choose({ type: 'character', character: 6 })
    a.choose({ type: 'size', size: 'large' })
    network.flush()
    startTv()
    network.flush()
    vi.advanceTimersByTime(config.resendMs + 500)
    settle(network)
    expect(players()).toMatchObject([{ character: 6 }])
    expect(a.seen.state.view?.size).toBe('large')
  })

  it('are not sent again once answered, also when refused', () => {
    const { network, phone } = setup()
    phone(1)
    const b = phone(2)
    b.choose({ type: 'character', character: 0 })
    settle(network)
    vi.advanceTimersByTime(config.resendMs * 3)
    network.flush()
    expect(network.sent.filter((m) => m.event === 'character')).toHaveLength(1)
  })

  it('keeps "join again", pressed without a connection, until there is one', () => {
    const { network, host, players, phone } = setup()
    const a = phone(1)
    host.remove(1)
    settle(network)
    network.connection(a.device, false)
    network.flush()
    a.rejoin()
    network.connection(a.device, true)
    settle(network)
    expect(players()).toHaveLength(1)
    expect(a.seen.state.view?.id).toBe(1)
  })
})

describe('messages per second', () => {
  it('gathers quick changes: each phone gets a few views a second', () => {
    const { network, phone } = setup()
    const phones = Array.from({ length: config.maxPlayers }, (_, n) => phone(n + 1))
    settle(network)
    const before = network.sent.length
    for (let step = 0; step < 10; step++) {
      for (const [n, each] of phones.entries()) each.choose({ type: 'name', name: `${n}-${step}` })
      network.flush()
      vi.advanceTimersByTime(100)
    }
    settle(network)
    const views = network.sent.slice(before).filter((m) => m.event === 'view')
    expect(views.length).toBeLessThanOrEqual((config.maxPlayers * 1600) / config.viewEveryMs)
    expect(phones[0].seen.state.view?.players.at(-1)?.name).toBe('7-9')
  })

  it('sends a phone nothing when nothing changed for it', () => {
    const { network, phones } = atWork()
    network.received.get(phones[1].device)?.splice(0)
    phones[0].send({ type: 'task' })
    settle(network)
    expect(network.received.get(phones[1].device)).toEqual([])
  })
})

describe('after a game', () => {
  it('plays again with the same players', () => {
    const { network, tv, host, players, phones } = atWork()
    vi.advanceTimersByTime(10 * 60_000)
    settle(network)
    expect(tv.state?.view.phase).toBe('result')
    host.playAgain()
    settle(network)
    expect(tv.state?.view.phase).toBe('lobby')
    expect(players()).toHaveLength(3)
    expect(phones[0].seen.state.view).toMatchObject({ phase: 'lobby', role: null })
  })

  it('tells a phone that was turned away to scan again too', () => {
    const { network, host, phone } = atWork()
    const late = phone(4)
    host.moveOut()
    host.stop()
    settle(network)
    expect(late.seen.state.refused?.reason).toBe('moved')
  })

  it('tells the phones of the old room to scan again', () => {
    const { network, host, phones } = atWork()
    host.moveOut()
    host.stop()
    network.flush()
    expect(phones[0].seen.state.refused?.reason).toBe('moved')
    const sent = network.sent.length
    vi.advanceTimersByTime(config.askEveryMs * 2)
    expect(network.sent).toHaveLength(sent)
  })
})

describe('what goes to the inbox, where anyone with the room code could listen', () => {
  const toInbox = (network: ReturnType<typeof fakeNetwork>, room: string) =>
    network.sent.filter((m) => m.topic === inboxTopic(room)).length

  /** Lets time pass with messages arriving as they are sent. */
  const pass = (network: ReturnType<typeof fakeNetwork>, ms: number) => {
    for (let passed = 0; passed < ms; passed += 500) {
      vi.advanceTimersByTime(500)
      network.flush()
    }
  }

  it('is nothing from a phone that is in, however long the game and also over a TV reload', () => {
    const { network, host, startTv, room, phones } = atWork()
    const joined = toInbox(network, room)
    pass(network, config.inboxAfterMs * 2)
    network.connection(phones[0].device, false)
    network.connection(phones[0].device, true)
    settle(network)
    host.stop()
    network.flush()
    pass(network, config.askEveryMs)
    startTv()
    pass(network, config.inboxAfterMs * 2)
    expect(toInbox(network, room)).toBe(joined)
    expect(phones[0].seen.state).toMatchObject({ connected: true, waiting: false })
  })

  it('is not needed for a reloaded TV to answer a question', () => {
    const { network, host, startTv, phone } = setup()
    const a = phone(1)
    host.stop()
    network.flush()
    const next = startTv()
    next.setLanguage('en')
    vi.advanceTimersByTime(config.viewEveryMs)
    network.drop()
    vi.advanceTimersByTime(config.askEveryMs)
    settle(network)
    expect(a.seen.state.view?.language).toBe('en')
  })

  it('seats a phone again that was removed while it was away', () => {
    const { network, host, room, players, phone } = setup()
    const a = phone(1)
    const joined = toInbox(network, room)
    network.connection(a.device, false)
    network.flush()
    host.remove(1)
    network.drop()
    network.connection(a.device, true)
    settle(network)
    expect(players()).toHaveLength(1)
    expect(toInbox(network, room)).toBe(joined)
  })

  it('is the secret again only when the TV has long not answered on the own channel', () => {
    const { network, host, startTv, room, players, phone } = setup()
    const a = phone(1)
    const joined = toInbox(network, room)
    network.connection(a.device, false)
    network.flush()
    host.remove(1)
    network.drop()
    // A reloaded TV has no channel for a removed player: only the inbox reaches it.
    host.stop()
    network.flush()
    startTv()
    network.connection(a.device, true)
    network.flush()
    vi.advanceTimersByTime(config.inboxAfterMs - 1000)
    settle(network)
    expect(toInbox(network, room)).toBe(joined)
    vi.advanceTimersByTime(config.joinRetryMs + 1000)
    settle(network)
    expect(players()).toHaveLength(1)
    expect(a.seen.state).toMatchObject({ connected: true, view: { id: 1 } })
  })
})

describe('what a phone sends while the TV is away', () => {
  const count = (network: ReturnType<typeof fakeNetwork>, event: string) =>
    network.sent.filter((m) => m.event === event).length

  it('sends a few at a time, so that a long wait does not end in a flood', () => {
    const { network, host, phones } = atWork()
    host.stop()
    network.flush()
    for (let n = 0; n < config.resendBatch * 3; n++) phones[0].send({ type: 'task' })
    const first = count(network, 'task')
    expect(first).toBe(config.resendBatch * 3)
    vi.advanceTimersByTime(config.resendMs)
    expect(count(network, 'task') - first).toBe(config.resendBatch)
  })

  it('holds one look and one vote, however often they are made', () => {
    const { network, host, phones } = atWork()
    vi.advanceTimersByTime(config.phaseMs.work + config.phaseMs.meeting)
    settle(network)
    host.stop()
    network.flush()
    phones[0].send({ type: 'vote', target: 2 })
    phones[0].send({ type: 'vote', target: 3 })
    expect(count(network, 'vote')).toBe(1)
    expect(phones[0].seen.state.pending).toEqual(['vote'])
  })

  it.each([
    ['another game', { game: 2 }],
    ['another round', { round: 2 }],
    ['another phase', { phase: 'meeting' }],
  ] as const)('drops what belongs to %s', (_, change) => {
    const { network, host, room, phones } = atWork()
    const [a] = phones
    host.stop()
    network.flush()
    a.send({ type: 'task' })
    expect(a.seen.state.pending).toEqual(['task'])
    const forger = network.device().open(playerTopic(room, secretOf(1)), quiet)
    forger.send('view', { ...a.seen.state.view, ...change })
    network.flush()
    expect(a.seen.state.pending).toEqual([])
  })

  it('drops a waiting vote once the TV says that this player has voted', () => {
    const { network, host, room, phones } = atWork()
    const [a] = phones
    vi.advanceTimersByTime(config.phaseMs.work + config.phaseMs.meeting)
    settle(network)
    host.stop()
    network.flush()
    a.send({ type: 'vote', target: 'skip' })
    const forger = network.device().open(playerTopic(room, secretOf(1)), quiet)
    forger.send('view', { ...a.seen.state.view, done: true })
    network.flush()
    expect(a.seen.state.pending).toEqual([])
  })
})

describe('the TV gathering views', () => {
  const views = (network: ReturnType<typeof fakeNetwork>) =>
    network.sent.filter((m) => m.event === 'view').length

  it('keeps one view waiting per phone, however much changes', () => {
    const { network, phone } = setup()
    const a = phone(1)
    const before = vi.getTimerCount()
    for (let n = 0; n < 10; n++) a.choose({ type: 'name', name: `n${n}` })
    network.flush()
    expect(vi.getTimerCount() - before).toBeLessThanOrEqual(1)
  })

  it('sends nothing more once it has stopped', () => {
    const { network, host, phone } = setup()
    const a = phone(1)
    a.choose({ type: 'size', size: 'large' })
    network.flush()
    // Too soon after the last one, so this view waits its turn.
    a.choose({ type: 'size', size: 'small' })
    network.flush()
    const before = views(network)
    host.stop()
    vi.advanceTimersByTime(config.viewEveryMs * 2)
    expect(views(network)).toBe(before)
  })

  it('sends each phone its view again when its own channel is back', () => {
    const { network, host, phone } = setup()
    const a = phone(1)
    network.received.get(a.device)?.splice(0)
    network.connection(host.device, false)
    network.connection(host.device, true)
    settle(network)
    expect(network.received.get(a.device)?.map((m) => m.event)).toContain('view')
  })

  it('takes a choice without an id, and keeps only a few ids of the others', () => {
    const { network, room, phone } = setup()
    const a = phone(1)
    const forger = network.device().open(playerTopic(room, secretOf(1)), quiet)
    forger.send('size', { size: 'large' })
    settle(network)
    expect(a.seen.state.view).toMatchObject({ size: 'large', seen: [] })
    for (let n = 0; n < config.resendBatch * 3; n++) forger.send('size', { size: 'small', id: `${n}` })
    settle(network)
    expect(a.seen.state.view?.seen).toHaveLength(config.resendBatch)
  })
})

describe('a new room', () => {
  const told = (network: ReturnType<typeof fakeNetwork>, topic: string) =>
    network.sent.filter((m) => m.event === 'refused' && m.topic === topic).length

  it('is not announced on a channel that is down', () => {
    const { network, host, room, phone } = setup()
    phone(1)
    network.connection(host.device, false)
    network.flush()
    host.moveOut()
    expect(told(network, playerTopic(room, secretOf(1)))).toBe(0)
  })

  it('is told once to a phone that was turned away and got a seat later', () => {
    const { network, host, room, phone, phones } = atWork()
    const late = phone(4)
    vi.advanceTimersByTime(10 * 60_000)
    host.playAgain()
    settle(network)
    vi.advanceTimersByTime(config.joinRetryMs)
    settle(network)
    expect(late.seen.state.view?.id).toBe(4)
    expect(phones).toHaveLength(3)
    const topic = playerTopic(room, secretOf(4))
    const before = told(network, topic)
    host.moveOut()
    expect(told(network, topic) - before).toBe(1)
  })
})

describe('what a phone holds back', () => {
  const sends = (network: ReturnType<typeof fakeNetwork>, event: string) =>
    network.sent.filter((m) => m.event === event).length

  /** A phone whose TV is gone, and a way to hand it a view as the TV would. */
  function alone(phase: 'lobby' | 'work' = 'lobby') {
    const working = phase === 'work' ? atWork() : null
    const made = working ?? setup()
    const a = working ? working.phones[0] : made.phone(1)
    made.host.stop()
    made.network.flush()
    const forger = made.network.device().open(playerTopic(made.room, secretOf(1)), quiet)
    const tell = (event: string, payload: object) => {
      forger.send(event, payload)
      made.network.flush()
    }
    /** What this phone alone has sent: the others go on asking. */
    const mine = () =>
      made.network.sent.filter(
        (m) => m.topic === playerTopic(made.room, secretOf(1)) && m.event !== 'view',
      ).length
    return { ...made, a, tell, mine }
  }

  it('drops a lobby choice once the game has started, but not a size', () => {
    const { network, a, tell } = alone()
    a.choose({ type: 'character', character: 5 })
    a.choose({ type: 'size', size: 'large' })
    tell('view', { ...a.seen.state.view, phase: 'work', game: 1, round: 1 })
    const [characters, sizes] = [sends(network, 'character'), sends(network, 'size')]
    vi.advanceTimersByTime(config.resendMs + 500)
    expect(sends(network, 'character')).toBe(characters)
    expect(sends(network, 'size')).toBe(sizes + 1)
  })

  it('sends only the latest choice of a kind again', () => {
    const { network, a } = alone()
    a.choose({ type: 'character', character: 2 })
    a.choose({ type: 'character', character: 6 })
    const before = sends(network, 'character')
    vi.advanceTimersByTime(config.resendMs + 500)
    expect(sends(network, 'character')).toBe(before + 1)
  })

  it('forgets what waited when the TV has no place for it', () => {
    const { a, tell } = alone('work')
    a.send({ type: 'task' })
    tell('refused', { reason: 'removed', language: 'sv' })
    expect(a.seen.state.pending).toEqual([])
  })

  it('says that it is connecting, not waiting for the TV, when its own connection is lost', () => {
    const { network, a, mine } = alone('work')
    a.send({ type: 'task' })
    vi.advanceTimersByTime(config.waitingAfterMs + 500)
    expect(a.seen.state.waiting).toBe(true)
    network.connection(a.device, false)
    network.flush()
    expect(a.seen.state).toMatchObject({ connected: false, waiting: false })
    const before = mine()
    vi.advanceTimersByTime(config.askEveryMs * 3)
    expect(mine()).toBe(before)
  })

  it('does nothing before the first view', () => {
    const network = fakeNetwork()
    const seen = { state: notJoined as PlayerState }
    const session = joinRoom(network.device(), 'ABCD', secretOf(1), (next) => (seen.state = next))
    network.flush()
    session.choose({ type: 'size', size: 'large' })
    vi.advanceTimersByTime(config.askEveryMs)
    expect(sends(network, 'size')).toBe(0)
    expect(seen.state.waiting).toBe(false)
  })

  it('does not vote again once the vote is in', () => {
    const { network, phones } = atWork()
    vi.advanceTimersByTime(config.phaseMs.work + config.phaseMs.meeting)
    settle(network)
    phones[0].send({ type: 'vote', target: 2 })
    settle(network)
    expect(phones[0].seen.state.view?.done).toBe(true)
    phones[0].send({ type: 'vote', target: 3 })
    expect(sends(network, 'vote')).toBe(1)
  })

  it('only joins again when it was removed, and with a connection', () => {
    const { network, host, phone } = setup()
    const a = phone(1)
    const state = a.seen.state
    a.rejoin()
    expect(a.seen.state).toBe(state)
    host.remove(1)
    settle(network)
    network.connection(a.device, false)
    network.flush()
    const before = network.sent.length
    a.rejoin()
    vi.advanceTimersByTime(config.joinRetryMs * 3)
    expect(network.sent).toHaveLength(before)
  })

  it('sends and asks nothing once it has left', () => {
    const { a, mine } = alone('work')
    a.send({ type: 'task' })
    a.leave()
    const before = mine()
    vi.advanceTimersByTime(config.inboxAfterMs * 2)
    expect(mine()).toBe(before)
  })
})
