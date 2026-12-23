// Goes through the lobby with a TV and three phones, each in its own browser context, and saves
// screenshots. Then fills the seats to see the screens for a full and a started game.
// Uses the Chrome already on this computer. Vite reads .env.local by itself.

import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { theme } from '../src/themes/workshop/theme.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const shots = fileURLToPath(new URL('../screenshots/', import.meta.url))
const phoneSize = { width: 360, height: 740 }
const tvSize = { width: 1920, height: 1080 }
const problems = []

async function open(browser, name, url, options) {
  const context = await browser.newContext(options)
  const page = await context.newPage()
  page.on('pageerror', (error) => problems.push(`${name}: ${error.message}`))
  await page.goto(url)
  return { name, page }
}

async function snap(devices, step) {
  for (const { name, page } of devices) await page.screenshot({ path: `${shots}${step}-${name}.png` })
}

function check(passed, what) {
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${what}`)
  if (!passed) process.exitCode = 1
}

/** True when the locator gets this many matches. */
async function settles(locator, count = 1) {
  try {
    await locator.nth(count - 1).waitFor({ timeout: 10_000 })
    return true
  } catch {
    return false
  }
}

const text = theme.texts.sv

async function fitsTv({ page }, what) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  check(height <= tvSize.height, `${what}: the TV fits in ${tvSize.height} px (${height})`)
}

async function play(browser, address) {
  const tv = await open(browser, 'tv', address, { viewport: tvSize })
  const roomCode = tv.page.getByTestId('room-code')
  const notConnected = tv.page.getByRole('img', { name: text.notConnected })
  try {
    await roomCode.or(notConnected).waitFor({ timeout: 20_000 })
  } catch {
    await snap([tv], '1')
    check(false, 'the TV got neither a room nor a "not connected" message: see screenshots/1-tv.png')
    return
  }

  const connected = await roomCode.isVisible()
  const room = connected ? await roomCode.innerText() : 'ABCD'
  const join = (n) =>
    open(browser, `phone${n}`, `${address}spela?rum=${room}`, {
      viewport: phoneSize,
      isMobile: true,
      hasTouch: true,
    })
  if (!connected) {
    const phone = await join(1)
    await phone.page.getByRole('img', { name: text.notConnected }).waitFor()
    await snap([tv, phone], '1')
    console.log('not connected: no Supabase keys, so the lobby was not tried')
    return
  }
  await fitsTv(tv, 'empty lobby')
  await snap([tv], '1-empty')

  const phones = []
  /** One at a time, so that phone 1 is player 1 and so on. */
  async function add(n) {
    const phone = await join(n)
    phones.push(phone)
    await phone.page.locator('[data-testid="size-medium"]:enabled').waitFor({ timeout: 20_000 })
    return phone
  }
  for (const n of [1, 2, 3]) {
    await add(n)
    check(true, `phone${n} joined`)
  }
  const [first, second, third] = phones
  const seats = tv.page.getByTestId('player')
  const online = tv.page.getByRole('img', { name: text.online })
  const away = tv.page.getByRole('img', { name: text.offline })
  const start = tv.page.locator('button.start')
  check(await settles(online, 3), 'the TV shows all three as connected')
  await snap([tv, ...phones], '2-joined')

  // Two phones pick the same character at once.
  const wanted = 'character-5'
  await Promise.all([first, second].map(({ page }) => page.getByTestId(wanted).tap()))
  const lock = `[data-testid="${wanted}"]:disabled`
  const own = `[data-testid="${wanted}"][aria-pressed="true"]`
  await first.page.locator(`${lock}, ${own}`).waitFor()
  await second.page.locator(`${lock}, ${own}`).waitFor()
  const winners = (await first.page.locator(own).count()) + (await second.page.locator(own).count())
  check(winners === 1, 'two phones picking the same character: one gets it, one sees it is taken')
  await snap([first, second], '3-same-character')

  const nameField = second.page.getByRole('textbox', { name: text.yourName })
  await nameField.fill('Ännu inte klar')
  check(
    await settles(seats.nth(1).getByText('Ännu inte kl')),
    'a name shows on the TV while it is still being typed',
  )
  await nameField.fill('')
  await nameField.blur()

  await third.page.getByRole('textbox', { name: text.yourName }).fill('Snöängel Åke')
  await third.page.getByRole('textbox', { name: text.yourName }).press('Enter')
  check(await settles(seats.nth(2).getByText('Snöängel Åke')), 'the new name shows on the TV')

  for (const size of ['small', 'large', 'medium']) {
    await third.page.getByTestId(`size-${size}`).tap()
    check(
      await settles(third.page.locator(`.phone[data-size="${size}"]`)),
      `phone 3 changes to ${size} at once`,
    )
    await snap([third], `4-${size}`)
    const width = await third.page.evaluate(() => document.documentElement.scrollWidth)
    check(width <= phoneSize.width, `${size} fits in ${phoneSize.width} px`)
  }

  await first.page.reload()
  await first.page.locator('[data-testid="size-medium"]:enabled').waitFor({ timeout: 20_000 })
  check((await seats.count()) === 3, 'a reloaded phone gets its player back, not a new one')

  await tv.page.reload()
  check(await settles(seats, 3), 'a reloaded TV keeps the players')
  check((await roomCode.innerText()) === room, 'a reloaded TV keeps the room')
  check(await settles(seats.nth(2).getByText('Snöängel Åke')), 'and their names')
  check(await settles(online, 3), 'and finds their phones again')

  // A second TV tab in the same browser, so in the same context.
  const other = { name: 'tv-second-tab', page: await tv.page.context().newPage() }
  other.page.on('pageerror', (error) => problems.push(`${other.name}: ${error.message}`))
  let otherConnections = 0
  other.page.on('websocket', (socket) => {
    if (socket.url().includes('/realtime/')) otherConnections += 1
  })
  await other.page.goto(address)
  const busy = other.page.getByRole('img', { name: text.alreadyOpen })
  check(await settles(busy), 'a second TV tab says that the game is already open')
  check(otherConnections === 0, 'and does not connect or host')
  await snap([other], '4-second-tab')

  const marks = tv.page.getByRole('button', { name: text.canBeSaboteur })
  await marks.first().click()
  await marks.first().click()
  check(await start.isDisabled(), 'start is off when only one can be the saboteur')
  await fitsTv(tv, 'two excluded')
  await snap([tv], '5-two-excluded')
  await tv.page.getByRole('button', { name: text.cannotBeSaboteur }).first().click()
  check(await start.isEnabled(), 'start is on when two can')

  await tv.page.getByRole('button', { name: 'English' }).click()
  const english = theme.texts.en.chooseCharacter
  check(
    await settles(second.page.getByRole('group', { name: english })),
    'the English switch changes the phones',
  )
  await snap([tv, second], '6-english')
  await tv.page.getByRole('button', { name: 'Svenska' }).click()

  await third.page.close()
  check(await settles(away), 'the TV shows the closed phone 3 as away')
  check((await online.count()) === 2, 'the other two are still connected')
  await snap([tv], '7-away')

  // Player 2 is still marked from above, and keeps that when joining again.
  check(
    await settles(seats.nth(1).getByRole('button', { name: text.cannotBeSaboteur })),
    'player 2 is marked as not the saboteur',
  )
  await seats.nth(1).getByRole('button', { name: text.remove }).click()
  const again = second.page.getByRole('button', { name: text.joinAgain })
  check(await settles(again), 'a removed player is told so')
  check((await seats.count()) === 2, 'and is gone from the TV')
  await snap([second], '8-removed')
  await again.tap()
  check(await settles(seats, 3), 'and can join again')

  check(
    await settles(seats.nth(1).getByRole('button', { name: text.cannotBeSaboteur })),
    'and is still marked as not the saboteur',
  )
  await seats.nth(1).getByRole('button', { name: text.cannotBeSaboteur }).click()

  phones.splice(2)
  for (const n of [4, 5, 6, 7, 8]) await add(n)
  check(await settles(seats, 8), 'eight players fit')
  const ninth = await join(9)
  check(await settles(ninth.page.getByText(text.full)), 'a ninth phone is told there is no room')
  await fitsTv(tv, 'eight players')
  await snap([tv, ninth, phones.at(-1)], '9-full')

  // The host makes room, and the waiting phone gets in by itself.
  await seats.last().getByRole('button', { name: text.remove }).click()
  const medium = ninth.page.locator('[data-testid="size-medium"]:enabled')
  check(await settles(medium), 'the waiting ninth phone gets the seat of a removed player')
  const tenth = await join(10)
  check(await settles(tenth.page.getByText(text.full)), 'and the next one is told there is no room')

  await start.click()
  check(await settles(tv.page.getByRole('heading', { name: text.gameStarted })), 'the game starts')
  check(await settles(tenth.page.getByText(text.started)), 'a waiting phone is told it has started')
  check(
    (await tv.page.getByRole('button', { name: text.canBeSaboteur }).count()) +
      (await tv.page.getByRole('button', { name: text.cannotBeSaboteur }).count()) ===
      0,
    'no marking is left on the TV',
  )
  await fitsTv(tv, 'started')
  await snap([tv, first, tenth], '10-started')

  await tv.page.close()
  check(
    await settles(other.page.getByRole('heading', { name: text.gameStarted })),
    'the second tab takes over when the first one closes',
  )
  check(
    await settles(other.page.getByRole('img', { name: text.online }), 7),
    'and finds the phones',
  )
  await other.page.reload()
  check(
    await settles(other.page.getByRole('heading', { name: text.gameStarted })),
    'the only TV tab, reloaded after the start, still has the game at once',
  )
  check(await settles(other.page.getByRole('img', { name: text.online }), 7), 'and its players')
  await other.page.getByRole('button', { name: text.newRoom }).click()
  check(await settles(other.page.getByTestId('room-code')), '"New room" opens a new lobby')
  check(
    (await other.page.getByTestId('room-code').innerText()) !== room &&
      (await other.page.getByTestId('player').count()) === 0,
    'with a new room code and nobody in it',
  )

  for (const { name, page } of [first, tenth]) {
    const width = await page.evaluate(() => document.documentElement.scrollWidth)
    check(width <= phoneSize.width, `${name} fits in ${phoneSize.width} px`)
  }
}

await mkdir(shots, { recursive: true })
const server = await createServer({ root, logLevel: 'error', server: { port: 5199 } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  await play(browser, server.resolvedUrls.local[0])
  check(problems.length === 0, `no errors on any screen${problems.length ? `: ${problems.join('; ')}` : ''}`)
} finally {
  await browser?.close()
  await server.close()
}
