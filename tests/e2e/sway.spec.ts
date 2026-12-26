import { expect, type Page, test } from '@playwright/test'

type Probe = { drops: number; swaying: boolean }
async function probe(page: Page): Promise<Probe> {
  const text = await page.locator('.viewer').getAttribute('data-probe')
  const { drops, swaying }: Partial<Record<keyof Probe, unknown>> = JSON.parse(text ?? '{}')
  return { drops: Number(drops), swaying: swaying === true }
}
/** Opens a soup and keeps the most drops seen, since they dry within two seconds. */
async function resting(page: Page) {
  await page.addInitScript(() => {
    new MutationObserver(() => {
      const viewer = document.querySelector('.viewer')
      const drops = Number(/"drops":(\d+)/.exec(viewer?.getAttribute('data-probe') ?? '')?.[1] ?? 0)
      const most = Number(document.documentElement.dataset.drops ?? 0)
      document.documentElement.dataset.drops = String(Math.max(most, drops))
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-probe'] })
  })
  await page.goto('/?probe=1&quality=lite#/recipe/tinola')
  await expect(page.locator('.viewer')).toHaveAttribute('data-still', 'true', { timeout: 40_000 })
  const bounds = await page.locator('canvas.turntable').boundingBox()
  if (!bounds) throw new Error('No canvas')
  return { x: bounds.width * 0.2, y: bounds.height * 0.5, width: bounds.width }
}

test('a dish pulled past a swipe spills, then settles exactly as it was', async ({ page }) => {
  test.setTimeout(120_000)
  const { x, y, width } = await resting(page)
  // Nobody has touched it yet, so opening must not have spilled any.
  await expect(page.locator('html')).toHaveAttribute('data-drops', '0')
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + width * 0.78, y, { steps: 12 })
  await expect.poll(async () => (await probe(page)).drops, { timeout: 20_000 }).toBeGreaterThan(0)
  // Bringing it back before letting go keeps the dish.
  await page.mouse.move(x + 8, y, { steps: 10 })
  await page.mouse.up()
  await expect(page.locator('.viewer')).toHaveAttribute('data-still', 'true', { timeout: 60_000 })
  await expect.poll(() => probe(page)).toEqual({ drops: 0, swaying: false })
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Tinola/)
})

test('with reduced motion the food stays still while the dish turns', async ({ page }) => {
  test.setTimeout(90_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const { x, y, width } = await resting(page)
  await page.keyboard.down('Shift')
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + width * 0.6, y, { steps: 6 })
  await expect(page.locator('.viewer')).not.toHaveAttribute('data-yaw', '0')
  expect(await probe(page)).toEqual({ drops: 0, swaying: false })
  await page.mouse.up()
  await page.keyboard.up('Shift')
})
