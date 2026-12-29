import { readFile } from 'node:fs/promises'
import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { leaveSettings, leaveUnder, misfits, openLook, openMe, openSettings, scrolled } from './ways.ts'

const root = (page: Page) => page.locator('html')
const title = (page: Page) => page.getByRole('heading', { level: 1 })
const GROUPS = {
  Food: ['How you eat', 'Allergies', 'Countries you love', 'Meat in pork dishes'],
  Look: ['Appearance', 'Language'],
  Cooking: ['Steam', 'Voice while cooking', 'Watch the intro'],
  Privacy: ['Your data', 'Privacy policy'],
  Help: ['Help and contact'],
  About: ['Terms of use', 'Licences', 'Version'],
}

test('the settings are one list of short rows in groups, behind the gear on Me, and lead back to the same place', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/')
  await expect(page.locator('.deck')).toBeVisible()
  await page.locator('.page-scroll').evaluate((node) => node.scrollTo(0, 420))
  await expect.poll(() => scrolled(page)).toBe(420)
  await openMe(page)
  // One gear at the top, and no row of settings at the end of the list any more.
  await expect(page.getByRole('link', { name: 'Settings' })).toHaveCount(1)
  await expect(page.locator('.top').getByRole('link', { name: 'Settings', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page).toHaveURL(/#\/settings$/)
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(Object.keys(GROUPS))
  for (const [group, rows] of Object.entries(GROUPS))
    await expect(page.getByRole('region', { name: group }).locator('.set-name')).toHaveText(rows)
  // What each is set to stands on its far side.
  await expect(page.getByRole('button', { name: 'How you eat: Anything' })).toContainText('Anything')
  await expect(page.getByRole('button', { name: 'Allergies None chosen' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Countries you love: All countries' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Meat in pork dishes Pork' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Appearance Cozy · Auto' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Language: English' })).toContainText('English')
  // A row is at least 48 pixels tall, and has one chevron or one switch, never both.
  const rows = await page.locator('.set-row').evaluateAll((all) =>
    all.map((row) => ({
      name: row.querySelector('.set-name')?.textContent,
      tall: row.getBoundingClientRect().height,
      ends: row.querySelectorAll('.set-go, .set-track').length,
      mark: row.firstElementChild?.tagName,
    })),
  )
  expect(rows).toHaveLength(15)
  for (const { name, tall, ends, mark } of rows) {
    expect(tall, String(name)).toBeGreaterThanOrEqual(48)
    expect(ends, String(name)).toBe(name === 'Version' ? 0 : 1)
    expect(mark, String(name)).toBe('svg')
  }
  // The app's papers are pages of the app itself. The settings only lead there.
  for (const [name, href] of [
    ['Appearance', '#/settings/look'],
    ['Your data', '#/settings/data'],
    ['Privacy policy', '#/legal/privacy'],
    ['Help and contact', '#/help'],
    ['Terms of use', '#/legal/terms'],
    ['Licences', '#/legal/licences'],
  ] as const)
    await expect(page.getByRole('link', { name: new RegExp(`^${name}`) })).toHaveAttribute('href', href)
  await expect(page.locator('.page-scroll > :last-child')).toHaveText('Kucino is a product of NasrinAI.')
  await leaveSettings(page)
  await expect(page).toHaveURL(/\/#\/$/)
  await expect.poll(() => scrolled(page)).toBe(420)
})
test('the back button of the phone goes the same way as the arrow, one page at a time', async ({ page }) => {
  await page.goto('/#/planner')
  await expect(title(page)).toHaveText('Planner')
  const before = await page.evaluate(() => history.length)
  await openLook(page)
  await page.goBack()
  await expect(title(page)).toHaveText('Settings')
  await page.goBack()
  await expect(title(page)).toHaveText('Me')
  await page.goBack()
  await expect(title(page)).toHaveText('Planner')
  // The arrows step back too, so nobody has to go through the settings again to leave the app.
  await openLook(page)
  await leaveUnder(page)
  await expect(title(page)).toHaveText('Planner')
  expect(await page.evaluate(() => history.length)).toBe(before + 3)
  await page.goForward()
  await expect(title(page)).toHaveText('Me')
})
test('an address opened by itself still has a way back, page by page', async ({ page }) => {
  await page.goto('/#/settings/data')
  await expect(title(page)).toHaveText('Your data')
  await leaveUnder(page)
  await expect(page.locator('.deck')).toBeVisible()
})
test('coming back to the settings finds them where they were left, and opening them anew starts at the top', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 500 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/profile')
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(title(page)).toHaveText('Settings')
  await page.locator('.page-scroll').evaluate((node) => node.scrollTo(0, 260))
  await expect.poll(() => scrolled(page)).toBe(260)
  // Pressed where it stands: a click by name would first scroll the page to it.
  await page.getByRole('link', { name: /^Your data/ }).evaluate((row: HTMLElement) => row.click())
  await expect(title(page)).toHaveText('Your data')
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(title(page)).toHaveText('Settings')
  await expect.poll(() => scrolled(page)).toBe(260)
  await page.getByRole('link', { name: 'Me', exact: true }).click()
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(title(page)).toHaveText('Settings')
  expect(await scrolled(page)).toBe(0)
})
test('everything about the look is on one page: it shows at once, the row says it, and one press takes it back', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await page.goto('/#/settings/look')
  await expect(page.getByRole('img', { name: 'Sample' })).toBeVisible()
  for (const name of ['Cozy', 'Mono', 'Olive', 'Auto', 'Light', 'Dark', 'Theme colour', 'Sea'])
    await expect(page.getByRole('button', { name, exact: true })).toBeVisible()
  const dark = page.getByRole('button', { name: 'Dark', exact: true })
  await dark.click()
  await expect(root(page)).toHaveAttribute('data-appearance', 'dark')
  await expect(dark).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Auto', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await page.getByRole('button', { name: 'Olive' }).click()
  await expect(root(page)).toHaveAttribute('data-palette', 'olive')
  await page.getByRole('button', { name: 'Sea', exact: true }).click()
  await expect(root(page)).toHaveAttribute('data-accent', 'sea')
  // The sample is a picture of the app in these colours, and nothing in it can be pressed.
  const sample = page.locator('.look-sample-button')
  expect(await sample.evaluate((node) => getComputedStyle(node).backgroundColor)).toBe(
    await page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement('i'))
      probe.style.color = 'var(--action)'
      const colour = getComputedStyle(probe).color
      probe.remove()
      return colour
    }),
  )
  await expect(page.locator('.look-sample :is(button, a)')).toHaveCount(0)
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Appearance Olive · Dark' })).toBeVisible()
  await page.getByRole('link', { name: /^Appearance/ }).click()
  await page.getByRole('button', { name: 'Reset look' }).click()
  await expect(root(page)).toHaveAttribute('data-palette', 'cozy')
  await expect(root(page)).toHaveAttribute('data-accent', 'own')
  await expect(root(page)).toHaveAttribute('data-theme', 'system')
  for (const name of ['Cozy', 'Auto', 'Theme colour'])
    await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Reset look' })).toBeFocused()
  await page.reload()
  await expect(root(page)).toHaveAttribute('data-palette', 'cozy')
})
test('another language is there at once, with the page and the finger where they were', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 })
  await page.goto('/#/settings')
  await page.locator('.page-scroll').evaluate((node) => node.scrollTo(0, 40))
  await expect.poll(() => scrolled(page)).toBe(40)
  // Pressed where it stands: a click by name would first scroll the page to it, up or down.
  await page.getByRole('button', { name: 'Language: English' }).evaluate((row: HTMLElement) => {
    row.focus({ preventScroll: true })
    row.click()
  })
  const sheet = page.getByRole('dialog', { name: 'Language' })
  await expect(sheet).toBeVisible()
  // From here on nothing may move.
  const place = 40
  expect(await scrolled(page)).toBe(place)
  await sheet.getByRole('searchbox').fill('ital')
  await sheet.getByRole('button', { name: /Italiano/ }).click()
  await expect(title(page)).toHaveText('Impostazioni')
  await expect(page).toHaveURL(/#\/settings$/)
  await expect(page).toHaveTitle('Impostazioni · Kucino')
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Lingua: Italiano' })).toBeFocused()
  // What a row is set to is in the language's own words.
  await expect(page.getByRole('button', { name: 'Come mangi: Di tutto' })).toBeVisible()
  await expect.poll(() => scrolled(page)).toBe(place)
  // The page underneath follows, and the way back is still the same.
  await page.goBack()
  await page.goto('/#/planner')
  await expect(title(page)).toHaveText('Settimana')
})
test('a recipe is found again for as many people, at the same place, with the meat just chosen', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/recipe/sinigang')
  await expect(title(page)).toHaveText('Sinigang')
  await page.getByRole('button', { name: 'Increase quantity' }).click()
  await expect(page.locator('[data-line=beans] .amount')).toHaveText('300 g')
  // Too little to put the button out of reach, enough to see whether the place is kept.
  await page.locator('.scroll').evaluate((node) => node.scrollTo(0, 12))
  // A finger at that very point: a click by name first scrolls the page to its top here.
  const link = await page.getByRole('link', { name: 'Me', exact: true }).boundingBox()
  if (!link) throw new Error('There is no way to Me')
  await page.touchscreen.tap(link.x + link.width / 2, link.y + link.height / 2)
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(title(page)).toHaveText('Settings')
  await leaveSettings(page)
  await expect(title(page)).toHaveText('Sinigang')
  await expect(page.locator('[data-line=beans] .amount')).toHaveText('300 g')
  await expect.poll(() => scrolled(page)).toBe(12)
  await openSettings(page)
  // The picker the settings always had, now in a sheet behind its row.
  await page.getByRole('button', { name: 'Meat in pork dishes Pork' }).click()
  const sheet = page.getByRole('dialog', { name: 'Meat in pork dishes' })
  await expect(sheet.getByRole('button', { name: 'Pork', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await sheet.getByRole('button', { name: 'Beef', exact: true }).click()
  // The choice is kept and the sheet closes by itself, as after "How you eat": nothing is left to do.
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Meat in pork dishes Beef' })).toBeFocused()
  expect(await page.evaluate(() => localStorage.getItem('kucino-ui-meat'))).toBe('beef')
  await expect(title(page)).toHaveText('Settings')
  await leaveSettings(page)
  await expect(title(page)).toHaveText('Beef Sinigang')
  await expect(page.locator('[data-line=beans] .amount')).toHaveText('300 g')
})
test('someone who eats no meat has none to choose, as soon as they say so', async ({ page }) => {
  await page.goto('/#/settings')
  await expect(page.getByRole('button', { name: /^Meat in pork dishes/ })).toBeVisible()
  await page.getByRole('button', { name: /^How you eat/ }).click()
  await page.getByRole('button', { name: 'Vegetarian' }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'How you eat: Vegetarian' })).toBeFocused()
  await expect(page.getByRole('button', { name: /^Meat in pork dishes/ })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Food' }).locator('.set-row:visible')).toHaveCount(3)
})
test('steam is one switch, and the whole row turns it', async ({ page }) => {
  await page.goto('/#/settings')
  const steam = page.getByRole('switch', { name: 'Steam' })
  await expect(steam).toBeChecked()
  await expect(steam).toHaveAccessibleDescription('Moving vapour over hot dishes')
  await steam.click()
  await expect(steam).not.toBeChecked()
  await expect(root(page)).toHaveAttribute('data-calm', '')
  await page.reload()
  await expect(page.getByRole('switch', { name: 'Steam' })).not.toBeChecked()
  await page.getByRole('switch', { name: 'Steam' }).press('Space')
  await expect(page.getByRole('switch', { name: 'Steam' })).toBeChecked()
  expect(await root(page).getAttribute('data-calm')).toBeNull()
})
test('in a phone app the voice row says where listening happens and how to stop it', async ({ page }) => {
  // What the Android app gives the page to talk to (voice/driver.ts).
  await page.addInitScript(() => Object.defineProperty(window, 'KucinoVoice', { value: { post() {} } }))
  await page.goto('/#/settings')
  await page.getByRole('button', { name: 'Voice while cooking' }).click()
  const sheet = page.getByRole('dialog', { name: 'Voice while cooking' })
  await expect(sheet).toContainText('press Listen and Kucino reads the step aloud')
  await expect(sheet).toContainText('Only then does Kucino listen, and what it hears stays on your phone.')
  await expect(sheet).toContainText('press Talk again or close the steps. It never starts by itself.')
  // Nothing about a browser where there is none.
  await expect(sheet.locator('p')).toHaveCount(3)
  await expect(sheet.getByText('In a web browser')).toHaveCount(0)
})
test('in a browser the voice row says it cannot listen, and promises nothing more', async ({ page }) => {
  await page.goto('/#/settings')
  const row = page.getByRole('button', { name: 'Voice while cooking' })
  await row.click()
  const sheet = page.getByRole('dialog', { name: 'Voice while cooking' })
  await expect(sheet).toContainText('press Listen and Kucino reads the step aloud')
  await expect(sheet).toContainText('In a web browser Kucino cannot listen at all.')
  // No button "Talk" exists here, so nothing is said about pressing it.
  await expect(sheet.locator('p')).toHaveCount(2)
  await expect(sheet.getByText('Talk')).toHaveCount(0)
  // It explains. It is not a switch that would look as if it turned a microphone on.
  await expect(sheet.getByRole('switch')).toHaveCount(0)
  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(row).toBeFocused()
})
test('the version row shows the version people know, and copies it with the build when pressed', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/#/settings')
  const { version } = JSON.parse(await readFile('apps/native/store.json', 'utf8'))
  const row = page.getByRole('button', { name: /^Version/ })
  // Only the number from the store: a row of letters and brackets means nothing to most people.
  await expect(row.locator('.set-now')).toHaveText(version)
  await row.click()
  await expect(page.locator('.toast')).toHaveText('Copied')
  // What is copied also names the commit the app was built from, with a plus where files had changed since.
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toMatch(/^Kucino \d+\.\d+\.\d+ \([0-9a-f]{7}\+?\)$/)
  expect(copied.startsWith(`Kucino ${version} (`)).toBe(true)
  // It does its one thing at once, so it shows no way onward.
  await expect(row.locator('.set-go')).toHaveCount(0)
})
for (const [width, height, theme, columns] of [
  [320, 568, 'light', 1],
  [390, 844, 'light', 1],
  [390, 844, 'dark', 1],
  [844, 390, 'dark', 2],
  [834, 1112, 'light', 2],
  // Here the list stands beside what is opened from it, so it is one column again.
  [1200, 800, 'light', 1],
  [1440, 900, 'dark', 1],
] as const)
  test(`the settings fit and read well at ${width}×${height}, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    for (const path of ['/#/settings', '/#/settings/look', '/#/settings/data']) {
      await page.goto(path)
      await expect(title(page).last()).toBeVisible()
      expect(await misfits(page), path).toEqual([])
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations.map((v) => `${path} ${v.id} ${v.nodes[0]?.target}`)).toEqual([])
      await page.evaluate(() => {
        document.documentElement.dataset.phone = 'android'
      })
      expect(await misfits(page, 48), path).toEqual([])
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%'
      })
      expect(await misfits(page), path).toEqual([])
      await page.evaluate(() => document.documentElement.style.removeProperty('font-size'))
    }
    await page.goto('/#/settings')
    // One column on a phone, two on a tablet held upright. A group is never split over two.
    const groups = await page.locator('.set-group').evaluateAll((all) =>
      all.map((group) => ({
        left: Math.round(group.getBoundingClientRect().left),
        pieces: group.getClientRects().length,
      })),
    )
    expect(new Set(groups.map(({ left }) => left)).size).toBe(columns)
    expect(groups.every(({ pieces }) => pieces === 1)).toBe(true)
  })
test('right to left the arrows turn and nothing is cut off', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kucino-ui-lang', 'ar'))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/settings')
  await expect(root(page)).toHaveAttribute('dir', 'rtl')
  await expect(title(page)).toBeVisible()
  expect(await misfits(page)).toEqual([])
  const turned = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((node) => getComputedStyle(node).transform)
  expect(await turned('.back > svg')).toContain('matrix(-1')
  expect(await turned('.set-row > .set-go')).toContain('matrix(-1')
  // The mark at the start of a row is a picture and is not mirrored.
  expect(await turned('.set-row > svg:first-child')).toBe('none')
  // The mark stands at the start of the row, which is on the right here, and the value at its far side.
  const row = page.locator('.set-row').first()
  const mark = await row.locator('svg').first().boundingBox()
  const value = await row.locator('.set-now').boundingBox()
  expect(mark?.x ?? 0).toBeGreaterThan(value?.x ?? 999)
  // The switch slides the other way.
  const knob = page.locator('[role=switch] .set-track i')
  expect(await knob.evaluate((node) => getComputedStyle(node).transform)).toContain('-20')
})
test('the keyboard reaches Me and the settings from Home, and every row in turn', async ({ page }) => {
  await page.goto('/#/')
  await page.getByRole('link', { name: 'Me', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('Me')
  await page.getByRole('link', { name: 'Settings', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('Settings')
  await page.getByRole('searchbox', { name: 'Search settings' }).focus()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'How you eat: Anything' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: /^Allergies/ })).toBeFocused()
})
for (const [tab, address] of [
  ['Home', '/#/'],
  ['Explore', '/#/explore'],
  ['AI Plan', '/#/plan'],
  ['Planner', '/#/planner'],
  ['Chefs', '/#/chefs'],
] as const)
  test(`the round person button leads to Me from ${tab}, and the arrow leads back there`, async ({
    page,
  }) => {
    await page.goto(address)
    await expect(page.locator('.tab-link[aria-current]')).toHaveText(tab)
    const me = page.getByRole('link', { name: 'Me', exact: true })
    await expect(me).toHaveCount(1)
    await expect(me).toBeVisible()
    const box = await me.boundingBox()
    expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(44)
    // It stays within reach while the page is read.
    await page.locator('.page-scroll').evaluate((node) => node.scrollTo(0, 300))
    if (tab === 'Explore') {
      // There the search takes its place under the clock, so the button makes room until the top is back.
      await expect(me).toBeHidden()
      await page.locator('.page-scroll').evaluate((node) => node.scrollTo(0, 0))
      await expect(me).toBeVisible()
    }
    await expect(me).toBeInViewport()
    await me.click()
    await expect(title(page)).toHaveText('Me')
    await page.getByRole('link', { name: 'Back', exact: true }).click()
    await expect(page.locator('.tab-link[aria-current]')).toHaveText(tab)
    expect(new URL(page.url()).hash || '#/').toBe(address.slice(1))
  })
