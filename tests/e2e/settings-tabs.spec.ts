import { expect, type Page, test } from '@playwright/test'

test.use({ reducedMotion: 'reduce' })
const title = (page: Page) => page.getByRole('heading', { level: 1 })
const root = (page: Page) => page.locator('html')

test('what another tab changes shows here at once: the answers, the look, the steam and the language', async ({
  page,
  context,
}) => {
  await page.goto('/#/settings')
  const other = await context.newPage()
  await other.goto('/#/settings')
  await expect(other.getByRole('button', { name: 'How you eat: Anything' })).toBeVisible()
  // In the first tab: halal, the olive theme, and the steam off.
  await page.getByRole('button', { name: 'How you eat: Anything' }).click()
  await page.getByRole('button', { name: 'Halal', exact: true }).click()
  await expect(page.getByRole('button', { name: 'How you eat: Halal' })).toBeVisible()
  await page.getByRole('switch', { name: /^Steam/ }).click()
  await page.evaluate(() => localStorage.setItem('kucino-ui-palette', 'olive'))
  // The other tab was told by the browser and has drawn nothing anew by hand.
  await expect(other.getByRole('button', { name: 'How you eat: Halal' })).toBeVisible()
  await expect(other.getByRole('switch', { name: /^Steam/ })).toHaveAttribute('aria-checked', 'false')
  await other.evaluate(() => dispatchEvent(new StorageEvent('storage', { key: 'kucino-ui-palette' })))
  await expect(root(other)).toHaveAttribute('data-palette', 'olive')
  await expect(other.getByRole('link', { name: /^Appearance Olive/ })).toBeVisible()
  // No pork for halal, so the row about it is gone there too.
  await expect(other.getByRole('button', { name: /^Meat in pork dishes Pork/ })).toHaveCount(0)
  // "Me" follows in the same way.
  await other.goto('/#/profile')
  await expect(other.getByRole('button', { name: 'How you eat: Halal' })).toBeVisible()
  await page.getByRole('button', { name: 'How you eat: Halal' }).click()
  await page.getByRole('button', { name: 'Vegetarian', exact: true }).click()
  await expect(other.getByRole('button', { name: 'How you eat: Vegetarian' })).toBeVisible()
  // Another language chosen there is spoken here too, on the same page.
  await page.getByRole('button', { name: 'Language: English' }).click()
  await page
    .getByRole('dialog', { name: 'Language' })
    .getByRole('button', { name: /Italiano/ })
    .click()
  await expect(title(page)).toHaveText('Impostazioni')
  await expect(title(other)).toHaveText('Io')
  await expect(root(other)).toHaveAttribute('lang', 'it')
})

test('a tab that is looked at again reads what is kept, even where the browser said nothing', async ({
  page,
}) => {
  await page.goto('/#/settings/look')
  await expect(page.getByRole('button', { name: 'Cozy', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.evaluate(() => {
    localStorage.setItem('kucino-ui-palette', 'olive')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(root(page)).toHaveAttribute('data-palette', 'olive')
  await expect(page.getByRole('button', { name: 'Olive', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test.describe('without a connection', () => {
  test.use({ serviceWorkers: 'block' })
  test('a language whose words cannot be fetched is not taken: the page stays as it is and says why', async ({
    page,
    context,
  }) => {
    await page.goto('/#/settings')
    await expect(title(page)).toHaveText('Settings')
    await context.setOffline(true)
    await page.waitForFunction(() => !navigator.onLine)
    await page.getByRole('button', { name: 'Language: English' }).click()
    await page
      .getByRole('dialog', { name: 'Language' })
      .getByRole('button', { name: /Deutsch/ })
      .click()
    await expect(page.locator('.toast')).toHaveText('No connection. Try again later.')
    // Not German words under an English page, and no German voice for English words.
    await expect(page.getByRole('button', { name: 'Language: English' })).toBeVisible()
    await expect(title(page)).toHaveText('Settings')
    await expect(root(page)).toHaveAttribute('lang', 'en')
    expect(await page.evaluate(() => localStorage.getItem('kucino-ui-lang'))).not.toBe('de')
    // A language written in the app needs no connection.
    await page.getByRole('button', { name: 'Language: English' }).click()
    await page
      .getByRole('dialog', { name: 'Language' })
      .getByRole('button', { name: /Filipino/ })
      .click()
    await expect(title(page)).toHaveText('Mga setting')
    // With a connection German is taken and kept.
    await context.setOffline(false)
    await page.waitForFunction(() => navigator.onLine)
    await page.getByRole('button', { name: /^Wika/ }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Deutsch/ })
      .click()
    await expect(title(page)).toHaveText('Einstellungen')
    await expect(root(page)).toHaveAttribute('lang', 'de')
    expect(await page.evaluate(() => localStorage.getItem('kucino-ui-lang'))).toBe('de')
  })
})

test('every language in the list starts at the same place, with or without a second name', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/#/settings')
  await page.getByRole('button', { name: 'Language: English' }).click()
  const sheet = page.getByRole('dialog', { name: 'Language' })
  await expect(sheet.getByRole('listitem').first()).toBeVisible()
  const starts = await sheet.locator('.language .own').evaluateAll((all) =>
    all.map((one) => {
      const range = document.createRange()
      range.selectNodeContents(one)
      const row = one.closest('.language')?.getBoundingClientRect()
      return Math.round(range.getBoundingClientRect().left - (row?.left ?? 0))
    }),
  )
  expect(starts.length).toBeGreaterThan(60)
  expect(new Set(starts).size).toBe(1)
  // The hint is one word, as in the settings, and what the field is for is still said in full.
  const find = sheet.getByRole('searchbox', { name: 'Find a language' })
  await expect(find).toHaveAttribute('placeholder', 'Find')
})

test('coming back from a page under the settings, the keyboard is on the row that led there', async ({
  page,
}) => {
  await page.goto('/#/profile')
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(title(page)).toHaveText('Settings')
  for (const [row, heading] of [
    [/^Appearance/, 'Appearance'],
    [/^Your data/, 'Your data'],
  ] as const) {
    await page.getByRole('link', { name: row }).press('Enter')
    await expect(title(page)).toHaveText(heading)
    await page.goBack()
    await expect(title(page)).toHaveText('Settings')
    await expect(page.getByRole('link', { name: row })).toBeFocused()
  }
  // Opened anew, nothing is focused for them.
  await page.getByRole('link', { name: 'Me', exact: true }).click()
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(title(page)).toHaveText('Settings')
  await expect(page.locator('.set-row:focus')).toHaveCount(0)
})

for (const [width, height] of [
  [844, 390],
  [667, 375],
  [568, 320],
  [932, 430],
] as const)
  test(`with the phone on its side nothing stands under the round arrow at ${width}×${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    for (const address of ['#/settings', '#/settings/look', '#/settings/data']) {
      await page.goto(`/${address}`)
      await expect(title(page)).toBeVisible()
      const gap = await page.evaluate(() => {
        const arrow = document.querySelector('main > a.circle, main .back')?.getBoundingClientRect()
        const head = document.querySelector('.page-head')
        const next = head?.nextElementSibling?.getBoundingClientRect()
        return arrow && next ? next.top - arrow.bottom : null
      })
      expect(gap, address).not.toBeNull()
      expect(gap ?? 0, address).toBeGreaterThanOrEqual(8)
    }
  })

test('long names may break with a hyphen, and the German row about pork is short', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kucino-ui-lang', 'de'))
  await page.goto('/#/settings')
  await expect(title(page)).toHaveText('Einstellungen')
  const name = page.locator('.set-name', { hasText: 'Fleisch statt Schwein' })
  await expect(name).toBeVisible()
  expect(await name.evaluate((node) => getComputedStyle(node).hyphens)).toBe('auto')
  await page.goto('/#/settings/data')
  const erase = page.locator('.data-acts button > span').last()
  expect(await erase.evaluate((node) => getComputedStyle(node).hyphens)).toBe('auto')
})
