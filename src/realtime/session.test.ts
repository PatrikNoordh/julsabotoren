import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { config } from '../game/config.ts'
import { fakeNetwork } from './fakeTransport.ts'
import { hostRoom, type HostState } from './host.ts'
import { joinRoom, type PlayerState } from './player.ts'
import { inboxTopic, playerTopic } from './room.ts'

const room = 'ABCD'
const secretOf = (n: number) => String(n).repeat(32)

function setup() {
  const network = fakeNetwork()
  const tvDevice = network.device()
  const tv = { state: { ready: false, players: [] } as HostState }
  const stopTv = hostRoom(tvDevice, room, (state) => (tv.state = state))

  function phone(n: number) {
    const device = network.device()
    const seen = { state: { connected: false, view: null } as PlayerState }
    const session = joinRoom(device, room, secretOf(n), (state) => (seen.state = state))
    network.flush()
    return { device, seen, ...session }
  }

  network.flush()
  return { network, tvDevice, tv, stopTv, phone }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('joining', () => {
  it('gives the phone a view and shows the player on the TV', () => {
    const { tv, phone } = setup()
    const a = phone(1)
    expect(a.seen.state).toEqual({ connected: true, view: { publicId: 1, taps: 0 } })
    expect(tv.state).toEqual({ ready: true, players: [{ publicId: 1, online: true, taps: 0 }] })
  })

  it('goes through an inbox that only the TV listens to', () => {
    const { network, tvDevice, phone } = setup()
    const a = phone(1)
    phone(2)
    expect(network.topics(tvDevice)).toContain(inboxTopic(room))
    expect(network.topics(a.device)).toEqual([playerTopic(room, secretOf(1))])
  })

  it('never lets one phone receive what belongs to another, and never says a secret in a view', () => {
    const { network, phone } = setup()
    const a = phone(1)
    const b = phone(2)
    b.tap()
    network.flush()
    for (const message of network.received.get(a.device) ?? []) {
      expect(message.topic).toBe(playerTopic(room, secretOf(1)))
    }
    const views = network.sent.filter((m) => m.event === 'view')
    expect(views.length).toBeGreaterThan(0)
    expect(JSON.stringify(views.map((m) => m.payload))).not.toMatch(/1{32}|2{32}/)
  })

  it('asks again until the TV is there', () => {
    const network = fakeNetwork()
    const seen = { state: { connected: false, view: null } as PlayerState }
    joinRoom(network.device(), room, secretOf(1), (state) => (seen.state = state))
    network.flush()
    expect(seen.state.view).toBeNull()

    hostRoom(network.device(), room, () => {})
    network.flush()
    vi.advanceTimersByTime(config.joinRetryMs)
    network.flush()
    expect(seen.state.view).toEqual({ publicId: 1, taps: 0 })
  })

  it('gives a phone that comes back the same player and its latest view', () => {
    const { network, tv, phone } = setup()
    const a = phone(1)
    a.tap()
    network.flush()
    a.leave()
    network.flush()
    expect(tv.state.players).toEqual([{ publicId: 1, online: false, taps: 1 }])

    const again = phone(1)
    expect(again.seen.state.view).toEqual({ publicId: 1, taps: 1 })
    expect(tv.state.players).toEqual([{ publicId: 1, online: true, taps: 1 }])
  })

  it('takes no more players than the game allows, and ignores a broken join', () => {
    const { network, tv, phone } = setup()
    const stranger = network.device()
    stranger.post(inboxTopic(room), 'join', { secret: 'nope' })
    stranger.post(inboxTopic(room), 'other', { secret: secretOf(1) })
    network.flush()
    expect(tv.state.players).toEqual([])

    for (let n = 0; n < config.maxPlayers; n++) phone(n)
    const extra = phone(9)
    expect(tv.state.players).toHaveLength(config.maxPlayers)
    expect(extra.seen.state.view).toBeNull()
  })
})

describe('tapping', () => {
  it('shows the tap on the TV and the answer on the phone', () => {
    const { network, tv, phone } = setup()
    const a = phone(1)
    a.tap()
    network.flush()
    expect(tv.state.players[0]?.taps).toBe(1)
    expect(a.seen.state.view?.taps).toBe(1)
  })

  it('counts a tap sent twice once, and ignores junk', () => {
    const { network, tv, phone } = setup()
    const a = phone(1)
    a.tap()
    network.flush()
    const tap = network.sent.find((m) => m.event === 'tap')
    const forger = network.device()
    const topic = playerTopic(room, secretOf(1))
    const channel = forger.open(topic, { onMessage: () => {}, onStatus: () => {} })
    channel.send('tap', tap?.payload as object)
    channel.send('tap', { id: 12 })
    channel.send('win', { id: 'x' })
    network.flush()
    expect(tv.state.players[0]?.taps).toBe(1)
  })

  it('reports nothing more once closed, so an old session cannot overwrite a new one', () => {
    const network = fakeNetwork()
    const onTv = vi.fn()
    const onPhone = vi.fn()
    const stopTv = hostRoom(network.device(), room, onTv)
    const session = joinRoom(network.device(), room, secretOf(1), onPhone)
    network.flush()
    onTv.mockClear()
    onPhone.mockClear()

    session.leave()
    stopTv()
    network.flush()
    expect(onTv).not.toHaveBeenCalled()
    expect(onPhone).not.toHaveBeenCalled()
  })

  it('stops listening when the TV closes', () => {
    const { network, tvDevice, stopTv } = setup()
    stopTv()
    expect(network.topics(tvDevice)).toEqual([])
  })
})
