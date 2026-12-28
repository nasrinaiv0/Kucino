import { readFile } from 'node:fs/promises'
import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { z } from 'zod'
import { leaveSettings, misfits, openMe, openSettings, scrolled } from './ways.ts'

const title = (page: Page) => page.getByRole('heading', { level: 1 })
const text = (page: Page) => page.locator('.reading-text')
/** Where a screenshot of this run is kept, if the run was asked for any. */
const SHOTS = process.env.KUCINO_SHOTS
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}
/** The accessibility check the other pages pass. */
async function reads(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => `${v.id} ${v.nodes[0]?.target}`)).toEqual([])
}

const IN_APP = [
  ['#/legal/privacy', 'Privacy policy', 'In short'],
  ['#/legal/terms', 'Terms of use', 'Who provides Kucino'],
  ['#/legal/delete', 'Erase your data', 'Erase inside the app'],
  ['#/legal/account', 'Delete your account', 'Two choices'],
  ['#/help', 'Help', 'What do the allergy marks mean?'],
] as const
for (const [address, name, first] of IN_APP)
  test(`${address} opens as a page of the app, with one heading and words that read well`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(`/${address}`)
    await expect(title(page)).toHaveText(name)
    await expect(title(page)).toHaveCount(1)
    await expect(page).toHaveTitle(`${name} · Kucino`)
    await expect(text(page).getByRole('heading', { level: 2 }).first()).toHaveText(first)
    // The day is written the way the device writes days.
    await expect(text(page).getByText(/^Updated (?:28 December|December 28,) 2026$/)).toBeVisible()
    await expect(text(page).getByText('Version 2026-12-28.1')).toBeVisible()
    // One round arrow, and no tabs: this is a page beside the others.
    await expect(page.locator('main .circle')).toHaveCount(1)
    await expect(page.getByRole('link', { name: 'Back', exact: true })).toBeVisible()
    await expect(page.locator('nav.tabs')).toBeHidden()
    // The phone apps open no mail, so an address is words here and never a mail link.
    await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0)
    await expect(text(page).locator('section').first()).toHaveAttribute('lang', 'en')
    // In English the names of the buttons are the ones in the text, and are not said twice.
    await expect(text(page).locator('.reading-names')).toHaveCount(0)
    // A text with nothing to press can still be scrolled from a keyboard.
    await page.locator('.reading .page-scroll').focus()
    await page.keyboard.press('PageDown')
    await expect.poll(() => scrolled(page)).toBeGreaterThan(0)
    expect(await misfits(page)).toEqual([])
    await reads(page)
  })

test('the licences name what ships, and each opens to its whole text', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/legal/licences')
  await expect(title(page)).toHaveText('Licences')
  await expect(title(page)).toHaveCount(1)
  const all = page.locator('.reading-licence')
  for (const name of ['three', 'Google Sans Flex', 'Nunito', 'MingCute Icon', '@moerat/liquid-glass'])
    await expect(all.filter({ hasText: name }).first()).toBeVisible()
  // Nothing that only builds the app or runs on the server.
  await expect(all.filter({ hasText: /esbuild|typescript|playwright|zod/ })).toHaveCount(0)
  const icons = all.filter({ hasText: 'MingCute Icon' })
  await expect(icons.locator('pre')).toBeHidden()
  await icons.locator('summary').click()
  await expect(icons.locator('pre')).toContainText('Apache License')
  expect(await misfits(page)).toEqual([])
  await reads(page)
  await shot(page, 'app-licences-390-light')
})

test('help ends with the two addresses as words, each with a button that copies it', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/help')
  await expect(page.getByRole('heading', { level: 2, name: 'How do I reach you?' })).toBeVisible()
  expect(await text(page).locator('section[lang="en"]').count()).toBeGreaterThanOrEqual(8)
  expect(await text(page).locator('section[lang="en"]').count()).toBeLessThanOrEqual(10)
  await expect(page.getByRole('heading', { level: 2, name: 'Write to us' })).toBeVisible()
  for (const address of ['support@nasrinai.com', 'dpo@nasrinai.com']) {
    const copy = page.getByRole('button', { name: `Copy ${address}` })
    await copy.scrollIntoViewIfNeeded()
    await copy.click()
    await expect(copy).toHaveText('Copied')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(address)
  }
})

test('a page of Kucino named in a text opens inside the app, and the arrow leads back', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/')
  await expect(page.locator('.deck')).toBeVisible()
  await page.evaluate(() => {
    location.hash = '#/legal/privacy'
  })
  await expect(title(page)).toHaveText('Privacy policy')
  const inside = text(page).getByRole('link', { name: 'https://kucino.nasrinai.com/delete-data' })
  await inside.scrollIntoViewIfNeeded()
  await inside.click()
  await expect(page).toHaveURL(/#\/legal\/delete$/)
  await expect(title(page)).toHaveText('Erase your data')
  await page.getByRole('link', { name: 'Back', exact: true }).click()
  await expect(title(page)).toHaveText('Privacy policy')
  await page.getByRole('link', { name: 'Back', exact: true }).click()
  await expect(page.locator('.deck')).toBeVisible()
})

test('the address of the page being read stays words: it stands for the newest text on the web', async ({
  page,
}) => {
  for (const [inApp, own] of [
    ['#/legal/privacy', 'https://kucino.nasrinai.com/privacy'],
    ['#/legal/terms', 'https://kucino.nasrinai.com/terms'],
  ] as const) {
    await page.goto(`/${inApp}`)
    await expect(text(page).locator('.reading-address', { hasText: own }).first()).toBeAttached()
    await expect(text(page).getByRole('link', { name: own })).toHaveCount(0)
  }
})

test('from Me and its gear, Settings leads to the policy, the terms, erasing, the licences and help, and back', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/')
  await expect(page.locator('.deck')).toBeVisible()
  await openSettings(page)
  const links = page.locator('.papers').getByRole('link')
  await expect(links).toHaveText(['Privacy policy', 'Terms of use', 'Erase your data', 'Licences', 'Help'])
  for (const [name, address, first] of [
    ['Privacy policy', '#/legal/privacy', 'In short'],
    ['Terms of use', '#/legal/terms', 'Who provides Kucino'],
    ['Erase your data', '#/legal/delete', 'Erase inside the app'],
    ['Licences', '#/legal/licences', null],
    ['Help', '#/help', 'What do the allergy marks mean?'],
  ] as const) {
    const link = links.filter({ hasText: name })
    await link.scrollIntoViewIfNeeded()
    await link.click()
    await expect(page).toHaveURL(new RegExp(`${address}$`))
    await expect(title(page)).toHaveText(name)
    if (first) await expect(text(page).getByRole('heading', { level: 2 }).first()).toHaveText(first)
    else await expect(page.locator('.reading-licence').first()).toBeVisible()
    await page.getByRole('link', { name: 'Back', exact: true }).click()
    await expect(title(page)).toHaveText('Settings')
    await expect(page).toHaveURL(/#\/settings$/)
  }
  // The phone's own back button goes the same way.
  await links.filter({ hasText: 'Help' }).click()
  await expect(title(page)).toHaveText('Help')
  await page.goBack()
  await expect(title(page)).toHaveText('Settings')
  // What the texts tell a person to press is there under that very name.
  await page.getByRole('button', { name: 'Erase my data' }).click()
  const sheet = page.getByRole('dialog', { name: 'Erase my data' })
  await expect(sheet.getByRole('button', { name: 'Yes, erase it' })).toBeVisible()
  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(sheet).toBeHidden()
  await links.filter({ hasText: 'Erase your data' }).click()
  await expect(text(page).getByText('Press “Yes, erase it”. With “Close” nothing changes.')).toBeVisible()
  await page.getByRole('link', { name: 'Back', exact: true }).click()
  await expect(title(page)).toHaveText('Settings')
  await leaveSettings(page)
  await expect(page.locator('.deck')).toBeVisible()
})

for (const [width, height, theme] of [
  [320, 568, 'light'],
  [320, 568, 'dark'],
  [390, 844, 'light'],
  [390, 844, 'dark'],
  [834, 1112, 'light'],
] as const)
  test(`the links in the settings fit, can be pressed and read well at ${width}×${height}, ${theme}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await page.goto('/#/settings')
    const links = page.locator('.papers').getByRole('link')
    await expect(links).toHaveCount(5)
    await shot(page, `app-settings-${width}-${theme}-top`)
    await links.last().scrollIntoViewIfNeeded()
    expect(await misfits(page)).toEqual([])
    await reads(page)
    // Plain words: no frame, no fill, nothing drawn behind them.
    const drawn = await links.evaluateAll((all) =>
      all.map((one) => {
        const { borderTopWidth, backgroundColor, backgroundImage, boxShadow } = getComputedStyle(one)
        return [borderTopWidth, backgroundColor, backgroundImage, boxShadow].join(' ')
      }),
    )
    expect([...new Set(drawn)]).toEqual(['0px rgba(0, 0, 0, 0) none none'])
    await shot(page, `app-settings-${width}-${theme}`)
    // The keyboard reaches each of them, and shows where it is.
    await links.first().focus()
    await page.keyboard.press('Tab')
    await expect(links.nth(1)).toBeFocused()
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%'
    })
    expect(await misfits(page)).toEqual([])
  })

test('right to left the links in the settings still fit', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kucino-ui-lang', 'ar'))
  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/settings')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  const links = page.locator('.papers').getByRole('link')
  await expect(links).toHaveCount(5)
  await links.last().scrollIntoViewIfNeeded()
  expect(await misfits(page)).toEqual([])
  await shot(page, 'app-settings-320-arabic')
})

/** Asks Kucino's server as the app does, from the page itself and with its cookie. */
const asked = (page: Page, path: string, method = 'GET', profile = '') =>
  page.evaluate(
    async ([path, method, profile]) => {
      const headers: Record<string, string> = { 'X-Kucino': 'recipe' }
      if (profile) headers['X-Kucino-Profile'] = profile
      if (method !== 'GET') headers['Content-Type'] = 'application/json'
      const answer = await fetch(`/v1/${path}`, {
        method,
        headers,
        body: method === 'GET' ? undefined : '{}',
      })
      return answer.json()
    },
    [path, method, profile] as const,
  )
const Profile = z.object({ account: z.string().min(8) })
const kept = (page: Page, names: readonly string[]) =>
  page.evaluate((all) => all.map((name) => localStorage.getItem(name)), names)
/** What the texts say goes from the device, and what they say stays. */
const GOES = [
  'kucino-diet',
  'kucino-plan',
  'kucino-food',
  'kucino-plan-reader',
  'kucino-ui-meat',
  'kucino-week',
  'kucino-loved',
  'kucino-cooked',
]
const STAYS = ['kucino-ui-theme', 'kucino-ui-steam', 'kucino-intro-seen', 'kucino-voice-told']

test('erasing does what the texts say: nothing without a connection, then the server and the device, and the look stays', async ({
  page,
  context,
  playwright,
  baseURL,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    // Only on the first load: the start after erasing must find what erasing left.
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', 'yes')
    const day = new Intl.DateTimeFormat('sv-SE').format(new Date())
    localStorage.setItem('kucino-plan', JSON.stringify({ budget: 50_000, adults: 3 }))
    localStorage.setItem('kucino-food', JSON.stringify({ allergies: ['peanut'], like: [], avoid: [] }))
    localStorage.setItem('kucino-plan-reader', 'no')
    localStorage.setItem('kucino-ui-meat', 'beef')
    localStorage.setItem('kucino-week', JSON.stringify({ [day]: { dinner: 'tinola' } }))
    localStorage.setItem('kucino-cooked', '[]')
    localStorage.setItem('kucino-ui-theme', 'dark')
    localStorage.setItem('kucino-ui-steam', 'off')
    localStorage.setItem('kucino-voice-told', '1')
  })
  // A saved dish and a cooking in progress, both known to the server.
  await page.goto('/?quality=lite#/recipe/adobo')
  await page.getByRole('button', { name: 'Love this dish' }).click()
  await expect(page.getByRole('button', { name: 'Love this dish' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Start cooking' }).click()
  const cooking = page.getByRole('dialog')
  await cooking.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(cooking.getByText('Step 1 of 6')).toBeVisible()
  await cooking.getByRole('button', { name: 'Close' }).click()
  const { account } = Profile.parse(await asked(page, 'demo', 'POST'))
  await expect.poll(() => asked(page, 'me/bookmarks', 'GET', account)).toHaveLength(1)
  await expect.poll(() => asked(page, 'cooking-sessions', 'GET', account)).toHaveLength(1)
  const [cookie] = await context.cookies()
  expect(cookie?.name).toBe('kucino')
  expect(await kept(page, GOES)).not.toContain(null)

  await openSettings(page)
  await page.getByRole('button', { name: 'Erase my data' }).click()
  const confirm = page
    .getByRole('dialog', { name: 'Erase my data' })
    .getByRole('button', { name: 'Yes, erase it' })
  // Without a connection nothing is erased, here or there, and Kucino says so.
  await context.setOffline(true)
  await confirm.click()
  await expect(page.getByText('No connection. Try again.')).toBeVisible()
  await expect(confirm).toBeEnabled()
  expect(await kept(page, GOES)).not.toContain(null)
  await context.setOffline(false)
  await expect.poll(() => asked(page, 'me/bookmarks', 'GET', account)).toHaveLength(1)

  // With one, Kucino starts again from Home and asks its first questions again.
  const again = page.waitForEvent('load')
  await confirm.click()
  await again
  await expect(page.getByRole('heading', { name: 'How do you eat?' })).toBeVisible()
  await expect(page).toHaveURL(/#\/$/)
  expect(await kept(page, GOES)).toEqual(GOES.map(() => null))
  expect(await kept(page, STAYS)).toEqual(['dark', 'off', '1', '1'])
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

  // The server: the old key opens nothing any more, and the new number has no rows.
  const fresh = Profile.parse(await asked(page, 'demo', 'POST')).account
  expect(fresh).not.toBe(account)
  expect(await asked(page, 'me/bookmarks', 'GET', fresh)).toEqual([])
  expect(await asked(page, 'cooking-sessions', 'GET', fresh)).toEqual([])
  expect(await asked(page, 'me/cooking-history', 'GET', fresh)).toEqual([])
  const old = await playwright.request.newContext({
    baseURL,
    extraHTTPHeaders: { Cookie: `kucino=${cookie?.value}`, Origin: baseURL ?? '', 'X-Kucino': 'recipe' },
  })
  const stranger = Profile.parse(await (await old.post('/v1/demo', { data: {} })).json()).account
  expect([account, fresh]).not.toContain(stranger)
  await old.dispose()

  // And the app itself: nothing saved, nothing planned, nothing cooked, no cooking to go on with.
  await page.getByRole('button', { name: 'Anything' }).click()
  await page.getByRole('button', { name: 'No allergies' }).click()
  await page.getByRole('button', { name: 'All countries' }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Continue cooking' })).toHaveCount(0)
  await openMe(page)
  for (const nothing of ['Nothing planned yet.', 'Nothing saved yet.', 'Nothing cooked yet.'])
    await expect(page.getByText(nothing)).toBeVisible()
})

test('a connection that breaks off after the server erased: opening Kucino again and erasing once more clears the device', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', 'yes')
    localStorage.setItem('kucino-plan', JSON.stringify({ budget: 50_000, adults: 3 }))
    localStorage.setItem('kucino-food', JSON.stringify({ allergies: ['peanut'], like: [], avoid: [] }))
  })
  await page.goto('/?quality=lite#/recipe/adobo')
  await page.getByRole('button', { name: 'Love this dish' }).click()
  await expect(page.getByRole('button', { name: 'Love this dish' })).toHaveAttribute('aria-pressed', 'true')
  const { account } = Profile.parse(await asked(page, 'demo', 'POST'))
  await expect.poll(() => asked(page, 'me/bookmarks', 'GET', account)).toHaveLength(1)
  const mine = ['kucino-plan', 'kucino-food', 'kucino-loved']
  expect(await kept(page, mine)).not.toContain(null)

  // The order reaches the server, which erases and answers. The answer never arrives.
  const answers: number[] = []
  await page.route('**/v1/demo', async (route) => {
    if (route.request().method() !== 'DELETE') return route.fallback()
    answers.push((await route.fetch()).status())
    await route.abort('connectionreset')
  })
  await openSettings(page)
  await page.getByRole('button', { name: 'Erase my data' }).click()
  await page
    .getByRole('dialog', { name: 'Erase my data' })
    .getByRole('button', { name: 'Yes, erase it' })
    .click()
  await expect(page.getByText('No connection. Try again.')).toBeVisible()
  expect(answers).toEqual([200])
  // The device still holds its part, as the texts say.
  expect(await kept(page, mine)).not.toContain(null)
  await page.unroute('**/v1/demo')

  // Kucino is opened again, and erasing once more clears the device.
  await page.goto('/?quality=lite#/')
  await page.reload()
  await expect(page.locator('.deck')).toBeVisible()
  await openSettings(page)
  await page.getByRole('button', { name: 'Erase my data' }).click()
  const again = page.waitForEvent('load')
  await page
    .getByRole('dialog', { name: 'Erase my data' })
    .getByRole('button', { name: 'Yes, erase it' })
    .click()
  await again
  await expect(page.getByRole('heading', { name: 'How do you eat?' })).toBeVisible()
  expect(await kept(page, mine)).toEqual(mine.map(() => null))
})

test('in another language, the buttons a text names in English stand beside the words the app shows', async ({
  page,
}) => {
  const arabic = z
    .record(z.string(), z.string())
    .parse(JSON.parse(await readFile('apps/mobile/locales/ar.json', 'utf8')))
  await page.addInitScript(() => localStorage.setItem('kucino-ui-lang', 'ar'))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/#/legal/delete')
  const names = text(page).locator('.reading-names li')
  await expect(names.first()).toBeVisible()
  const shown = await names.allTextContents()
  for (const english of [
    'Me',
    'Settings',
    'Erase my data',
    'Yes, erase it',
    'Close',
    'No connection. Try again.',
  ]) {
    const local = arabic[english]
    expect(local, english).toBeTruthy()
    expect(shown).toContain(`“${english}” = ${local}`)
  }
  // The very words of the button that erases, as the settings of this device show it.
  await page.goto('/#/settings')
  await expect(page.getByRole('button', { name: arabic['Erase my data'], exact: true })).toBeVisible()
  await page.goto('/#/legal/delete')
  await expect(names.first()).toBeVisible()
  expect(await misfits(page)).toEqual([])
  await reads(page)
  await shot(page, 'names-ar-320')
})

test('the Android app says what listening does, and waits for a tap, before the phone asks for the microphone', async ({
  page,
}) => {
  const orders: { do: string }[] = []
  await page.exposeFunction('noteVoice', (order: string) => void orders.push(JSON.parse(order)))
  await page.addInitScript(() => {
    const post = (order: string) => void Reflect.get(window, 'noteVoice')(order)
    Object.defineProperty(window, 'KucinoVoice', { configurable: true, value: { post } })
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/?quality=lite#/recipe/adobo')
  await page.getByRole('button', { name: 'Start cooking' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(dialog.getByText('Step 1 of 6')).toBeVisible()
  const ears = dialog.getByRole('button', { name: 'Talk to Kucino' })
  const said = dialog.getByText('Kucino listens only while “Talk” is on. No sound leaves your phone.')
  const listens = () => orders.filter((order) => order.do === 'listen').length

  await ears.click()
  await expect(said).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Continue', exact: true })).toBeFocused()
  await shot(page, 'listening-told-320')
  expect(await misfits(page)).toEqual([])
  // Leaving asks the phone for nothing, and it is said again the next time.
  await dialog.getByRole('button', { name: 'Not now' }).click()
  await expect(said).toHaveCount(0)
  await expect(ears).toBeFocused()
  expect(listens()).toBe(0)
  expect(await kept(page, ['kucino-voice-told'])).toEqual([null])
  await ears.click()
  await expect(said).toBeVisible()
  expect(listens()).toBe(0)
  for (const one of await dialog.locator('.voice-asks button').all())
    expect((await one.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  // Going on asks the phone, and Kucino does not say it twice on this device.
  await dialog.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect.poll(listens).toBe(1)
  await expect(said).toHaveCount(0)
  expect(await kept(page, ['kucino-voice-told'])).toEqual(['1'])
  await page.evaluate(
    () =>
      void window.dispatchEvent(
        new CustomEvent('kucino-voice', { detail: { event: 'refused', what: 'microphone' } }),
      ),
  )
  await ears.click()
  await expect.poll(listens).toBe(2)
  await expect(said).toHaveCount(0)
})

test('an address that names no text shows no text', async ({ page }) => {
  await page.goto('/#/legal/nothing')
  await expect(page.locator('.reading')).toHaveCount(0)
  await page.goto('/#/help/more')
  await expect(page.locator('.reading')).toHaveCount(0)
})

for (const [width, height, theme] of [
  [320, 568, 'light'],
  [320, 568, 'dark'],
  [430, 932, 'dark'],
  [844, 390, 'light'],
  [834, 1112, 'light'],
  [1440, 900, 'dark'],
] as const)
  test(`the privacy policy fits and reads well in the app at ${width}×${height}, ${theme}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await page.goto('/#/legal/privacy')
    await expect(text(page).getByRole('heading', { level: 2 }).first()).toBeVisible()
    expect(await misfits(page)).toEqual([])
    await reads(page)
    await shot(page, `app-privacy-${width}x${height}-${theme}`)
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%'
    })
    expect(await misfits(page)).toEqual([])
  })

test('in a language written from the right the English text still reads from the left', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kucino-ui-lang', 'ar'))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/legal/terms')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  const first = text(page).locator('section').first()
  await expect(first).toHaveAttribute('dir', 'ltr')
  await expect(first.getByRole('heading', { level: 2 })).toHaveText('Who provides Kucino')
  // A line in the person's own language says why.
  await expect(page.locator('.page-head .quiet')).toBeVisible()
  // The day and the version are each kept whole, whichever way the words around them run.
  await expect(page.locator('.reading-dated bdi')).toHaveCount(2)
  await expect(page.locator('.reading-dated bdi').last()).toHaveText('2026-12-28.1')
  const apart = await page
    .locator('.reading-dated bdi')
    .evaluateAll((all) => all.map((node) => getComputedStyle(node).unicodeBidi))
  expect(apart).toEqual(['isolate', 'isolate'])
  expect(await misfits(page)).toEqual([])
  await shot(page, 'app-terms-390-arabic')
})

test('the texts open with no connection, once the app has been used with one', async ({ page, context }) => {
  await page.goto('/#/')
  await expect(page.locator('.deck')).toBeVisible()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, { timeout: 25000 })
  await context.setOffline(true)
  for (const [address, name, first] of IN_APP) {
    await page.evaluate((hash) => {
      location.hash = hash
    }, address)
    await expect(title(page)).toHaveText(name)
    await expect(text(page).getByRole('heading', { level: 2 }).first()).toHaveText(first)
  }
  await page.evaluate(() => {
    location.hash = '#/legal/licences'
  })
  await expect(page.locator('.reading-licence').first()).toBeVisible()
  await context.setOffline(false)
})

test('the words are not part of what the app loads first, and are kept for later', async () => {
  // What the build says of itself: which files hold what, and which of them start the app.
  const Built = z.object({
    outputs: z.record(
      z.string(),
      z.object({
        entryPoint: z.string().optional(),
        inputs: z.record(z.string(), z.unknown()),
        imports: z.array(z.object({ path: z.string(), kind: z.string() })),
      }),
    ),
  })
  const { outputs } = Built.parse(JSON.parse(await readFile('build/esbuild.json', 'utf8')))
  const [start] = Object.entries(outputs).filter(([, one]) => one.entryPoint === 'apps/mobile/main.ts')
  expect(start).toBeDefined()
  const first = new Set<string>()
  const take = (name: string) => {
    if (first.has(name)) return
    first.add(name)
    for (const link of outputs[name]?.imports ?? []) if (link.kind !== 'dynamic-import') take(link.path)
  }
  if (start) take(start[0])
  const words = Object.entries(outputs)
    .filter(([, one]) => Object.keys(one.inputs).some((input) => input.startsWith('content/legal/')))
    .map(([name]) => name)
  expect(words.length).toBe(1)
  for (const name of words) expect(first.has(name)).toBe(false)
  const worker = await readFile('build/web/worker.js', 'utf8')
  for (const name of words) expect(worker).toContain(`/${name.split('/').at(-1)}`)
  expect(worker).toContain('/licences.json')
  const files = z.array(z.string()).parse(JSON.parse(await readFile('build/files.json', 'utf8')))
  for (const file of [
    'privacy.html',
    'terms.html',
    'delete-data.html',
    'delete-account.html',
    'support.html',
    'licences.json',
  ])
    expect(files).toContain(file)
  expect(files.filter((file) => /^legal-[0-9a-f]{16}\.css$/.test(file))).toHaveLength(1)
})

const PUBLIC = [
  ['/privacy', 'Privacy policy'],
  ['/terms', 'Terms of use'],
  ['/delete-data', 'Erase your Kucino data'],
  ['/delete-account', 'Delete your Kucino account'],
  ['/support', 'Help'],
] as const
for (const [address, name] of PUBLIC)
  test(`${address} answers with a plain page of its own, without the app`, async ({ page }) => {
    const refused: string[] = []
    page.on('console', (message) => {
      if (/Content Security Policy/i.test(message.text())) refused.push(message.text())
    })
    const answer = await page.goto(address)
    expect(answer?.status()).toBe(200)
    expect(answer?.headers()['content-type']).toContain('text/html')
    expect(answer?.headers()['content-security-policy']).toContain("default-src 'self'")
    await expect(title(page)).toHaveText(name)
    await expect(title(page)).toHaveCount(1)
    await expect(page).toHaveTitle(`${name} · Kucino`)
    await expect(page.getByText('Updated 28 December 2026')).toBeVisible()
    await expect(page.getByText('Version 2026-12-28.1')).toBeVisible()
    await expect(page.getByText('Kucino is a product of NasrinAI.').last()).toBeVisible()
    // No app shell, no script, and no style written into the page.
    await expect(page.locator('script, style, [style], #app, .tabs')).toHaveCount(0)
    await expect(page.locator('link[rel="stylesheet"]')).toHaveCount(1)
    expect(await page.evaluate(() => getComputedStyle(document.body).maxWidth)).not.toBe('none')
    await expect(page.getByRole('link', { name: 'dpo@nasrinai.com' }).first()).toHaveAttribute(
      'href',
      'mailto:dpo@nasrinai.com',
    )
    await expect(page.getByRole('navigation').getByRole('link')).toHaveCount(5)
    await reads(page)
    expect(refused).toEqual([])
    // With a slash at its end it is the same page.
    expect((await page.request.get(`${address}/`)).status()).toBe(200)
  })

for (const theme of ['light', 'dark'] as const)
  test(`the public pages fit a small phone, ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme })
    for (const [address] of PUBLIC) {
      // A common phone first, for the picture, and then the smallest.
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto(address)
      await expect(title(page)).toBeVisible()
      await shot(page, `web${address.replace('/', '-')}-390-${theme}`)
      await page.setViewportSize({ width: 320, height: 568 })
      const fit = await page.evaluate(() => {
        const wide = document.documentElement.scrollWidth - innerWidth
        const small = [...document.querySelectorAll<HTMLElement>('header a, nav a, footer a')]
          .filter((one) => Math.min(one.offsetWidth, one.offsetHeight) < 44)
          .map((one) => `${one.textContent} ${one.offsetWidth}x${one.offsetHeight}`)
        return [...(wide > 0 ? [`${wide} too wide`] : []), ...small]
      })
      expect(fit).toEqual([])
      await reads(page)
      await shot(page, `web${address.replace('/', '-')}-320-${theme}`)
    }
    const paper = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
    expect(paper).toBe(theme === 'dark' ? 'rgb(35, 22, 16)' : 'rgb(251, 247, 242)')
  })

test('a public page leads to the others and back to Kucino', async ({ page }) => {
  await page.goto('/privacy')
  await page.getByRole('navigation').getByRole('link', { name: 'Terms' }).click()
  await expect(page).toHaveURL(/\/terms$/)
  await expect(title(page)).toHaveText('Terms of use')
  await page.getByRole('link', { name: 'Kucino', exact: true }).click()
  await expect(page.locator('.deck')).toBeVisible()
})

test('the video part of a dish says that YouTube gets the internet address, before play is pressed', async ({
  page,
}) => {
  await page.goto('/#/dish/adobo')
  const videos = page.locator('.videos')
  await videos.scrollIntoViewIfNeeded()
  await expect(videos.getByText('YouTube gets your internet address.')).toBeVisible()
  await expect(videos.locator('iframe')).toHaveCount(0)
})
