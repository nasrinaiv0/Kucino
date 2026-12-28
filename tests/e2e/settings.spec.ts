import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { leaveSettings, misfits, openMe, openSettings, scrolled } from './ways.ts'

const root = (page: Page) => page.locator('html')
const title = (page: Page) => page.getByRole('heading', { level: 1 })

test('settings are a page of their own with everything the pop-up had, and lead back to the same place', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/')
  await expect(page.locator('.deck')).toBeVisible()
  await page.locator('.page-scroll').evaluate((node) => node.scrollTo(0, 420))
  await expect.poll(() => scrolled(page)).toBe(420)
  await openSettings(page)
  await expect(page).toHaveURL(/#\/settings$/)
  await expect(page.locator('dialog')).toHaveCount(0)
  for (const name of [/^Language: English/, /^How you eat: Anything/, 'Watch the intro', 'Erase my data'])
    await expect(page.getByRole('button', { name })).toBeVisible()
  for (const name of ['Pork', 'Beef', 'Cozy', 'Olive', 'Auto', 'Light', 'Dark', 'Theme colour', 'On', 'Off'])
    await expect(page.getByRole('button', { name, exact: true })).toBeVisible()
  // What the policy below these lines says, in the words of the first questions.
  await expect(
    page.getByText('Kept only on this device. Sent to Kucino just to make your plan, never stored there.'),
  ).toBeVisible()
  await expect(
    page.getByText('Hearts and cooked dishes are also on Kucino’s server, under a random number.'),
  ).toBeVisible()
  await leaveSettings(page)
  await expect(page).toHaveURL(/\/#\/$/)
  await expect.poll(() => scrolled(page)).toBe(420)
})
test('the back button of the phone goes the same way as the arrow, one page at a time', async ({ page }) => {
  await page.goto('/#/planner')
  await expect(title(page)).toHaveText('Planner')
  const before = await page.evaluate(() => history.length)
  await openSettings(page)
  await page.goBack()
  await expect(title(page)).toHaveText('Me')
  await page.goBack()
  await expect(title(page)).toHaveText('Planner')
  // The arrow steps back too, so nobody has to go through the settings again to leave the app.
  await openSettings(page)
  await leaveSettings(page)
  await expect(title(page)).toHaveText('Planner')
  expect(await page.evaluate(() => history.length)).toBe(before + 2)
  await page.goForward()
  await expect(title(page)).toHaveText('Me')
})
test('an address opened by itself still has a way back', async ({ page }) => {
  await page.goto('/#/settings')
  await expect(title(page)).toHaveText('Settings')
  await leaveSettings(page)
  await expect(page.locator('.deck')).toBeVisible()
})
test('light or dark, theme and accent show at once, and the page stays where it is', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 })
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await page.goto('/#/settings')
  await page.getByRole('button', { name: 'Dark', exact: true }).scrollIntoViewIfNeeded()
  await page.locator('.page-scroll').evaluate((node) => node.scrollBy(0, 60))
  const place = await scrolled(page)
  expect(place).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Dark', exact: true }).click()
  await expect(root(page)).toHaveAttribute('data-appearance', 'dark')
  await expect(page.getByRole('button', { name: 'Dark', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.getByRole('button', { name: 'Auto', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await page.getByRole('button', { name: 'Olive' }).click()
  await expect(root(page)).toHaveAttribute('data-palette', 'olive')
  await page.getByRole('button', { name: 'Sea', exact: true }).click()
  await expect(root(page)).toHaveAttribute('data-accent', 'sea')
  expect(await scrolled(page)).toBe(place)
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
  const beef = page.getByRole('button', { name: 'Beef', exact: true })
  await beef.click()
  await expect(beef).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Pork', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await expect(title(page)).toHaveText('Settings')
  await leaveSettings(page)
  await expect(title(page)).toHaveText('Beef Sinigang')
  await expect(page.locator('[data-line=beans] .amount')).toHaveText('300 g')
})
test('someone who eats no meat has none to choose, as soon as they say so', async ({ page }) => {
  await page.goto('/#/settings')
  await expect(page.getByRole('button', { name: 'Beef', exact: true })).toBeVisible()
  await page.getByRole('button', { name: /^How you eat/ }).click()
  await page.getByRole('button', { name: 'Vegetarian' }).click()
  await page.getByRole('button', { name: 'No allergies' }).click()
  await page.getByRole('button', { name: 'All countries' }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'How you eat: Vegetarian' })).toBeFocused()
  await expect(page.getByRole('button', { name: 'Beef', exact: true })).toHaveCount(0)
})
test('erasing asks first, can be left, and starts the app again from Home', async ({ page }) => {
  await page.goto('/#/planner')
  await openSettings(page)
  await page.getByRole('button', { name: 'Erase my data' }).click()
  const sheet = page.getByRole('dialog', { name: 'Erase my data' })
  await expect(sheet).toContainText('You will lose your saved recipes, planner and history.')
  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('kucino-diet'))).not.toBeNull()
  await page.getByRole('button', { name: 'Erase my data' }).click()
  await sheet.getByRole('button', { name: 'Yes, erase it' }).click()
  await expect(page.getByRole('heading', { name: 'How do you eat?' })).toBeVisible()
  await expect(page).toHaveURL(/\/#\/$/)
})
for (const [width, height, theme] of [
  [320, 568, 'light'],
  [390, 844, 'light'],
  [390, 844, 'dark'],
  [844, 390, 'dark'],
  [834, 1112, 'light'],
  [1440, 900, 'dark'],
] as const)
  test(`the settings fit and read well at ${width}×${height}, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await page.goto('/#/settings')
    await expect(title(page)).toBeVisible()
    expect(await misfits(page)).toEqual([])
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.map((v) => `${v.id} ${v.nodes[0]?.target}`)).toEqual([])
    await page.evaluate(() => {
      document.documentElement.dataset.phone = 'android'
    })
    expect(await misfits(page, 48)).toEqual([])
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%'
    })
    expect(await misfits(page)).toEqual([])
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
  expect(await turned('.entry > svg:last-child')).toContain('matrix(-1')
  // The mark at the start of a row is a picture and is not mirrored.
  expect(await turned('.entry > svg:first-child')).toBe('none')
})
test('the keyboard reaches Me and the settings from Home', async ({ page }) => {
  await page.goto('/#/')
  await page.getByRole('link', { name: 'Me', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('Me')
  await page.getByRole('link', { name: 'Settings', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('Settings')
  await openMe(page)
})
