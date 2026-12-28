import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

const shelf = (page: Page, name: string) =>
  page.locator('.soon').filter({ has: page.getByRole('heading', { name, exact: true }) })
const ready = (page: Page) => shelf(page, 'Dishes').locator('.catalog-item')
const waiting = (page: Page) => shelf(page, 'Coming soon').locator('.catalog-item')
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

/** Words that are still fading in would be measured too pale. */
const still = (page: Page) =>
  page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((one) => one.effect?.getComputedTiming().iterations !== Infinity)
        .map((one) => one.finished.catch(() => null)),
    ).then(() => null),
  )

test('dishes with a recipe show finished plates first and the rest when asked', async ({ page }) => {
  await page.goto('/#/explore')
  await expect(page.getByRole('heading', { name: 'Dishes', exact: true })).toBeVisible()
  await expect(ready(page)).toHaveCount(24)
  // The first of them come from many places, not all from one.
  const places = await ready(page).locator('small').allTextContents()
  expect(new Set(places.slice(0, 8)).size).toBe(8)
  await page.getByRole('button', { name: 'Show all dishes' }).press('Enter')
  await expect(ready(page)).toHaveCount(110)
  // The keyboard goes on with the first dish the button brought.
  await expect(ready(page).nth(24)).toBeFocused()
  // The recipes are asked for again when the page opens, and the list stays open when they come.
  await page.waitForLoadState('networkidle')
  await expect(ready(page)).toHaveCount(110)
  await expect(page.getByRole('button', { name: 'Show all dishes' })).toBeHidden()
  // Only a dish without a recipe is said to be still to come.
  await expect(waiting(page)).toHaveText([/Khorkhog\s*Mongolia/])
  // None of them carries the halal mark: nobody who knows the rules has checked them.
  await expect(page.locator('.soon .halal')).toHaveCount(0)
})
test('search and filters reach the dishes of the menu, and a hidden ingredient hides them', async ({
  page,
}) => {
  await page.goto('/#/explore')
  await page.getByRole('searchbox').fill('ramen')
  await expect(ready(page)).toHaveText([/Tonkotsu Ramen\s*Japan/])
  await expect(page.getByText('Nothing here')).toHaveCount(0)
  await page.getByRole('searchbox').fill('')
  await page.goto('/#/explore?country=TH&type=noodles')
  await expect(ready(page)).toHaveText([/Pad Thai/, /Khao Soi/])
  await expect(waiting(page)).toHaveCount(0)
  await page.goto('/#/explore?diet=halal')
  await expect(page.locator('.page-scroll > .collection .catalog-item').first()).toBeVisible()
  await expect(ready(page)).toHaveCount(0)
  await page.goto('/#/explore')
  await page.getByRole('button', { name: 'Filters' }).click()
  const sheet = page.getByRole('dialog', { name: 'Filters' })
  await sheet.getByRole('button', { name: 'More' }).click()
  await sheet.getByText('Hide ingredients').click()
  await sheet.getByRole('checkbox', { name: 'Garlic', exact: true }).check()
  await expect(ready(page)).toHaveCount(0)
  await expect(waiting(page)).toHaveCount(0)
})
test('a dish to come shows its pictures, says so, and promises nothing', async ({ page }) => {
  await page.goto('/#/explore')
  await page.getByRole('searchbox').fill('khor')
  await waiting(page).filter({ hasText: 'Khorkhog' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Khorkhog' })).toBeVisible()
  await expect(page).toHaveTitle('Khorkhog · Kucino')
  await expect(page.getByText('Coming soon', { exact: true })).toBeVisible()
  await expect(page.getByText('AI image made for Kucino')).toBeVisible()
  await expect(page.getByRole('button', { name: /See recipe|Start cooking/ })).toHaveCount(0)
  await page
    .getByRole('button', { name: /Enlarge photo .*Khorkhog/ })
    .first()
    .click()
  await expect(page.getByRole('dialog')).toContainText('AI image made for Kucino')
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveCount(0)
  await page.getByRole('link', { name: 'Explore', exact: true }).first().click()
  await expect(ready(page).first()).toBeVisible()
  // A dish that does not exist is answered as a recipe that does not exist is.
  await page.goto('/#/dish/nothing')
  await expect(page.getByText('This did not open. Try again.')).toBeVisible()
  // An address from before the recipe came leads to the recipe.
  await page.goto('/#/dish/tinola')
  await expect(page).toHaveURL(/#\/recipe\/tinola\//)
})
test('the halo-halo recipe opens on the new pictures and says what they are', async ({ page }) => {
  await page.goto('/#/explore')
  await page.locator('.page-scroll > .collection .catalog-item').filter({ hasText: 'Halo-Halo' }).click()
  await page.locator('.strip .shot').first().click()
  await expect(page.getByRole('dialog')).toContainText('AI image made for Kucino')
})
for (const [width, height] of [
  [320, 640],
  [844, 390],
  [1194, 834],
] as const)
  test(`the dishes of the menu fit ${width} by ${height} and pass an accessibility scan`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    for (const [address, sign] of [
      ['/#/explore?country=JP', '.soon .catalog-item'],
      ['/#/dish/jaffna_crab_curry', '.needs li'],
      ['/#/dish/khorkhog', '.summary'],
    ] as const) {
      await page.goto(address)
      await expect(page.locator(sign).first()).toBeVisible()
      expect(await overflow(page), address).toBe(0)
      await still(page)
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(
        violations.map((v) => `${v.id} ${v.nodes[0]?.target}`),
        address,
      ).toEqual([])
    }
  })
