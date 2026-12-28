import { expect, type Page, test } from '@playwright/test'

// What the 3D view may cost a phone, counted and not timed.

type Drawn = { draws: number; made: string[] }
declare global {
  interface Window {
    drawn: Drawn
  }
}
/** Counts what is drawn on the dish, and which shaders are made. `slowed` clocks let software drawing pass for quick. */
async function count(page: Page, slowed = 1) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript((slower) => {
    if (slower > 1) {
      const now = performance.now.bind(performance)
      performance.now = () => now() / slower
    }
    localStorage.setItem('kucino-ui-steam', 'off')
    window.drawn = { draws: 0, made: [] }
    const { prototype } = WebGL2RenderingContext
    const { drawElements, shaderSource } = prototype
    prototype.drawElements = function (...given) {
      window.drawn.draws++
      drawElements.apply(this, given)
    }
    prototype.shaderSource = function (shader, source) {
      const name = /#define SHADER_NAME (.+)/.exec(source)?.[1]
      // Only the food itself. Each of its shaders is a hundred kilobytes.
      if (name && source.includes('uPores')) window.drawn.made.push(name)
      shaderSource.call(this, shader, source)
    }
  }, slowed)
}
const drawn = (page: Page) => page.evaluate(() => window.drawn)
const finished = (page: Page) =>
  expect(page.locator('.viewer')).toHaveAttribute('data-still', 'true', { timeout: 60_000 })

test('one set of shaders draws a dish that turns, rests and is refined', async ({ page }) => {
  test.setTimeout(90_000)
  await count(page)
  await page.goto('/?quality=lite#/recipe/adobo')
  await finished(page)
  await page.locator('canvas.turntable').press('ArrowRight')
  await expect(page.locator('.viewer')).toHaveAttribute('data-yaw', '18')
  await finished(page)
  const { made } = await drawn(page)
  expect(made.length).toBeGreaterThan(0)
  expect(made).toEqual([...new Set(made)])
})
test('a finished picture is not drawn again after a sheet, or when the page comes back to it', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await count(page)
  await page.goto('/?quality=lite#/recipe/adobo')
  await finished(page)
  const { draws } = await drawn(page)
  await page.getByRole('button', { name: 'Start cooking' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.waitForTimeout(1200)
  await expect(page.locator('.viewer')).toHaveAttribute('data-still', 'true')
  expect((await drawn(page)).draws).toBe(draws)
})
test('refining the picture waits while a finger is on the page', async ({ page }) => {
  test.setTimeout(90_000)
  await count(page, 40)
  await page.goto('/?quality=lite#/recipe/adobo')
  const viewer = page.locator('.viewer')
  await expect(viewer).toHaveAttribute('data-state', 'ASSEMBLED', { timeout: 60_000 })
  // Well into the many frames it takes.
  const start = (await drawn(page)).draws
  await expect.poll(async () => (await drawn(page)).draws, { timeout: 30_000 }).toBeGreaterThan(start + 90)
  await expect(viewer).toHaveAttribute('data-still', 'false')
  await page.locator('.scroll').dispatchEvent('pointerdown')
  // The frame that was being drawn may still end.
  await page.waitForTimeout(400)
  const { draws } = await drawn(page)
  await page.waitForTimeout(1500)
  expect((await drawn(page)).draws).toBe(draws)
  await expect(viewer).toHaveAttribute('data-still', 'false')
})
test('a phone that falls behind the finger draws the moving dish with fewer dots, and the resting one with all', async ({
  browser,
}) => {
  test.setTimeout(150_000)
  // As many dots as a large phone has. Drawn by software each picture then takes so long that no
  // two come close together, which is the case that was once never noticed.
  const context = await browser.newContext({
    viewport: { width: 440, height: 956 },
    deviceScaleFactor: 3,
    storageState: test.info().project.use.storageState,
  })
  const page = await context.newPage()
  await page.goto('/?quality=full&probe=1#/recipe/adobo')
  const viewer = page.locator('.viewer')
  await expect(viewer).toHaveAttribute('data-still', 'true', { timeout: 90_000 })
  const dots = () =>
    viewer.evaluate((host) => {
      const told: unknown = JSON.parse(host.dataset.probe ?? '{}')
      return told && typeof told === 'object' && 'dpr' in told ? Number(told.dpr) : 0
    })
  const resting = await dots()
  const box = await page.locator('canvas.turntable').boundingBox()
  if (!box) throw new Error('The dish has no place')
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + 60, y)
  await page.mouse.down()
  for (let step = 1; step <= 14; step++) await page.mouse.move(box.x + 60 + step * 12, y)
  await expect.poll(dots, { timeout: 30_000 }).toBeLessThan(resting * 0.85)
  await page.mouse.up()
  await expect.poll(dots, { timeout: 30_000 }).toBe(resting)
  await context.close()
})
