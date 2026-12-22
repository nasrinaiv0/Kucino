import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

const overflow = (page: Page) =>
  page.evaluate(() => {
    const scroll = document.querySelector('.page-scroll')
    const inner = scroll ? scroll.scrollWidth - scroll.clientWidth : 0
    return Math.max(inner, document.documentElement.scrollWidth - innerWidth)
  })

test('home turns through the dishes and opens the one in front', async ({ page }) => {
  await page.goto('/')
  const name = page.getByRole('heading', { level: 1 })
  await expect(name).toHaveText('Sinigang')
  // The dish named is the dish in the middle.
  const front = await page.getByRole('button', { name: 'Sinigang', exact: true }).boundingBox()
  expect((front?.x ?? 0) + (front?.width ?? 0) / 2).toBeCloseTo(195, -1)
  // A dish at the side comes to the front first; it does not open by surprise.
  await page.getByRole('button', { name: 'Pancit Bihon', exact: true }).click({ position: { x: 8, y: 200 } })
  await expect(name).toHaveText('Pancit Bihon')
  expect(page.url()).not.toContain('recipe')
  await page.getByRole('button', { name: 'See recipe' }).click()
  await expect(page.locator('.viewer')).toBeVisible()
  await expect(name).toHaveText('Pancit Bihon')
  await page.goBack()
  await expect(page.locator('.home')).toBeVisible()
  await expect(name).toHaveText('Pancit Bihon')
})

test('explore searches, hides an ingredient and explains an empty shelf', async ({ page }) => {
  await page.goto('/#/explore')
  const tiles = page.locator('.catalog-item')
  await expect(tiles).toHaveCount(9)
  await page.getByRole('searchbox').fill('italy')
  await expect(tiles).toHaveCount(2)
  await page.getByRole('searchbox').fill('')
  await page.getByRole('button', { name: 'Ingredient filters' }).click()
  await page.getByRole('checkbox', { name: 'Garlic', exact: true }).check()
  await expect(tiles.filter({ hasText: 'Chicken Adobo' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(tiles).toHaveCount(9)
  await page.getByRole('button', { name: 'Saved' }).click()
  await expect(page.getByText('Nothing saved yet')).toBeVisible()
})

test('chef profiles credit the photograph and claim no endorsement', async ({ page }) => {
  await page.goto('/#/chefs')
  const tiles = page.locator('.chef-tile')
  await expect.poll(() => tiles.count()).toBeGreaterThan(5)
  const name = await tiles.first().locator('strong').innerText()
  await tiles.first().click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
  await expect(page.getByText('Not affiliated with Kucino')).toBeVisible()
  await expect(page.locator('.fine a').first()).toHaveAttribute(
    'href',
    /^https:\/\/commons\.wikimedia\.org\//,
  )
  await page.getByRole('link', { name: 'All chefs' }).click()
  await expect(tiles.first()).toBeVisible()
})

test('every main screen fits and passes an accessibility scan', async ({ page }) => {
  test.setTimeout(90_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const [i, path] of ['/#/', '/#/explore', '/#/chefs', '/#/chefs/ramsay'].entries()) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    for (const [width, height] of [
      [320, 568],
      [844, 390],
      [1440, 900],
      [390, 844],
    ] as const) {
      await page.setViewportSize({ width, height })
      expect(await overflow(page), `${path} at ${width}`).toBeLessThanOrEqual(0)
    }
    await page.emulateMedia({ colorScheme: i % 2 ? 'dark' : 'light' })
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.map((v) => `${path} ${v.id} ${v.nodes[0]?.target}`)).toEqual([])
  }
})
