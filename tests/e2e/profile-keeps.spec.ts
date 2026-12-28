import { expect, type Page, test } from '@playwright/test'
import { ALLERGENS } from '../../packages/contracts/nutrition.ts'

const part = (page: Page, name: string) => page.getByRole('region', { name })
const LIST = '**/v1/me/cooking-history'
const HEARTS = '**/v1/me/bookmarks'
type Card = { id: string; version: string }
const dishes = (page: Page): Promise<Card[]> => page.request.get('/v1/recipes').then((reply) => reply.json())
const eating = (page: Page, allergies: string[]) =>
  page.addInitScript((food) => localStorage.setItem('kucino-food', JSON.stringify(food)), {
    allergies,
    like: [],
    avoid: [],
    balance: 'any',
  })
/** As many dishes cooked, one a day, the newest first. */
async function cooked(page: Page, many: number) {
  const rows = (await dishes(page)).slice(0, many).map(({ id, version }, at) => ({
    id: `row-${at}`,
    sessionId: `session-${at}`,
    recipeId: id,
    version,
    actualPortions: '4',
    completedAt: Date.UTC(2026, 11, 20 - at, 12),
  }))
  await page.route(LIST, (route) => route.fulfill({ json: rows }))
  return rows
}
async function loved(page: Page, many: number) {
  const rows = (await dishes(page)).slice(0, many).map(({ id, version }) => ({ recipeId: id, version }))
  await page.route(HEARTS, (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: rows }) : route.continue(),
  )
}
/** Today on this device's own calendar, as the planner writes it. */
const today = () => new Intl.DateTimeFormat('sv-SE').format(new Date())

test('a server that never answers is not called a lost connection', async ({ page }) => {
  // Taken, and never answered.
  await page.route(LIST, () => {})
  await page.goto('/#/profile')
  for (const name of ['Dishes you love', 'Dishes you cooked'])
    await expect(part(page, name).getByRole('button')).toHaveText(/Kucino did not answer\..*Try again/, {
      timeout: 30000,
    })
  expect(await page.evaluate(() => navigator.onLine)).toBe(true)
  await expect(page.getByText('No connection.')).toHaveCount(0)
  // Asked again, a screen reader hears that it waits and then how it ended.
  await part(page, 'Dishes you cooked').getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('.me-says')).toHaveText('One moment…')
  await expect(page.locator('.me-says')).toHaveText('Kucino did not answer.', { timeout: 30000 })
})
test('an answer from the server takes nothing from the keyboard in another part', async ({ page }) => {
  let answer = () => {}
  const held = new Promise<void>((done) => {
    answer = done
  })
  await page.route(LIST, async (route) => {
    await held
    await route.fulfill({ json: [] })
  })
  await page.addInitScript(
    (day) =>
      localStorage.setItem('kucino-week', JSON.stringify({ [day]: { lunch: 'adobo', dinner: 'tinola' } })),
    today(),
  )
  await page.goto('/#/profile')
  await expect(part(page, 'Dishes you cooked')).toHaveAttribute('aria-busy', 'true')
  const row = part(page, 'This week').getByRole('button').nth(1)
  await row.focus()
  await row.evaluate((node) => node.setAttribute('data-held', ''))
  answer()
  await expect(part(page, 'Dishes you cooked')).toContainText('Nothing cooked yet.')
  // The very same row, not one drawn in its place.
  await expect(page.locator('[data-held]')).toBeFocused()
})
test('every allergy chosen is shown, and a dish cooked before that has one says so', async ({ page }) => {
  // All of them, by the names the app keeps them under.
  const all = [...ALLERGENS]
  await eating(page, all)
  await cooked(page, 3)
  for (const width of [320, 390, 834]) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/#/profile')
    const answer = page.getByRole('button', { name: /^Allergies/ }).locator('small')
    await expect(answer).toContainText('Milk')
    // One name for each, and the last of them stands on the page inside its row.
    expect((await answer.innerText()).split(', ')).toHaveLength(all.length)
    const ends = await answer.evaluate((node) => {
      const last = document.createRange()
      last.setStart(node.firstChild ?? node, (node.textContent ?? '').length - 1)
      last.setEnd(node.firstChild ?? node, (node.textContent ?? '').length)
      const row = node.closest('button')?.getBoundingClientRect()
      const letter = last.getBoundingClientRect()
      return !!row && letter.height > 0 && letter.bottom <= row.bottom && letter.right <= row.right + 0.5
    })
    expect(ends).toBe(true)
    // Nothing of the list is hidden: the row is as tall as its words.
    expect(await answer.evaluate((node) => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1)
    expect(await answer.evaluate((node) => getComputedStyle(node).overflow)).toBe('visible')
  }
  await expect(
    part(page, 'Dishes you cooked').getByRole('button').filter({ hasText: 'Chicken Adobo' }),
  ).toContainText(/soy/)
})
test('the last five dishes cooked are shown, and the rest when asked for', async ({ page }) => {
  const rows = await cooked(page, 9)
  await page.goto('/#/profile')
  const done = part(page, 'Dishes you cooked')
  await expect(done.locator('.me-list button')).toHaveCount(5)
  // The number says how many there are, and stands in the heading's own line.
  await expect(done.locator('h2 .me-count')).toHaveText(String(rows.length))
  await expect(done).toHaveAccessibleName('Dishes you cooked')
  await done.getByRole('button', { name: 'Show all' }).press('Enter')
  await expect(done.locator('.me-list button')).toHaveCount(rows.length)
  await expect(done.getByRole('button', { name: 'Show all' })).toHaveCount(0)
  // The keyboard goes on with the first row that was not there before.
  await expect(done.locator('.me-list button').nth(5)).toBeFocused()
  // Opened and come back to, it is still all of them.
  await done.locator('.me-list button').last().click()
  await expect(page).toHaveURL(/#\/recipe\//)
  await page.getByRole('button', { name: 'Me', exact: true }).click()
  await expect(part(page, 'Dishes you cooked').locator('.me-list button')).toHaveCount(rows.length)
})
test('the row of loved dishes stays where it was swiped to', async ({ page }) => {
  await loved(page, 8)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/profile')
  const row = page.locator('.me-swipe')
  await expect(row.getByRole('button')).toHaveCount(8)
  const far = () => row.evaluate((node) => Math.round(node.scrollLeft))
  await row.evaluate((node) => node.scrollTo({ left: 480 }))
  await expect.poll(far).toBeGreaterThan(300)
  const place = await far()
  // The planner changes, as from another tab: only "This week" is drawn again.
  await page.evaluate((day) => {
    localStorage.setItem('kucino-week', JSON.stringify({ [day]: { lunch: 'adobo' } }))
    dispatchEvent(new StorageEvent('storage', { key: 'kucino-week' }))
  }, today())
  await expect(part(page, 'This week').getByRole('button')).toContainText('Chicken Adobo')
  expect(await far()).toBe(place)
  // A dish is looked at, and the way back finds the row where it was.
  await row.getByRole('button').nth(4).click()
  await expect(page).toHaveURL(/#\/recipe\//)
  await page.getByRole('button', { name: 'Me', exact: true }).click()
  await expect(row.getByRole('button')).toHaveCount(8)
  await expect.poll(far).toBe(place)
})
for (const [width, height] of [
  [390, 844],
  [1440, 900],
] as const)
  test(`the round buttons at the top are level and the same size at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await loved(page, 8)
    await cooked(page, 3)
    await page.goto('/#/profile')
    await expect(page.locator('.me-swipe').getByRole('button')).toHaveCount(8)
    const box = (name: string) =>
      page.getByRole('link', { name, exact: true }).evaluate((node) => {
        const { left, right, top, width, height } = node.getBoundingClientRect()
        return { left, right: innerWidth - right, top, width, height }
      })
    const back = await box('Back')
    const gear = await box('Settings')
    expect([gear.top, gear.width, gear.height, gear.right]).toEqual([
      back.top,
      back.width,
      back.height,
      back.left,
    ])
    if (width < 834) {
      // The sentence about where things are kept and its link are one line on a phone.
      const tall = await page.locator('.me-kept').evaluate((node) => node.getBoundingClientRect().height)
      expect(tall).toBeLessThanOrEqual(48)
      return
    }
    // Wide, the loved row and the list under it end at the same place.
    const ends = await page
      .locator('.me-swipe, .me-col:last-child .me-list')
      .evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().right)))
    expect(new Set(ends).size).toBe(1)
  })
