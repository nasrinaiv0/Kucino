import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

test.use({ locale: 'en-PH', timezoneId: 'Asia/Manila' })
type Popular = { dish: string; loved: number; cooked: number; both: number }
const CROWD: Popular[] = [
  { dish: 'adobo', loved: 24, cooked: 9, both: 7 },
  { dish: 'halo', loved: 1234, cooked: 4, both: 3 },
  { dish: 'pancit', loved: 24, cooked: 12, both: 5 },
  { dish: 'tinola', loved: 3, cooked: 0, both: 0 },
]
/** Stands in for the numbers of many people. How they are counted is tested on the server. */
const crowd = (page: Page, popular: Popular[] = CROWD) =>
  page.route('**/v1/popular', (route) => route.fulfill({ json: popular }))
const heart = (page: Page) => page.getByRole('button', { name: 'Love this dish' })
const top = (page: Page) => page.locator('.top-dishes')
/** The owner wants only the heart and its number: nothing is drawn behind them. */
async function bare(page: Page) {
  const mark = page.getByRole('button', { name: /^Love this dish/ })
  for (const _ of ['one way', 'the other']) {
    await expect(mark).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await mark.hover()
    await expect(mark).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    const was = await mark.getAttribute('aria-pressed')
    await mark.click()
    await expect(mark).not.toHaveAttribute('aria-pressed', String(was))
  }
  const box = await mark.boundingBox()
  expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(44)
}

test('one heart keeps a dish and is taken back, on the dish and on Home alike', async ({ page }) => {
  await page.goto('/#/recipe/tinola')
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'false')
  await heart(page).click()
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Loved and saved')).toBeVisible()
  await page.goto('/#/explore')
  await page.getByRole('button', { name: 'Saved', exact: true }).click()
  await expect(page.locator('.collection .catalog-item')).toHaveText([/Tinola/])
  // Home opens on the dish last looked at, with the same heart.
  await page.goto('/#/')
  await expect(page.locator('.mine')).toContainText('Tinola')
  await expect(page.locator('.facing h1')).toContainText('Tinola')
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'true')
  await heart(page).click()
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('.mine')).toBeHidden()
  await page.reload()
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'false')
})

test.describe('with the server out of reach', () => {
  // Once the app's own worker answers for the page, a request it makes cannot be held back from here.
  test.use({ serviceWorkers: 'block' })
  test('a heart that did not reach the server empties again and says why', async ({ page }) => {
    await page.goto('/#/recipe/tinola')
    await expect(heart(page)).toHaveAttribute('aria-pressed', 'false')
    let release = () => {}
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route('**/v1/me/bookmarks/**', async (route) => {
      await held
      await route.abort()
    })
    await heart(page).click()
    // It answers the touch at once, before the server has.
    await expect(heart(page)).toHaveAttribute('aria-pressed', 'true')
    release()
    await expect(heart(page)).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByText('No connection. Try again later.')).toBeVisible()
  })
})

test('Home shows the three dishes most people love, cook, and love after cooking', async ({ page }) => {
  await crowd(page)
  await page.goto('/#/')
  const shelf = top(page)
  await expect(shelf.getByRole('heading', { name: 'Everyone’s favourites' })).toBeVisible()
  const cards = shelf.locator('.top-card')
  const places = shelf.locator('.top-place')
  await expect(cards).toHaveText([/Halo-Halo/, /Adobo/, /Pancit/])
  // As many people, the same place.
  await expect(places).toHaveText(['1', '2', '2'])
  await expect(cards.first()).toContainText('1.2K')
  await expect(cards.first()).toContainText('Hearts: 1.2K')
  await expect(shelf.getByText('Cooked and loved by the same people.')).toBeHidden()
  await shelf.getByRole('button', { name: 'Top cooked' }).click()
  await expect(cards).toHaveText([/Pancit/, /Adobo/, /Halo-Halo/])
  await expect(cards.first()).toContainText('People who cooked it: 12')
  await shelf.getByRole('button', { name: 'Best choice' }).click()
  await expect(cards).toHaveText([/Adobo/, /Pancit/, /Halo-Halo/])
  await expect(shelf.getByText('Cooked and loved by the same people.')).toBeVisible()
  await cards.first().click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Adobo')
  // The dish says how many hearts it has, to the eye and to a screen reader.
  await expect(page.getByRole('button', { name: 'Love this dish. Hearts: 24' })).toContainText('24')
  await page.goto('/#/explore')
  await expect(page.locator('.catalog-item', { hasText: 'Halo-Halo' })).toContainText('1.2K')
  await expect(page.locator('.catalog-item', { hasText: 'Kare' }).locator('.people')).toHaveCount(0)
})

test('numbers that come while a page is still fading in are not lost', async ({ page }) => {
  await crowd(page)
  // The old page goes on being shown for a second, as on a phone with much to draw.
  await page.addInitScript(() => {
    const start = document.startViewTransition.bind(document)
    document.startViewTransition = (update) =>
      start(async () => {
        await new Promise((resolve) => setTimeout(resolve, 1000))
        if (typeof update === 'function') await update()
      })
  })
  const answered = page.waitForResponse('**/v1/popular')
  await page.goto('/#/')
  await answered
  await expect(top(page).getByRole('heading', { name: 'Everyone’s favourites' })).toBeVisible()
})

test('a phone that froze the app half-way through asking still gets the numbers', async ({ page }) => {
  await page.clock.install()
  let answer = () => {}
  const held = new Promise<void>((resolve) => {
    answer = resolve
  })
  await page.route('**/v1/popular', async (route) => {
    await held
    await route.fulfill({ json: CROWD })
  })
  const asked = page.waitForRequest('**/v1/popular')
  await page.goto('/#/')
  await asked
  // Half a minute passes in one jump: the app was not awake to count it.
  await page.clock.fastForward(30_000)
  answer()
  await expect(top(page).getByRole('heading', { name: 'Everyone’s favourites' })).toBeVisible()
})

for (const [how, hasTouch] of [
  ['finger', true],
  ['mouse', false],
] as const)
  test.describe(`with a ${how}`, () => {
    test.use({ hasTouch })
    test('nothing is drawn behind a heart and its number', async ({ page }) => {
      await crowd(page)
      await page.goto('/#/recipe/adobo')
      await bare(page)
      await page.goto('/#/')
      await bare(page)
    })
  })

test('nothing is ranked, and no number is made up, before enough people chose', async ({ page }) => {
  await crowd(page, CROWD.slice(0, 2))
  await page.goto('/#/')
  await expect(page.getByRole('button', { name: 'See recipe' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Love this dish/ })).toBeVisible()
  await expect(top(page)).toBeHidden()
  // One list alone goes by its own name.
  await page.unroute('**/v1/popular')
  await crowd(
    page,
    CROWD.map((dish) => ({ ...dish, cooked: 0, both: 0 })),
  )
  await page.reload()
  await expect(top(page).getByRole('heading', { name: 'Most loved' })).toBeVisible()
  await expect(top(page).locator('.segments')).toHaveCount(0)
  // Without the numbers everything else works as before.
  await page.unroute('**/v1/popular')
  await page.route('**/v1/popular', (route) => route.fulfill({ status: 503, json: { code: 'storage_busy' } }))
  await page.reload()
  await expect(page.getByRole('button', { name: 'See recipe' })).toBeVisible()
  await expect(top(page)).toBeHidden()
})

for (const [width, height] of [
  [320, 568],
  [390, 844],
  [834, 1112],
  [844, 390],
] as const)
  test(`hearts are accessible and stay inside a ${width}px screen, light and dark`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await crowd(page)
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await page.goto('/#/')
      await top(page).getByRole('button', { name: 'Best choice' }).click()
      await top(page).scrollIntoViewIfNeeded()
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(0)
      const outside = await page.evaluate(() =>
        [...document.querySelectorAll('.counter-actions > *, .top-card, .top-tabs button')]
          .filter((node) => {
            const { left, right, height: tall } = node.getBoundingClientRect()
            return left < 0 || right > innerWidth || tall < 44
          })
          .map((node) => node.className || node.textContent),
      )
      expect(outside).toEqual([])
      // Every word fits its card: none is cut off, and the place never covers the name.
      const cramped = await page.locator('.top-card').evaluateAll((cards) =>
        cards.flatMap((card) => {
          const box = (part: string) => card.querySelector(part)?.getBoundingClientRect()
          const [name, place, note, mark] = ['strong', '.top-place', '.people', '.halal'].map(box)
          const over = card.scrollWidth > card.clientWidth || (place && name && place.bottom > name.top + 1)
          return over || (note && mark && note.right > mark.left) ? [card.textContent] : []
        }),
      )
      expect(cramped).toEqual([])
      const { violations } = await new AxeBuilder({ page })
        .include('.top-dishes')
        .include('.counter-actions')
        .analyze()
      expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([])
    }
    // In Explore the number and the halal mark share a corner, and never touch.
    await page.goto('/#/explore')
    await expect(page.locator('.catalog-item .people').first()).toBeVisible()
    const touching = await page.locator('.catalog-item:has(.halal):has(.people)').evaluateAll((tiles) =>
      tiles.flatMap((tile) => {
        const people = tile.querySelector('.people')?.getBoundingClientRect()
        const mark = tile.querySelector('.halal')?.getBoundingClientRect()
        const apart = people && mark && (people.right + 2 <= mark.left || people.bottom <= mark.top)
        return apart ? [] : [tile.textContent]
      }),
    )
    expect(touching).toEqual([])
    // Names of one row start at one height, whether or not a number needs a line of its own.
    const uneven = await page.locator('.catalog-item:has(.with-people)').evaluateAll((tiles) => {
      const rows = new Map<number, Set<number>>()
      for (const tile of tiles) {
        const row = Math.round(tile.getBoundingClientRect().top)
        const name = Math.round(tile.querySelector('strong')?.getBoundingClientRect().top ?? 0)
        rows.set(row, (rows.get(row) ?? new Set()).add(name))
      }
      return [...rows.values()].filter((names) => names.size > 1).length
    })
    expect(uneven).toBe(0)
    await page.goto('/#/')
    // With less motion nothing drifts away from the heart.
    await heart(page).first().click()
    await expect(page.locator('.heart-drift')).toHaveCount(0)
    await expect(heart(page).first()).toHaveAttribute('aria-pressed', 'true')
  })
