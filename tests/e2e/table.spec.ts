import { readdir, readFile } from 'node:fs/promises'
import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

const RECIPE = '**/v1/menu/**'
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const amount = (page: Page, food: string) =>
  page
    .locator('.needs li')
    .filter({ has: page.getByText(food, { exact: true }) })
    .locator('.amount')

/** How many dishes of the menu eat that way and have a recipe. */
async function written(way: 'vegetarian') {
  const facts: Record<string, { vegetarian: boolean | null }> = JSON.parse(
    await readFile('content/menu/diet.json', 'utf8'),
  )
  const recipes = await readdir('content/menu/recipes')
  return recipes.filter((file) => facts[file.replace('.json', '')]?.[way]).length
}

test('Home and Explore lead to the vegetarian menu, and each dish back to it', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: /The Vegetarian Table/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'The Vegetarian Table' })).toBeVisible()
  await expect(page.locator('.table .place')).toHaveText('200 dishes')
  // Eight parts of the world, and every dish stands in one of them.
  const dishes = page.locator('.region .catalog-item')
  const tabs = page.getByRole('tab')
  await expect(tabs).toHaveCount(8)
  let counted = 0
  for (const tab of await tabs.all()) {
    await tab.click()
    await expect(tab).toHaveAttribute('aria-selected', 'true')
    counted += await dishes.count()
  }
  expect(counted).toBe(200)
  await page.getByRole('tab', { name: 'West Asia', exact: true }).click()
  await dishes.filter({ hasText: 'Falafel' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Falafel' })).toBeVisible()
  await page.getByRole('link', { name: 'The Vegetarian Table' }).click()
  await expect(page.getByRole('tab', { name: 'West Asia', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await page.goto('/#/explore')
  await page.getByRole('link', { name: 'See all' }).click()
  await expect(tabs).toHaveCount(8)
})
test.describe('without the code that splits a menu', () => {
  test.use({ serviceWorkers: 'block' })
  test('all its dishes stand in one list', async ({ page }) => {
    const parts = (await readdir('build/web')).filter((name) => /^part-.*\.js$/.test(name))
    const texts = await Promise.all(parts.map((name) => readFile(`build/web/${name}`, 'utf8')))
    const split = parts.filter((_, at) => texts[at]?.includes('region-dishes'))
    // An earlier build may have left its own copy beside it.
    expect(split.length).toBeGreaterThan(0)
    for (const name of split) await page.route(`**/${name}`, (route) => route.abort())
    await page.goto('/#/menu/vegetarian')
    await expect(page.locator('.table .catalog-item')).toHaveCount(200)
    await expect(page.getByRole('tab')).toHaveCount(0)
  })
})
test('a dish on the menu can be cooked: amounts for any number of people, steps and safety', async ({
  page,
}) => {
  await page.goto('/#/dish/falafel')
  await expect(page.getByText('Coming soon')).toHaveCount(0)
  await expect(amount(page, 'Dried chickpeas')).toHaveText('250 g')
  await expect(page.locator('.menu-recipe .instructions li')).toHaveCount(8)
  await expect(page.getByText('Nobody at Kucino has cooked it yet.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Allergy notice' })).toContainText(
    'Gluten (wheat, rye, barley)',
  )
  const people = page.getByRole('textbox', { name: 'Number of servings' })
  await expect(page.getByText('Numbers inside the steps are for 4.')).toBeHidden()
  await people.fill('2')
  await people.press('Enter')
  await expect(amount(page, 'Dried chickpeas')).toHaveText('125 g')
  await expect(page.getByText('Numbers inside the steps are for 4.')).toBeVisible()
  await page.getByRole('button', { name: 'More: Number of servings' }).click()
  await expect(amount(page, 'Dried chickpeas')).toHaveText('188 g')
  await people.fill('900')
  await people.press('Enter')
  await expect(people).toHaveValue('24')
  await expect(amount(page, 'Dried chickpeas')).toHaveText('1500 g')
})
test('a recipe that cannot come says so and can be asked for again', async ({ page }) => {
  await page.route(RECIPE, (route) => route.abort())
  await page.goto('/#/dish/koshari')
  await expect(page.getByText('No connection. Try again.')).toBeVisible()
  await page.unroute(RECIPE)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(amount(page, 'Brown lentils')).toHaveText('150 g')
})
test('vegetarian dishes are found by diet, and only those someone has written a recipe for', async ({
  page,
}) => {
  await page.goto('/#/explore?diet=vegetarian')
  await expect(page.locator('.soon .catalog-item')).toHaveCount(await written('vegetarian'))
  await expect(page.getByRole('heading', { name: 'Coming soon' })).toBeHidden()
  await expect(page.locator('.page-scroll > .collection')).not.toContainText('Adobo')
})
for (const [width, height] of [
  [320, 640],
  [844, 390],
  [834, 1194],
  [1440, 900],
] as const)
  test(`the menu and a recipe fit ${width} by ${height} and pass an accessibility scan`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    for (const address of ['/#/menu/vegetarian', '/#/dish/spanakopita']) {
      await page.goto(address)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      if (address.includes('dish')) await expect(page.locator('.needs').first()).toBeVisible()
      expect(await overflow(page), address).toBe(0)
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((one) => one.effect?.getComputedTiming().iterations !== Infinity)
            .map((one) => one.finished.catch(() => null)),
        ).then(() => null),
      )
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(
        violations.map((v) => `${v.id} ${v.nodes[0]?.target}`),
        address,
      ).toEqual([])
    }
  })
