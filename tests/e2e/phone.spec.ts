import { expect, type Page, type Route, test } from '@playwright/test'
import { eraseSheet } from './ways.ts'

type Copies = Record<string, string>
/** Stands in for the iPhone app and the person's iCloud, which this browser cannot reach. */
async function phone(page: Page, copies: Copies = {}, broken = false) {
  const orders: unknown[] = []
  await page.exposeFunction('noteOrder', (order: unknown) => void orders.push(order))
  await page.exposeFunction('askCloud', (order: { do: string; key: string; value: string }) => {
    if (order.do === 'read') return { ...copies }
    copies[order.key] = order.value
    return true
  })
  await page.addInitScript((fails) => {
    const answer = (name: string) => ({
      postMessage(order: unknown) {
        if (fails) throw new Error('No answer')
        return Reflect.get(window, name)(order)
      },
    })
    const messageHandlers = { shell: answer('noteOrder'), cloud: answer('askCloud') }
    Object.defineProperty(window, 'webkit', { value: { messageHandlers } })
  }, broken)
  return { orders, copies }
}
const root = (page: Page, side: string) =>
  page.evaluate((name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim(), side)

test('the iPhone app hears the look of the page and feels what is tapped', async ({ page }) => {
  const { orders } = await phone(page)
  await page.goto('/#/explore')
  await expect.poll(() => orders[0]).toMatch(/^look:system:#[0-9a-f]{6}$/i)
  await page.getByRole('link', { name: 'Home' }).click()
  await expect.poll(() => orders).toContain('touch:tick')
  // The knock comes with the touch, a moment before the page has turned.
  await expect(page.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
  const taps = orders.filter((order) => order === 'touch:tick').length
  await page.locator('.tab-link[aria-current]').click()
  expect(orders.filter((order) => order === 'touch:tick')).toHaveLength(taps)
  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'dark'
  })
  await expect.poll(() => orders.at(-1)).toMatch(/^look:dark:/)
})
test('a tap on the status bar brings the page back to its top', async ({ page }) => {
  await phone(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/explore')
  const box = page.locator('.page-scroll').first()
  await expect(page.locator('.search')).toBeVisible()
  await box.evaluate((node) => node.scrollTo(0, 500))
  await expect.poll(() => box.evaluate((node) => node.scrollTop)).toBeGreaterThan(0)
  await page.evaluate(() => document.dispatchEvent(new Event('scroll-top')))
  await expect.poll(() => box.evaluate((node) => node.scrollTop)).toBe(0)
})
test('an app that fails leaves the page as it is', async ({ page }) => {
  const errors: Error[] = []
  page.on('pageerror', (error) => errors.push(error))
  await phone(page, {}, true)
  await page.goto('/#/explore')
  await page.locator('.tab-link:not([aria-current])').first().click()
  await expect(page.locator('.tab-link[aria-current]')).toBeVisible()
  expect(errors).toEqual([])
})
test('a second device takes over the saved recipes and choices, and adds its own', async ({ page }) => {
  const at = Date.now() - 1000
  const [first] = await page.request.get('/v1/recipes').then((reply) => reply.json())
  const saves: string[] = []
  page.on('request', (request) => {
    if (/bookmarks\/./.test(request.url()))
      saves.push(`${request.method()} ${request.url().split('/').at(-1)}`)
  })
  const items = { [first.id]: { version: first.version, at, on: true } }
  const { copies } = await phone(page, {
    saved: JSON.stringify({ since: 0, items }),
    language: JSON.stringify({ at, value: 'it' }),
    theme: JSON.stringify({ at, value: 'dark' }),
    accent: JSON.stringify({ at, value: 'not a colour' }),
  })
  await page.goto('/#/explore')
  await expect(page.locator('html')).toHaveAttribute('lang', 'it')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect.poll(() => saves).toEqual([`PUT ${first.id}`])
  // The person changes their mind here, and the copy follows.
  await page.goto(`/#/recipe/${first.id}`)
  await page.getByRole('button', { name: 'Mi piace questo piatto' }).click()
  await expect.poll(() => JSON.parse(copies.saved ?? '{}').items?.[first.id]?.on).toBe(false)
})
test('forgetting the profile also empties the copy, and it does not come back', async ({ page }) => {
  const [first] = await page.request.get('/v1/recipes').then((reply) => reply.json())
  const items = { [first.id]: { version: first.version, at: Date.now() - 1000, on: true } }
  const { copies } = await phone(page, { saved: JSON.stringify({ since: 0, items }) })
  await page.goto(`/#/recipe/${first.id}`)
  // Without a graphics chip the 3D dish holds the page up while it starts, and the heart is drawn
  // after it. The server has the save long before that.
  await expect(page.getByRole('button', { name: 'Love this dish' })).toHaveAttribute('aria-pressed', 'true', {
    timeout: 30_000,
  })
  const sheet = await eraseSheet(page)
  await sheet.getByRole('button', { name: 'Erase it' }).click()
  await expect.poll(() => JSON.parse(copies.saved ?? '{}').items).toEqual({})
  // The app starts again at the last press. Going elsewhere before that would be cut short by it.
  const again = page.waitForEvent('load')
  await sheet.getByRole('button', { name: 'Start again' }).click()
  await again
  // The app starts again from Home, so the same recipe is opened once more.
  await expect(page).toHaveURL(/\/#\/$/)
  await page.goto(`/#/recipe/${first.id}`)
  await expect(page.getByRole('button', { name: 'Love this dish' })).toHaveAttribute('aria-pressed', 'false')
  await page.waitForTimeout(2000)
  await expect(page.getByRole('button', { name: 'Love this dish' })).toHaveAttribute('aria-pressed', 'false')
})
test('erasing empties iCloud at once, though the server never answers and the app is closed meanwhile', async ({
  page,
  context,
}) => {
  const [first] = await page.request.get('/v1/recipes').then((reply) => reply.json())
  const { copies } = await phone(page)
  await page.goto(`/#/recipe/${first.id}`)
  const heart = page.getByRole('button', { name: 'Love this dish' })
  await expect(heart).toBeVisible({ timeout: 30_000 })
  await heart.click()
  // Without a graphics chip the 3D dish holds the page up while it starts, and the copy follows after.
  await expect
    .poll(() => JSON.parse(copies.saved ?? '{}').items?.[first.id]?.on, { timeout: 30_000 })
    .toBe(true)
  const sheet = await eraseSheet(page)
  // The server takes the request and never answers it.
  const unanswered: Route[] = []
  await page.route('**/v1/demo', (route) =>
    route.request().method() === 'DELETE' ? void unanswered.push(route) : route.continue(),
  )
  await sheet.getByRole('button', { name: 'Erase it' }).click()
  await expect(sheet.locator('.erase-said')).toContainText('Telling Kucino’s server')
  // The person takes the app for stuck and closes it, three seconds in.
  await page.waitForTimeout(3000)
  expect(JSON.parse(copies.saved ?? '{}').items).toEqual({})
  // With the app the connection goes too: the request is lost, not delivered late.
  for (const route of unanswered) await route.abort()
  await page.close()
  // The next start, with the same iCloud and a server that answers again.
  const next = await context.newPage()
  await phone(next, copies)
  await next.goto('/')
  await expect(next.getByRole('heading', { name: 'How do you eat?' })).toBeVisible()
  for (const name of ['Skip', 'No allergies', 'All countries'])
    await next.getByRole('button', { name }).click()
  await next.goto(`/#/recipe/${first.id}`)
  const after = next.getByRole('button', { name: 'Love this dish' })
  await expect(after).toHaveAttribute('aria-pressed', 'false', { timeout: 30_000 })
  await next.waitForTimeout(2500)
  await expect(after).toHaveAttribute('aria-pressed', 'false')
  expect(JSON.parse(copies.saved ?? '{}').items).toEqual({})
})
test('an iCloud that could not be emptied at the erasing is emptied at the next start, before it is read', async ({
  page,
}) => {
  const [first] = await page.request.get('/v1/recipes').then((reply) => reply.json())
  const erased = Date.now() - 60_000
  const items = { [first.id]: { version: first.version, at: erased - 60_000, on: true } }
  // What is left when the app was closed before iCloud answered: the old copy, and the note.
  const { copies } = await phone(page, { saved: JSON.stringify({ since: 0, items }) })
  await page.addInitScript((at) => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', 'yes')
    localStorage.setItem('kucino-cloud-empty', String(at))
  }, erased)
  const saves: string[] = []
  page.on('request', (request) => {
    if (/bookmarks\/./.test(request.url())) saves.push(request.method())
  })
  await page.goto(`/#/recipe/${first.id}`)
  await expect.poll(() => JSON.parse(copies.saved ?? '{}')).toEqual({ since: erased, items: {} })
  await expect.poll(() => page.evaluate(() => localStorage.getItem('kucino-cloud-empty'))).toBeNull()
  const heart = page.getByRole('button', { name: 'Love this dish' })
  await expect(heart).toHaveAttribute('aria-pressed', 'false', { timeout: 30_000 })
  await page.waitForTimeout(2500)
  await expect(heart).toHaveAttribute('aria-pressed', 'false')
  expect(saves).toEqual([])
})
test('nothing of the planner or the meat choice ever reaches iCloud', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('kucino-plan', JSON.stringify({ avoid: ['peanut'], budget: 437, adults: 3 }))
    localStorage.setItem('kucino-ui-meat', 'beef')
    localStorage.setItem('kucino-ui-theme', 'dark')
  })
  const { copies } = await phone(page)
  await page.goto('/')
  // The theme does go, which shows the copy ran and what it chose to leave behind.
  await expect.poll(() => copies.theme).toBeTruthy()
  expect(Object.keys(copies).sort()).toEqual(['theme'])
  for (const kept of ['peanut', '437', 'beef', 'adults']) expect(JSON.stringify(copies)).not.toContain(kept)
})
test('the Android app gives the page its edges over a private channel', async ({ page }) => {
  await page.goto('/#/explore')
  // A window or a frame that uses the same words is not the app.
  await page.evaluate(() => {
    window.postMessage('kucino-shell', '*', [new MessageChannel().port2])
  })
  await expect.poll(() => page.evaluate(() => 'KucinoVoice' in window)).toBe(false)
  await page.evaluate(() => {
    const { port1, port2 } = new MessageChannel()
    const said: unknown[] = []
    port1.onmessage = ({ data }) => {
      said.push(data)
      if (data === 'edges') {
        port1.postMessage('edges:0.00,24.00,0.00,oops')
        port1.postMessage('edges:0.00,31.50,0.00,16.00')
      }
    }
    Object.defineProperty(window, 'said', { value: said })
    // What Android's postWebMessage looks like to the page: no window and no origin.
    window.dispatchEvent(new MessageEvent('message', { data: 'kucino-shell', ports: [port2] }))
  })
  await expect.poll(() => root(page, '--top')).toBe('31.50px')
  expect(await root(page, '--bottom')).toBe('16.00px')
  await page.evaluate(() => window.KucinoVoice?.post('{"do":"pause"}'))
  await expect.poll(() => page.evaluate(() => Reflect.get(window, 'said'))).toContain('{"do":"pause"}')
})
test('a browser has no app to talk to', async ({ page }) => {
  await page.goto('/#/explore')
  await page.locator('.tab-link:not([aria-current])').first().click()
  expect(await page.evaluate(() => localStorage.getItem('kucino-cloud'))).toBeNull()
  expect(await page.evaluate(() => 'KucinoVoice' in window)).toBe(false)
})
test('very large text keeps every word whole and nothing runs off the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const [path, words, name] of [
    ['/#/recipe/adobo', '.title-row h1', ''],
    ['/#/plan', '.plan-label, .drawn button', ''],
    ['/#/profile', '.profile :is(h1, h2, strong, small)', 'Me'],
    ['/#/settings', '.settings :is(h1, h2, strong, small, button, a)', 'Settings'],
    ['/#/settings/look', '.settings :is(h1, h2, strong, small, button, span)', 'Appearance'],
    ['/#/settings/data', '.settings :is(h1, h2, p, button, a)', 'Your data'],
  ] as const) {
    await page.goto(path)
    // One page gives way to the next without a reload: the words looked at are those of the page asked for.
    if (name) await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible()
    await expect(page.locator(words).first()).toBeVisible()
    await page.evaluate(() => {
      const root = document.documentElement
      root.style.fontSize = `${Number.parseFloat(getComputedStyle(root).fontSize) * 2}px`
    })
    // A word broken in two lies on two lines.
    const broken = await page.locator(words).evaluateAll((nodes) =>
      nodes.flatMap((node) => {
        const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
        const found: string[] = []
        for (let text = walker.nextNode(); text; text = walker.nextNode())
          for (const { 0: word, index } of (text.textContent ?? '').matchAll(/\S+/g)) {
            const range = document.createRange()
            range.setStart(text, index)
            range.setEnd(text, index + word.length)
            if (new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size > 1)
              found.push(word)
          }
        return found
      }),
    )
    expect(broken, path).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(390)
    await page.evaluate(() => document.documentElement.style.removeProperty('font-size'))
  }
})

test('everything to tap on a small Android phone is at least 48 pixels', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  for (const address of [
    '/#/',
    '/#/explore',
    '/#/recipe/adobo',
    '/#/plan',
    '/#/chefs',
    '/#/dish/ramen',
    '/#/profile',
    '/#/settings',
    '/#/settings/look',
    '/#/settings/data',
  ]) {
    await page.goto(address)
    await expect(page.locator('h1').first()).toBeVisible()
    // The Android app sets this when it opens its channel (apps/mobile/shell/phone.ts).
    await page.evaluate(() => {
      document.documentElement.dataset.phone = 'android'
    })
    await expect
      .poll(() =>
        page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('button, a, select, [role=tab]')]
            .filter((one) => one.checkVisibility({ opacityProperty: true }) && one.offsetWidth > 0)
            .filter((one) => getComputedStyle(one).pointerEvents !== 'none')
            .filter((one) => Math.min(one.offsetWidth, one.offsetHeight) < 48)
            .map(
              (one) =>
                `${one.getAttribute('aria-label') ?? one.textContent} ${one.offsetWidth}x${one.offsetHeight}`,
            ),
        ),
      )
      .toEqual([])
  }
})
