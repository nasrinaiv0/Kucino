import { expect, type Page, test } from '@playwright/test'

type Order = { height: number; radius: number; dark: boolean; tint: number[] }
type Answer = 'filled' | 'missing' | 'broken'
/** Stands in for the iPhone app, which this browser cannot run. */
async function phone(page: Page, answer: Answer) {
  const orders: Order[] = []
  await page.exposeFunction('noteOrder', (order: Order) => void orders.push(order))
  await page.addInitScript((reply) => {
    const postMessage = async (order: unknown) => {
      await Reflect.get(window, 'noteOrder')(order)
      if (reply === 'broken') throw new Error('No answer')
      return reply === 'filled'
    }
    Object.defineProperty(window, 'webkit', { value: { messageHandlers: { glass: { postMessage } } } })
  }, answer)
  return orders
}
const frost = (page: Page, selector: string) =>
  page.locator(selector).evaluate((node) => getComputedStyle(node).backdropFilter)

test('the iPhone app is offered every sheet, bar and field, and may replace each once filled', async ({
  page,
}) => {
  const orders = await phone(page, 'filled')
  await page.goto('/#/plan')
  await expect(page.locator('.ask')).toHaveClass(/native/)
  expect(await frost(page, '.ask')).toBe('none')
  await page.goto('/#/explore')
  await expect(page.locator('.search label')).toHaveClass(/native/)
  await expect(page.locator('.filter-button')).toHaveClass(/native/)
  await page.getByRole('button', { name: 'Filters' }).click()
  await expect(page.locator('.sheet-panel')).toHaveClass(/native/)
  // Each box really overflows, by its own amount, which is how the app finds it.
  const boxes = await page
    .locator('.pane')
    .evaluateAll((all) => all.map((box) => ({ inner: box.scrollHeight, outer: box.clientHeight })))
  expect(new Set(boxes.map(({ inner }) => inner)).size).toBe(boxes.length)
  for (const { inner, outer } of boxes) {
    expect(inner).toBeGreaterThan(outer)
    expect(orders.some(({ height }) => height === inner)).toBe(true)
  }
  for (const { height, radius, dark, tint } of orders) {
    expect(height).toBeGreaterThanOrEqual(4000)
    expect(height).toBeLessThanOrEqual(7992)
    expect(radius).toBeGreaterThan(20)
    expect(dark).toBe(false)
    expect(tint).toHaveLength(4)
    for (const share of tint) expect(share >= 0 && share <= 1).toBe(true)
  }
  const before = orders.length
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(() => orders.slice(before).some(({ dark }) => dark)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveCount(0)
})
for (const answer of ['missing', 'broken'] as const) {
  test(`the page keeps its own glass when the app's is ${answer}`, async ({ page }) => {
    const orders = await phone(page, answer)
    await page.goto('/#/plan')
    await expect.poll(() => orders.length).toBeGreaterThan(0)
    await page.evaluate(() => {
      for (let i = 0; i < 9; i++) document.dispatchEvent(new Event('glass-lost'))
    })
    await expect(page.locator('.ask')).not.toHaveClass(/native/)
    expect(await frost(page, '.ask')).toContain('blur')
    // It stops asking instead of trying for ever.
    expect(orders.length).toBeLessThanOrEqual(4 * (await page.locator('.pane').count()))
  })
}
test('a browser gets glass without any extra parts', async ({ page }) => {
  await page.goto('/#/plan')
  await expect(page.locator('.ask')).toBeVisible()
  await expect(page.locator('.pane')).toHaveCount(0)
  expect(await frost(page, '.ask')).toContain('blur')
})
