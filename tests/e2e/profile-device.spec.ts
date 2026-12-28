import { expect, type Page, test } from '@playwright/test'

const part = (page: Page, name: string) => page.getByRole('region', { name })
const LIST = '**/v1/me/cooking-history'
type Card = { id: string; version: string }
const dishes = (page: Page): Promise<Card[]> => page.request.get('/v1/recipes').then((reply) => reply.json())
/** Hearts and cooked dishes as this device keeps them itself, before the app starts. */
async function keptHere(page: Page, loved: number, cooked: number) {
  const all = await dishes(page)
  const hearts = all.slice(0, loved).map(({ id, version }) => [id, { version, at: 1, on: true }])
  const meals = all.slice(0, cooked).map(({ id, version }, at) => ({
    id: `row-${at}`,
    sessionId: `session-${at}`,
    recipeId: id,
    version,
    actualPortions: '4',
    completedAt: Date.UTC(2026, 11, 20 - at, 12),
  }))
  await page.addInitScript(
    ([loves, done]) => {
      localStorage.setItem('kucino-loved', loves)
      localStorage.setItem('kucino-cooked', done)
    },
    [JSON.stringify({ since: 0, items: Object.fromEntries(hearts) }), JSON.stringify(meals)] as const,
  )
}
const tops = (page: Page) =>
  page
    .locator('.mine-part')
    .evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().top)))

test('what this device keeps is shown before the server answers, and nothing moves when it does', async ({
  page,
}) => {
  let answer = () => {}
  const held = new Promise<void>((done) => {
    answer = done
  })
  let asked = false
  await page.route(LIST, async (route) => {
    asked = true
    await held
    await route.fulfill({ json: [] })
  })
  await keptHere(page, 4, 3)
  await page.goto('/#/profile')
  // The server has been asked and has not said a word.
  await expect.poll(() => asked).toBe(true)
  await expect(page.locator('.me-swipe').getByRole('button')).toHaveCount(4)
  await expect(part(page, 'Dishes you cooked').locator('.me-list button')).toHaveCount(3)
  await expect(page.getByText('One moment…')).toHaveCount(0)
  const row = part(page, 'Dishes you cooked').locator('.me-list button').first()
  await row.focus()
  await row.evaluate((node) => node.setAttribute('data-held', ''))
  const before = await tops(page)
  answer()
  // The server knows of nothing cooked. What the device keeps still counts.
  await page.waitForResponse(LIST)
  await expect(part(page, 'Dishes you cooked').locator('.me-list button')).toHaveCount(3)
  await expect(page.locator('.me-swipe').getByRole('button')).toHaveCount(4)
  expect(await tops(page)).toEqual(before)
  await expect(page.locator('[data-held]')).toBeFocused()
})
test('without an answer the dishes kept on this device are still there', async ({ page }) => {
  await page.route(LIST, (route) => route.abort())
  await keptHere(page, 2, 2)
  await page.goto('/#/profile')
  await expect(page.locator('.me-swipe').getByRole('button')).toHaveCount(2)
  const done = part(page, 'Dishes you cooked')
  await expect(done.locator('.me-list button')).toHaveCount(2)
  await expect(done.getByRole('button').first()).toContainText('Cook again')
  // Nothing is missing, so there is nothing to ask again for.
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0)
  await expect(page.getByText(/^Nothing (cooked|saved) yet\.$/)).toHaveCount(0)
})
test('a row that says a part is empty starts where the answers start, and is no louder', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#/profile')
  await expect(part(page, 'Dishes you cooked')).toContainText('Nothing cooked yet.')
  const look = (rows: string) =>
    page.locator(rows).evaluateAll((all) =>
      all.map((row) => {
        const glyph = row.querySelector('svg')
        const words = row.querySelector('.row-text')
        return [
          Math.round(words?.getBoundingClientRect().left ?? -1),
          glyph ? getComputedStyle(glyph).color : '',
        ].join(' ')
      }),
    )
  const answers = await look('.entries .entry')
  const empties = await look('.mine-part > .entry')
  expect(answers).toHaveLength(3)
  expect(empties).toHaveLength(3)
  expect(new Set([...answers, ...empties]).size).toBe(1)
})
for (const lang of ['en', 'fil'] as const)
  test(`on a narrow phone the allergy sign keeps clear of the mark in the corner in ${lang}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.addInitScript((tongue) => {
      localStorage.setItem('kucino-ui-lang', tongue)
      localStorage.setItem(
        'kucino-food',
        JSON.stringify({ allergies: ['soy', 'gluten', 'sesame'], like: [], avoid: [], balance: 'any' }),
      )
    }, lang)
    await keptHere(page, 8, 0)
    await page.goto('/#/profile')
    const tiles = page.locator('.me-swipe .photo-card').filter({ has: page.locator('.marks') })
    await expect(tiles.first()).toBeVisible()
    const apart = await tiles.evaluateAll((all) =>
      all.flatMap((tile) => {
        const sign = tile.querySelector('small')
        const mark = tile.querySelector('.marks')?.getBoundingClientRect()
        if (!sign?.textContent || !mark) return []
        const words = document.createRange()
        words.selectNodeContents(sign)
        // Each line of the sign, as it is drawn.
        return [...words.getClientRects()].map(
          (line) =>
            line.bottom <= mark.top ||
            line.top >= mark.bottom ||
            line.right <= mark.left ||
            line.left >= mark.right,
        )
      }),
    )
    expect(apart.length).toBeGreaterThan(0)
    expect(apart).not.toContain(false)
  })
