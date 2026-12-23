// Goes through the lobby with a TV and three phones, each in its own browser context, and saves
// screenshots. Then fills the seats to see the screens for a full and a started game. Then plays
// whole games with short phase times. Uses the Chrome already on this computer. Vite reads
// .env.local by itself.

import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { config } from '../src/game/config.ts'
import { theme } from '../src/themes/workshop/theme.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const shots = fileURLToPath(new URL('../screenshots/', import.meta.url))
const phoneSize = { width: 360, height: 740 }
const tvSize = { width: 1920, height: 1080 }
const problems = []

/** Only for this run: src/game/config.ts keeps the real times. */
const times = { role: 25_000, work: 50_000, meeting: 9_000, vote: 20_000, reveal: 7_000 }
const shortTimes = {
  name: 'short-times',
  transform(code, id) {
    if (!id.endsWith('/src/game/config.ts')) return null
    return `${code}\nObject.assign(config.phaseMs, ${JSON.stringify(times)})\n`
  },
}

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
  check(await settles(tv.page.locator('.game[data-phase="role"]')), 'the game starts')
  check(await settles(tenth.page.getByText(text.started)), 'a waiting phone is told it has started')
  check(
    (await tv.page.getByRole('button', { name: text.canBeSaboteur }).count()) +
      (await tv.page.getByRole('button', { name: text.cannotBeSaboteur }).count()) ===
      0,
    'no marking is left on the TV',
  )
  await fitsTv(tv, 'started')
  await snap([tv, first, tenth], '10-started')
  return true
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function reaches(devices, phase, timeout = 60_000) {
  const found = await Promise.all(
    devices.map(({ page }) =>
      page
        .locator(`[data-phase="${phase}"]`)
        .waitFor({ timeout })
        .then(() => true, () => false),
    ),
  )
  return found.every(Boolean)
}

/** Every screen is as large as it should be: nothing to scroll to. */
async function fits(tv, phones, what) {
  await fitsTv(tv, what)
  for (const { name, page } of phones) {
    const size = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
    }))
    check(
      size.width <= phoneSize.width && size.height <= phoneSize.height,
      `${what}: ${name} fits the screen (${size.width} x ${size.height})`,
    )
  }
}

/** Holds the role button, as a finger does, and returns what was shown. */
async function look({ page }, shot) {
  const button = page.getByTestId('hold')
  await button.hover()
  await page.mouse.down()
  const role = await page.locator('[data-role]').getAttribute('data-role')
  await sleep(900)
  if (shot) await page.screenshot({ path: `${shots}${shot}` })
  await page.mouse.up()
  return role
}

async function openPresent({ page }) {
  const present = page.locator('[data-testid="present"]:enabled')
  await present.waitFor()
  for (let tap = 0; tap < config.presentTaps.normal; tap++) {
    await page.getByTestId('present').click({ force: true })
  }
}

const count = async ({ page }) => Number(await page.getByTestId('sleigh-count').innerText())
const seconds = async ({ page }) => Number(await page.locator('.countdown .seconds').innerText())

async function until(read, wanted, timeout = 15_000) {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    if ((await read()) === wanted) return true
    await sleep(200)
  }
  return false
}

const globe = ({ page }) => page.getByTestId('globe')
const waitLeft = async (phone) => Number(await globe(phone).locator('.seconds').innerText())

/** Holds a finger on the screen from before the vote buttons are there, and lifts it on one. */
async function restingFinger({ page }, at) {
  const cdp = await page.context().newCDPSession(page)
  await page.evaluate(() => {
    window.clicked = []
    document.addEventListener(
      'click',
      (event) => window.clicked.push(event.target.closest('button')?.dataset.testid),
      true,
    )
  })
  const x = at.x + at.width / 2
  const y = at.y + at.height / 2
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  return {
    async lift() {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await sleep(500)
      await cdp.detach()
      return page.evaluate(() => window.clicked)
    },
  }
}

/** `ids` are the public ids of the phones, when some have left. */
async function vote(phones, target, ids) {
  for (const [index, { page }] of phones.entries()) {
    const id = ids?.[index] ?? index + 1
    const choice = target === undefined || target === id ? 'skip' : target
    await page.getByTestId(`vote-${choice}`).tap()
  }
}

/** Two games: the elves vote out the saboteur, then the saboteur wins with a phone gone. */
async function games(browser, address) {
  const context = await browser.newContext({ viewport: tvSize })
  const openTv = async () => {
    const page = await context.newPage()
    page.on('pageerror', (error) => problems.push(`tv: ${error.message}`))
    await page.goto(address)
    return { name: 'tv', page }
  }
  let tv = await openTv()
  const room = await tv.page.getByTestId('room-code').innerText()
  const phones = []
  for (const n of [1, 2, 3]) {
    const phone = await open(browser, `phone${n}`, `${address}spela?rum=${room}`, {
      viewport: phoneSize,
      isMobile: true,
      hasTouch: true,
    })
    await phone.page.locator('[data-testid="size-medium"]:enabled').waitFor({ timeout: 20_000 })
    phones.push(phone)
  }
  const [first, second, third] = phones
  const everyone = () => [tv, ...phones]
  await second.page.getByTestId('size-large').tap()
  await third.page.getByRole('textbox', { name: text.yourName }).fill('Snöängel Åke')
  await third.page.getByRole('textbox', { name: text.yourName }).press('Enter')
  await tv.page.getByText('Snöängel Åke').waitFor()
  check(
    await settles(tv.page.getByRole('img', { name: text.online }), 3),
    'the TV shows all three as connected',
  )

  // Round 1
  await tv.page.locator('button.start').click()
  check(await reaches(everyone(), 'role'), 'round 1: every screen shows the role phase')
  await snap(everyone(), '11-role')
  await fits(tv, phones, 'role')
  const covered = await Promise.all(phones.map(({ page }) => page.getByTestId('hold').innerHTML()))
  check(new Set(covered).size === 1, 'until held, the role button is the same on every phone')

  const left = await seconds(tv)
  check(left <= times.role / 1000, 'the short times of this run are in use')
  await sleep(3000)
  await tv.page.reload()
  check(await reaches([tv], 'role'), 'a TV reloaded in the role phase is still in it')
  check(
    await until(async () => (await seconds(tv)) <= left - 2, true),
    'and its timer goes on from where it was',
  )
  await first.page.reload()
  check(await reaches([first], 'role'), 'a phone reloaded in the role phase comes back to it')

  await first.page.getByTestId('hold').tap()
  await sleep(1500)
  check(
    (await tv.page.locator(`.players [aria-label="${text.done}"]`).count()) === 0,
    'a brush of the role button does not count as looking',
  )
  await first.page.getByTestId('hold').hover()
  await first.page.mouse.down()
  await first.page.locator('[data-role]').waitFor()
  await first.page.evaluate(() => window.dispatchEvent(new Event('blur')))
  check(await until(() => first.page.locator('[data-role]').count(), 0, 2000), 'leaving the app hides the role')
  await first.page.mouse.up()
  const roles = [await look(first, '12-held-phone1.png'), await look(second, '12-held-phone2.png')]
  check(await settles(tv.page.locator('.players [role="img"]'), 2), 'the TV ticks who has looked')
  check(
    (await first.page.locator('[data-role]').count()) === 0,
    'the role is hidden as soon as the button is let go',
  )
  await snap([tv, first], '13-two-looked')
  roles.push(await look(third, '12-held-phone3.png'))
  check(
    roles.filter((role) => role === 'saboteur').length === 1,
    'exactly one phone is the saboteur',
  )
  const saboteur = roles.indexOf('saboteur') + 1

  check(await reaches(everyone(), 'work', 10_000), 'work starts as soon as everyone has looked')
  await snap(everyone(), '14-work')
  await fits(tv, phones, 'work')
  for (const phone of phones) await openPresent(phone)
  check(await until(() => count(tv), 3), 'three opened presents are in the sleigh')
  await snap(everyone(), '15-presents')

  await second.page.reload()
  check(await reaches([second], 'work'), 'a phone reloaded at work comes back to it')
  const before = await seconds(tv)
  await tv.page.reload()
  check(await reaches([tv], 'work'), 'a TV reloaded at work goes on')
  check(await until(() => count(tv), 3), 'with the same sleigh')
  check((await seconds(tv)) <= before, 'and no more time than it had')

  // The TV is gone for a while.
  await tv.page.close()
  await openPresent(first)
  check(
    await settles(first.page.getByText(text.waitingForTv)),
    'a phone says that it waits for the TV',
  )
  await snap([first], '16-waiting')
  tv = await openTv()
  check(await reaches([tv], 'work'), 'the TV is back in the same game')
  check(await until(() => count(tv), 4), 'the present opened meanwhile arrives')
  await sleep(5000)
  check((await count(tv)) === 4, 'and only once')

  const elfPhone = phones[saboteur % 3]
  const saboteurPhone = phones[saboteur - 1]
  const buttons = await Promise.all(phones.map((phone) => globe(phone).evaluate((b) => b.outerHTML)))
  check(new Set(buttons).size === 1, 'every phone has the same snow globe')
  await globe(elfPhone).tap()
  check(await globe(elfPhone).isDisabled(), 'an elf’s globe waits after a tap')
  await snap([elfPhone], '16b-elf-globe')
  await sleep(config.sabotage.delayMs.max + 1500)
  check((await count(tv)) === 4, 'and nothing happens to the sleigh')
  check((await tv.page.getByTestId('crash').count()) === 0, 'or on the TV')

  await globe(saboteurPhone).tap()
  check(await globe(saboteurPhone).isDisabled(), 'the saboteur’s globe waits the same way')
  const left1 = await waitLeft(saboteurPhone)
  check(left1 >= config.sabotage.waitMs / 1000 - 1, `with the whole wait ahead (${left1} s)`)
  await snap([saboteurPhone], '16c-saboteur-globe')
  // The TV is reloaded while the drop waits.
  await tv.page.reload()
  check(await reaches([tv], 'work'), 'a TV reloaded while a drop waits goes on')
  check(await until(() => count(tv), 0, 9000), 'and the sleigh drops, to nothing but not below')
  check(await settles(tv.page.getByTestId('crash')), 'with something to see on the TV')
  await snap([tv], '16d-drop')
  await saboteurPhone.page.reload()
  check(await reaches([saboteurPhone], 'work'), 'the saboteur’s phone is reloaded')
  check(
    (await globe(saboteurPhone).isDisabled()) && (await waitLeft(saboteurPhone)) < left1,
    'and its globe still waits, with less left',
  )
  await openPresent(elfPhone)
  check(await until(() => count(tv), 1), 'the elves go on filling the sleigh')

  check(await reaches(everyone(), 'meeting'), 'the meeting follows when the time is up')
  check(
    await settles(tv.page.getByText(text.roundPresents.replace('{n}', '5'))),
    'the TV tells what happened in the round',
  )
  check(
    await settles(tv.page.getByText(text.roundSabotages.replace('{n}', '1'))),
    'and that there was one sabotage, of two taps on the globe',
  )
  await snap(everyone(), '17-meeting')
  await fits(tv, phones, 'meeting')
  await third.page.reload()
  check(await reaches([third], 'meeting'), 'a phone reloaded in the meeting comes back to it')
  await tv.page.reload()
  check(await reaches([tv], 'meeting'), 'and so does the TV')

  check(await reaches(everyone(), 'vote'), 'then the vote')
  await snap(everyone(), '18-vote')
  await fits(tv, phones, 'vote')
  const skipAt = await first.page.getByTestId('vote-skip').boundingBox()
  await first.page.getByTestId('vote-skip').tap()
  check(await settles(first.page.getByText(text.voteIn)), 'a phone shows that the vote is in')
  await first.page.reload()
  check(await settles(first.page.getByText(text.voteIn)), 'also after a reload')
  await tv.page.reload()
  check(await reaches([tv], 'vote'), 'a TV reloaded in the vote goes on')
  await snap([tv, first], '19-voted')
  await second.page.getByTestId('vote-skip').tap()
  await third.page.getByTestId('vote-skip').tap()
  check(await reaches(everyone(), 'reveal', 8_000), 'the vote ends when everyone has voted')
  await sleep(2500)
  await snap(everyone(), '20-reveal-nobody')
  await fits(tv, phones, 'reveal')
  await second.page.reload()
  check(await reaches([second], 'reveal'), 'a phone reloaded at the reveal comes back to it')

  // Round 2: the same roles, and the saboteur is voted out.
  check(await reaches(everyone(), 'role'), 'round 2 follows')
  const again = []
  for (const phone of phones) again.push(await look(phone))
  check(again.join() === roles.join(), 'every phone has the same role as before, after reloads')
  check(await reaches(everyone(), 'meeting', 80_000), 'round 2 reaches the meeting')
  const finger = await restingFinger(first, skipAt)
  check(await reaches(everyone(), 'vote'), 'round 2 reaches the vote')
  const clicked = await finger.lift()
  check(clicked.includes('vote-skip'), 'a resting finger lifts on a vote button, which clicks')
  check(
    (await first.page.getByTestId('vote-skip').count()) === 1,
    'and no vote is cast by it',
  )
  await vote(phones, saboteur)
  check(await reaches(everyone(), 'reveal', 8_000), 'and the reveal')
  await tv.page.reload()
  check(await reaches([tv], 'reveal'), 'a TV reloaded at the reveal goes on')
  await sleep(2500)
  await snap(everyone(), '21-reveal-saboteur')
  await fits(tv, phones, 'reveal with a name')
  check(await reaches(everyone(), 'result'), 'the game ends when the saboteur is voted out')
  check(await settles(tv.page.getByText(text.elvesWin)), 'and the elves have won')
  await sleep(2500)
  await snap(everyone(), '22-result-elves')
  await fits(tv, phones, 'result')
  await tv.page.reload()
  check(await reaches([tv], 'result'), 'a TV reloaded at the result keeps it')
  await first.page.reload()
  check(await reaches([first], 'result'), 'and so does a phone')

  // Game 2: an elf is gone for good, the saboteur uses the globe, and everyone skips.
  await tv.page.getByTestId('play-again').click()
  check(await settles(tv.page.getByTestId('player'), 3), '"Play again" keeps the players')
  await snap([tv, first], '23-lobby-again')
  await tv.page.locator('button.start').click()
  check(await reaches(everyone(), 'role'), 'the second game starts')
  const roles2 = []
  for (const phone of phones) roles2.push(await look(phone))
  const saboteur2 = roles2.indexOf('saboteur') + 1
  const gone = saboteur2 === 3 ? 2 : 3
  const ids = [1, 2, 3].filter((id) => id !== gone)
  const left2 = ids.map((id) => phones[id - 1])
  const sabotaging = phones[saboteur2 - 1]
  check(await reaches(everyone(), 'work', 10_000), 'the second game reaches work')
  for (let n = 0; n < 5; n++) for (const phone of left2) await openPresent(phone)
  check(await until(() => count(tv), 10), 'ten presents are in the sleigh')
  await phones[gone - 1].page.close()
  await globe(sabotaging).tap()
  check(await until(() => count(tv), 2, 9000), 'the saboteur’s globe takes eight of them')
  await snap([tv, ...left2], '24-sabotaged')
  for (let round = 1; round <= config.rounds; round++) {
    if (round > 1) {
      check(await reaches([tv, ...left2], 'role'), `game 2, round ${round}: role`)
      for (const phone of left2) await look(phone)
      check(await reaches([tv, ...left2], 'work', 40_000), `round ${round}: work`)
      await globe(sabotaging).tap()
    }
    check(await reaches([tv, ...left2], 'vote', 90_000), `round ${round}: the timers go on to the vote`)
    if (round === 1) await snap([tv], '24b-one-away')
    await vote(left2, undefined, ids)
    check(await reaches([tv, ...left2], 'reveal', 40_000), `round ${round}: and to the reveal`)
  }
  check(await reaches([tv, ...left2], 'result'), 'a player gone for good does not stop the game')
  check(await settles(tv.page.getByText(text.saboteurWins)), 'and the saboteur has won')
  await sleep(2500)
  await snap([tv, ...left2], '25-result-saboteur')
  await fits(tv, left2, 'result, saboteur')

  await tv.page.getByRole('button', { name: text.newRoom }).click()
  check(await settles(tv.page.getByTestId('room-code')), '"New room" opens a new lobby')
  check(
    (await tv.page.getByTestId('room-code').innerText()) !== room &&
      (await tv.page.getByTestId('player').count()) === 0,
    'with a new room code and nobody in it',
  )
  for (const { name, page } of left2) {
    check(await settles(page.getByText(text.moved)), `${name} is told to scan again`)
  }
  await snap(left2, '26-moved')
  await context.close()
}

await mkdir(shots, { recursive: true })
const server = await createServer({
  root,
  logLevel: 'error',
  server: { port: 5199 },
  plugins: [shortTimes],
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const address = server.resolvedUrls.local[0]
  if (await play(browser, address)) {
    for (const context of browser.contexts()) await context.close()
    await games(browser, address)
  }
  check(problems.length === 0, `no errors on any screen${problems.length ? `: ${problems.join('; ')}` : ''}`)
} finally {
  await browser?.close()
  await server.close()
}
