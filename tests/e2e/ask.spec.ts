import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { leaveSettings, openSettings } from './ways.ts'

// A device that has seen the welcome and was never asked anything.
test.use({ locale: 'en-PH', timezoneId: 'Asia/Manila', reducedMotion: 'reduce' })
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('asked')) return
    sessionStorage.setItem('asked', 'once')
    localStorage.removeItem('kucino-diet')
  })
})
const screen = (page: Page) => page.locator('.ask-screen')
const question = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
const kept = (page: Page, key: string) => page.evaluate((name) => localStorage.getItem(name), key)
const overflow = (page: Page) =>
  page.evaluate(() => {
    const box = document.querySelector('.ask-page')
    return Math.max(
      document.documentElement.scrollWidth - innerWidth,
      (box?.scrollWidth ?? 0) - (box?.clientWidth ?? 0),
    )
  })
/** Answers all three and waits for the app. */
async function answer(page: Page, eat: string, allergies: string[] = [], countries: string[] = []) {
  await page.getByRole('button', { name: eat, exact: true }).click()
  await expect(question(page, 'Any allergies?')).toBeVisible()
  for (const name of allergies) await page.getByRole('button', { name, exact: true }).click()
  await page.getByRole('button', { name: allergies.length ? 'Next' : 'No allergies' }).click()
  await expect(question(page, 'Which food do you love?')).toBeVisible()
  for (const name of countries) await page.getByRole('button', { name, exact: true }).click()
  await page.getByRole('button', { name: countries.length ? 'Start' : 'All countries' }).click()
  await expect(screen(page)).toHaveCount(0)
}
const names = (page: Page) => page.locator('.photo-card strong').allTextContents()
const MEAT = /adobo|sinigang|kare|tinola|pancit|beef|chicken|pork|lamb|duck|fish|prawn|crab|kebab/i

test('three questions come before any dish, one tap each, and are asked once', async ({ page }) => {
  await page.goto('/')
  await expect(question(page, 'How do you eat?')).toBeVisible()
  // Nothing is ticked for them, there is no way back, and one quiet way on.
  await expect(screen(page).locator('[aria-pressed="true"]')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Back' })).toHaveCount(0)
  await expect(screen(page).locator('.ask-foot button:visible')).toHaveText(['Skip'])
  await page.getByRole('button', { name: 'Vegetarian' }).click()
  await expect(question(page, 'Any allergies?')).toBeFocused()
  await expect(page.getByRole('img', { name: 'Step 2 of 3' })).toBeVisible()
  await page.getByRole('button', { name: 'Milk' }).click()
  // Going back loses nothing, and nothing is kept yet.
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Vegetarian' })).toHaveAttribute('aria-pressed', 'true')
  expect(await kept(page, 'kucino-diet')).toBeNull()
  await page.getByRole('button', { name: 'Vegetarian' }).click()
  await expect(page.getByRole('button', { name: 'Milk' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'Philippines', exact: true }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(screen(page)).toHaveCount(0)
  expect(JSON.parse((await kept(page, 'kucino-diet')) ?? '')).toEqual({
    eat: 'vegetarian',
    countries: ['PH'],
  })
  expect(JSON.parse((await kept(page, 'kucino-food')) ?? '').allergies).toEqual(['milk'])
  await page.reload()
  await expect(page.locator('.deck')).toBeVisible()
  await expect(screen(page)).toHaveCount(0)
})
test('the terms and the privacy policy are one quiet line under the first question, and nothing waits for them', async ({
  page,
}) => {
  await page.goto('/')
  await expect(question(page, 'How do you eat?')).toBeVisible()
  const line = screen(page).locator('.ask-papers')
  await expect(line).toHaveText('Terms · Privacy')
  await expect(line.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '#/legal/terms')
  await expect(line.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '#/legal/privacy')
  for (const name of ['Terms', 'Privacy']) {
    const box = await line.getByRole('link', { name }).boundingBox()
    expect(Math.min(box?.width ?? 0, box?.height ?? 0), name).toBeGreaterThanOrEqual(44)
  }
  // No box to tick and no button that agrees to anything: the answers are there to be tapped.
  await expect(screen(page).locator('input')).toHaveCount(0)
  await expect(screen(page).getByRole('button', { name: /agree|accept/i })).toHaveCount(0)
  expect(await overflow(page)).toBe(0)
  // Someone who goes to read finds the question again when they come back, and nothing was kept.
  // Each opens its own page, with the words to read, and not a page that failed.
  for (const [name, address, heading] of [
    ['Terms', /#\/legal\/terms$/, 'Terms of use'],
    ['Privacy', /#\/legal\/privacy$/, 'Privacy policy'],
  ] as const) {
    await line.getByRole('link', { name }).click()
    await expect(page).toHaveURL(address)
    await expect(screen(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading)
    await expect(page.locator('.reading-text h2').first()).toBeVisible()
    await page.goBack()
    await expect(question(page, 'How do you eat?')).toBeVisible()
  }
  expect(await kept(page, 'kucino-diet')).toBeNull()
  await page.getByRole('button', { name: 'Vegetarian' }).click()
  await expect(question(page, 'Any allergies?')).toBeVisible()
  // The line stands where the answers are first given, and only there.
  await expect(screen(page).locator('.ask-papers')).toHaveCount(0)
})
test('a vegetarian is never shown meat: not on Home, in Explore, on a chef, in a plan or by address', async ({
  page,
}) => {
  await page.goto('/')
  await answer(page, 'Vegetarian')
  await expect(page.locator('.deck .photo-card').first()).toBeVisible()
  expect((await names(page)).filter((name) => MEAT.test(name))).toEqual([])
  await page.goto('/#/explore')
  await expect(page.locator('.photo-card').nth(6)).toBeAttached()
  const shown = await names(page)
  expect(shown.filter((name) => MEAT.test(name))).toEqual([])
  expect(shown).toContain('Halo-Halo')
  // An address kept from before leads to the rest of the menu.
  await page.goto('/#/recipe/adobo')
  await expect(page).toHaveURL(/#\/explore$/)
  await page.goto('/#/dish/beef_rendang')
  await expect(page).toHaveURL(/#\/explore$/)
  await page.goto('/#/plan')
  await page.getByRole('button', { name: 'Plan my whole week' }).click()
  await expect(page.locator('.plan-week')).toHaveAttribute('aria-busy', 'false')
  const dishes = await page
    .locator('.week-dish')
    .evaluateAll((all) => all.map((one) => one.ariaLabel ?? one.textContent ?? ''))
  expect(dishes.length).toBeGreaterThan(0)
  expect(dishes.filter((name) => MEAT.test(name))).toEqual([])
})
test('for halal a pork dish comes with another meat, and pork is never offered', async ({ page }) => {
  await page.goto('/')
  await answer(page, 'Halal')
  await page.goto('/#/recipe/sinigang')
  await expect(page).toHaveURL(/#\/recipe\/sinigang_(beef|chicken|lamb)/)
  const picker = page.getByRole('button', { name: /meat/i })
  await picker.click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.getByRole('button', { name: 'Beef' })).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'Pork' })).toHaveCount(0)
})
test('a dish with their allergen carries a sign that names it, and comes after the ones without', async ({
  page,
}) => {
  await page.goto('/')
  await answer(page, 'Anything', ['Milk'])
  const first = page.locator('.deck .photo-card').first()
  await expect(first).toBeVisible()
  await expect(first).not.toContainText('Has milk')
  // Nor does the dish in front, which is the one that is looked at.
  await expect(page.locator('.facing h1')).not.toHaveText(/Halo-Halo|^$/)
  await page.goto('/#/explore')
  await expect(page.locator('.photo-card', { hasText: 'Halo-Halo' }).first()).toContainText('Has milk')
  await page.goto('/#/recipe/halo')
  await expect(page.getByRole('region', { name: 'Allergy notice' })).toContainText('Has milk')
})
test('the rarer allergies wait behind one press, and one that was chosen never hides again', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Anything', exact: true }).click()
  await expect(question(page, 'Any allergies?')).toBeVisible()
  const tiles = page.locator('.ask-allergies .tile:visible')
  // Three rows of three. The last names two of those behind it, so nobody thinks they are missing.
  await expect(tiles).toHaveCount(9)
  await expect(tiles.last()).toHaveText('More sesame, coconut…')
  await expect(tiles.nth(7)).toHaveText('Gluten wheat, rye, barley')
  await tiles.last().click()
  await expect(tiles).toHaveCount(14)
  await expect(page.getByRole('button', { name: 'Sesame' })).toBeFocused()
  const names = ['Sesame', 'Celery', 'Mustard', 'Lupin', 'Sulphites']
  for (const name of names) await page.getByRole('button', { name, exact: true }).click()
  await expect(page.getByRole('button', { name: 'Next' })).toBeInViewport({ ratio: 1 })
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'Back' }).click()
  for (const name of names)
    await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true')
  // Coconut is the only one left behind the press.
  await expect(tiles).toHaveCount(14)
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'All countries' }).click()
  await expect(screen(page)).toHaveCount(0)
  expect(JSON.parse((await kept(page, 'kucino-food')) ?? '').allergies).toEqual([
    ...['sesame', 'celery', 'mustard', 'lupin', 'sulphites'],
  ])
  await page.goto('/#/explore')
  await page.getByRole('searchbox').fill('Falafel')
  await expect(page.locator('.photo-card', { hasText: 'Falafel' }).first()).toContainText('Has sesame')
  await page.goto('/#/dish/falafel')
  await expect(page.getByRole('region', { name: 'Allergy notice' })).toContainText('Has sesame')
})
test('the countries they love come first', async ({ page }) => {
  await page.goto('/')
  await answer(page, 'Anything', [], ['Italy'])
  await expect(page.locator('.deck .photo-card').first()).toContainText('Spaghetti')
  await page.goto('/#/explore')
  await expect(page.locator('.photo-card').first()).toContainText('Spaghetti')
})
test('the answers can be changed in the settings, and the app follows at once', async ({ page }) => {
  await page.goto('/')
  await answer(page, 'Vegetarian')
  await openSettings(page)
  await page.getByRole('button', { name: /How you eat/ }).click()
  await expect(page.getByRole('button', { name: 'Vegetarian', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  // Leaving at the first question changes nothing.
  await page.keyboard.press('Escape')
  await expect(screen(page)).toHaveCount(0)
  expect(await kept(page, 'kucino-diet')).toContain('vegetarian')
  // Each row asks its own question again, and nothing more.
  await page.getByRole('button', { name: /How you eat/ }).click()
  await page.getByRole('button', { name: 'Anything' }).click()
  await expect(screen(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'How you eat: Anything' })).toBeFocused()
  await page.getByRole('button', { name: /^Allergies/ }).click()
  await expect(page.getByRole('heading', { name: 'Any allergies?' })).toBeVisible()
  await page.getByRole('button', { name: 'No allergies' }).click()
  await expect(screen(page)).toHaveCount(0)
  await page.getByRole('button', { name: /^Countries you love/ }).click()
  await page.getByRole('button', { name: 'All countries', exact: true }).click()
  await expect(screen(page)).toHaveCount(0)
  await leaveSettings(page)
  await expect(page.locator('.deck')).toContainText('Chicken Adobo')
})
test('asked again, "How do you eat?" has no Skip: leaving by any way keeps Halal', async ({ page }) => {
  await page.goto('/')
  await answer(page, 'Halal')
  for (const from of ['settings', 'profile']) {
    await page.goto(`/#/${from}`)
    const row = page.getByRole('button', { name: 'How you eat: Halal' })
    for (const leave of ['arrow', 'Escape']) {
      await row.click()
      await expect(question(page, 'How do you eat?')).toBeVisible()
      // The only things to press are the arrow and the three answers.
      await expect(page.getByRole('button', { name: 'Skip' })).toHaveCount(0)
      await expect(screen(page).locator('.ask-foot button:visible')).toHaveCount(0)
      await expect(screen(page).getByRole('button')).toHaveCount(4)
      if (leave === 'arrow') await screen(page).getByRole('button', { name: 'Back' }).click()
      else await page.keyboard.press('Escape')
      await expect(screen(page)).toHaveCount(0)
      expect(JSON.parse((await kept(page, 'kucino-diet')) ?? '').eat, `${from} ${leave}`).toBe('halal')
      await expect(row).toBeVisible()
    }
    // Pork did not come back.
    if (from === 'settings')
      await expect(page.getByRole('button', { name: /^Meat in pork dishes Pork/ })).toHaveCount(0)
  }
  // The other two questions keep their quiet answer, which says what it does.
  await page.goto('/#/settings')
  await page.getByRole('button', { name: /^Allergies/ }).click()
  await expect(screen(page).locator('.ask-foot button:visible')).toHaveText(['Done', 'No allergies'])
})
test('the long list of countries has the chosen ones first and a field to find one in', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('loved')) return
    sessionStorage.setItem('loved', 'once')
    localStorage.setItem('kucino-diet', JSON.stringify({ eat: 'any', countries: ['IT', 'GB'] }))
  })
  await page.goto('/#/settings')
  await page.getByRole('button', { name: /^Countries you love/ }).click()
  await expect(question(page, 'Which food do you love?')).toBeVisible()
  const tiles = screen(page).locator('.ask-countries button:visible')
  // What was chosen before stands first, so changing it is no search.
  await expect(tiles.nth(0)).toHaveAttribute('aria-pressed', 'true')
  await expect(tiles.nth(1)).toHaveAttribute('aria-pressed', 'true')
  await expect(tiles.nth(2)).toHaveAttribute('aria-pressed', 'false')
  expect(
    new Set(
      await tiles
        .locator('strong')
        .allTextContents()
        .then((all) => all.slice(0, 2)),
    ),
  ).toEqual(new Set(['Italy', 'United Kingdom']))
  // A dozen pictures need no field. It comes with the long list.
  const find = page.getByRole('searchbox', { name: 'Find: Countries you love' })
  await expect(find).toBeHidden()
  const more = page.getByRole('button', { name: 'More', exact: true })
  if (await more.count()) {
    await more.click()
    await expect(find).toBeVisible()
    await expect(find).toHaveAttribute('placeholder', 'Find')
    const all = await tiles.count()
    await find.fill('ÍTAL')
    await expect(tiles).toHaveCount(1)
    await expect(tiles.first()).toContainText('Italy')
    await find.fill('zzz')
    await expect(tiles).toHaveCount(0)
    await expect(screen(page).getByRole('status')).toHaveText('No match.')
    await find.fill('')
    await expect(tiles).toHaveCount(all)
    await expect(screen(page).getByRole('status')).toBeHidden()
    expect(await overflow(page)).toBeLessThanOrEqual(0)
  }
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  expect(JSON.parse((await kept(page, 'kucino-diet')) ?? '').countries.sort()).toEqual(['GB', 'IT'])
})
for (const [width, height, theme] of [
  [320, 568, 'light'],
  [390, 844, 'dark'],
  [844, 390, 'light'],
  [834, 1112, 'dark'],
  [1440, 900, 'light'],
] as const)
  test(`the questions fit and can be read at ${width}×${height}, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await page.goto('/')
    const check = async (name: string) => {
      await expect(question(page, name)).toBeVisible()
      expect(await overflow(page), name).toBeLessThanOrEqual(0)
      const small = await screen(page)
        .getByRole('button')
        .evaluateAll(
          (all) =>
            all
              .map((one) => one.getBoundingClientRect())
              .filter((box) => box.width > 0 && Math.min(box.width, box.height) < 44).length,
        )
      expect(small, name).toBe(0)
      // The way on is always on the screen, however little room there is.
      await expect(page.locator('.ask-pass')).toBeInViewport({ ratio: 1 })
      const { violations } = await new AxeBuilder({ page }).include('.ask-screen').analyze()
      expect(violations.map(({ id, nodes }) => [id, nodes.map((node) => node.html)])).toEqual([])
    }
    await check('How do you eat?')
    await screen(page).getByRole('button', { name: 'Halal' }).click()
    await check('Any allergies?')
    await screen(page).getByRole('button', { name: 'Egg' }).click()
    await screen(page).getByRole('button', { name: 'Next' }).click()
    await check('Which food do you love?')
  })
