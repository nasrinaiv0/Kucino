import { expect, type Page, test } from '@playwright/test'
import { eraseSheet } from './ways.ts'

async function recipe(page: Page) {
  await page.goto('/#/recipe/adobo')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chicken Adobo')
}
async function guide(page: Page) {
  await page.getByRole('button', { name: 'Start cooking' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(dialog.getByText('Step 1 of 6')).toBeVisible()
  return dialog
}

test.describe('Edition and profile transport faults', () => {
  test.use({ serviceWorkers: 'block' })
  test('a retired edition closes the open guide and keeps the rest of the library available', async ({
    page,
  }) => {
    await recipe(page)
    const dialog = await guide(page)
    await page.route('**/v1/cooking-sessions/*/events', (route) =>
      route.fulfill({ status: 404, json: { code: 'unavailable' } }),
    )
    await dialog.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
    await page.getByRole('button', { name: 'Recipes', exact: true }).click()
    await expect(page.locator('.page-scroll > .collection .catalog-item')).toHaveCount(8)
    await expect(
      page.locator('.page-scroll > .collection .catalog-item').filter({ hasText: 'Chicken Adobo' }),
    ).toHaveCount(0)
  })
})

/** The sheet that asks before erasing. Its button "Erase it" is returned, not yet pressed. */
async function resetPrompt(page: Page) {
  const sheet = await eraseSheet(page)
  return sheet.getByRole('button', { name: 'Erase it' })
}
/** The last press of the sheet, after which the app starts again. */
const startAgain = (page: Page) => page.getByRole('dialog').getByRole('button', { name: 'Start again' })

/** After a reset the app starts from Home and asks its first questions, as it does of a new device. */
async function afresh(page: Page) {
  await expect(page.getByRole('heading', { name: 'How do you eat?' })).toBeVisible()
  await expect(page).toHaveURL(/\/#\/$/)
  for (const name of ['Skip', 'No allergies', 'All countries'])
    await page.getByRole('button', { name }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

test.describe('Profile lifecycle', () => {
  test.use({ serviceWorkers: 'block' })
  test('a reset without a connection clears this device at once, unsent steps too, and says the server is still to be told', async ({
    page,
    context,
  }) => {
    await recipe(page)
    const dialog = await guide(page)
    await page.route('**/v1/cooking-sessions/*/events', (r) => r.abort())
    await dialog.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(dialog.getByText('Step 2 of 6')).toBeVisible()
    await dialog.getByRole('button', { name: 'Close' }).click()
    const reset = await resetPrompt(page)
    await context.setOffline(true)
    await page.waitForFunction(() => !navigator.onLine)
    await reset.click()
    // It used to say "No connection. Try again." and erase nothing at all.
    await expect(page.getByRole('dialog')).toContainText(
      'Erased on this device. Kucino’s server could not be reached.',
    )
    await expect(page.getByText('No connection. Try again.')).toHaveCount(0)
    expect(await page.evaluate(() => localStorage.getItem('kucino-diet'))).toBeNull()
    await context.setOffline(false)
    await page.unroute('**/v1/cooking-sessions/*/events')
    const again = page.waitForEvent('load')
    await startAgain(page).click()
    await again
    await afresh(page)
    // The step taken before is not waiting anywhere: the dish starts from its beginning.
    await recipe(page)
    await expect(page.getByRole('button', { name: 'Start cooking' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continue cooking' })).toHaveCount(0)
  })
  test('a confirmed reset also forgets the household, what it avoids and the meat it chose', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      // Only on the first load: the reload after the reset must find what the reset left.
      if (sessionStorage.getItem('seeded')) return
      sessionStorage.setItem('seeded', 'yes')
      localStorage.setItem('kucino-plan', JSON.stringify({ budget: 50_000, avoid: ['peanut'] }))
      localStorage.setItem('kucino-plan-reader', 'anthropic')
      localStorage.setItem('kucino-ui-meat', 'beef')
    })
    await recipe(page)
    const reset = await resetPrompt(page)
    // The reset ends by loading the page again. Looking sooner would look while it still works.
    await reset.click()
    const again = page.waitForEvent('load')
    await startAgain(page).click()
    await again
    await expect(page.getByRole('heading', { name: 'How do you eat?' })).toBeVisible()
    expect(
      await page.evaluate(() => [
        localStorage.getItem('kucino-plan'),
        localStorage.getItem('kucino-plan-reader'),
        localStorage.getItem('kucino-ui-meat'),
      ]),
    ).toEqual([null, null, null])
    await afresh(page)
    await recipe(page)
    await expect(page.getByRole('button', { name: 'Start cooking' })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
  test('a confirmed reset dismisses the other tab and only the new profile can save', async ({
    page,
    context,
  }) => {
    await recipe(page)
    const other = await context.newPage()
    await recipe(other)
    await guide(other)
    const reset = await resetPrompt(page)
    await reset.click()
    await expect(other.getByRole('dialog')).toHaveCount(0)
    await expect(other.getByRole('button', { name: 'Try again' })).toBeVisible()
    await startAgain(page).click()
    await afresh(page)
    await recipe(page)
    await expect(page.getByRole('button', { name: 'Start cooking' })).toBeVisible()
    await page.getByRole('button', { name: 'Love this dish' }).click()
    await expect(page.getByRole('button', { name: 'Love this dish' })).toHaveAttribute('aria-pressed', 'true')
    await other.reload()
    await expect(other.getByRole('button', { name: 'Love this dish' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(other.getByRole('button', { name: 'Start cooking' })).toBeVisible()
  })
})
