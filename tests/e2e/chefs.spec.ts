import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

const HAT = 'Chef’s specialty'
const plates = (page: Page) => page.locator('.plates .catalog-item')
const known = (page: Page) => page.locator('.known a')
const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })

test('a chef shows what they are known for, and their dishes lead there and back', async ({ page }) => {
  await page.goto('/?quality=lite#/chefs')
  await page.getByRole('link', { name: /^Jamie Oliver/ }).click()
  await expect(known(page)).toHaveText(['Chicken in milk'])
  await expect(known(page)).toHaveAttribute('href', /^https:\/\/www\.jamieoliver\.com\//)
  await expect(page.getByRole('heading', { name: 'Specialties' })).toBeVisible()
  await expect(plates(page)).toHaveText([/Spaghetti aglio/, /Pad Thai/, /Butter Chicken/, /Thai Green Curry/])
  // Still said, in the same words, now that dishes stand beside the name.
  await expect(page.getByText('Not affiliated with Kucino. Not their recipes.')).toBeVisible()

  // A dish with a recipe opens it, and the round button leads back to the chef.
  await plates(page).filter({ hasText: 'Spaghetti aglio' }).click()
  await expect(page).toHaveURL(/#\/recipe\/aglio\/[\w.]+$/)
  await expect(title(page, 'Spaghetti aglio, olio e peperoncino')).toBeVisible()
  await expect(page.locator('.also-cooked')).toContainText('Also cooked by Jamie Oliver')
  await page.getByRole('button', { name: 'Jamie Oliver' }).click()
  await expect(title(page, 'Jamie Oliver')).toBeVisible()

  // A dish of the menu has a page of its own, from which back leads to the chef too.
  await plates(page).filter({ hasText: 'Pad Thai' }).click()
  await expect(title(page, 'Pad Thai')).toBeVisible()
  await expect(page.getByText('Rice noodles', { exact: false }).first()).toBeVisible()
  await expect(page.getByText('Coming soon', { exact: true })).toHaveCount(0)
  await expect(page.locator('.also-cooked')).toContainText('Also cooked by Jamie Oliver')
  await page.locator('.back').click()
  await expect(title(page, 'Jamie Oliver')).toBeVisible()

  // Someone who came another way finds the chef by the name there, and the way out of a chef is
  // the list of chefs.
  await page.goto('/?quality=lite#/dish/beef_rendang')
  await page.getByRole('link', { name: 'Gordon Ramsay' }).click()
  await expect(plates(page)).toHaveText([/Beef Rendang/])
  await page.getByRole('link', { name: 'All chefs' }).click()
  await expect(title(page, 'Chefs')).toBeVisible()
})
test('someone who did not come from a chef goes back to Explore, as before', async ({ page }) => {
  await page.goto('/?quality=lite#/chefs/oliver')
  await expect(plates(page)).toHaveCount(4)
  await page.goto('/?quality=lite#/explore')
  await page.getByRole('searchbox').fill('pad thai')
  await page.locator('.soon .catalog-item[href="#/dish/pad_thai"]').click()
  await expect(title(page, 'Pad Thai')).toBeVisible()
  await page.getByRole('link', { name: 'Explore', exact: true }).click()
  await page.locator('.page-scroll > .collection .catalog-item').filter({ hasText: 'aglio' }).click()
  await page.getByRole('button', { name: 'Recipe collection' }).click()
  await expect(title(page, 'Explore')).toBeVisible()
})
test('a chef with nothing on the menu gets their country’s dishes without the hat', async ({ page }) => {
  await page.goto('/#/chefs/bottura')
  await expect(page.getByRole('heading', { name: 'Italy', exact: true })).toBeVisible()
  // Dishes with a full recipe first, then others from the same country, four at most.
  await expect(plates(page)).toHaveText([/Spaghetti aglio/, /Lemon Gelato/, /Italy/, /Italy/])
  await expect(plates(page).locator('.chef-hat')).toHaveCount(0)
  await expect(known(page)).toHaveCount(3)
  // Nothing certain is known of this one, so nothing is claimed and no empty heading is left.
  await page.goto('/#/chefs/martinez')
  await expect(title(page, 'Virgilio Martínez')).toBeVisible()
  await expect(plates(page)).toHaveText([/Papa a la Huancaína/])
  await expect(plates(page).locator('.chef-hat')).toHaveCount(0)
  await expect(page.locator('.known')).toHaveCount(0)
})
test('the hat is on a chef’s dishes and on no others, clear of the name', async ({ page }) => {
  await page.goto('/#/explore')
  const recipes = page.locator('.page-scroll > .collection .catalog-item')
  await expect(recipes.filter({ hasText: 'aglio' })).toHaveAccessibleName(new RegExp(HAT))
  await expect(recipes.locator('.chef-hat')).toHaveCount(1)
  await page.getByRole('button', { name: 'Show all dishes' }).click()
  const coming = page.locator('.soon .catalog-item:has(.chef-hat) strong')
  const marked = (await coming.allTextContents()).sort()
  expect(marked).toEqual([
    ...['Beef Rendang', 'Butter Chicken', 'Hummus & Falafel', 'Lamb Shawarma', 'Nigiri Sushi'],
    ...['Pad Thai', 'Tabbouleh & Fattoush', 'Tempura', 'Thai Green Curry'],
  ])
  await expect(page.getByRole('link', { name: /^Tempura/ })).toHaveAccessibleName(
    `Tempura Japan ${HAT} Health score 74%, Healthier`,
  )
  // Both marks and the words on their card share one corner and never touch.
  for (const width of [320, 390, 834]) {
    await page.setViewportSize({ width, height: 844 })
    const touching = await page.locator('.catalog-item:has(.chef-hat)').evaluateAll((cards) =>
      cards.flatMap((card) => {
        const marks = [...card.querySelectorAll('.marks svg')].map((one) => one.getBoundingClientRect())
        const words = [...card.querySelectorAll('strong, small')].flatMap((one) => {
          const line = document.createRange()
          line.selectNodeContents(one)
          return [...line.getClientRects()]
        })
        // The room above and below the letters of a line may meet a mark. The letters may not.
        const meet = (a: DOMRect, b: DOMRect) =>
          a.right > b.left && b.right > a.left && a.bottom > b.top + 4 && b.bottom > a.top + 4
        const met = marks.some((mark, i) => [...marks.slice(i + 1), ...words].some((one) => meet(mark, one)))
        return met ? [card.textContent] : []
      }),
    )
    expect(touching, `at ${width}px`).toEqual([])
  }
  // The filter with Kucino's own picks is another thing: no dish there claims a chef.
  await page.goto('/#/explore?type=special')
  await expect(page.getByText('Kucino’s picks, not a chef’s.', { exact: true })).toBeVisible()
  await expect(page.locator('.chef-hat')).toHaveCount(0)
})
for (const [width, height, colorScheme] of [
  [320, 640, 'light'],
  [390, 844, 'dark'],
  [844, 390, 'light'],
] as const)
  test(`the pages of chefs and their dishes fit ${width} by ${height} and pass a scan`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width, height })
    // Contrast is judged on what stays, not on a frame of a fade.
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    for (const address of ['chefs/oliver', 'chefs/matsuhisa', 'dish/pad_thai', 'recipe/aglio']) {
      await page.goto(`/?quality=lite#/${address}`)
      await expect(page.locator('.chef-hat, .also-cooked').first()).toBeAttached()
      const past = await page.evaluate(() => {
        const inner = document.querySelector('.plates')
        return Math.max(
          inner ? inner.scrollWidth - inner.clientWidth : 0,
          document.documentElement.scrollWidth - innerWidth,
        )
      })
      expect(past, address).toBeLessThanOrEqual(0)
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(
        violations.map((v) => `${v.id} ${v.nodes[0]?.target}`),
        address,
      ).toEqual([])
    }
  })
