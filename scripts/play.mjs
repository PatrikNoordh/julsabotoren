// Plays with a TV and three phones, each in its own browser context, and saves screenshots.
// Uses the Chrome already on this computer. Vite reads .env.local by itself.

import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { theme } from '../src/themes/workshop/theme.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const shots = fileURLToPath(new URL('../screenshots/', import.meta.url))
const phoneSize = { width: 360, height: 740 }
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

async function shows(locator, expected) {
  try {
    await locator.filter({ hasText: new RegExp(`^${expected}$`) }).waitFor({ timeout: 10_000 })
    return true
  } catch {
    return false
  }
}

async function settles(locator, count) {
  try {
    await locator.nth(count - 1).waitFor({ timeout: 10_000 })
    return true
  } catch {
    return false
  }
}

async function play(browser, address) {
  const tv = await open(browser, 'tv', address, { viewport: { width: 1280, height: 720 } })
  const roomCode = tv.page.getByTestId('room-code')
  const notConnected = tv.page.getByRole('img', { name: theme.texts.sv.notConnected })
  try {
    await roomCode.or(notConnected).waitFor({ timeout: 20_000 })
  } catch {
    await snap([tv], '1')
    check(false, 'the TV got neither a room nor a "not connected" message: see screenshots/1-tv.png')
    return
  }

  const connected = await roomCode.isVisible()
  const room = connected ? await roomCode.innerText() : 'ABCD'
  const phones = []
  for (const n of [1, 2, 3]) {
    phones.push(
      await open(browser, `phone${n}`, `${address}spela?rum=${room}`, {
        viewport: phoneSize,
        isMobile: true,
        hasTouch: true,
      }),
    )
    // One at a time, so that phone 1 is player 1 and phone 3 is player 3.
    if (connected) {
      const { name, page } = phones[n - 1]
      await page.getByTestId('tap').and(page.locator(':enabled')).waitFor({ timeout: 20_000 })
      check(true, `${name} joined`)
    }
  }
  const everyone = [tv, ...phones]

  if (!connected) {
    for (const { page } of phones) await page.getByRole('img', { name: theme.texts.sv.notConnected }).waitFor()
    await snap(everyone, '1')
    console.log('not connected: no Supabase keys, so no tap was tried')
    return
  }

  const online = tv.page.getByRole('img', { name: theme.texts.sv.online })
  const joinedAt = Date.now()
  check(await settles(online, 3), 'the TV shows all three as connected')
  console.log(`     (${Date.now() - joinedAt} ms after the last phone joined)`)
  await snap(everyone, '1')

  const [first] = phones
  await first.page.getByTestId('tap').tap()
  await first.page.getByTestId('tap').tap()
  const onTv = tv.page.getByTestId('player').getByTestId('taps')
  check(await shows(onTv.first(), 2), "phone 1's two taps show on the TV")
  check(await shows(first.page.getByTestId('taps'), 2), "the TV's answer shows on phone 1")
  check(await shows(phones[1].page.getByTestId('taps'), 0), 'phone 2 is not changed by them')
  await snap(everyone, '2')

  await first.page.reload()
  check(await shows(first.page.getByTestId('taps'), 2), 'a reloaded phone gets its player back')
  check((await tv.page.getByTestId('player').count()) === 3, 'the TV has three players')

  for (const { name, page } of phones) {
    const width = await page.evaluate(() => document.documentElement.scrollWidth)
    check(width <= phoneSize.width, `${name} fits in ${phoneSize.width} px`)
  }
  await snap(everyone, '3')

  // The reloaded phone 1 is briefly away too, so look at phone 3's own card.
  check(await settles(online, 3), 'the TV shows all three as connected again')
  const cards = tv.page.getByTestId('player')
  await phones[2].page.close()
  const closedAt = Date.now()
  const away = cards.nth(2).getByRole('img', { name: theme.texts.sv.offline })
  check(await settles(away, 1), 'the TV shows the closed phone 3 as away')
  console.log(`     (${Date.now() - closedAt} ms after it closed)`)
  check((await online.count()) === 2, 'the other two are still connected')
  await snap([tv], '4')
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
