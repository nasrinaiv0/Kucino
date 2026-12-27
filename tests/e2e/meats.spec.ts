import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { leaveSettings, openSettings } from './ways.ts'

const title = (page: Page) => page.getByRole('heading', { level: 1 })

test('a pork dish can be cooked with another meat, keeping the amount and the way back', async ({ page }) => {
  await page.goto('/#/recipe/sinigang')
  await expect(title(page)).toHaveText('Sinigang')
  const before = await page.evaluate(() => history.length)
  await page.getByRole('button', { name: 'Increase quantity' }).click()
  await expect(page.locator('[data-line=beans] .amount')).toHaveText('300 g')
  const swap = page.getByRole('button', { name: 'Change meat' })
  const box = await swap.boundingBox()
  expect(box?.height).toBeGreaterThanOrEqual(44)
  await swap.click()
  const sheet = page.getByRole('dialog', { name: 'Change meat' })
  await expect(sheet.getByRole('button', { name: 'Pork' })).toHaveAttribute('aria-pressed', 'true')
  await expect(sheet.getByText('Halal or kosher? Look for the mark. Kucino cannot check it.')).toBeVisible()
  const results = await new AxeBuilder({ page }).include('dialog').analyze()
  expect(results.violations).toEqual([])
  await sheet.getByRole('button', { name: 'Chicken' }).click()
  await expect(title(page)).toHaveText('Chicken Sinigang')
  await expect(page).toHaveURL(/#\/recipe\/sinigang_chicken\//)
  await expect(page.locator('[data-line=beans] .amount')).toHaveText('300 g')
  await expect(page.locator('.safety')).toContainText('74°C (165°F)')
  await expect(swap).toBeFocused()
  // One entry for the sheet at most: swapping replaces the address.
  expect(await page.evaluate(() => history.length)).toBeLessThanOrEqual(before + 1)
  await page.goto('/#/recipe/adobo')
  await expect(title(page)).toHaveText('Chicken Adobo')
  await expect(swap).toHaveCount(0)
})

test('the chosen meat shows wherever dishes are browsed, and hiding pork leaves the dish', async ({
  page,
}) => {
  await page.goto('/#/explore')
  const tiles = page.locator('.page-scroll > .collection .catalog-item')
  await expect(tiles).toHaveCount(9)
  await expect(tiles.filter({ hasText: 'Sinigang' })).toHaveText(/^Sinigang/)
  await page.getByRole('button', { name: 'Filters' }).click()
  await page.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByText('Hide ingredients').click()
  await page.getByRole('checkbox', { name: 'Pork belly' }).check()
  await page.getByRole('button', { name: 'Show 9 dishes' }).click()
  await expect(tiles.filter({ hasText: 'Beef Sinigang' })).toHaveCount(1)
  await page.goto('/#/recipe/sinigang')
  await openSettings(page)
  await page.getByRole('button', { name: 'Lamb' }).click()
  await leaveSettings(page)
  await expect(title(page)).toHaveText('Lamb Sinigang')
  await page.goto('/#/explore')
  await expect(tiles.filter({ hasText: 'Lamb Sinigang' })).toHaveCount(1)
  await expect(tiles).toHaveCount(9)
})
