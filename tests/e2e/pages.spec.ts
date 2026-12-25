import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

const overflow = (page: Page) =>
  page.evaluate(() => {
    const scroll = document.querySelector('.page-scroll')
    const inner = scroll ? scroll.scrollWidth - scroll.clientWidth : 0
    return Math.max(inner, document.documentElement.scrollWidth - innerWidth)
  })

const NOT_ORIGINAL = 'Recipes here are not original. Each is recreated from the published recipe'

test('home turns through the dishes and opens the one in front', async ({ page }) => {
  await page.goto('/')
  const name = page.getByRole('heading', { level: 1 })
  await expect(name).toHaveText('Sinigang')
  // The dish named is the dish in the middle.
  const front = await page.getByRole('button', { name: 'Sinigang Philippines', exact: true }).boundingBox()
  expect((front?.x ?? 0) + (front?.width ?? 0) / 2).toBeCloseTo(195, -1)
  // A dish at the side comes to the front first; it does not open by surprise.
  await page
    .getByRole('button', { name: 'Pancit Bihon Philippines', exact: true })
    .click({ position: { x: 8, y: 200 } })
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
  await page.getByRole('button', { name: 'Filters' }).click()
  await page.getByText('Hide ingredients').click()
  await page.getByRole('checkbox', { name: 'Garlic', exact: true }).check()
  await expect(tiles.filter({ hasText: 'Chicken Adobo' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(tiles).toHaveCount(9)
  await page.getByRole('button', { name: 'Show 9 dishes' }).click()
  await page.getByRole('button', { name: 'Saved' }).click()
  await expect(page.getByText('Nothing saved yet')).toBeVisible()
})

test('categories and filters narrow the dishes and stay in the address', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Desserts' }).click()
  const tiles = page.locator('.catalog-item')
  await expect(tiles).toHaveCount(3)
  await expect(page.getByRole('link', { name: 'Desserts' })).toHaveAttribute('aria-current', 'true')
  await page.getByRole('button', { name: 'Filters' }).click()
  const sheet = page.getByRole('dialog', { name: 'Filters' })
  await sheet.getByText('Country').click()
  await sheet.getByRole('checkbox', { name: 'Philippines' }).check()
  await expect(tiles).toHaveText([/Halo-Halo/])
  // Opening another row closes the first, so one list shows at a time.
  await sheet.getByText('Difficulty').click()
  await expect(sheet.getByRole('checkbox', { name: 'Philippines' })).toBeHidden()
  await sheet.getByText('Country').click()
  const { violations } = await new AxeBuilder({ page }).include('dialog').analyze()
  expect(violations.map((v) => `${v.id} ${v.nodes[0]?.target}`)).toEqual([])
  await page.getByRole('button', { name: 'Show 1 dish' }).click()
  await expect(sheet).toBeHidden()
  await expect(page).toHaveURL(/type=dessert&country=PH$/)
  await expect(page.getByRole('button', { name: 'Filters, 1' })).toBeVisible()
  await page.reload()
  await expect(tiles).toHaveText([/Halo-Halo/])
  // Another kind of dish keeps the country.
  await page.getByRole('link', { name: 'Noodles and pasta' }).click()
  await expect(tiles).toHaveText([/Pancit Bihon/])
  await page.getByRole('button', { name: 'Filters, 1' }).click()
  await sheet.getByText('Country').click()
  await sheet.getByRole('checkbox', { name: 'Italy' }).check()
  await page.getByRole('button', { name: 'Show 2 dishes' }).click()
  await expect(tiles).toHaveCount(2)
  await page.getByRole('link', { name: 'Chef’s specials' }).click()
  await expect(page.getByText('Kucino’s own picks')).toBeVisible()
  await expect(page.getByText(NOT_ORIGINAL)).toBeVisible()
  await expect(tiles).toHaveCount(4)
})

test('chefs can be narrowed by country and by cooking', async ({ page }) => {
  await page.goto('/#/chefs')
  const tiles = page.locator('.chef-tile')
  await page.getByRole('button', { name: 'Filters' }).click()
  await page.getByText('Country').click()
  await page.getByRole('checkbox', { name: 'France' }).check()
  await expect(tiles).toHaveText([/Alain Ducasse/])
  await page.getByText('Cooking', { exact: true }).click()
  await page.getByRole('checkbox', { name: 'Japanese' }).check()
  await expect(tiles).toHaveCount(0)
  await page.getByRole('button', { name: 'Show 0 chefs' }).click()
  await expect(page.getByText('No chefs match.')).toBeVisible()
})

test('a recipe says it is recreated and links to the one it follows', async ({ page }) => {
  await page.goto('/?quality=lite#/recipe/adobo')
  await page.locator('.credits summary').click()
  const credits = page.locator('.credits')
  await expect(credits.getByText('Not an original recipe. Recreated from')).toBeVisible()
  await expect(credits.getByRole('link', { name: 'Adobo Chicken' })).toHaveAttribute(
    'href',
    /^https:\/\/en\.wikibooks\.org\//,
  )
})

test('steam drifts over a hot dish and can be turned off', async ({ page }) => {
  await page.goto('/?quality=lite#/recipe/adobo')
  await expect(page.locator('canvas.steam')).toBeAttached()
  await page.getByRole('button', { name: 'Recipe options' }).click()
  const steam = page.getByRole('heading', { name: 'Steam and mist' }).locator('+ .segments')
  await steam.getByRole('button', { name: 'Off' }).click()
  await expect(page.locator('canvas.steam')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.viewer')).toBeVisible()
  await expect(page.locator('canvas.steam')).toHaveCount(0)
})

test('chef profiles credit the photograph and claim no endorsement', async ({ page }) => {
  await page.goto('/#/chefs')
  const tiles = page.locator('.chef-tile')
  await expect.poll(() => tiles.count()).toBeGreaterThan(5)
  await expect(page.getByText('These chefs are not affiliated with Kucino')).toBeVisible()
  await expect(page.getByText(NOT_ORIGINAL)).toBeVisible()
  const name = await tiles.first().locator('strong').innerText()
  await tiles.first().click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
  await expect(page.getByText('Not affiliated with Kucino')).toBeVisible()
  await expect(page.getByText(NOT_ORIGINAL)).toBeVisible()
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
      // The glass kit resizes its drawing a frame after the window changes.
      await expect.poll(() => overflow(page), { message: `${path} at ${width}` }).toBeLessThanOrEqual(0)
    }
    await page.emulateMedia({ colorScheme: i % 2 ? 'dark' : 'light' })
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.map((v) => `${path} ${v.id} ${v.nodes[0]?.target}`)).toEqual([])
  }
})
