import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { leaveSettings, openSettings } from './ways.ts'

const overflow = (page: Page) =>
  page.evaluate(() => {
    const scroll = document.querySelector('.page-scroll')
    const inner = scroll ? scroll.scrollWidth - scroll.clientWidth : 0
    return Math.max(inner, document.documentElement.scrollWidth - innerWidth)
  })

/** The dishes that can be cooked. Those still to come have a shelf of their own under them. */
const RECIPES = '.page-scroll > .collection .catalog-item'
const NOT_ORIGINAL = 'Recipes are recreated or written for Kucino. No chef made them.'

/** The dish beside the one that Home opens on. */
const SIDE = 'Spaghetti aglio, olio e peperoncino'

test('home turns through the dishes and opens the one in front', async ({ page }) => {
  await page.goto('/')
  const name = page.getByRole('heading', { level: 1 })
  await expect(name).toHaveText('Halo-Halo')
  // The dish named is the dish in the middle.
  const front = await page
    .getByRole('button', { name: 'Halo-Halo Philippines Halal-friendly', exact: true })
    .boundingBox()
  expect((front?.x ?? 0) + (front?.width ?? 0) / 2).toBeCloseTo(195, -1)
  // While Home fades in, a press goes nowhere. The test would then bring the whole card into
  // sight by turning the counter itself, and press the dish in front.
  await page.waitForFunction(() => !document.documentElement.matches(':active-view-transition'))
  // A dish at the side comes to the front first; it does not open by surprise.
  await page
    .getByRole('button', {
      name: `${SIDE} Italy Chef’s specialty Halal-friendly Health score 72%, Healthier`,
      exact: true,
    })
    .click({ position: { x: 8, y: 200 } })
  await expect(name).toHaveText(SIDE)
  expect(page.url()).not.toContain('recipe')
  await page.getByRole('button', { name: 'See recipe' }).click()
  await expect(page.locator('.viewer')).toBeVisible()
  await expect(name).toHaveText(SIDE)
  await page.goBack()
  await expect(page.locator('.home')).toBeVisible()
  await expect(name).toHaveText(SIDE)
})

test('explore searches, hides an ingredient and explains an empty shelf', async ({ page }) => {
  await page.goto('/#/explore')
  const tiles = page.locator(RECIPES)
  await expect(tiles).toHaveCount(9)
  await page.getByRole('searchbox').fill('italy')
  await expect(tiles).toHaveCount(2)
  await page.getByRole('searchbox').fill('')
  await page.getByRole('button', { name: 'Filters' }).click()
  const sheet = page.getByRole('dialog', { name: 'Filters' })
  await sheet.getByRole('button', { name: 'More' }).click()
  await sheet.getByText('Hide ingredients').click()
  // Hiding an ingredient is a convenience, and the sheet says it is not an allergy check.
  await expect(sheet.getByText('Not an allergy check. Always read the label.')).toBeVisible()
  // A long list can be narrowed by typing, and what is typed unticks nothing.
  await sheet.getByRole('searchbox', { name: 'Find: Hide ingredients' }).fill('garl')
  await expect(sheet.getByRole('checkbox', { name: 'Chicken', exact: true })).toBeHidden()
  await sheet.getByRole('checkbox', { name: 'Garlic', exact: true }).check()
  await expect(tiles.filter({ hasText: 'Chicken Adobo' })).toHaveCount(0)
  await sheet.getByRole('searchbox', { name: 'Find: Hide ingredients' }).fill('zzz')
  await expect(sheet.getByText('No match.')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(tiles).toHaveCount(9)
  await page.getByRole('button', { name: /^Show \d{2,} dishes$/ }).click()
  await page.getByRole('button', { name: 'Saved' }).click()
  await expect(page.getByText('Nothing saved yet')).toBeVisible()
})

test('categories and filters narrow the dishes and stay in the address', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Desserts' }).click()
  const tiles = page.locator(RECIPES)
  await expect(tiles).toHaveCount(3)
  await expect(page.getByRole('link', { name: 'Desserts' })).toHaveAttribute('aria-current', 'true')
  await page.getByRole('button', { name: 'Filters, 1' }).click()
  const sheet = page.getByRole('dialog', { name: 'Filters' })
  await sheet.getByText('Country').click()
  // Each choice says how many dishes it would show, in words for a screen reader.
  await expect(sheet.getByRole('checkbox', { name: 'Italy' })).toHaveAccessibleDescription('4 dishes')
  await sheet.getByRole('checkbox', { name: 'Philippines' }).check()
  await expect(tiles).toHaveText([/Halo-Halo/])
  // Opening another row closes the first, so one list shows at a time.
  await sheet.getByRole('button', { name: 'More' }).click()
  await sheet.getByText('Difficulty').click()
  await expect(sheet.getByRole('checkbox', { name: 'Philippines' })).toBeHidden()
  await expect(sheet.getByText('5 dishes do not say.')).toBeVisible()
  await sheet.getByText('Country').click()
  const { violations } = await new AxeBuilder({ page }).include('dialog').analyze()
  expect(violations.map((v) => `${v.id} ${v.nodes[0]?.target}`)).toEqual([])
  await page.getByRole('button', { name: 'Show 2 dishes' }).click()
  await expect(sheet).toBeHidden()
  await expect(page).toHaveURL(/type=dessert&country=PH$/)
  await expect(page.getByRole('button', { name: 'Filters, 2' })).toBeVisible()
  await page.reload()
  await expect(tiles).toHaveText([/Halo-Halo/])
  // Another kind of dish keeps the country.
  await page.getByRole('link', { name: 'Noodles and pasta' }).click()
  await expect(tiles).toHaveText([/Pancit Bihon/])
  await page.getByRole('button', { name: 'Filters, 2' }).click()
  await sheet.getByText('Country').click()
  await sheet.getByRole('checkbox', { name: 'Italy' }).check()
  await page.getByRole('button', { name: /^Show \d+ dishes$/ }).click()
  await expect(tiles).toHaveCount(2)
  await page.getByRole('link', { name: 'Chef’s specials' }).click()
  await expect(page.getByText('Kucino’s picks, not a chef’s.', { exact: true })).toBeVisible()
  await expect(page.getByText(NOT_ORIGINAL)).toBeVisible()
  await expect(tiles).toHaveCount(4)
})

test('kinds of dish with no recipe are named in words and never offered', async ({ page }) => {
  await page.goto('/#/explore')
  // The photo row links only to kinds that hold a dish, to cook now or still to come.
  await expect(page.getByRole('list', { name: 'Categories' }).getByRole('link')).toHaveText([
    'Chef’s specials',
    'Soups',
    'With rice',
    'Noodles and pasta',
    'Salads',
    'Snacks',
    'Bread',
    'Pastries',
    'Desserts',
  ])
  await page.getByRole('button', { name: 'Filters' }).click()
  const sheet = page.getByRole('dialog', { name: 'Filters' })
  await sheet.getByText('Kind of dish').click()
  await expect(sheet.getByText('Not in the collection yet: drinks.')).toBeVisible()
  await expect(sheet.getByRole('checkbox', { name: 'Drinks' })).toHaveCount(0)
  // The specials can be chosen here too, so the sheet repeats that no chef is behind them.
  await expect(sheet.getByText('Chef’s specials are Kucino’s picks, not a chef’s.')).toBeVisible()
  await sheet.getByRole('checkbox', { name: 'Soups' }).check()
  await sheet.getByRole('checkbox', { name: 'Desserts' }).check()
  // The sheet and the photo row are two views of one choice.
  await page.getByRole('button', { name: /^Show \d{2,} dishes$/ }).click()
  await expect(page).toHaveURL(/#\/explore\?type=soup,dessert$/)
  await expect(page.locator('.category[aria-current]')).toHaveText(['Soups', 'Desserts'])
  // Someone who types a kind that is missing is told so, with one way back.
  await page.getByRole('searchbox').fill('drinks')
  await expect(page.getByText('No drinks yet.')).toBeVisible()
  await page.getByRole('button', { name: 'Show all dishes' }).click()
  await expect(page.locator(RECIPES)).toHaveCount(9)
  await expect(page.getByRole('searchbox')).toHaveValue('')
  await expect(page).toHaveURL(/#\/explore$/)
})

test('a meal, a time and a shared address each narrow the dishes truthfully', async ({ page }) => {
  await page.goto('/#/explore?meal=breakfast')
  const tiles = page.locator(RECIPES)
  await expect(tiles).toHaveText([/Chicken Adobo/, /Pancit Bihon/])
  // Only one recipe publishes its times, and the sheet says how many do not.
  await page.goto('/#/explore?time=15')
  await expect(tiles).toHaveCount(1)
  await page.getByRole('button', { name: 'Filters, 1' }).click()
  const sheet = page.getByRole('dialog', { name: 'Filters' })
  await sheet.getByText('Time', { exact: true }).click()
  await expect(sheet.getByText('8 dishes do not say')).toBeVisible()
  await expect(sheet.getByRole('checkbox', { name: '15 minutes or less' })).toBeChecked()
  // With the time chosen, breakfast would show nothing, and says so before it is tapped.
  await sheet.getByText('Meal', { exact: true }).click()
  await expect(sheet.getByRole('checkbox', { name: 'Breakfast' })).toHaveAccessibleDescription('0 dishes')
  await expect(sheet.getByRole('checkbox', { name: 'Dinner' })).toHaveAccessibleDescription('1 dish')
  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()
  // A link naming something Kucino does not sort by is tidied, not shown as an empty page.
  await page.goto('/#/explore?type=pizza&country=PH')
  await expect(tiles).toHaveCount(6)
  await expect(page.getByRole('list', { name: 'Filters in use' }).getByRole('button')).toHaveText([
    'Philippines',
  ])
})

test('filters in use read as words that leave one by one, by touch or keyboard', async ({ page }) => {
  await page.goto('/#/explore?type=salad&country=IT')
  const tiles = page.locator(RECIPES)
  const words = page.getByRole('list', { name: 'Filters in use' })
  // Nothing matches: the page says so and offers one way out, beside the words themselves.
  await expect(page.getByText('Nothing matches.')).toBeVisible()
  await expect(words.getByRole('button')).toHaveText(['Salads', 'Italy'])
  for (const control of await page.locator('.chosen-row button, .nothing button').all())
    await expect.poll(async () => (await control.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  await words.getByRole('button', { name: 'Remove Salads' }).click()
  await expect(tiles).toHaveCount(2)
  await expect(page).toHaveURL(/#\/explore\?country=IT$/)
  // One word clears itself, so "Clear all" waits until there are several.
  await expect(page.getByRole('button', { name: 'Clear all' })).toBeHidden()
  await expect(words.getByRole('button', { name: 'Remove Italy' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(tiles).toHaveCount(9)
  await expect(page).toHaveURL(/#\/explore$/)
  await expect(page.getByRole('button', { name: 'Filters' })).toBeFocused()
  await page.goto('/#/explore?type=dessert&meal=lunch&level=easy')
  await expect(page.getByText('Nothing matches.')).toBeVisible()
  await page.getByRole('button', { name: 'Clear all' }).click()
  await expect(tiles).toHaveCount(9)
  await expect(words).toBeHidden()
})

test('the filter sheet fits a small phone in the dark, with every target big enough', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await page.goto('/#/explore?type=dessert&country=PH')
  await page.getByRole('button', { name: 'Filters, 2' }).click()
  const sheet = page.getByRole('dialog', { name: 'Filters' })
  await sheet.getByRole('button', { name: 'More' }).click()
  await sheet.getByText('Hide ingredients').click()
  await sheet.getByRole('checkbox', { name: 'Garlic', exact: true }).check()
  expect(await overflow(page)).toBeLessThanOrEqual(0)
  const { violations } = await new AxeBuilder({ page }).include('dialog').analyze()
  expect(violations.map((v) => `${v.id} ${v.nodes[0]?.target}`)).toEqual([])
  // The closing button stays in reach under a long list.
  await expect(page.getByRole('button', { name: 'Show 1 dish' })).toBeInViewport({ ratio: 1 })
  const targets = sheet.locator('summary:visible, .checkbox:visible, button:visible, input:visible')
  for (const box of await targets.evaluateAll((all) => all.map((one) => one.getBoundingClientRect().height)))
    expect(box).toBeGreaterThanOrEqual(44)
  await page.getByRole('button', { name: 'Show 1 dish' }).click()
  const { violations: behind } = await new AxeBuilder({ page }).analyze()
  expect(behind.map((v) => `${v.id} ${v.nodes[0]?.target}`)).toEqual([])
  expect(await overflow(page)).toBeLessThanOrEqual(0)
})

test('chefs can be narrowed by country and by cooking', async ({ page }) => {
  await page.goto('/#/chefs')
  const tiles = page.locator('.chef-tile')
  await page.getByRole('button', { name: 'Filters' }).click()
  await page.getByText('Country').click()
  await expect(page.getByRole('checkbox', { name: 'France' })).toHaveAccessibleDescription('1 chef')
  await page.getByRole('checkbox', { name: 'France' }).check()
  await expect(tiles).toHaveText([/Alain Ducasse/])
  await page.getByText('Cooking', { exact: true }).click()
  await expect(page.getByRole('checkbox', { name: 'Japanese' })).toHaveAccessibleDescription('0 chefs')
  await page.getByRole('checkbox', { name: 'Japanese' }).check()
  await expect(tiles).toHaveCount(0)
  await page.getByRole('button', { name: 'Show 0 chefs' }).click()
  await expect(page.getByText('No chefs match.')).toBeVisible()
  // The choice is in the address, so it can be shared and survives a reload.
  await expect(page).toHaveURL(/#\/chefs\?country=FR&cooking=japanese$/)
  await page.reload()
  await expect(page.getByRole('list', { name: 'Filters in use' }).getByRole('button')).toHaveText([
    'France',
    'Japanese',
  ])
  // The words fade in, and contrast is judged on what stays, not on a frame of the fade.
  await page.locator('.chosen').evaluate((row) => Promise.all(row.getAnimations().map((one) => one.finished)))
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => `${v.id} ${v.nodes[0]?.target}`)).toEqual([])
  // One way out of an empty page.
  await page.getByRole('button', { name: 'Show all chefs' }).click()
  await expect.poll(() => tiles.count()).toBeGreaterThan(5)
  await page.goto('/#/chefs?cooking=french')
  await expect(tiles).toHaveText([/Dominique Crenn/, /Alain Ducasse/, /Gordon Ramsay/])
  await page.getByRole('button', { name: 'Remove French' }).click()
  await expect(page).toHaveURL(/#\/chefs$/)
  await expect.poll(() => tiles.count()).toBeGreaterThan(5)
})

test('a recipe says it is recreated and links to the one it follows', async ({ page }) => {
  await page.goto('/?quality=lite#/recipe/adobo')
  await page.locator('.credits summary').click()
  const credits = page.locator('.credits')
  await expect(credits.getByText('Not original: recreated from the recipe above')).toBeVisible()
  await expect(credits.getByRole('link', { name: 'Adobo Chicken' })).toHaveAttribute(
    'href',
    /^https:\/\/en\.wikibooks\.org\//,
  )
})

test('steam drifts over a hot dish and can be turned off', async ({ page }) => {
  await page.goto('/?quality=lite#/recipe/adobo')
  await expect(page.locator('canvas.steam')).toBeAttached()
  await openSettings(page)
  const steam = page.getByRole('switch', { name: 'Steam' })
  await expect(steam).toBeChecked()
  await steam.click()
  await expect(steam).not.toBeChecked()
  await leaveSettings(page)
  await expect(page.locator('canvas.steam')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.viewer')).toBeVisible()
  await expect(page.locator('canvas.steam')).toHaveCount(0)
})

test('chef profiles credit the photograph and claim no endorsement', async ({ page }) => {
  await page.goto('/#/chefs')
  const tiles = page.locator('.chef-tile')
  await expect.poll(() => tiles.count()).toBeGreaterThan(5)
  await expect(page.getByText('Not affiliated with Kucino. Not their recipes.')).toBeVisible()
  await expect(page.getByText(NOT_ORIGINAL)).toBeVisible()
  const name = await tiles.first().locator('strong').innerText()
  await tiles.first().click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
  await expect(page.getByText('Not affiliated with Kucino. Not their recipes.')).toBeVisible()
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
test('words are smaller on a small phone and nothing runs past its side', async ({ page }) => {
  const size = () =>
    page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).fontSize))
  await page.goto('/#/plan')
  const usual = await size()
  for (const [width, height] of [
    [320, 568],
    [360, 640],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect.poll(size).toBeLessThan(usual)
    for (const where of ['', 'explore', 'plan', 'chefs']) {
      await page.goto(`/#/${where}`)
      await expect(page.locator('.page')).toBeVisible()
      expect(await overflow(page), `${where} at ${width}`).toBeLessThanOrEqual(0)
    }
  }
})
test('a page that is slow to change never lands on top of the one asked for after it', async ({ page }) => {
  // A browser runs the change of page a little later, and a slow phone much later.
  await page.addInitScript(() => {
    const start = document.startViewTransition.bind(document)
    Reflect.set(document, 'startViewTransition', (change: () => void) => {
      document.documentElement.dataset.changing = ''
      return start(async () => {
        await new Promise((done) => setTimeout(done, 700))
        change()
      })
    })
  })
  await page.goto('/#/explore')
  await expect(page.locator('html')).toHaveAttribute('data-changing', '')
  await page.evaluate(() => {
    location.hash = '#/recipe/adobo'
  })
  const dish = page.getByRole('heading', { level: 1, name: 'Chicken Adobo' })
  await expect(dish).toBeVisible()
  await page.waitForTimeout(1500)
  await expect(dish).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
})
