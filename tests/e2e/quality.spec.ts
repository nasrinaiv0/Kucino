import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { frame, settled } from './projection.ts'

async function ready(page: Page, name = 'adobo', reduced = true) {
  await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
  await page.goto(`/?probe=1&quality=lite#/recipe/${name}`)
  const root = page.locator('.viewer')
  await expect(root).toHaveAttribute('data-state', 'ASSEMBLED', { timeout: 25_000 })
  await page.evaluate(() => document.fonts.ready)
  await expect(root).toHaveAttribute('data-probe', /"frames":/)
  return root
}

test('responsive layouts keep settled objects, labels, controls and the article separate', async ({
  page,
}) => {
  test.setTimeout(140_000)
  const root = await ready(page, 'sinigang')
  await root.locator('.explode').click()
  await settled(page)
  for (const [width, height, scale] of [
    [320, 568, 1],
    [390, 844, 1],
    [430, 932, 1],
    [834, 1194, 1],
    [844, 390, 1],
    [1440, 900, 1],
    [390, 844, 1.4],
    [320, 568, 2],
  ] as const) {
    const old = (await frame(page)).frames
    await page.setViewportSize({ width, height })
    await page.evaluate(
      ([size, rtl]) => {
        document.documentElement.style.fontSize = `${size}%`
        document.documentElement.dir = rtl ? 'rtl' : 'ltr'
        document.documentElement.style.setProperty('--top', '12px')
        document.documentElement.style.setProperty('--bottom', '8px')
      },
      [scale * 100, scale > 1] as const,
    )
    // A phone on its side has the dish beside its recipe, as tall as the screen. An upright tablet
    // gives it two fifths. How it shares its side with a row of pictures is in wide.spec.ts.
    const beside = width >= 840 && height > 500
    const share = beside || (height <= 500 && width >= 560) ? 1 : width >= 600 ? 0.4 : 0.3
    await expect
      // The top inset pads the app; the floating dock absorbs the bottom one.
      .poll(async () => {
        const dish = (await root.boundingBox())?.height ?? 0
        // With two panes the row of pictures stands under the dish and has the rest of its side.
        const row = beside ? ((await page.locator('.photos').boundingBox())?.height ?? 0) : 0
        return dish + row - share * (height - 12)
      })
      .toBeCloseTo(0, 0)
    await expect.poll(async () => (await frame(page)).frames).toBeGreaterThan(old)
    const state = await settled(page)
    if (!state.f.moveText) expect(state.labels.length).toBeGreaterThan(0)
    else await expect(page.locator('[data-line] .select[aria-pressed=true]')).toBeInViewport()
    await root.locator('canvas.turntable').press('ArrowRight')
    await expect.poll(async () => (await frame(page)).frames).toBeGreaterThan(state.f.frames)
    const next = await settled(page)
    expect(next.labels).toEqual(state.labels)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const spill = await page.locator('.scroll').evaluate((el) => el.scrollWidth - el.clientWidth)
    expect(spill, `sideways scroll at ${width}px`).toBeLessThanOrEqual(0)
    const dock = await page.locator('.dock .primary').boundingBox()
    expect(height - ((dock?.y ?? height) + (dock?.height ?? 0))).toBeGreaterThanOrEqual(8)
  }
})

test('light and dark recipe, exploded view and guide have no automated WCAG A or AA findings', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const root = await ready(page)
  async function check(scope: string) {
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect
      .soft(
        result.violations.map((v) => ({
          id: v.id,
          nodes: v.nodes.slice(0, 4).map((n) => [n.target, n.failureSummary]),
        })),
        scope,
      )
      .toEqual([])
  }
  await check('light')
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await expect(page.locator('html')).toHaveAttribute('data-appearance', 'dark')
  await root.locator('canvas.turntable').press('Enter')
  await settled(page)
  await check('dark expanded')
  await page.getByRole('button', { name: 'Start cooking' }).click()
  await check('guide')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Start cooking' })).toBeFocused()
})

test('camera uses the whole zoom range and preserves stable label positions through a complete turn', async ({
  page,
}) => {
  test.setTimeout(130_000)
  const root = await ready(page)
  const canvas = root.locator('canvas.turntable')
  let width = (await frame(page)).projected[0]?.w ?? 0
  for (let i = 0; i < 4; i++) {
    const previous = (await frame(page)).frames
    await canvas.press('=')
    await expect.poll(async () => (await frame(page)).frames).toBeGreaterThan(previous)
    const next = (await frame(page)).projected[0]?.w ?? 0
    expect(next).toBeGreaterThan(width)
    width = next
  }
  await canvas.press('0')
  await expect(root).toHaveAttribute('data-zoom', '1')
  await canvas.press('Enter')
  const first = await settled(page)
  for (let i = 1; i <= 20; i++) {
    await canvas.press('ArrowRight')
    await expect(root).toHaveAttribute('data-yaw', String((18 * i) % 360))
    expect((await settled(page)).labels).toEqual(first.labels)
  }
  await canvas.press('Enter')
  await expect(root).toHaveAttribute('data-state', 'ASSEMBLED')
  // The still picture is refined over a short run of frames. Then drawing must stop.
  await expect(root).toHaveAttribute('data-still', 'true', { timeout: 20_000 })
  const idle = await frame(page)
  await page.waitForTimeout(500)
  expect((await frame(page)).frames).toEqual(idle.frames)
})

test('zoom input, double tap, interruption, pause and loss of graphics context', async ({
  page,
  browserName,
}) => {
  test.setTimeout(120_000)
  const root = await ready(page, 'adobo', false)
  const canvas = root.locator('canvas.turntable')
  if (browserName === 'chromium') {
    const client = await page.context().newCDPSession(page)
    const touch = async (type: 'touchStart' | 'touchMove' | 'touchEnd', radius = 0) => {
      await client.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: radius
          ? [
              { id: 1, x: 195 - radius, y: 115 },
              { id: 2, x: 195 + radius, y: 115 },
            ]
          : [],
      })
    }
    await touch('touchStart', 60)
    await touch('touchMove', 74)
    await touch('touchMove', 104)
    await touch('touchEnd')
    await expect(root).toHaveAttribute('data-zoom', '1.55')
  } else {
    // Playwright WebKit has no trusted multi-touch injection. Verify the
    // keyboard zoom path and exercise the same genuine double tap below.
    await canvas.press('=')
    await expect(root).toHaveAttribute('data-zoom', '1.12')
  }
  await expect(root).toHaveAttribute('data-state', 'ASSEMBLED')
  // Sent in one go: a slow computer would leave more time between them than a finger does.
  await Promise.all([page.touchscreen.tap(195, 115), page.touchscreen.tap(195, 115)])
  await expect(root).toHaveAttribute('data-zoom', '1')
  await expect(root).toHaveAttribute('data-state', 'ASSEMBLED')
  // Capture a real intermediate frame and reverse before it can settle.
  await root.locator('.explode').click()
  await page.waitForFunction(
    () => {
      const node = document.querySelector<HTMLElement>('.viewer')
      if (!node) return false
      const progress = JSON.parse(node.dataset.probe ?? '{}').progress
      if (progress > 0.12 && progress < 1) {
        node.querySelector<HTMLButtonElement>('.explode')?.click()
        return true
      }
      return false
    },
    undefined,
    { timeout: 12000 },
  )
  await expect(root).toHaveAttribute('data-state', 'ASSEMBLED')
  await root.locator('.explode').click()
  await settled(page)
  await root.locator('.explode').click()
  await expect(root).toHaveAttribute('data-state', 'ASSEMBLED')
  await expect.poll(async () => (await frame(page)).visible).toEqual([])
  // A sheet over the recipe stops the drawing under it.
  await page.getByRole('button', { name: 'Start cooking' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  const before = (await frame(page)).frames
  await canvas.evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })))
  await page.waitForTimeout(300)
  expect((await frame(page)).frames).toEqual(before)
  await page.getByRole('button', { name: 'Close' }).click()
  await expect.poll(async () => (await frame(page)).frames).toBeGreaterThan(before)
  await canvas.evaluate((el) => {
    const context = (el as HTMLCanvasElement).getContext('webgl2')
    const extension = context?.getExtension('WEBGL_lose_context')
    if (!extension) throw Error('Missing WebGL context loss extension')
    extension.loseContext()
  })
  await expect(root).toHaveAttribute('data-state', 'UNAVAILABLE')
  await expect(root.locator('.preview img')).toBeVisible()
  await expect(page.locator('[data-line]')).toHaveCount(8)
  await expect(page.getByRole('button', { name: 'Start cooking' })).toBeEnabled()
})
