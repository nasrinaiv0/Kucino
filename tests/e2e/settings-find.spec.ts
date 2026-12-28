import { expect, type Page, test } from '@playwright/test'

test.use({ reducedMotion: 'reduce' })
const field = (page: Page) => page.getByRole('searchbox', { name: 'Search settings' })
/** The rows on the screen, by name, and the headings over them. */
const rows = (page: Page) => page.locator('.set-row:visible .set-name')
const headings = (page: Page) => page.locator('.set-group:visible h2')
const ALL = 15

test('a setting is found by its name, by what it does, and by the heading over it', async ({ page }) => {
  await page.goto('/#/settings')
  await expect(rows(page)).toHaveCount(ALL)
  await expect(field(page)).toHaveValue('')
  // Its name, from the first letters on.
  await field(page).fill('aller')
  await expect(rows(page)).toHaveText(['Allergies'])
  await expect(headings(page)).toHaveText(['Food'])
  // What it does: a line nobody sees, which the search reads and a screen reader says.
  await field(page).fill('microphone')
  await expect(rows(page)).toHaveText(['Voice while cooking'])
  await expect(page.getByRole('button', { name: 'Voice while cooking' })).toHaveAccessibleDescription(
    'Reading aloud, the microphone, and how to stop listening',
  )
  await expect(page.getByText('Reading aloud, the microphone')).toBeHidden()
  await field(page).fill('fonts')
  await expect(rows(page)).toHaveText(['Licences'])
  // The heading of its group brings the whole group.
  await field(page).fill('look')
  await expect(rows(page)).toHaveText(['Appearance', 'Language'])
  await expect(headings(page)).toHaveText(['Look'])
  // Several words, in any order, each found somewhere.
  await field(page).fill('dark theme')
  await expect(rows(page)).toHaveText(['Appearance'])
  await field(page).fill('   ')
  await expect(rows(page)).toHaveCount(ALL)
})

test('capitals and accents do not matter, in English or in another language', async ({ page }) => {
  await page.goto('/#/settings')
  await field(page).fill('ÀLLÉRGIES')
  await expect(rows(page)).toHaveText(['Allergies'])
  await page.addInitScript(() => localStorage.setItem('kucino-ui-lang', 'it'))
  await page.reload()
  const cerca = page.getByRole('searchbox', { name: 'Cerca nelle impostazioni' })
  await expect(cerca).toHaveValue('')
  // "CARNE" finds "Carne", and "cio" finds "ciò".
  await cerca.fill('CARNE')
  await expect(rows(page)).toHaveText(['Carne nei piatti di maiale'])
  await cerca.fill('cio che sa')
  await expect(rows(page)).toHaveText(['Informativa sulla privacy'])
})

test('when nothing fits the page says so, with one way to clear what was typed', async ({ page }) => {
  await page.goto('/#/settings')
  const none = page.getByRole('status').filter({ hasText: 'No settings match' })
  await expect(none).toBeHidden()
  await field(page).fill('zebra')
  await expect(rows(page)).toHaveCount(0)
  await expect(headings(page)).toHaveCount(0)
  await expect(none).toContainText('No settings match “zebra”')
  await expect(none.getByRole('button')).toHaveText(['Clear'])
  const clear = none.getByRole('button', { name: 'Clear' })
  const box = await clear.boundingBox()
  expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(44)
  await clear.click()
  await expect(field(page)).toHaveValue('')
  await expect(field(page)).toBeFocused()
  await expect(rows(page)).toHaveCount(ALL)
  await expect(none).toBeHidden()
  // The line under the list is not a setting and stays whatever is typed.
  await expect(page.getByText('Kucino is a product of NasrinAI.')).toBeVisible()
})

test('a row that is not offered is not found either', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('kucino-diet', JSON.stringify({ eat: 'vegetarian', countries: [] })),
  )
  await page.goto('/#/settings')
  await expect(rows(page)).toHaveCount(ALL - 1)
  await field(page).fill('pork')
  await expect(rows(page)).toHaveCount(0)
  await expect(page.getByText('No settings match “pork”')).toBeVisible()
})

test('what was typed is gone when the page is left, by a row or by the arrow', async ({ page }) => {
  await page.goto('/#/profile')
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await field(page).fill('data')
  await expect(rows(page)).toHaveText(['Your data'])
  await page.getByRole('link', { name: /^Your data/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your data')
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(field(page)).toHaveValue('')
  await expect(rows(page)).toHaveCount(ALL)
  await field(page).fill('steam')
  await page.getByRole('link', { name: 'Me', exact: true }).click()
  await page.goForward()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings')
  await expect(field(page)).toHaveValue('')
  await expect(rows(page)).toHaveCount(ALL)
})

test('the keyboard goes from the field to the first row that fits', async ({ page }) => {
  await page.goto('/#/settings')
  await field(page).focus()
  await page.keyboard.type('version')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: /^Version/ })).toBeFocused()
})
