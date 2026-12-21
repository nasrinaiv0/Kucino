import { expect, type Page, test } from '@playwright/test'

async function recipe(page: Page) {
  await page.goto('/#/recipe/adobo')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chicken Adobo')
}
async function guide(page: Page) {
  await page.getByRole('button', { name: 'Start cooking' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Begin step 1' }).click()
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
    await dialog.getByRole('button', { name: 'Next step' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
    await page.getByRole('button', { name: 'Recipes', exact: true }).click()
    await expect(page.locator('.catalog-item')).toHaveCount(8)
    await expect(page.locator('.catalog-item').filter({ hasText: 'Chicken Adobo' })).toHaveCount(0)
  })
})
