import { expect, type Page, test } from '@playwright/test'

/** Scrolls as a thumb does, in steps, so the page hears a direction and not one jump. */
async function drag(page: Page, by: number) {
  const step = by / 8
  for (let moved = 0; moved < 8; moved++) {
    // A frame for the scroll and one for its event, however slowly this machine draws.
    await page.locator('.page-scroll').evaluate(async (node, y) => {
      node.scrollBy(0, y)
      for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame)
    }, step)
  }
}
const shown = (page: Page, selector: string) =>
  expect.poll(() => page.locator(selector).evaluate((node) => Number(getComputedStyle(node).opacity)))

test('the page runs on under the tabs to the edge of the screen, with nothing painted behind them', async ({
  page,
}) => {
  await page.goto('/#/explore')
  const edge = await page.locator('.page-scroll').boundingBox()
  expect((edge?.y ?? 0) + (edge?.height ?? 0)).toBe(844)
  // Beside the glass a finger reaches the dish, not a bar.
  const beside = () =>
    page.evaluate(() => {
      const tabs = document.querySelector('.tabs')?.getBoundingClientRect()
      return !!tabs && !!document.elementFromPoint(tabs.left - 8, tabs.top + 20)?.closest('.page-scroll')
    })
  await expect.poll(beside).toBe(true)
  const behind = await page.locator('.dock').evaluate((node) =>
    ['', '::before', '::after'].map((part) => {
      const { backgroundColor, backdropFilter, content } = getComputedStyle(node, part || null)
      return part && content === 'none' ? 'nothing' : `${backgroundColor} ${backdropFilter}`
    }),
  )
  expect(behind).toEqual(['rgba(0, 0, 0, 0) none', 'nothing', 'nothing'])
  // The last thing on the page still clears the tabs.
  await page.locator('.page-scroll').evaluate((node) => node.scrollTo(0, node.scrollHeight))
  const last = await page.getByRole('button', { name: 'Show all dishes' }).boundingBox()
  const tabs = await page.locator('.seat').boundingBox()
  expect((last?.y ?? 0) + (last?.height ?? 0)).toBeLessThanOrEqual(tabs?.y ?? 0)
})
test('scrolling down folds the tabs into the open one, and scrolling up or a tap opens them', async ({
  page,
}) => {
  await page.goto('/#/explore')
  await shown(page, '.tabs').toBe(1)
  await drag(page, 400)
  await shown(page, '.tabs').toBe(0)
  await shown(page, '.fold').toBe(1)
  await drag(page, -60)
  await shown(page, '.tabs').toBe(1)
  await drag(page, 200)
  await shown(page, '.fold').toBe(1)
  const box = await page.locator('.fold').boundingBox()
  expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(44)
  await page.mouse.click((box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2)
  await shown(page, '.tabs').toBe(1)
  expect(page.url()).toContain('#/explore')
})
test('folded tabs are still there for a screen reader, and open for a keyboard', async ({ page }) => {
  await page.goto('/#/explore')
  await drag(page, 400)
  await shown(page, '.tabs').toBe(0)
  const links = page.getByRole('navigation', { name: 'Main' }).getByRole('link')
  await expect(links).toHaveCount(5)
  await links.first().focus()
  await shown(page, '.tabs').toBe(1)
})
test('the page’s name moves into the head once the large one has left, and back', async ({ page }) => {
  await page.goto('/#/chefs')
  await expect(page.getByRole('heading', { name: 'Chefs', level: 1 })).toBeVisible()
  await shown(page, '.top-name').toBe(0)
  await drag(page, 300)
  await shown(page, '.top-name').toBe(1)
  // The filter keeps its place in the corner.
  await expect(page.getByRole('button', { name: 'Filters' })).toBeInViewport()
  await drag(page, -300)
  await shown(page, '.top-name').toBe(0)
})
test('right to left, no page can slide sideways', async ({ page }) => {
  for (const hash of ['#/', '#/explore', '#/chefs', '#/plan']) {
    await page.goto(`/${hash}`)
    await page.evaluate(() => {
      document.documentElement.dir = 'rtl'
    })
    await expect(page.locator('.tabs')).toBeVisible()
    await page.waitForLoadState('networkidle')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  }
})
