import { expect, type Page, test } from '@playwright/test'
import { misfits } from './ways.ts'

const part = (page: Page, name: string) => page.getByRole('region', { name })
const LIST = '**/v1/me/cooking-history'
const HEARTS = '**/v1/me/bookmarks'
const WAITING = ['Dishes you love', 'Dishes you cooked'] as const
type Card = { id: string; version: string; title: { en: string } }
const dishes = (page: Page): Promise<Card[]> => page.request.get('/v1/recipes').then((reply) => reply.json())
/** Hearts as the server lists them. */
async function loved(page: Page, most: number) {
  const rows = (await dishes(page)).slice(0, most).map(({ id, version }) => ({ recipeId: id, version }))
  await page.route(HEARTS, (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: rows }) : route.continue(),
  )
  return rows.length
}
/** Where each part stands and how tall it is. */
const places = (page: Page) =>
  page.locator('.mine-part').evaluateAll((all) =>
    all.map((one) => {
      const { top, height } = one.getBoundingClientRect()
      return [Math.round(top), Math.round(height)]
    }),
  )

test('while the server has not answered the parts wait, and nothing moves when it does', async ({ page }) => {
  let answer = () => {}
  const held = new Promise<void>((done) => {
    answer = done
  })
  await page.route(LIST, async (route) => {
    await held
    await route.fulfill({ json: [] })
  })
  await page.goto('/#/profile')
  for (const name of WAITING) {
    await expect(part(page, name)).toHaveAttribute('aria-busy', 'true')
    await expect(part(page, name)).toContainText('One moment…')
    // Nothing to press, and nothing claimed.
    await expect(part(page, name).getByRole('button')).toHaveCount(0)
    await expect(part(page, name).getByRole('link')).toHaveCount(0)
  }
  // What this device keeps is there at once.
  await expect(part(page, 'What you told Kucino').getByRole('button')).toHaveCount(3)
  await expect(part(page, 'This week')).toContainText('Nothing planned yet.')
  const before = await places(page)
  answer()
  await expect(part(page, 'Dishes you cooked')).toContainText('Nothing cooked yet.')
  await expect(part(page, 'Dishes you love')).toContainText('Nothing saved yet.')
  for (const name of WAITING) await expect(part(page, name)).not.toHaveAttribute('aria-busy')
  expect(await places(page)).toEqual(before)
})
test('a server that answers with an error is not called a lost connection', async ({ page }) => {
  await page.route(LIST, (route) => route.fulfill({ status: 503, json: { code: 'unavailable' } }))
  await page.goto('/#/profile')
  for (const name of WAITING) {
    await expect(part(page, name).getByRole('button')).toHaveText(/Kucino did not answer\..*Try again/)
    await expect(part(page, name).getByRole('link')).toHaveCount(0)
  }
  await expect(page.getByText('No connection.')).toHaveCount(0)
  await expect(page.getByText(/^Nothing (cooked|saved) yet\.$/)).toHaveCount(0)
  const before = await places(page)
  await page.unroute(LIST)
  await part(page, 'Dishes you love').getByRole('button', { name: 'Try again' }).click()
  await expect(part(page, 'Dishes you cooked')).toContainText('Nothing cooked yet.')
  await expect(page.getByText('Kucino did not answer.')).toHaveCount(0)
  expect(await places(page)).toEqual(before)
})
for (const [width, height, lang] of [
  [320, 640, 'en'],
  [390, 844, 'en'],
  [390, 844, 'ar'],
  [834, 1194, 'en'],
  [1440, 900, 'en'],
] as const)
  test(`the dishes loved are one row to swipe at ${width}×${height} in ${lang}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.addInitScript((tongue) => localStorage.setItem('kucino-ui-lang', tongue), lang)
    const count = await loved(page, 8)
    await page.goto('/#/profile')
    const row = page.locator('.me-swipe')
    const tiles = row.getByRole('button')
    await expect(tiles).toHaveCount(count)
    await expect(row.locator('img').first()).toBeVisible()
    // A quiet number, since the row holds more than the screen shows.
    await expect(page.locator('.mine-part').filter({ has: row }).locator('.me-count')).toHaveText(/\S/)
    const shape = await row.evaluate((node) => {
      const { left, right } = node.getBoundingClientRect()
      const tops = [...node.children].map((one) => Math.round(one.getBoundingClientRect().top))
      return {
        inside: left >= 0 && right <= innerWidth + 0.5,
        swiped: node.scrollWidth > node.clientWidth,
        oneRow: new Set(tops).size === 1,
        pageWide: document.documentElement.scrollWidth - innerWidth,
      }
    })
    expect(shape).toEqual({ inside: true, swiped: true, oneRow: true, pageWide: 0 })
    // Nothing outside the row is cut off, and everything can be pressed.
    const others = (await misfits(page)).filter((line) => !line.startsWith('cut off:'))
    expect(others).toEqual([])
    await row.scrollIntoViewIfNeeded()
    await expect(tiles.first()).toBeInViewport({ ratio: 0.9 })
    await expect(tiles.last()).not.toBeInViewport({ ratio: 0.9 })
    // The keyboard reaches the last one, and the row follows it.
    await tiles.last().focus()
    await expect(tiles.last()).toBeInViewport({ ratio: 0.9 })
    await tiles.last().press('Enter')
    await expect(page).toHaveURL(/#\/recipe\//)
  })
test('at 834 wide the page has two columns, and on a phone one', async ({ page }) => {
  const lefts = () =>
    page
      // Nothing is cooking, so that part is not shown and has no place.
      .locator('.mine-part:visible')
      .evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().left)))
  await page.setViewportSize({ width: 834, height: 1194 })
  await page.goto('/#/profile')
  await expect(part(page, 'Dishes you cooked')).toContainText('Nothing cooked yet.')
  const wide = await lefts()
  expect(new Set(wide).size).toBe(2)
  // What was said and planned on one side, what is loved and cooked on the other.
  expect(wide[0]).toBe(wide[1])
  expect(wide[2]).toBe(wide[3])
  await page.setViewportSize({ width: 833, height: 1194 })
  expect(new Set(await lefts()).size).toBe(1)
})
