import { chromium, expect, type Page, test } from '@playwright/test'
import sharp from 'sharp'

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
const hex = (color: string) => [1, 3, 5].map((at) => Number.parseInt(color.trim().slice(at, at + 2), 16))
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
test('a browser gets the glass kit, inside the security policy', async ({ page }) => {
  const refused: string[] = []
  page.on('console', (line) => {
    if (line.text().includes('Content Security Policy')) refused.push(line.text())
  })
  await page.goto('/#/plan')
  const field = page.locator('.ask')
  await expect(field).toBeVisible()
  await expect(page.locator('.pane')).toHaveCount(0)
  // Until the kit has drawn, the page's own glass is there. After, it steps aside.
  await expect(field).toHaveAttribute('data-lg-entered', '', { timeout: 20_000 })
  expect(await frost(page, '.ask')).toBe('none')
  await expect(field.locator('canvas[data-lg-canvas]')).toHaveCount(1)
  // A sheet is glass too, and letting go of it leaves nothing behind.
  await page.goto('/#/explore')
  await page.getByRole('button', { name: 'Filters' }).click()
  await expect(page.locator('.sheet-panel')).toHaveAttribute('data-lg-entered', '', { timeout: 20_000 })
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveCount(0)
  expect(refused).toEqual([])
})
test('a surface keeps its own colour under the kit’s glass, in case the graphics are taken away', async ({
  page,
}) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    await page.goto('/#/explore')
    await page.getByRole('button', { name: 'Filters' }).click()
    const panel = page.locator('.sheet-panel')
    await expect(panel).toHaveAttribute('data-lg-entered', '', { timeout: 20_000 })
    // Words on this much of the page's own colour stay readable with any photo behind them.
    const cover = await panel.evaluate((node) =>
      Number(/\/ ([\d.]+)\)$/.exec(getComputedStyle(node).backgroundColor)?.[1] ?? 1),
    )
    expect(cover).toBeGreaterThan(0.7)
    await page.keyboard.press('Escape')
    await expect(page.locator('dialog')).toHaveCount(0)
  }
})
test('the page keeps its own glass until the kit’s picture is on the screen', async ({ page }) => {
  await page.goto('/')
  // Looks at the middle of the bar in the very moment the page lets go of its own glass.
  const solid = await page.locator('.tabs').evaluate(
    (bar) =>
      new Promise<number>((done) => {
        const look = () => {
          if (!bar.hasAttribute('data-glass-shown')) return
          watch.disconnect()
          const canvas = bar.querySelector<HTMLCanvasElement>(':scope > canvas')
          const pen = new OffscreenCanvas(1, 1).getContext('2d')
          if (!canvas || !pen) return done(-1)
          pen.drawImage(canvas, canvas.width / 2, canvas.height / 2, 1, 1, 0, 0, 1, 1)
          done(pen.getImageData(0, 0, 1, 1).data[3] ?? -1)
        }
        const watch = new MutationObserver(look)
        watch.observe(bar, { attributeFilter: ['data-glass-shown'] })
        look()
      }),
  )
  expect(solid).toBe(255)
})
test('glass never sits at an old size while a sheet grows', async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1112 })
  await page.goto('/#/explore')
  await page.getByRole('button', { name: 'Filters' }).click()
  const panel = page.locator('.sheet-panel')
  await expect(panel).toHaveAttribute('data-lg-entered', '', { timeout: 20_000 })
  await expect(panel).not.toHaveAttribute('data-glass-resizing')
  const before = (await panel.boundingBox())?.height ?? 0
  // Opening a group makes the sheet taller at once. The kit's glass follows some frames
  // later; in every frame between, the page's own glass has to be the one that shows.
  const wrong = await page.evaluate(
    () =>
      new Promise<string[]>((done) => {
        const sheet = document.querySelector<HTMLElement>('.sheet-panel')
        const glass = sheet?.querySelector<HTMLElement>(':scope > [data-lg-canvas]')
        const seen: string[] = []
        let frames = 0
        // A frame is looked at after it is laid out and painted, not before: the page marks
        // the sheet during layout, which comes after a frame's own callbacks.
        const painted = new MessageChannel()
        const next = () => requestAnimationFrame(() => painted.port2.postMessage(0))
        painted.port1.onmessage = () => {
          if (!sheet || !glass) return done(['no glass'])
          const own = 'glassResizing' in sheet.dataset
          const a = sheet.getBoundingClientRect()
          const b = glass.getBoundingClientRect()
          const covers = b.top <= a.top + 1 && b.bottom >= a.bottom - 1 && b.height <= a.height + 200
          if (!own && !covers) seen.push(`frame ${frames}: sheet ${a.height}, glass ${b.height}`)
          if (own && getComputedStyle(sheet).backgroundColor === 'rgba(0, 0, 0, 0)') seen.push('no stand-in')
          if (++frames < 45) next()
          else done(seen)
        }
        document.querySelector<HTMLElement>('details.filter-row summary')?.click()
        next()
      }),
  )
  expect(wrong).toEqual([])
  expect((await panel.boundingBox())?.height ?? 0).toBeGreaterThan(before + 100)
  // And the kit's glass comes back once it has caught up.
  await expect(panel).not.toHaveAttribute('data-glass-resizing', '', { timeout: 20_000 })
  expect(await frost(page, '.sheet-panel')).toBe('none')
})
const light = (c: number) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4)
const weight = ([r = 0, g = 0, b = 0]: number[]) => 0.2126 * light(r) + 0.7152 * light(g) + 0.0722 * light(b)
const rgb = (color: string) => (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number)
for (const [scheme, behind] of [
  ['light', '#000'],
  ['dark', '#fff'],
] as const) {
  test(`text on the kit's glass stays readable in the ${scheme} theme with ${behind} behind it`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await page.goto('/#/explore')
    await page.getByRole('button', { name: 'Filters' }).click()
    const panel = page.locator('.sheet-panel')
    await expect(panel).toHaveAttribute('data-lg-entered', '', { timeout: 20_000 })
    // The worst thing that can lie behind a sheet is one flat colour.
    await page.evaluate((color) => {
      const wall = document.createElement('div')
      wall.style.cssText = `position:fixed;inset:0;z-index:5;background:${color}`
      document.querySelector('.page')?.append(wall)
    }, behind)
    const ink = await panel.locator('h2').evaluate((node) => getComputedStyle(node).color)
    const quiet = await panel.evaluate((node) => getComputedStyle(node).getPropertyValue('--muted'))
    const box = await panel.boundingBox()
    if (!box) throw new Error('no sheet')
    // The strip between the handle and the title holds glass and nothing else.
    const clip = {
      x: Math.round(box.x + box.width / 2 - 60),
      y: Math.round(box.y + 22),
      width: 40,
      height: 6,
    }
    await expect
      .poll(
        async () => {
          const { data } = await sharp(await page.screenshot({ clip }))
            .raw()
            .toBuffer({ resolveWithObject: true })
          const glass = weight([...data.subarray(0, 3)])
          const against = (text: number[]) => {
            const [more = 0, less = 0] = [glass, weight(text)].sort((a, b) => b - a)
            return (more + 0.05) / (less + 0.05)
          }
          return Math.min(against(rgb(ink)), against(hex(quiet)))
        },
        { timeout: 20_000 },
      )
      .toBeGreaterThanOrEqual(4.5)
  })
}
test('where the kit cannot draw, the page keeps its own glass', async ({ baseURL }, info) => {
  // A browser with no 3D drawing at all, which is how an old Android web view fails.
  const browser = await chromium.launch({
    executablePath: info.project.use.launchOptions?.executablePath,
    args: ['--disable-gpu', '--disable-software-rasterizer', '--disable-webgl', '--disable-webgl2'],
  })
  try {
    const page = await browser.newPage({ baseURL })
    await page.goto('/#/explore')
    const field = page.locator('.search label.material')
    await expect(field).toHaveAttribute('data-lg-fallback', '', { timeout: 20_000 })
    await expect(field).not.toHaveAttribute('data-lg-entered')
    expect(await frost(page, '.search label.material')).toContain('blur')
    await page.getByRole('button', { name: 'Filters' }).click()
    await expect(page.locator('.sheet-panel')).toBeVisible()
    expect(await frost(page, '.sheet-panel')).toContain('blur')
  } finally {
    await browser.close()
  }
})
test('the page keeps its own glass where the kit is turned off', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kucino-ui-glass', 'drawn'))
  await page.goto('/#/plan')
  await expect(page.locator('.ask')).toBeVisible()
  await expect(page.locator('[data-lg-canvas]')).toHaveCount(0)
  expect(await frost(page, '.ask')).toContain('blur')
})
