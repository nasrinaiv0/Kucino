import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { openSettings } from './ways.ts'

test.use({ locale: 'en-PH', timezoneId: 'Asia/Manila', reducedMotion: 'reduce' })
const pesos = (text: string | null) => Math.round(Number((text ?? '').replace(/[^\d.]/g, '')) * 100)
/** The day so many days from today, as the phone writes it: "2026-12-26". */
const key = (ahead: number) => {
  const day = new Date(Date.now() + ahead * 86_400_000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(day)
}
type Kept = Record<string, Record<string, string>>
/** Puts a plan on the device before the app opens, once. */
const planned = (page: Page, week: Kept, more: Record<string, unknown> = {}) =>
  page.addInitScript(
    (entries) => {
      if (sessionStorage.getItem('planned')) return
      sessionStorage.setItem('planned', 'once')
      for (const [name, value] of Object.entries(entries)) localStorage.setItem(name, JSON.stringify(value))
    },
    { 'kucino-week': week, ...more },
  )
const kept = (page: Page): Promise<Kept> =>
  page.evaluate(() => JSON.parse(localStorage.getItem('kucino-week') ?? '{}'))
const say = async (page: Page, text: string) => {
  await page.getByRole('textbox', { name: 'Tell Kucino what you need' }).fill(text)
  await page.keyboard.press('Enter')
}
const day = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const table = (page: Page) => page.getByRole('table', { name: 'Your week' })
/** The week has been chosen and its shopping is worked out. */
const chosen = async (page: Page, meals = 21) => {
  await expect(page.locator('.plan-week')).toHaveAttribute('aria-busy', 'false')
  await expect(table(page).locator('td img')).toHaveCount(meals)
}
const closed = (page: Page) => expect(page.locator('dialog')).toHaveCount(0)

test('the planner shows seven days from today, and an open meal is one tap from a dish', async ({ page }) => {
  await page.goto('/#/planner')
  await expect(page.getByRole('heading', { name: 'Planner', level: 1 })).toBeVisible()
  await expect(page.locator('.tab-link[aria-current=page]')).toHaveAccessibleName('Planner')
  await expect(page.locator('.strip-day')).toHaveCount(7)
  await expect(page.locator('.strip-day').first()).toContainText('Today')
  await day(page, 'Today').getByRole('button', { name: 'Add snack' }).click()
  const sheet = page.getByRole('dialog', { name: 'Today, snack' })
  // What suits the meal stands first.
  await expect(sheet.locator('.pick').first()).toHaveAccessibleName('Halo-Halo')
  await sheet.getByRole('button', { name: 'Lemon Gelato' }).click()
  await closed(page)
  const snack = day(page, 'Today').getByRole('button', { name: /Snack\s+Lemon Gelato/ })
  await expect(snack).toBeFocused()
  await expect(page.locator('.strip-day').first()).toHaveAccessibleName(/Meals planned: 1/)
  await page.reload()
  await expect(snack).toBeVisible()
  expect(await kept(page)).toEqual({ [key(0)]: { snack: 'gelato' } })

  // Changed, then taken off again.
  await snack.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Change' }).click()
  await page.getByRole('dialog', { name: 'Today, snack' }).getByRole('button', { name: 'Halo-Halo' }).click()
  await closed(page)
  await day(page, 'Today')
    .getByRole('button', { name: /Halo-Halo/ })
    .click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click()
  await closed(page)
  await expect(day(page, 'Today').getByRole('button', { name: 'Add snack' })).toBeVisible()
  expect(await kept(page)).toEqual({})
})
test('a date turns the days, and so does the row itself', async ({ page }) => {
  await planned(page, { [key(2)]: { dinner: 'adobo' } })
  await page.goto('/#/planner')
  const dates = page.locator('.strip-day')
  await dates.nth(2).click()
  await expect(dates.nth(2)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: /Chicken Adobo/ })).toBeInViewport()
  await page.locator('.days').evaluate((row) => row.scrollTo({ left: row.clientWidth * 4 }))
  await expect(dates.nth(4)).toHaveAttribute('aria-pressed', 'true')
})
test('a planned dish opens its recipe, and the way back leads to the same day', async ({ page }) => {
  await planned(page, { [key(3)]: { lunch: 'tinola' } })
  await page.goto('/#/planner')
  await page.locator('.strip-day').nth(3).click()
  await page.getByRole('button', { name: /Chicken Tinola/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'See recipe' }).click()
  await expect(page).toHaveURL(/#\/recipe\/tinola\//)
  await page.getByRole('button', { name: 'Planner', exact: true }).click()
  await expect(page).toHaveURL(/#\/planner$/)
  await expect(page.locator('.strip-day').nth(3)).toHaveAttribute('aria-pressed', 'true')
})
test('a dish the allergies rule out keeps its place with a warning, and is not offered again', async ({
  page,
}) => {
  await planned(
    page,
    { [key(0)]: { snack: 'halo', lunch: 'adobo' } },
    { 'kucino-food': { allergies: ['milk'], like: [], avoid: [], balance: false } },
  )
  await page.goto('/#/planner')
  await expect(page.getByRole('button', { name: /Halo-Halo/ })).toHaveAccessibleName(/Has milk/)
  await day(page, 'Today').getByRole('button', { name: 'Add dinner' }).click()
  const sheet = page.getByRole('dialog', { name: 'Today, dinner' })
  await expect(sheet.getByRole('button', { name: 'Halo-Halo' })).toHaveCount(0)
  await expect(sheet.getByText(/Left out for you: \d/)).toBeVisible()
  await page.keyboard.press('Escape')
  await closed(page)
  // Its groceries are not on the list, and the list says so.
  await page.getByRole('link', { name: /Shopping list/ }).click()
  await expect(page.locator('.shop-row').first()).toBeVisible()
  await expect(page.getByText('Not on this list: Halo-Halo')).toBeVisible()
  await expect(page.locator('.shop')).not.toContainText(/milk/i)
})
test('one list for the week: its total is the sum of its lines, for as many as are at the table', async ({
  page,
}) => {
  await planned(page, { [key(0)]: { lunch: 'adobo' }, [key(1)]: { dinner: 'tinola' } })
  await page.goto('/#/planner/shopping')
  await expect(page.getByRole('heading', { name: 'Shopping list', level: 1 })).toBeVisible()
  const total = page.locator('.sums dd.total')
  await expect(total).toBeVisible()
  const lines = async () =>
    (await page.locator('.shop .shop-cost[data-kind=known]').allTextContents()).reduce(
      (sum, cost) => sum + pesos(cost),
      0,
    )
  const two = pesos(await total.textContent())
  expect(await lines()).toBe(two)
  await page.getByRole('button', { name: 'For 2 adults' }).click()
  const sheet = page.getByRole('dialog', { name: 'Your week' })
  await sheet.getByRole('button', { name: 'More: Adults' }).click()
  await sheet.getByRole('button', { name: 'More: Adults' }).click()
  await sheet.getByRole('button', { name: 'Done' }).click()
  await closed(page)
  await expect(page.getByRole('button', { name: 'For 4 adults' })).toBeVisible()
  await expect.poll(async () => pesos(await total.textContent())).toBeGreaterThan(two)
  expect(await lines()).toBe(pesos(await total.textContent()))
  // No budget was named for the week, so nothing is said to be left over.
  await expect(page.locator('.sums')).not.toContainText('Left over')
  await page.locator('a.back').click()
  await expect(page).toHaveURL(/#\/planner$/)
})
test('without a connection the last list stays, marked as old, and a new one is not made up', async ({
  page,
  context,
}) => {
  await planned(page, { [key(0)]: { lunch: 'adobo' } })
  await page.goto('/#/planner/shopping')
  await expect(page.locator('.shop-row').first()).toBeVisible()
  await context.setOffline(true)
  await page.locator('a.back').click()
  await page.getByRole('link', { name: /Shopping list/ }).click()
  await expect(page.getByText(/Offline\. Plan from/)).toBeVisible()
  await expect(page.locator('.shop-row').first()).toBeVisible()
  await page.locator('a.back').click()
  await day(page, 'Today').getByRole('button', { name: 'Add dinner' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Chicken Tinola' }).click()
  await closed(page)
  await page.getByRole('link', { name: /Shopping list/ }).click()
  await expect(page.getByText('No connection.')).toBeVisible()
  await expect(page.locator('.shop-row')).toHaveCount(0)
  await context.setOffline(false)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('.shop-row').first()).toBeVisible()
})
test('nothing planned: the list says so and leads to the planner', async ({ page }) => {
  await page.goto('/#/planner/shopping')
  await expect(page.getByText('Nothing planned yet.')).toBeVisible()
  await page.getByRole('link', { name: 'Open planner' }).click()
  await expect(page).toHaveURL(/#\/planner$/)
  await page.getByRole('link', { name: 'Plan my whole week' }).click()
  await chosen(page)
})
test('the chat plans the whole week, any dish can be changed, and only then is it saved', async ({
  page,
}) => {
  await planned(page, { [key(1)]: { dinner: 'kare' } })
  await page.goto('/#/plan')
  await page.getByRole('button', { name: 'Plan my whole week' }).click()
  await chosen(page)
  await expect(page.locator('.plan-talk')).toContainText('Your week. Tap to change.')
  // What was in the planner is there as it was.
  const theirs = table(page).locator('[data-cell="1 dinner"]')
  await expect(theirs).toHaveAccessibleName(/^Kare-Kare/)
  // Nothing is kept yet.
  expect(await kept(page)).toEqual({ [key(1)]: { dinner: 'kare' } })
  const first = table(page).locator('[data-cell="0 lunch"]')
  const before = await table(page)
    .locator('td button')
    .evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')))
  await first.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Halo-Halo' }).click()
  await closed(page)
  await expect(first).toHaveAccessibleName(/^Halo-Halo/)
  await chosen(page)
  const after = await table(page)
    .locator('td button')
    .evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')))
  expect(after.filter((name, at) => name !== before[at])).toHaveLength(1)
  await page.getByRole('button', { name: 'Save to planner' }).click()
  await expect(page).toHaveURL(/#\/planner$/)
  await expect(day(page, 'Today').getByRole('button', { name: /Lunch\s+Halo-Halo/ })).toBeVisible()
  const week = await kept(page)
  expect(Object.keys(week)).toHaveLength(7)
  expect(week[key(1)]?.dinner).toBe('kare')
  expect(Object.values(week).every((menu) => new Set(Object.values(menu)).size === 3)).toBe(true)
})
test('a typed week, its budget, more people and snacks', async ({ page }) => {
  await page.goto('/#/plan')
  await say(page, 'plan my whole week for 500')
  await chosen(page)
  await expect(page.locator('.plan-talk')).toContainText('It does not fit ₱500.')
  await page.getByRole('button', { name: /^Raise to ₱/ }).click()
  await chosen(page)
  await expect(page.locator('.plan-talk')).not.toContainText('does not fit')
  // A line without a meal in it is about the week on the screen.
  await say(page, 'for 4 people')
  await expect(page.locator('.plan-week').getByRole('button', { name: /^For 4 adults/ })).toBeVisible()
  await chosen(page)
  await page.getByRole('button', { name: 'Add snacks' }).click()
  await chosen(page, 28)
  await expect(table(page).getByRole('columnheader')).toHaveCount(5)
  await expect(page.getByRole('button', { name: 'Add snacks' })).toHaveCount(0)
  // Naming one meal is about that meal, and its budget was never the week’s.
  await say(page, 'dinner for 800')
  await expect(page.locator('.plan-dishes')).toBeVisible()
  await expect(table(page)).toBeHidden()
  await expect(page.locator('.brief')).toContainText('₱800')
  expect(await kept(page)).toEqual({})
})
test('an allergy said in the chat counts for the week, and one nobody knows stops it', async ({ page }) => {
  await page.goto('/#/plan')
  await say(page, 'plan my week, I am allergic to fish')
  await expect(page.locator('.plan-talk')).toContainText('I left out dishes that have or may have fish')
  await expect(page.locator('.plan-week')).toHaveAttribute('aria-busy', 'false')
  await expect(table(page).getByRole('button', { name: /Sinigang|Tinola|Kare/ })).toHaveCount(0)
  await expect(page.locator('.plan-talk')).toContainText(/Still open: \d/)
  await say(page, 'I am allergic to flurbs')
  await expect(page.getByRole('button', { name: 'Choose allergies' })).toBeVisible()
  await expect(table(page)).toBeHidden()
})
test('one dish of the chat goes to the day that is picked, and what it replaces is named', async ({
  page,
}) => {
  await planned(page, { [key(1)]: { dinner: 'kare' } })
  await page.goto('/#/plan')
  await say(page, '800 for 2, dinner')
  const dish = await page.locator('.plan-facing h2').textContent()
  await page.getByRole('button', { name: 'Save to planner' }).click()
  const sheet = page.getByRole('dialog', { name: 'Which day?' })
  await expect(sheet.locator('.day-row')).toHaveCount(7)
  await expect(sheet.locator('.day-row').nth(1)).toContainText('Replaces Kare-Kare')
  await sheet.locator('.day-row').first().click()
  await closed(page)
  await page.getByRole('link', { name: 'Planner' }).click()
  await expect(day(page, 'Today').getByRole('button', { name: /Dinner/ })).toContainText(dish ?? '?')
})
test('midnight takes the day that has passed away', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-26T23:58:00+08:00') })
  await planned(page, { '2026-12-26': { dinner: 'adobo' }, '2026-12-27': { lunch: 'tinola' } })
  await page.goto('/#/planner')
  await expect(page.locator('.strip-day').first()).toContainText('26')
  await page.clock.fastForward('03:00')
  await expect(page.locator('.strip-day').first()).toContainText('27')
  await expect(day(page, 'Today').getByRole('button', { name: /Chicken Tinola/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Chicken Adobo/ })).toHaveCount(0)
})
test('erasing my data empties the planner too', async ({ page }) => {
  await planned(page, { [key(0)]: { lunch: 'adobo' } })
  await page.goto('/#/planner')
  await openSettings(page)
  await page.getByRole('button', { name: 'Erase my data' }).click()
  await expect(page.getByRole('dialog')).toContainText('planner')
  await page.getByRole('button', { name: 'Yes, erase it' }).click()
  // The app starts again, and asks its first questions as it does of a new device.
  await expect(page.getByRole('heading', { name: 'How do you eat?' })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('kucino-week'))).toBeNull()
})
for (const [width, height] of [
  [320, 640],
  [390, 844],
  [834, 1112],
  [1440, 900],
  [844, 390],
] as const)
  test(`planner, chat week and list fit and read well at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await planned(page, { [key(0)]: { breakfast: 'adobo', lunch: 'tinola', dinner: 'aglio' } })
    const check = async () => {
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(0)
      // Measured in one go inside the page: a button replaced between two looks has no height at all.
      const small = () =>
        page.evaluate(() => {
          const all = [...document.querySelectorAll('.page-scroll :is(button, a[href])')]
          const seen = all.map((one) => ({ name: one.textContent, ...one.getBoundingClientRect().toJSON() }))
          const shown = seen.filter(({ width, height }) => width > 0 && height > 0)
          return shown.length
            ? shown.filter(({ height }) => height < 43.5).map(({ name }) => name)
            : ['nothing shown']
        })
      await expect.poll(small).toEqual([])
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([])
    }
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      await page.goto('/#/planner')
      await expect(page.locator('.meal.photo-card')).toHaveCount(3)
      await check()
      await page.goto('/#/planner/shopping')
      await expect(page.locator('.shop-row').first()).toBeVisible()
      await check()
      await page.goto('/#/plan/week')
      await chosen(page)
      await check()
    }
  })
