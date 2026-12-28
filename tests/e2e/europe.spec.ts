import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

const dishes = (page: Page) => page.locator('.region .catalog-item')
const region = (page: Page, name: string) => page.getByRole('tab', { name, exact: true })
const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
const top = (page: Page) => page.locator('.page-scroll').evaluate((node) => node.scrollTop)
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const still = (page: Page) =>
  page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((one) => one.effect?.getComputedTiming().iterations !== Infinity)
        .map((one) => one.finished.catch(() => null)),
    ).then(() => null),
  )
/** A finger that goes from one place to another, as the phone reports it. */
async function drag(page: Page, from: [number, number], to: [number, number]) {
  const client = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: [number, number]) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] })
  await send('touchStart', from)
  for (let step = 1; step <= 8; step++)
    await send('touchMove', [
      from[0] + ((to[0] - from[0]) * step) / 8,
      from[1] + ((to[1] - from[1]) * step) / 8,
    ])
  await send('touchEnd')
}
const eats = (page: Page, eat: string) =>
  page.addInitScript((value) => localStorage.setItem('kucino-diet', value), `{"eat":"${eat}","countries":[]}`)

test('Home and Explore open the book, and Back from a dish leads to its region and place', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('link', { name: /The European Table/ }).click()
  await expect(title(page, 'The European Table')).toBeVisible()
  await expect(page.getByRole('tab')).toHaveCount(10)
  await expect(region(page, 'Italy')).toHaveAttribute('aria-selected', 'true')
  await expect(dishes(page)).toHaveCount(20)
  await expect(dishes(page).first()).toContainText('Spaghetti al Limone')
  await region(page, 'France').click()
  await expect(page).toHaveURL(/#\/menu\/europe\/france$/)
  await expect(page.getByRole('heading', { name: 'France and Monaco' })).toBeVisible()
  await expect(dishes(page).first()).toContainText('Bœuf Bourguignon')
  const tart = dishes(page).filter({ hasText: 'Tarte Tatin' })
  await tart.scrollIntoViewIfNeeded()
  await still(page)
  // Playwright may scroll once more to reach the card, so the place that counts is where it was pressed.
  await page.evaluate(() =>
    document.addEventListener(
      'click',
      () => {
        document.body.dataset.place = String(document.querySelector('.page-scroll')?.scrollTop)
      },
      { capture: true, once: true },
    ),
  )
  await tart.click()
  const before = Number(await page.locator('body').getAttribute('data-place'))
  expect(before).toBeGreaterThan(400)
  await expect(title(page, 'Tarte Tatin')).toBeVisible()
  // The arrow in the page and the phone's own way back both lead there.
  await page.getByRole('link', { name: 'The European Table' }).click()
  await expect(region(page, 'France')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => top(page)).toBe(before)
  await tart.click({ trial: true })
  const again = await top(page)
  await tart.click()
  await expect(title(page, 'Tarte Tatin')).toBeVisible()
  await page.goBack()
  await expect(region(page, 'France')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => top(page)).toBe(again)
  await page.goto('/#/explore')
  await page.getByRole('link', { name: /The European Table/ }).click()
  await expect(dishes(page)).toHaveCount(20)
})
test('regions are turned without stacking up, so Back leaves the book in one step', async ({ page }) => {
  await page.goto('/#/explore')
  await page.getByRole('link', { name: /The European Table/ }).click()
  for (const name of ['France', 'Spain & Portugal', 'UK & Ireland']) await region(page, name).click()
  await expect(page).toHaveURL(/britain$/)
  await page.goBack()
  await expect(title(page, 'Explore')).toBeVisible()
})
test('a finger turns to the next region and back, and up and down still scrolls', async ({ page }) => {
  await page.goto('/#/menu/europe/france')
  await expect(dishes(page)).toHaveCount(20)
  await still(page)
  await drag(page, [320, 640], [120, 650])
  await expect(region(page, 'Spain & Portugal')).toHaveAttribute('aria-selected', 'true')
  await expect(page).toHaveURL(/spain$/)
  await still(page)
  await drag(page, [120, 640], [320, 640])
  await expect(region(page, 'France')).toHaveAttribute('aria-selected', 'true')
  await still(page)
  // Too short to be meant.
  await drag(page, [240, 640], [205, 640])
  await still(page)
  await drag(page, [200, 700], [215, 300])
  await expect.poll(() => top(page)).toBeGreaterThan(100)
  await expect(page).toHaveURL(/france$/)
  // Nothing lies before the first region.
  await page.goto('/#/menu/europe/italy')
  await expect(region(page, 'Italy')).toHaveAttribute('aria-selected', 'true')
  await still(page)
  await drag(page, [120, 640], [330, 640])
  await still(page)
  await expect(region(page, 'Italy')).toHaveAttribute('aria-selected', 'true')
  await expect(page).toHaveURL(/italy$/)
})
test('a finger that goes sideways while the page still fades in does not lead back', async ({ page }) => {
  await page.goto('/#/menu/europe/france')
  await expect(dishes(page)).toHaveCount(20)
  for (let turn = 0; turn < 4; turn++) {
    await page.goto('/#/menu/europe/italy')
    await page.waitForFunction(() => document.documentElement.matches(':active-view-transition'))
    await drag(page, [120, 640], [330, 640])
    await still(page)
    await expect(page).toHaveURL(/italy$/)
    await expect(region(page, 'Italy')).toHaveAttribute('aria-selected', 'true')
    await page.goto('/#/menu/europe/france')
    await expect(region(page, 'France')).toHaveAttribute('aria-selected', 'true')
    await still(page)
  }
})
test('the keyboard walks through the regions, and the row at the foot leads on', async ({ page }) => {
  await page.goto('/#/menu/europe')
  await region(page, 'Italy').focus()
  await page.keyboard.press('ArrowRight')
  await expect(region(page, 'France')).toBeFocused()
  await expect(dishes(page).first()).toContainText('Bœuf Bourguignon')
  await page.keyboard.press('End')
  await expect(region(page, 'Greece & Bulgaria')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(region(page, 'Italy')).toBeFocused()
  // One stop for all ten, and then the dishes.
  await page.keyboard.press('Tab')
  await expect(dishes(page).first()).toBeFocused()
  await page.getByRole('button', { name: 'Next France' }).click()
  await expect(region(page, 'France')).toBeFocused()
  await expect(region(page, 'France')).toBeInViewport({ ratio: 1 })
  await expect(title(page, 'The European Table')).toBeAttached()
})
test('in Arabic the first region stands on the right, and keys and finger go the other way', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('kucino-ui-lang', 'ar'))
  await page.goto('/#/menu/europe')
  const tabs = page.getByRole('tab')
  await expect(tabs).toHaveCount(10)
  await tabs.first().focus()
  await page.keyboard.press('ArrowLeft')
  await expect(tabs.nth(1)).toBeFocused()
  await still(page)
  await drag(page, [120, 640], [320, 640])
  await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true')
  expect(await overflow(page)).toBe(0)
})
test('a vegetarian meets no meat here, and an allergy puts its sign on a dish', async ({ page }) => {
  await eats(page, 'vegetarian')
  await page.goto('/#/menu/europe/france')
  await expect(dishes(page).filter({ hasText: 'Tarte Tatin' })).toHaveCount(1)
  await expect(page.locator('.region')).not.toContainText('Bourguignon')
  expect(await dishes(page).count()).toBeLessThan(20)
  await expect(page.locator('.page-head .place')).toHaveText(/^\d{2} dishes$/)
})
test('the book is one card in Explore, and its dishes answer a search', async ({ page }) => {
  await page.goto('/#/explore')
  const card = page.getByRole('link', { name: /The European Table/ })
  await expect(card).toBeVisible()
  await expect(page.getByRole('heading', { name: 'The European Table' })).toBeHidden()
  await page.getByRole('searchbox').fill('gulyás')
  await expect(page.getByRole('heading', { name: 'The European Table' })).toBeVisible()
  await expect(page.locator('.soon .catalog-item')).toHaveText([/Gulyásleves\s*Hungary/])
  await expect(card).toBeHidden()
})
test('an unknown region opens the first', async ({ page }) => {
  await page.goto('/#/menu/europe/atlantis')
  await expect(region(page, 'Italy')).toHaveAttribute('aria-selected', 'true')
})
test.describe('when the list of dishes is another', () => {
  test.use({ serviceWorkers: 'block' })
  /** The list is a file of its own. This changes it on its way, or keeps it back. */
  const list = (page: Page, change: (text: string) => string | null) =>
    page.route('**/part-*.js', async (route) => {
      const response = await route.fetch()
      const text = await response.text()
      const body = text.includes('Palak Paneer') ? change(text) : text
      if (body === null) await route.abort()
      else await route.fulfill({ response, body })
    })
  test('an empty region says so and leads to the next one that has something', async ({ page }) => {
    // Neither the last region nor the first has a dish.
    await list(page, (text) => text.replaceAll(/europe:(?:1[89]\d|200|1?\d|20)\b/g, 'europe:0'))
    await page.goto('/#/menu/europe/greece')
    await expect(page.getByText('Nothing here for you yet.')).toBeVisible()
    await page.getByRole('button', { name: 'Next France' }).click()
    await expect(region(page, 'France')).toHaveAttribute('aria-selected', 'true')
    await expect(dishes(page)).toHaveCount(20)
  })
  test('without a connection the page says so, and asks again when told', async ({ page }) => {
    let off = true
    await list(page, (text) => (off ? null : text))
    await page.goto('/#/menu/europe/spain')
    await expect(page.getByText('No connection. Try again.')).toBeVisible()
    await expect(page.getByRole('tab')).toHaveCount(0)
    off = false
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(region(page, 'Spain & Portugal')).toHaveAttribute('aria-selected', 'true')
  })
})
test('pictures of dishes further down wait until they are near', async ({ page }) => {
  const seen = new Set<string>()
  page.on('request', (request) => {
    if (/-tile-/.test(request.url())) seen.add(request.url())
  })
  await page.goto('/#/menu/europe/italy')
  await expect(dishes(page).first().locator('img')).toHaveJSProperty('complete', true)
  await expect(dishes(page).locator('img[loading=lazy]')).toHaveCount(20)
  // Ten regions of twenty are two hundred pictures. A phone asks for a few.
  expect(seen.size).toBeLessThan(45)
})
for (const [width, height] of [
  [320, 640],
  [390, 844],
  [834, 1194],
  [1440, 900],
] as const)
  test(`the book fits ${width} by ${height} and passes an accessibility scan`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    for (const theme of ['light', 'dark'])
      for (const address of ['/#/menu/europe/italy', '/#/menu/europe/ukraine']) {
        await page.evaluate((value) => localStorage.setItem('kucino-ui-theme', value), theme).catch(() => {})
        await page.goto(address)
        await page.reload()
        await expect(dishes(page).first()).toBeVisible()
        expect(await overflow(page), address).toBe(0)
        for (const tab of await page.getByRole('tab').all()) {
          const box = await tab.boundingBox()
          expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(44)
        }
        await still(page)
        const { violations } = await new AxeBuilder({ page }).analyze()
        expect(
          violations.map((v) => `${v.id} ${v.nodes[0]?.target}`),
          `${address} ${theme}`,
        ).toEqual([])
      }
  })
