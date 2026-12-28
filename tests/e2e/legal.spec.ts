import { readFile } from 'node:fs/promises'
import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { z } from 'zod'
import { eraseSheet, leaveUnder, misfits, openMe, openSettings, scrolled } from './ways.ts'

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

/** The terms did not change when the settings pages came, so they keep their first version. */
const IN_APP = [
  ['#/legal/privacy', 'Privacy policy', 'In short', '2026-12-28.2'],
  ['#/legal/terms', 'Terms of use', 'Who provides Kucino', '2026-12-28.1'],
  ['#/legal/delete', 'Erase your data', 'Erase inside the app', '2026-12-28.2'],
  ['#/legal/account', 'Delete your account', 'Two choices', '2026-12-28.2'],
  ['#/help', 'Help', 'What do the allergy marks mean?', '2026-12-28.2'],
] as const
/** The rows of the settings that lead to a text, in the order they stand. */
const papers = (page: Page) => page.locator('.settings a:is([href^="#/legal/"], [href="#/help"])')
for (const [address, name, first, version] of IN_APP)
  test(`${address} opens as a page of the app, with one heading and words that read well`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(`/${address}`)
    await expect(title(page)).toHaveText(name)
    await expect(title(page)).toHaveCount(1)
    await expect(page).toHaveTitle(`${name} · Kucino`)
    // Its name for a screen reader has no number in it: the page makes the number, for the eye.
    await expect(
      text(page).getByRole('heading', { level: 2, name: first, exact: true }).first(),
    ).toBeVisible()
    // The day is written the way the device writes days.
    await expect(
      page.locator('.reading-heading').getByText(/^Updated (?:28 December|December 28,) 2026$/),
    ).toBeVisible()
    await expect(text(page).getByText(`Version ${version}`)).toBeVisible()
    // A plain line with the way back, no round button and no glass, and none of the app's own
    // tabs: this is a page beside the others.
    await expect(page.locator('main :is(.circle, .material)')).toHaveCount(0)
    await expect(page.locator('.reading-top')).toHaveText(`Back${name}`)
    await expect(page.locator('.reading-heading')).toContainText('Kucino by NasrinAI')
    await expect(page.locator('.reading-brand svg')).toBeVisible()
    // Only the three policies share a bar of tabs and have a list of their parts.
    const policy = !/account|help/.test(address)
    await expect(page.locator('.reading-tabs')).toHaveCount(policy ? 1 : 0)
    await expect(page.locator('.reading-contents')).toHaveCount(policy ? 1 : 0)
    await expect(page.getByRole('link', { name: 'Back', exact: true })).toBeVisible()
    await expect(page.locator('nav.tabs')).toBeHidden()
    // The phone apps open no mail, so an address is words here and never a mail link.
    await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0)
    await expect(text(page).locator('.reading-card, .reading-answers details').first()).toBeVisible()
    await expect(
      text(page).locator('section.reading-card, .reading-answers details').first(),
    ).toHaveAttribute('lang', 'en')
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
  // The questions are on one card, each folded shut, and each opens to its answer.
  await expect(text(page).locator('.reading-answers')).toHaveCount(1)
  const answers = text(page).locator('.reading-answers details[lang="en"]')
  expect(await answers.count()).toBeGreaterThanOrEqual(8)
  expect(await answers.count()).toBeLessThanOrEqual(10)
  await expect(text(page).locator('details[open]')).toHaveCount(0)
  await expect(answers.first().locator('p').first()).toBeHidden()
  await answers.first().locator('summary').click()
  await expect(answers.first().locator('p').first()).toBeVisible()
  await reads(page)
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

test('from Me and its gear, Settings leads to the policy, help, the terms and the licences, “Your data” to erasing, and back', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/')
  await expect(page.locator('.deck')).toBeVisible()
  await openSettings(page)
  const links = papers(page)
  await expect(links.locator('.set-name')).toHaveText([
    'Privacy policy',
    'Help and contact',
    'Terms of use',
    'Licences',
  ])
  for (const [row, name, address, first] of [
    ['Privacy policy', 'Privacy policy', '#/legal/privacy', 'In short'],
    ['Help and contact', 'Help', '#/help', 'What do the allergy marks mean?'],
    ['Terms of use', 'Terms of use', '#/legal/terms', 'Who provides Kucino'],
    ['Licences', 'Licences', '#/legal/licences', null],
  ] as const) {
    const link = links.filter({ hasText: row })
    await link.scrollIntoViewIfNeeded()
    await link.click()
    await expect(page).toHaveURL(new RegExp(`${address}$`))
    await expect(title(page)).toHaveText(name)
    if (first)
      await expect(
        text(page).getByRole('heading', { level: 2, name: first, exact: true }).first(),
      ).toBeVisible()
    else await expect(page.locator('.reading-licence').first()).toBeVisible()
    await page.getByRole('link', { name: 'Back', exact: true }).click()
    await expect(title(page)).toHaveText('Settings')
    await expect(page).toHaveURL(/#\/settings$/)
  }
  // The phone's own back button goes the same way.
  await links.filter({ hasText: 'Help and contact' }).click()
  await expect(title(page)).toHaveText('Help')
  await page.goBack()
  await expect(title(page)).toHaveText('Settings')
  // What the texts tell a person to press is there under that very name.
  await page.getByRole('link', { name: /^Your data/ }).click()
  await expect(title(page)).toHaveText('Your data')
  await expect(page.getByRole('button', { name: 'Download a copy' })).toBeVisible()
  await page.getByRole('button', { name: 'Erase my data' }).click()
  const sheet = page.getByRole('dialog', { name: 'Erase my data' })
  await expect(sheet.getByRole('button', { name: 'Erase it' })).toBeVisible()
  await sheet.getByRole('button', { name: 'Keep it' }).click()
  await expect(sheet).toBeHidden()
  // The page about erasing is one tap from where a person erases, and leads back there.
  await page.getByRole('link', { name: 'Erase your data', exact: true }).click()
  await expect(page).toHaveURL(/#\/legal\/delete$/)
  await expect(title(page)).toHaveText('Erase your data')
  await expect(text(page).getByText('Press “Erase it”. With “Keep it” nothing changes.')).toBeVisible()
  await page.getByRole('link', { name: 'Back', exact: true }).click()
  await expect(title(page)).toHaveText('Your data')
  await leaveUnder(page)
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
    const links = papers(page)
    await expect(links).toHaveCount(4)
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
  const links = papers(page)
  await expect(links).toHaveCount(4)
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

const NOTE = 'kucino-erase'
const DEVICE = 'Erased on this device. Kucino’s server will be told as soon as it can be reached.'

test('erasing does what the texts say: the device at once without a connection, the server at the next start, and the look stays', async ({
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

  // Kucino says what goes and what stays, and that the dish on the stove stops too.
  const sheet = await eraseSheet(page)
  await expect(sheet).toContainText('This goes: your answers, allergies, planner, hearts, cooked dishes')
  await expect(sheet).toContainText('This stays: your language and the look you chose.')
  await expect(sheet).toContainText('The dish you are cooking stops too.')
  // Without a connection the device is cleared at once, and Kucino says what is still owed.
  await context.setOffline(true)
  await sheet.getByRole('button', { name: 'Erase it' }).click()
  await expect(sheet).toContainText(DEVICE)
  await expect(sheet).toContainText('Kucino opens again once there is a connection.')
  expect(await kept(page, GOES)).toEqual(GOES.map(() => null))
  expect(await kept(page, STAYS)).toEqual(['dark', 'off', '1', '1'])
  // One note stays: the random number and when the person asked.
  const [note] = await kept(page, [NOTE])
  expect(z.object({ account: z.string(), at: z.number() }).parse(JSON.parse(note ?? 'null')).account).toBe(
    account,
  )

  // With a connection again, Kucino tells the server before anything else, and starts from Home.
  await context.setOffline(false)
  const again = page.waitForEvent('load')
  await sheet.getByRole('button', { name: 'Start again' }).click()
  await again
  await expect(page.getByRole('heading', { name: 'How do you eat?' })).toBeVisible()
  await expect(page).toHaveURL(/#\/$/)
  await expect.poll(() => kept(page, [NOTE])).toEqual([null])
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

test('with a connection the server erases at once, and Kucino says so before it starts again', async ({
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

  const sheet = await eraseSheet(page)
  // Nothing was cooking, so nothing is said of it.
  await expect(sheet).not.toContainText('The dish you are cooking stops too.')
  await sheet.getByRole('button', { name: 'Erase it' }).click()
  await expect(sheet).toContainText('Erased on this device and on Kucino’s server.')
  expect(await kept(page, [...mine, NOTE])).toEqual([null, null, null, null])
  const again = page.waitForEvent('load')
  await sheet.getByRole('button', { name: 'Start again' }).click()
  await again
  await expect(page.getByRole('heading', { name: 'How do you eat?' })).toBeVisible()
  const fresh = Profile.parse(await asked(page, 'demo', 'POST')).account
  expect(fresh).not.toBe(account)
  expect(await asked(page, 'me/bookmarks', 'GET', fresh)).toEqual([])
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
    'Your data',
    'Download a copy',
    'Erase my data',
    'Erase it',
    'Keep it',
    'Start again',
  ]) {
    const local = arabic[english]
    expect(local, english).toBeTruthy()
    expect(shown).toContain(`“${english}” = ${local}`)
  }
  // The very words of the button that erases, as the settings of this device show it.
  await page.goto('/#/settings/data')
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
  await expect(
    first.getByRole('heading', { level: 2, name: 'Who provides Kucino', exact: true }),
  ).toBeVisible()
  // A line in the person's own language says why.
  const arabic = z
    .record(z.string(), z.string())
    .parse(JSON.parse(await readFile('apps/mobile/locales/ar.json', 'utf8')))
  await expect(
    page.locator('.reading-heading').getByText(arabic['This text is in English.'] ?? '-'),
  ).toBeVisible()
  // The frame is mirrored: the way back at the right, the mark at the left, and the first tab at
  // the right with the fill under it.
  const at = async (what: string) => {
    const box = await page.locator(what).first().boundingBox()
    return box ? box.x + box.width / 2 : Number.NaN
  }
  expect(await at('.reading-back')).toBeGreaterThan(195)
  expect(await at('.reading-brand')).toBeLessThan(195)
  expect(await at('.reading-tabs a')).toBeGreaterThan(195)
  expect(Math.abs((await at('.reading-fill')) - (await at('.reading-tabs a[aria-current]')))).toBeLessThan(
    1.5,
  )
  await expect(page.locator('.reading-contents ul')).toHaveAttribute('dir', 'ltr')
  // The day and the version are each kept whole, whichever way the words around them run.
  await expect(page.locator(':is(.reading-day, .reading-end) bdi')).toHaveCount(2)
  await expect(page.locator(':is(.reading-day, .reading-end) bdi').last()).toHaveText('2026-12-28.1')
  const apart = await page
    .locator(':is(.reading-day, .reading-end) bdi')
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
    await expect(
      text(page).getByRole('heading', { level: 2, name: first, exact: true }).first(),
    ).toBeVisible()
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
  ['/privacy', 'Privacy policy', '2026-12-28.2'],
  ['/terms', 'Terms of use', '2026-12-28.1'],
  ['/delete-data', 'Erase your Kucino data', '2026-12-28.2'],
  ['/delete-account', 'Delete your Kucino account', '2026-12-28.2'],
  ['/support', 'Help', '2026-12-28.2'],
] as const
for (const [address, name, version] of PUBLIC)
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
    await expect(page.getByText(`Version ${version}`)).toBeVisible()
    await expect(page.getByText('Kucino is a product of NasrinAI.').last()).toBeVisible()
    // No app shell, no script, and no style written into the page.
    await expect(page.locator('script, style, [style], #app, .tabs')).toHaveCount(0)
    await expect(page.locator('link[rel="stylesheet"]')).toHaveCount(1)
    expect(
      await page.evaluate(() => getComputedStyle(document.querySelector('main') ?? document.body).maxWidth),
    ).toBe('704px')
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
        const small = [
          ...document.querySelectorAll<HTMLElement>('header a, nav a, footer a, summary, .end a'),
        ]
          .filter((one) => Math.min(one.offsetWidth, one.offsetHeight) < 44)
          .map((one) => `${one.textContent} ${one.offsetWidth}x${one.offsetHeight}`)
        return [...(wide > 0 ? [`${wide} too wide`] : []), ...small]
      })
      expect(fit).toEqual([])
      await reads(page)
      await shot(page, `web${address.replace('/', '-')}-320-${theme}`)
    }
    const paper = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
    // The darkest tone of the app, and in light the one its white cards stand out from.
    expect(paper).toBe(theme === 'dark' ? 'rgb(23, 14, 10)' : 'rgb(243, 235, 225)')
  })

test('a public page leads to the others and back to Kucino', async ({ page }) => {
  await page.goto('/privacy')
  await page.getByRole('navigation').getByRole('link', { name: 'Terms' }).click()
  await expect(page).toHaveURL(/\/terms$/)
  await expect(title(page)).toHaveText('Terms of use')
  // The two that are no tab lead back to the three that are.
  await page.getByRole('navigation').getByRole('link', { name: 'Help' }).click()
  await expect(title(page)).toHaveText('Help')
  await page.getByRole('navigation').getByRole('link', { name: 'Erase data' }).click()
  await expect(page).toHaveURL(/\/delete-data$/)
  await page.getByRole('link', { name: 'Back to Kucino', exact: true }).click()
  await expect(page.locator('.deck')).toBeVisible()
})

/** How two colours stand out from each other, as WCAG counts it. */
const contrast = (page: Page, selector: string, behind: string) =>
  page.evaluate(
    ([words, fill]) => {
      const light = (color: string) => {
        const [r = 0, g = 0, b = 0] = (color.match(/[\d.]+/g) ?? []).map((part) => {
          const one = Number(part) / 255
          return one <= 0.04045 ? one / 12.92 : ((one + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      const style = (at: string) => getComputedStyle(document.querySelector(at) ?? document.body)
      const [high = 0, low = 0] = [light(style(words).color), light(style(fill).backgroundColor)].sort(
        (a, b) => b - a,
      )
      return (high + 0.05) / (low + 0.05)
    },
    [selector, behind] as const,
  )

test('the tabs change the text in place, the fill follows, and one step back leaves all three', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/settings')
  await papers(page).filter({ hasText: 'Privacy policy' }).click()
  await expect(title(page)).toHaveText('Privacy policy')
  const bar = page.locator('.reading-tabs')
  const tabs = bar.getByRole('link')
  await expect(tabs).toHaveText(['Terms', 'Privacy', 'Erase data'])
  const widths = await tabs.evaluateAll((all) => all.map((one) => one.getBoundingClientRect().width))
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1)
  /** The open tab is the only one said to be open, and lies on the fill. */
  const open = async (name: string) => {
    await expect(bar.locator('[aria-current="page"]')).toHaveText(name)
    await expect
      .poll(async () => {
        const [tab, fill] = await Promise.all([
          bar.locator('[aria-current]').boundingBox(),
          page.locator('.reading-fill').boundingBox(),
        ])
        return tab && fill ? Math.max(Math.abs(tab.x - fill.x), Math.abs(tab.width - fill.width)) : 999
      })
      .toBeLessThan(1)
  }
  await open('Privacy')
  await page.locator('.page-scroll').evaluate((node) => node.scrollTo(0, 900))
  await tabs.filter({ hasText: 'Erase data' }).dispatchEvent('click')
  await expect(page).toHaveURL(/#\/legal\/delete$/)
  await expect(title(page)).toHaveText('Erase your data')
  await expect(page).toHaveTitle('Erase your data · Kucino')
  await expect(page.locator('.reading-name')).toHaveText('Erase your data')
  await expect(
    text(page).getByRole('heading', { level: 2, name: 'Erase inside the app', exact: true }),
  ).toBeVisible()
  await open('Erase data')
  expect(await scrolled(page)).toBe(0)
  // From a keyboard, and the focus stays on the tab that was pressed.
  await tabs.first().focus()
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('Terms of use')
  await expect(tabs.first()).toBeFocused()
  await open('Terms')
  await reads(page)
  // The address is a real one: loaded again, it is the same page.
  await page.reload()
  await expect(title(page)).toHaveText('Terms of use')
  await open('Terms')
  await page.getByRole('link', { name: 'Back', exact: true }).click()
  await expect(title(page)).toHaveText('Settings')
})

test('the fill glides between the tabs, moved by transform alone, and not at all where motion is unwanted', async ({
  page,
}) => {
  for (const [motion, moves] of [
    ['no-preference', 1],
    ['reduce', 0],
  ] as const) {
    await page.emulateMedia({ reducedMotion: motion })
    await page.goto('/#/legal/terms')
    await page.reload()
    await expect(text(page).locator('section').first()).toBeVisible()
    const moved = await page.evaluate(async () => {
      document.querySelector<HTMLElement>('.reading-tabs a:last-of-type')?.click()
      await new Promise(requestAnimationFrame)
      return (document.querySelector('.reading-fill')?.getAnimations() ?? []).flatMap((one) =>
        one instanceof CSSTransition ? [one.transitionProperty] : [],
      )
    })
    expect(moved).toEqual(moves ? ['transform'] : [])
  }
})

test('the open tab reads well on its fill, in every theme and accent, light and dark', async ({ page }) => {
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await page.goto('/#/legal/privacy')
    await expect(text(page).locator('section').first()).toBeVisible()
    for (const palette of ['cozy', 'mono', 'olive'])
      for (const accent of ['', 'berry', 'sage', 'sea', 'plum', 'graphite']) {
        await page.evaluate(
          ([palette, accent]) => {
            document.documentElement.dataset.palette = palette
            if (accent) document.documentElement.dataset.accent = accent
            else delete document.documentElement.dataset.accent
          },
          [palette, accent] as const,
        )
        const said = `${theme} ${palette} ${accent}`
        expect(await contrast(page, '.reading-tabs [aria-current]', '.reading-fill'), said).toBeGreaterThan(
          4.5,
        )
        expect(await contrast(page, '.reading-tabs a', '.reading-tabs'), said).toBeGreaterThan(4.5)
        expect(await contrast(page, 'section.reading-card p', 'section.reading-card'), said).toBeGreaterThan(
          4.5,
        )
        expect(await contrast(page, '.reading-end p', '.reading'), said).toBeGreaterThan(4.5)
      }
    await page.goto('/privacy')
    expect(await contrast(page, '.policies [aria-current]', '.policies [aria-current]')).toBeGreaterThan(4.5)
  }
})

test('“On this page” is folded shut, leads to each part with the focus, and the foot leads back to it', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/legal/privacy')
  const list = page.locator('.reading-contents')
  const names = list.getByRole('button')
  await expect(list).not.toHaveAttribute('open')
  await expect(names.first()).toBeHidden()
  await list.locator('summary').click()
  await expect(names).toHaveCount(await text(page).locator('section.reading-card').count())
  expect(await misfits(page)).toEqual([])
  await reads(page)
  await names.filter({ hasText: 'Complaints' }).click()
  const heading = page.getByRole('heading', { level: 2, name: 'Complaints', exact: true })
  await expect(heading).toBeFocused()
  await expect(heading).toBeInViewport()
  const [line, top] = await Promise.all([heading.boundingBox(), page.locator('.reading-top').boundingBox()])
  if (!line || !top) throw new Error('Not on the screen')
  // Right under the top line, and not behind it.
  expect(line.y - (top.y + top.height)).toBeGreaterThanOrEqual(0)
  expect(line.y - (top.y + top.height)).toBeLessThan(40)
  await page.getByRole('button', { name: 'Back to contents' }).click()
  await expect(list.locator('summary')).toBeFocused()
  await expect(list.locator('summary')).toBeInViewport()
  await page.getByRole('link', { name: 'Delete account', exact: true }).click()
  await expect(title(page)).toHaveText('Delete your account')
  await page.getByRole('link', { name: 'Back', exact: true }).click()
  await expect(title(page)).toHaveText('Privacy policy')
})

test('without any script the public pages fold, lead to their parts and to each other', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false, ...(baseURL ? { baseURL } : {}) })
  const page = await context.newPage()
  await page.goto('/privacy')
  const list = page.locator('.contents')
  await expect(list.getByRole('link').first()).toBeHidden()
  await list.locator('summary').click()
  await list.getByRole('link', { name: 'Complaints' }).click()
  await expect(page).toHaveURL(/#section-\d+$/)
  const heading = page.getByRole('heading', { level: 2, name: 'Complaints', exact: true })
  await expect(heading).toBeFocused()
  await expect(heading).toBeInViewport()
  await page.getByRole('link', { name: 'Back to top' }).click()
  await expect(title(page)).toBeInViewport()
  await page.getByRole('link', { name: 'Help', exact: true }).click()
  const first = page.locator('.answers details').first()
  await expect(first.locator('p').first()).toBeHidden()
  await first.locator('summary').click()
  await expect(first.locator('p').first()).toBeVisible()
  await context.close()
})

for (const width of [320, 390, 834, 1440])
  test(`nothing is wider than the screen at ${width}, with text at 100 and 200 percent, folded or open`, async ({
    page,
  }) => {
    test.slow()
    await page.setViewportSize({ width, height: width < 500 ? 720 : 1000 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    /** Wider than the screen, words that run out of their card or tab, or a tab too small to press. */
    const wrong = () =>
      page.evaluate(() => {
        const wide = document.documentElement.scrollWidth - innerWidth
        const inside = document.querySelector('.page-scroll')
        const slid = inside ? inside.scrollWidth - inside.clientWidth : 0
        const cards =
          '.reading-card, .reading-tabs, .reading-tabs a, .card, .policies, .policies a, summary, .end'
        const out = [...document.querySelectorAll<HTMLElement>(cards)]
          .filter((one) => one.offsetWidth > 0 && one.scrollWidth > one.clientWidth + 1)
          .map((one) => `${one.className || one.tagName}: ${one.textContent?.slice(0, 30)}`)
        const small = [...document.querySelectorAll<HTMLElement>('nav a, summary, .reading-back, .home')]
          .filter((one) => one.offsetWidth > 0 && Math.min(one.offsetWidth, one.offsetHeight) < 44)
          .map((one) => `small: ${one.textContent}`)
        return [
          ...(wide > 0 ? [`${wide} too wide`] : []),
          ...(slid > 0 ? [`slides ${slid}`] : []),
          ...out,
          ...small,
        ]
      })
    for (const address of [
      ...IN_APP.map(([one]) => `/${one}`),
      '/#/legal/licences',
      ...PUBLIC.map(([one]) => one),
    ]) {
      await page.goto(address)
      await expect(page.locator('summary, section').first()).toBeVisible()
      for (const size of ['100%', '200%']) {
        await page.evaluate((size) => {
          document.documentElement.style.fontSize = size
        }, size)
        expect(await wrong(), `${address} ${size}`).toEqual([])
        await page.evaluate(() => {
          for (const one of document.querySelectorAll('details')) one.open = true
        })
        expect(await wrong(), `${address} ${size}, open`).toEqual([])
      }
      await shot(page, `wide${address.replaceAll(/[/#]+/g, '-')}-${width}-200`)
    }
  })

/** How large the letters of a page are, by what they are for. */
const sizes = (page: Page, parts: readonly string[]) =>
  page.evaluate(
    (all) =>
      all.map((at) => {
        const node = document.querySelector(at)
        return node ? Number(Number.parseFloat(getComputedStyle(node).fontSize).toFixed(1)) : at
      }),
    parts,
  )
test('the letters are as large in the app as on the public page, on every phone, and grow with the reader', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const [width, height] of [
    [320, 568],
    [393, 852],
    [440, 956],
    [834, 1112],
  ] as const) {
    await page.setViewportSize({ width, height })
    await page.goto('/privacy')
    const web = await sizes(page, [
      '.heading p',
      'h1',
      '.brand',
      '.policies a',
      '.contents',
      'section h2',
      'section p',
      '.end',
    ])
    await page.goto('/#/legal/privacy')
    await expect(text(page).locator('section').first()).toBeVisible()
    const app = () =>
      sizes(page, [
        '.reading-heading p',
        'h1',
        '.reading-brand',
        '.reading-tabs a',
        '.reading-contents',
        'section h2',
        'section p',
        '.reading-end',
      ])
    expect(await app(), `${width}`).toEqual(web)
    // Someone whose own letters are twice as large: the app's line for them, with their 100%.
    await page.evaluate(() => {
      document.documentElement.style.fontSize = 'clamp(180%, min(100% + 2.06vw, 100% + 1.05svh), 224%)'
    })
    const [day] = await sizes(page, ['.reading-day'])
    expect(day, `${width}, twice as large`).toBeCloseTo(26.2, 0)
  }
})

test('the name in the top line is there whole or not at all', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const seen = () =>
    page.locator('.reading-name').evaluate((name) => {
      const words = document.createRange()
      words.selectNodeContents(name)
      const [box, line] = [name.getBoundingClientRect(), words.getBoundingClientRect()]
      if (line.top >= box.bottom - 1) return 'none'
      return line.left >= box.left - 1 && line.right <= box.right + 1 ? 'whole' : 'cut'
    })
  for (const width of [320, 393, 440]) {
    await page.setViewportSize({ width, height: 852 })
    await page.goto('/#/legal/account')
    // The same address again is no new page, and would keep the size set below.
    await page.reload()
    await expect(text(page).locator('section').first()).toBeVisible()
    expect(await seen(), `${width}`).toBe('whole')
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%'
    })
    expect(await seen(), `${width} at 200%`).toBe('none')
  }
})

test('the public pages have the name in the top line too, whole or not at all', async ({ page }) => {
  for (const path of ['/privacy', '/terms', '/delete-data', '/delete-account', '/support'])
    for (const width of [320, 393, 440, 834])
      for (const size of ['100%', '200%']) {
        await page.setViewportSize({ width, height: 852 })
        await page.goto(path)
        const seen = await page.locator('header p').evaluate((name, size) => {
          document.documentElement.style.fontSize = size
          const words = document.createRange()
          words.selectNodeContents(name)
          const [box, line] = [name.getBoundingClientRect(), words.getBoundingClientRect()]
          if (line.top >= box.bottom - 1) return 'none'
          return line.left >= box.left - 1 && line.right <= box.right + 1 ? 'whole' : 'cut'
        }, size)
        const where = `${path} at ${width}, ${size}`
        expect(seen, where).not.toBe('cut')
        if (size === '100%') expect(seen, where).toBe('whole')
        await expect(page.getByRole('link', { name: 'Back to Kucino' })).toHaveText('Back')
      }
})

test('the fill stays inside the bar while the tabs go under each other and back', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/#/legal/delete')
  await expect(text(page).locator('section').first()).toBeVisible()
  for (const size of ['200%', '']) {
    const out = await page.evaluate(async (size) => {
      const [bar, fill] = ['.reading-tabs', '.reading-fill'].map((at) => document.querySelector(at))
      const scroll = document.querySelector('.page-scroll')
      if (!bar || !fill || !scroll) return ['missing']
      document.documentElement.style.fontSize = size
      const found: string[] = []
      const end = performance.now() + 700
      while (performance.now() < end) {
        await new Promise(requestAnimationFrame)
        const [a, b] = [bar.getBoundingClientRect(), fill.getBoundingClientRect()]
        if (b.left < a.left - 1 || b.right > a.right + 1 || b.top < a.top - 1 || b.bottom > a.bottom + 1)
          found.push(`${b.left} ${b.top} ${b.right} ${b.bottom}`)
        if (scroll.scrollWidth > scroll.clientWidth) found.push(`slides to ${scroll.scrollWidth}`)
      }
      return found
    }, size)
    expect(out, size || 'back').toEqual([])
  }
  // Under each other it still glides, and comes to lie under the tab that is pressed.
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%'
  })
  await page.locator('.reading-tabs a').first().click()
  await expect
    .poll(async () => {
      const [tab, fill] = await Promise.all([
        page.locator('.reading-tabs [aria-current]').boundingBox(),
        page.locator('.reading-fill').boundingBox(),
      ])
      return tab && fill ? Math.abs(tab.y - fill.y) + Math.abs(tab.height - fill.height) : 999
    })
    .toBeLessThan(2)
})

test('the smallest letters of the licences are 13 pixels, on the smallest phone and on its side', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const [width, height] of [
    [320, 568],
    [844, 390],
  ] as const) {
    await page.setViewportSize({ width, height })
    await page.goto('/#/legal/licences')
    await page.locator('.reading-licence summary').first().click()
    const small = await page
      .locator('.reading :is(p, small, pre, strong, span)')
      .evaluateAll((all) =>
        all
          .filter((one) => one.textContent && Number.parseFloat(getComputedStyle(one).fontSize) < 13)
          .map((one) => `${one.tagName} ${one.textContent?.slice(0, 30)}`),
      )
    expect(small).toEqual([])
  }
})

test('on paper there is all of the text and nothing to press, from the app and from the web', async ({
  page,
  browserName,
}) => {
  // In dark, where light letters without their dark ground would not be seen on paper.
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  const sheets = async () => {
    if (browserName !== 'chromium') return null
    const file = (await page.pdf({ format: 'A4' })).toString('latin1')
    return file.match(/\/Type\s*\/Page\b(?!s)/g)?.length ?? 0
  }
  const pages: Record<string, number | null> = {}
  for (const address of ['/#/legal/privacy', '/privacy', '/#/help', '/support']) {
    await page.emulateMedia({ media: 'screen' })
    await page.goto(address)
    await expect(page.locator('main h2').first()).toBeVisible()
    await page.emulateMedia({ media: 'print' })
    await expect(title(page)).toBeVisible()
    const press = page.locator(
      ':is(.reading-top, .reading-tabs, .reading-contents, .reading-mail button, .reading-end a, .reading-end button, header nav, .home, .policies, .contents, .plain, .end a)',
    )
    expect(await press.evaluateAll((all) => all.filter((one) => one.checkVisibility()).length)).toBe(0)
    await expect(page.locator('main :is(p, li)').last()).toBeVisible()
    for (const answer of await page.locator(':is(.reading-answers, .answers) details').all())
      await expect(answer.locator('p').first()).toBeVisible()
    const wrong = await page.evaluate(() => {
      const found: string[] = []
      // No box that shows only a part of the text.
      for (let node = document.querySelector('h1')?.parentElement; node; node = node.parentElement)
        if (node.scrollHeight > node.clientHeight + 1 && getComputedStyle(node).overflowY !== 'visible')
          found.push(`${node.tagName} ${node.className} cuts`)
      const dark = (color: string) =>
        (color.match(/[\d.]+/g) ?? []).slice(0, 3).every((part) => Number(part) < 90)
      for (const one of document.querySelectorAll('main :is(h1, h2, p, li, a)'))
        if (!dark(getComputedStyle(one).color)) found.push(`light: ${one.textContent}`)
      return found
    })
    expect(wrong, address).toEqual([])
    pages[address] = await sheets()
  }
  // The two are one text, so they fill about as many sheets.
  if (pages['/privacy']) {
    expect(pages['/privacy']).toBeGreaterThan(3)
    expect(Math.abs((pages['/#/legal/privacy'] ?? 0) - pages['/privacy'])).toBeLessThanOrEqual(1)
  }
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
