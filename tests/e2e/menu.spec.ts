import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

const waiting = (page: Page) => page.locator('.soon .catalog-item')
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

test('dishes to come show finished plates first and the rest when asked', async ({ page }) => {
  await page.goto('/#/explore')
  await expect(page.getByRole('heading', { name: 'Coming soon' })).toBeVisible()
  await expect(waiting(page)).toHaveCount(27)
  await page.getByRole('button', { name: 'Show all dishes' }).press('Enter')
  await expect(waiting(page)).toHaveCount(108)
  // The keyboard goes on with the first dish the button brought.
  await expect(waiting(page).nth(27)).toBeFocused()
  await expect(page.getByRole('button', { name: 'Show all dishes' })).toBeHidden()
  // None of them carries the halal mark: nobody has checked what is in them.
  await expect(page.locator('.soon .halal')).toHaveCount(0)
})
test('search and filters reach the dishes to come, and a hidden ingredient hides them', async ({ page }) => {
  await page.goto('/#/explore')
  await page.getByRole('searchbox').fill('ramen')
  await expect(waiting(page)).toHaveText([/Tonkotsu Ramen\s*Japan/])
  await expect(page.getByText('Nothing here')).toHaveCount(0)
  await page.getByRole('searchbox').fill('')
  await page.goto('/#/explore?country=TH&type=noodles')
  await expect(waiting(page)).toHaveText([/Pad Thai/, /Khao Soi/])
  await page.goto('/#/explore?diet=halal')
  await expect(page.locator('.page-scroll > .collection .catalog-item').first()).toBeVisible()
  await expect(waiting(page)).toHaveCount(0)
  await page.goto('/#/explore')
  await page.getByRole('button', { name: 'Filters' }).click()
  const sheet = page.getByRole('dialog', { name: 'Filters' })
  await sheet.getByRole('button', { name: 'More' }).click()
  await sheet.getByText('Hide ingredients').click()
  await sheet.getByRole('checkbox', { name: 'Garlic', exact: true }).check()
  await expect(waiting(page)).toHaveCount(0)
})
test('a dish to come shows its pictures, says so, and promises nothing', async ({ page }) => {
  await page.goto('/#/explore')
  await waiting(page).filter({ hasText: 'Rogan Josh' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Rogan Josh' })).toBeVisible()
  await expect(page).toHaveTitle('Rogan Josh · Kucino')
  await expect(page.getByText('Coming soon', { exact: true })).toBeVisible()
  await expect(page.getByText('AI image made for Kucino')).toBeVisible()
  await expect(page.getByRole('button', { name: /See recipe|Start cooking/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Enlarge photo 2 / 5, Rogan Josh' }).click()
  await expect(page.getByRole('dialog')).toContainText('2 / 5')
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveCount(0)
  await page.getByRole('link', { name: 'Explore', exact: true }).first().click()
  await expect(waiting(page).first()).toBeVisible()
  // A dish that does not exist leads home, as any other wrong address does.
  await page.goto('/#/dish/nothing')
  await expect(page.locator('.home')).toBeVisible()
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
  test(`the coming dishes fit ${width} by ${height} and pass an accessibility scan`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    for (const address of ['/#/explore?country=JP', '/#/dish/jaffna_crab_curry', '/#/dish/peking_duck']) {
      await page.goto(address)
      await expect(page.getByText('Coming soon').first()).toBeVisible()
      expect(await overflow(page), address).toBe(0)
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(
        violations.map((v) => `${v.id} ${v.nodes[0]?.target}`),
        address,
      ).toEqual([])
    }
  })
