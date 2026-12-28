import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { misfits, openMe, scrolled } from './ways.ts'

const title = (page: Page) => page.getByRole('heading', { level: 1 })
const part = (page: Page, name: string) => page.getByRole('region', { name })
const LIST = '**/v1/me/cooking-history'
type Card = { id: string; version: string }
/** Dishes cooked before, as the server lists them: the newest first. */
async function cooked(page: Page, dishes: readonly (readonly [id: string, portions: string])[]) {
  const all: Card[] = await page.request.get('/v1/recipes').then((reply) => reply.json())
  const rows = dishes.map(([recipeId, actualPortions], at) => ({
    id: `row-${at}`,
    sessionId: `session-${at}`,
    recipeId,
    version: all.find(({ id }) => id === recipeId)?.version,
    actualPortions,
    completedAt: Date.UTC(2026, 11, 20 - at, 12),
  }))
  await page.route(LIST, (route) => route.fulfill({ json: rows }))
}
/** The planner, kept as the app keeps it, for today and tomorrow on this device's own calendar. */
const planned = (page: Page, today: object, tomorrow: object) =>
  page.addInitScript(
    (menus) => {
      const day = (ahead: number) => {
        const date = new Date()
        date.setDate(date.getDate() + ahead)
        return new Intl.DateTimeFormat('sv-SE').format(date)
      }
      localStorage.setItem('kucino-week', JSON.stringify({ [day(0)]: menus[0], [day(1)]: menus[1] }))
    },
    [today, tomorrow],
  )

test('someone new finds what they answered, nothing invented, and one thing to do in each empty part', async ({
  page,
}) => {
  await page.goto('/#/')
  await openMe(page)
  await expect(page).toHaveURL(/#\/profile$/)
  await expect(page).toHaveTitle('Me · Kucino')
  await expect(page.getByRole('button', { name: 'How you eat: Anything' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Allergies None chosen' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Countries you love: All countries' })).toBeVisible()
  // The three answers are one group, and nothing else is in it.
  await expect(part(page, 'What you told Kucino').getByRole('button')).toHaveCount(3)
  // Where it is kept is one line. What is on the server is said, and the rest is one tap away.
  await expect(page.locator('.page-head p')).toHaveText(
    /^On this device, partly on Kucino’s server\. Your data$/,
  )
  // The group of answers needs no heading: the page has one for each of the other parts only.
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(3)
  await expect(page.locator('.page-head').getByRole('link', { name: 'Your data' })).toHaveAttribute(
    'href',
    '#/settings/data',
  )
  // The app itself is set behind the one gear.
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toHaveAttribute(
    'href',
    '#/settings',
  )
  await expect(page.locator('main img')).toHaveCount(0)
  for (const [name, says, leads] of [
    ['This week', 'Nothing planned yet.', '#/planner'],
    ['Dishes you love', 'Nothing saved yet.', '#/explore'],
    ['Dishes you cooked', 'Nothing cooked yet.', '#/plan'],
  ] as const) {
    await expect(part(page, name).getByRole('link')).toHaveCount(1)
    await expect(part(page, name).getByRole('link')).toContainText(says)
    await expect(part(page, name).getByRole('link')).toHaveAttribute('href', leads)
  }
  await part(page, 'Dishes you love').getByRole('link').click()
  await expect(title(page)).toHaveText('Explore')
})
test('each answer is changed by itself, and the page follows at once', async ({ page }) => {
  await page.goto('/#/profile')
  const allergies = page.getByRole('button', { name: /^Allergies/ })
  await allergies.click()
  await expect(page.getByRole('heading', { name: 'Any allergies?' })).toBeVisible()
  await page.getByRole('button', { name: 'Milk', exact: true }).click()
  await page.getByRole('button', { name: 'Peanuts', exact: true }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(allergies).toContainText('Milk, Peanuts')
  await expect(allergies).toBeFocused()

  await page.getByRole('button', { name: /^How you eat/ }).click()
  await page.getByRole('button', { name: 'Vegetarian' }).click()
  // One question, one tap: no other question follows.
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'How you eat: Vegetarian' })).toBeVisible()

  const countries = page.getByRole('button', { name: /^Countries you love/ })
  await countries.click()
  await page.getByRole('button', { name: 'Italy' }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(countries).toContainText('Italy')

  // Leaving a question changes nothing, and what was said before is still there.
  await allergies.click()
  await page.getByRole('button', { name: 'Egg', exact: true }).click()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(allergies).toContainText('Milk, Peanuts')
  await page.reload()
  await expect(allergies).toContainText('Milk, Peanuts')
  await expect(page.getByRole('button', { name: 'How you eat: Vegetarian' })).toBeVisible()
  await expect(countries).toContainText('Italy')
})
test('dishes loved, cooked and planned are here, and each opens and leads back', async ({ page }) => {
  await cooked(page, [
    ['tinola', '6'],
    ['adobo', '4'],
    ['tinola', '4'],
  ])
  await planned(page, { lunch: 'adobo', dinner: 'tinola' }, { breakfast: 'aglio', dinner: 'adobo' })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?quality=lite#/recipe/adobo')
  await page.getByRole('button', { name: 'Love this dish' }).click()
  await expect(page.getByRole('button', { name: 'Love this dish' })).toHaveAttribute('aria-pressed', 'true')
  await openMe(page)
  const loved = part(page, 'Dishes you love').getByRole('button')
  await expect(loved).toHaveCount(1)
  await expect(loved).toContainText('Chicken Adobo')

  // The next three meals, and the planner for the rest.
  const week = part(page, 'This week')
  await expect(week.getByRole('button')).toHaveText([
    /Today, lunch.*Chicken Adobo/,
    /Today, dinner.*Chicken Tinola/,
    /breakfast.*aglio/,
  ])
  await expect(week.getByRole('link', { name: 'See all' })).toHaveAttribute('href', '#/planner')

  // Each dish once, as it was cooked last.
  const done = part(page, 'Dishes you cooked').getByRole('button')
  await expect(done).toHaveText([/Chicken Tinola.*Cook again/, /Chicken Adobo.*Cook again/])
  await done.first().scrollIntoViewIfNeeded()
  const place = await scrolled(page)
  await done.first().click()
  await expect(title(page)).toHaveText('Chicken Tinola')
  // For as many people as last time.
  await expect(page.locator('input.quantity')).toHaveValue('6')
  await page.getByRole('button', { name: 'Me', exact: true }).click()
  await expect(title(page)).toHaveText('Me')
  await expect.poll(() => scrolled(page)).toBe(place)
  // The way out is the page "Me" was opened from, not the dish looked at meanwhile.
  await page.getByRole('link', { name: 'Back', exact: true }).click()
  await expect(title(page)).toHaveText('Chicken Adobo')
})
test('a planned dish that has something to avoid says so', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'kucino-food',
      JSON.stringify({ allergies: ['soy'], like: [], avoid: [], balance: 'any' }),
    ),
  )
  await planned(page, { lunch: 'adobo' }, {})
  await page.goto('/#/profile')
  await expect(part(page, 'This week').getByRole('button')).toContainText('Has soy')
})
test('without a connection it says so and offers to try again, and never claims nothing was cooked', async ({
  page,
  context,
}) => {
  // The connection is lost while the server is still being asked, so it has said nothing yet.
  let lose = () => {}
  const lost = new Promise<void>((done) => {
    lose = done
  })
  await page.route(LIST, async (route) => {
    await lost
    await route.abort()
  })
  await page.goto('/#/')
  await expect(title(page)).toBeVisible()
  await context.setOffline(true)
  lose()
  await openMe(page)
  // Each part that waits for the server says so itself, in one row with one thing to do.
  for (const name of ['Dishes you love', 'Dishes you cooked']) {
    await expect(part(page, name).getByRole('button')).toHaveText(/No connection\..*Try again/)
    await expect(part(page, name).getByRole('link')).toHaveCount(0)
  }
  await expect(page.getByText('Nothing cooked yet.')).toHaveCount(0)
  await expect(page.getByText('Nothing saved yet.')).toHaveCount(0)
  // What this device keeps itself is still there.
  await expect(page.getByRole('button', { name: 'How you eat: Anything' })).toBeVisible()
  await expect(part(page, 'This week')).toContainText('Nothing planned yet.')
  // Asked again without a connection, a screen reader hears how it ended.
  await part(page, 'Dishes you love').getByRole('button', { name: 'Try again' }).press('Enter')
  await expect(page.locator('.me-says')).toHaveText('No connection.')
  await context.setOffline(false)
  // The page asks again by itself now, and the server still fails it. That is not a lost connection.
  await expect(part(page, 'Dishes you cooked').getByRole('button')).toHaveText(
    /Kucino did not answer\..*Try again/,
  )
  await cooked(page, [['adobo', '4']])
  await part(page, 'Dishes you cooked').getByRole('button', { name: 'Try again' }).press('Enter')
  await expect(part(page, 'Dishes you cooked').getByRole('button')).toContainText('Chicken Adobo')
  await expect(page.getByText('No connection.')).toHaveCount(0)
  await expect(part(page, 'Dishes you love')).toContainText('Nothing saved yet.')
  // The row that was pressed is gone, and the keyboard is still in its part.
  await expect(part(page, 'Dishes you cooked').getByRole('heading')).toBeFocused()
})
for (const [width, height, theme] of [
  [320, 568, 'dark'],
  [390, 844, 'light'],
  [390, 844, 'dark'],
  [844, 390, 'light'],
  [834, 1112, 'dark'],
  [1440, 900, 'light'],
] as const)
  test(`Me fits and reads well at ${width}×${height}, ${theme}, empty and full`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    const check = async () => {
      expect(await misfits(page)).toEqual([])
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations.map((v) => `${v.id} ${v.nodes[0]?.target}`)).toEqual([])
    }
    await page.goto('/#/profile')
    await expect(part(page, 'Dishes you cooked')).toBeVisible()
    await check()
    await cooked(page, [
      ['tinola', '6'],
      ['adobo', '4'],
    ])
    await planned(page, { lunch: 'adobo', dinner: 'tinola' }, { breakfast: 'aglio' })
    await page.reload()
    await expect(part(page, 'Dishes you cooked').getByRole('button')).toHaveCount(2)
    await check()
    await page.evaluate(() => {
      document.documentElement.dataset.phone = 'android'
    })
    expect(await misfits(page, 48)).toEqual([])
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%'
    })
    expect(await misfits(page)).toEqual([])
  })
test('right to left nothing is cut off', async ({ page }) => {
  await cooked(page, [['tinola', '6']])
  await planned(page, { lunch: 'adobo' }, {})
  await page.addInitScript(() => localStorage.setItem('kucino-ui-lang', 'ar'))
  await page.goto('/#/profile')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.locator('main .row-photo')).toHaveCount(2)
  expect(await misfits(page)).toEqual([])
})
