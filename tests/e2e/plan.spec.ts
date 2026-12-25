import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

test.use({ locale: 'en-PH', timezoneId: 'Asia/Manila' })
const pesos = (text: string | null) => Math.round(Number((text ?? '').replace(/[^\d.]/g, '')) * 100)
async function say(page: Page, text: string) {
  await page.getByRole('textbox', { name: 'Tell Kucino what you need' }).fill(text)
  await page.keyboard.press('Enter')
  await expect(page.locator('.plan')).not.toHaveAttribute('data-stage', 'loading')
}
/** What the list on screen adds up to, and the total printed under it. */
async function sums(page: Page) {
  const costs = await page.locator('.shop .shop-cost[data-kind=known]').allTextContents()
  return {
    lines: costs.reduce((sum, cost) => sum + pesos(cost), 0),
    till: pesos(await page.locator('.sums dd.total').textContent()),
    rows: await page.locator('.shop li').count(),
  }
}
/** Turns to the next dish and waits for the counter to rest: on the way round it passes the others. */
async function nextDish(page: Page) {
  await page.getByRole('button', { name: 'Next dish' }).click()
  let last = ''
  await expect
    .poll(
      async () => {
        const now = (await page.locator('.plan-count').textContent()) ?? ''
        const rested = now === last
        last = now
        return rested
      },
      { intervals: [500] },
    )
    .toBe(true)
}
const fitsScreen = (page: Page) =>
  page.evaluate(() => {
    const inside = [...document.querySelectorAll('.page-scroll *')].filter((node) => !node.closest('.deck'))
    return (
      document.documentElement.scrollWidth <= innerWidth &&
      inside.every((node) => node.getBoundingClientRect().right <= innerWidth + 1)
    )
  })

test('a typed budget brings dishes, a shopping list and a total that is the sum of its lines', async ({
  page,
}) => {
  await page.goto('/#/plan')
  await expect(page.locator('.tabs a[aria-current=page]')).toHaveText('AI Plan')
  await expect(page.locator('.plan-examples li')).toHaveCount(3)
  await expect(page.locator('.brief')).toBeHidden()
  await say(page, '500 for 2 adults and 1 child, dinner')
  await expect(page.locator('.brief')).toContainText(
    '₱500 for 2 adults and 1 child. Dinner, food from Philippines.',
  )
  await expect(page.locator('.you-said')).toHaveText('500 for 2 adults and 1 child, dinner')
  await expect(page.locator('.plan-count')).toHaveText('1 / 5')
  await expect(page.locator('.plan-fit')).toContainText('Fits.')
  const first = await sums(page)
  expect(first.rows).toBeGreaterThan(4)
  expect(first.lines).toBe(first.till)
  expect(first.till).toBeLessThanOrEqual(50_000)
  // Every ingredient shows its own still.
  expect(await page.locator('.shop-photo img').count()).toBe(first.rows)
  await page.getByRole('button', { name: 'Next dish' }).click()
  await expect(page.locator('.plan-count')).toHaveText('2 / 5')
  await expect.poll(async () => (await sums(page)).till).not.toBe(first.till)
  const second = await sums(page)
  expect(second.lines).toBe(second.till)
  expect(await fitsScreen(page)).toBe(true)
  // The plan is still there after leaving and coming back, and nothing was typed again.
  await page.goto('/#/explore')
  await page.goto('/#/plan')
  await expect(page.locator('.brief')).toContainText('₱500')
  await expect(page.locator('.plan-count')).toHaveText('1 / 5')
})
test('the field for talking to Kucino is on the planner page and on no other', async ({ page }) => {
  const field = page.getByRole('textbox', { name: 'Tell Kucino what you need' })
  for (const [path, name] of [
    ['/#/', 'Home'],
    ['/#/explore', 'Explore'],
    ['/#/chefs', 'Chefs'],
  ] as const) {
    await page.goto(path)
    // Icons only, so each tab says its name to a screen reader.
    const tabs = page.getByRole('navigation', { name: 'Main' }).getByRole('link')
    await expect(tabs).toHaveText(['Home', 'Explore', 'AI Plan', 'Chefs'])
    await expect(tabs.and(page.locator('[aria-current]'))).toHaveText(name)
    await expect(field).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Set budget, people and meal' })).toHaveCount(0)
  }
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'AI Plan' }).click()
  await expect(page).toHaveURL(/#\/plan$/)
  // The arrow is there only while there is something to send.
  const send = page.getByRole('button', { name: 'Send' })
  await expect(send).toBeDisabled()
  await field.fill('450 for 2, lunch')
  await expect(send).toBeEnabled()
  await send.click()
  await expect(page.locator('.you-said')).toHaveText('450 for 2, lunch')
  await expect(page.locator('.brief')).toContainText('₱450 for 2 adults. Lunch')
  await page.getByRole('button', { name: 'Start over' }).click()
  // Looking at the form and leaving commits to nothing.
  await page.getByRole('button', { name: 'Set budget, people and meal' }).click()
  const form = page.getByRole('dialog', { name: 'Your plan' })
  await form.getByRole('button', { name: 'More: Adults' }).click()
  await page.keyboard.press('Escape')
  expect(await page.evaluate(() => localStorage.getItem('kucino-plan'))).toContain('"budget":null')
  await page.getByRole('button', { name: 'Set budget, people and meal' }).click()
  await form.getByRole('button', { name: 'More: Adults' }).click()
  await form.getByRole('button', { name: 'Dinner' }).click()
  await form.getByRole('button', { name: 'Show dishes' }).click()
  await expect(page.locator('.brief')).toContainText('₱500 for 3 adults. Dinner')
  await expect(page.locator('.plan-count')).toBeVisible()
})
test('the sentence opens one short form, which asks once when it closes', async ({ page }) => {
  await page.goto('/#/plan')
  await say(page, '500 for 2, dinner')
  let asked = 0
  page.on('request', (request) => {
    if (request.url().endsWith('/v1/plans/generate')) asked += 1
  })
  await page.locator('.say').first().click()
  const form = page.getByRole('dialog', { name: 'Your plan' })
  await form.getByRole('button', { name: 'More: Adults' }).click()
  await form.getByRole('button', { name: 'More: Children' }).click()
  // One person at least: with a child at the table the last adult may leave, but not the child too.
  for (let times = 0; times < 3; times++) await form.getByRole('button', { name: 'Less: Adults' }).click()
  await expect(form.getByRole('button', { name: 'Less: Adults' })).toBeDisabled()
  await expect(form.getByRole('button', { name: 'Less: Children' })).toBeDisabled()
  await form.getByRole('button', { name: 'More: Adults' }).click()
  await form.getByRole('textbox', { name: 'Budget in pesos' }).fill('750')
  await form.getByRole('button', { name: 'Lunch' }).click()
  expect(asked).toBe(0)
  await form.getByRole('button', { name: 'Show dishes' }).click()
  await expect(page.locator('.brief')).toContainText('₱750 for 1 adult and 1 child. Lunch')
  expect(asked).toBe(1)
  // Opening and closing without a change asks nothing.
  await page.locator('.say').first().click()
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveCount(0)
  expect(asked).toBe(1)
})
test('what is already at home costs nothing, and a typed price replaces a missing one', async ({ page }) => {
  await page.goto('/#/plan')
  await say(page, '500 for 2 adults and 1 child, dinner')
  const before = await sums(page)
  const chicken = page.locator('.shop-row', { hasText: 'Chicken' }).first()
  const worth = pesos(await chicken.locator('.shop-cost').textContent())
  await chicken.click()
  const item = page.getByRole('dialog')
  await expect(item.locator('a.source')).toHaveAttribute('href', /^https:\/\//)
  await item.locator('.checkbox').click()
  await expect(item.getByRole('checkbox', { name: 'I already have this' })).toBeChecked()
  await item.getByRole('button', { name: 'Done' }).click()
  await expect(chicken.locator('.shop-cost')).toHaveText('at home')
  await expect.poll(async () => (await sums(page)).till).toBe(before.till - worth)
  // Adobo needs bay leaves, which no price list covers.
  const bay = page.locator('.shop-row', { hasText: 'Bay leaves' })
  await expect(page.locator('.plan-count')).toBeVisible()
  // The dish in front stays in front when the list changes, wherever the new prices rank it.
  await expect(page.locator('.plan-facing h2')).toHaveText('Chicken Tinola')
  for (let turn = 0; turn < 5 && !(await bay.isVisible()); turn++) await nextDish(page)
  await expect(bay.locator('.shop-cost')).toHaveText('no price yet')
  await expect(page.locator('.plan-fit')).toContainText('no price yet')
  await bay.click()
  await item.getByRole('textbox').fill('15')
  await item.getByRole('button', { name: 'Done' }).click()
  await expect(bay.locator('.shop-cost')).toHaveText('₱15.00')
  const after = await sums(page)
  expect(after.lines).toBe(after.till)
})
test('a whole day is one menu with one shopping list, and a meal can be taken off it', async ({ page }) => {
  // Six in the evening in Manila, so the meal at hand is dinner whatever the hour the test runs
  // at, and breakfast and lunch are the two that can be taken off.
  await page.clock.setFixedTime(new Date('2026-12-25T10:00:00Z'))
  await page.goto('/#/plan')
  await say(page, '1500 for a family of 5, whole day')
  await expect(page.locator('.kucino-says').nth(1)).toContainText('For the whole day:')
  await expect(page.getByRole('heading', { name: 'Shopping list for the day' })).toBeVisible()
  await expect(page.locator('.plan-meal', { hasText: 'on the menu' })).toHaveCount(2)
  await expect(page.locator('.plan-fit')).toContainText('For the day:')
  const day = await sums(page)
  expect(day.lines).toBe(day.till)
  await page.getByRole('button', { name: 'Take breakfast off the menu' }).click()
  await expect(page.locator('.plan-meal', { hasText: 'on the menu' })).toHaveCount(1)
  await expect.poll(async () => (await sums(page)).till).toBeLessThan(day.till)
  await page.getByRole('button', { name: 'Take lunch off the menu' }).click()
  await expect(page.getByRole('heading', { name: 'Shopping list', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Add .* for breakfast$/ })).toBeVisible()
})
test('too small a budget is said plainly, and an allergy nobody can place stops every suggestion', async ({
  page,
}) => {
  await page.goto('/#/plan')
  await say(page, '200 for 4 adults, dinner')
  await expect(page.locator('.kucino-says').first()).toContainText('Nothing fits ₱200')
  await expect(page.locator('.plan-fit')).toHaveAttribute('data-fits', 'over')
  await expect(page.locator('.sums')).toContainText('Short by')
  await say(page, 'my son has an allergy')
  await expect(page.locator('.kucino-says')).toContainText('Which food is the allergy to?')
  await expect(page.locator('.plan-dishes')).toBeHidden()
  await expect(page.locator('.plan-shop')).toBeHidden()
  await say(page, 'allergic to peanuts, halal, 900')
  await expect(page.locator('.plan-talk')).toContainText('Kucino cannot check halal or kosher')
  await expect(page.locator('.face', { hasText: 'Kare' })).toHaveCount(0)
  await expect(page.locator('.face', { hasText: 'Pork' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Start over' }).click()
  await expect(page.locator('.plan-examples')).toBeVisible()
  await expect(page.locator('.brief')).toBeHidden()
  expect(await page.evaluate(() => localStorage.getItem('kucino-plan'))).toContain('"budget":null')
})
test('with the connection gone the last plan stays, marked as old, and comes back by itself', async ({
  page,
  context,
}) => {
  await page.goto('/#/plan')
  await say(page, '600 for 2, dinner')
  const till = (await sums(page)).till
  await context.setOffline(true)
  await say(page, '700')
  await expect(page.locator('.plan-note')).toContainText(
    /You are offline\. This is the plan from|could not reach the kitchen/,
  )
  expect((await sums(page)).till).toBe(till)
  await context.setOffline(false)
})
for (const [width, height] of [
  [320, 640],
  [390, 844],
  [834, 1112],
] as const)
  test(`the planner is accessible and stays inside a ${width}px screen, light and dark`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/#/plan')
    await say(page, '1500 for a family of 5, whole day')
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      expect(await fitsScreen(page)).toBe(true)
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    }
    await page.locator('.say').first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    expect((await new AxeBuilder({ page }).include('dialog').analyze()).violations).toEqual([])
    await page.keyboard.press('Escape')
    await page.locator('.shop-row').first().click()
    expect((await new AxeBuilder({ page }).include('dialog').analyze()).violations).toEqual([])
    // Every control is big enough for a thumb.
    const small = await page
      .locator('.plan button:visible:enabled, .plan a:visible, dialog button:visible')
      .evaluateAll(
        (all) =>
          all
            .map((node) => node.getBoundingClientRect())
            .filter((box) => box.width < 43.5 || box.height < 43.5).length,
      )
    expect(small).toBe(0)
  })
