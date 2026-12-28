import { expect, type Page, test } from '@playwright/test'

test.use({ reducedMotion: 'reduce' })
const part = (page: Page, name: string) => page.getByRole('region', { name })
const LIST = '**/v1/me/cooking-history'
const HEARTS = '**/v1/me/bookmarks'
type Card = { id: string; version: string }
const today = () => new Intl.DateTimeFormat('sv-SE').format(new Date())
const eats = (page: Page, eat: string) =>
  page.evaluate(
    (how) => localStorage.setItem('kucino-diet', JSON.stringify({ eat: how, countries: [] })),
    eat,
  )
/** Someone who ate anything: two meals planned, three dishes loved and two cooked. One of each has no meat. */
async function full(page: Page, planned: Record<string, string> = { lunch: 'adobo', dinner: 'aglio' }) {
  const all: Card[] = await page.request.get('/v1/recipes').then((reply) => reply.json())
  const card = (id: string) => all.find((one) => one.id === id) ?? { id, version: '' }
  const hearts = ['adobo', 'tinola', 'aglio'].map((id) => ({ recipeId: id, version: card(id).version }))
  const cooked = ['adobo', 'aglio'].map((id, at) => ({
    id: `row-${at}`,
    sessionId: `session-${at}`,
    recipeId: id,
    version: card(id).version,
    actualPortions: '4',
    completedAt: Date.UTC(2026, 11, 20 - at, 12),
  }))
  await page.route(HEARTS, (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: hearts }) : route.continue(),
  )
  await page.route(LIST, (route) => route.fulfill({ json: cooked }))
  await page.addInitScript(
    ([day, meals]) => {
      if (sessionStorage.getItem('seeded')) return
      sessionStorage.setItem('seeded', 'yes')
      localStorage.setItem('kucino-week', JSON.stringify({ [String(day)]: meals }))
    },
    [today(), planned] as const,
  )
}

test('after choosing Vegetarian, Me says how many dishes are hidden and never that nothing was kept', async ({
  page,
}) => {
  await full(page)
  await page.goto('/#/profile')
  await expect(part(page, 'This week').locator('.me-list .row')).toHaveCount(2)
  await expect(page.locator('.me-swipe').getByRole('button')).toHaveCount(3)
  await expect(page.getByText(/^Hidden/)).toHaveCount(0)
  await eats(page, 'vegetarian')
  await page.reload()
  // The dish without meat is still shown, and one line says what became of the other.
  const week = part(page, 'This week')
  await expect(week.locator('.me-list .row')).toHaveText(/Spaghetti aglio/)
  await expect(week.locator('.me-hidden')).toHaveText('Hidden: 1. Not vegetarian.')
  const loved = part(page, 'Dishes you love')
  await expect(page.locator('.me-swipe').getByRole('button')).toHaveCount(1)
  await expect(loved.locator('.me-hidden')).toHaveText('Hidden: 2. Not vegetarian.')
  for (const gone of ['Nothing planned yet.', 'Nothing saved yet.', 'Nothing cooked yet.'])
    await expect(page.getByText(gone)).toHaveCount(0)
  // What was cooked is history: both are there. The one with meat says why it cannot be opened.
  const done = part(page, 'Dishes you cooked')
  await expect(done.locator('.me-list .row')).toHaveCount(2)
  const adobo = done.locator('.me-list .row', { hasText: 'Chicken Adobo' })
  await expect(adobo).toContainText('Not vegetarian')
  await expect(adobo).toContainText('December 20')
  expect(await adobo.evaluate((row) => row.tagName)).toBe('DIV')
  await expect(done.getByRole('button', { name: /Spaghetti aglio/ })).toBeVisible()
  await expect(done.getByRole('button', { name: /Chicken Adobo/ })).toHaveCount(0)
  // Nothing was thrown away: eating anything again brings all of it back.
  await eats(page, 'any')
  await page.reload()
  await expect(part(page, 'This week').locator('.me-list .row')).toHaveCount(2)
  await expect(page.locator('.me-swipe').getByRole('button')).toHaveCount(3)
  await expect(page.getByText(/^Hidden/)).toHaveCount(0)
})

test('where every planned and loved dish is hidden, the part says so in place of "nothing yet"', async ({
  page,
}) => {
  await full(page, { lunch: 'adobo' })
  await page.route(HEARTS, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: [{ recipeId: 'adobo', version: 'wikibooks.4630209.1' }] })
      : route.continue(),
  )
  await page.addInitScript(() =>
    localStorage.setItem('kucino-diet', JSON.stringify({ eat: 'vegetarian', countries: [] })),
  )
  await page.goto('/#/profile')
  await expect(part(page, 'This week').getByRole('link')).toHaveText(
    /Hidden: 1\. Not vegetarian\..*Open planner/,
  )
  await expect(part(page, 'Dishes you love').getByRole('link')).toHaveText(
    /Hidden: 1\. Not vegetarian\..*Explore/,
  )
  // In Filipino too, from the words written in the app.
  await page.evaluate(() => localStorage.setItem('kucino-ui-lang', 'fil'))
  await page.reload()
  await expect(page.getByText('Nakatago: 1. Hindi vegetarian.')).toHaveCount(2)
})

test('a dish that is being cooked stands first on Me, with its step and the way back into it', async ({
  page,
}) => {
  await page.goto('/#/profile')
  // Nothing on the stove: no such part, and no empty room for it.
  await expect(page.locator('.me-cooking')).toBeHidden()
  await page.goto('/#/recipe/adobo')
  await page.getByRole('button', { name: 'Start cooking' }).click()
  const guide = page.getByRole('dialog')
  await guide.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(guide.getByText('Step 1 of 6')).toBeVisible()
  const kept = page.waitForResponse((reply) => reply.url().includes('/events') && reply.ok())
  await guide.getByRole('button', { name: 'Next', exact: true }).click()
  await kept
  await expect(guide.getByText('Step 2 of 6')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await page.getByRole('link', { name: 'Me', exact: true }).click()
  const stove = part(page, 'Continue cooking')
  const row = stove.getByRole('button')
  await expect(row).toHaveText(/Step 2 of 6.*Chicken Adobo.*Continue cooking/)
  // It stands above the answers, and is as easy to press as any row.
  const [top, answers] = await Promise.all([
    row.boundingBox(),
    page.locator('.entries').first().boundingBox(),
  ])
  expect(top?.y ?? 0).toBeLessThan(answers?.y ?? 0)
  expect(top?.height ?? 0).toBeGreaterThanOrEqual(48)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  // Still there for someone who has stopped eating meat since: it is on the stove.
  await eats(page, 'vegetarian')
  await page.reload()
  await expect(part(page, 'Continue cooking').getByRole('button')).toContainText('Chicken Adobo')
  await eats(page, 'any')
  await page.reload()
  await part(page, 'Continue cooking').getByRole('button').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Resume', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('Step 2 of 6')
})
