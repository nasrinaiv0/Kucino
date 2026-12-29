import { chromium, expect, type Locator, type Page, test } from '@playwright/test'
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
/** Turns the owner's glass kit on, which nobody has unless they ask (shell/engine.ts). */
const KIT = () => localStorage.setItem('kucino-ui-glass', 'kit')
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
  // Filters and Me flow into each other there, which only the page can draw (explore/flow.ts).
  await expect(page.locator('.drops')).toBeAttached()
  await expect(page.locator('.explore :is(.drops, .search label, .top .circle).native')).toHaveCount(0)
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
test.describe('with the kit turned on', () => {
  test.beforeEach(({ page }) => page.addInitScript(KIT))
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
    // The kit says it is there when it has asked for its picture, which a slow machine draws later.
    await expect(field).toHaveAttribute('data-lg-entered', '', { timeout: 20_000 })
    await expect.poll(() => frost(page, '.ask')).toBe('none')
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
        Number(/\/ ([\d.]+)\)$/.exec(getComputedStyle(node, '::before').backgroundColor)?.[1] ?? 1),
      )
      expect(cover).toBeGreaterThan(0.7)
      // It is not the surface's own background: the kit would frost that and turn the glass to milk.
      await expect(panel).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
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
            // The picture is larger than the bar, so that the lens has room to swell.
            const [all, own] = [canvas.getBoundingClientRect(), bar.getBoundingClientRect()]
            const x = ((own.x + own.width / 2 - all.x) * canvas.width) / all.width
            const y = ((own.y + own.height / 2 - all.y) * canvas.height) / all.height
            pen.drawImage(canvas, x, y, 1, 1, 0, 0, 1, 1)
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
            if (own && getComputedStyle(sheet).backgroundColor === 'rgba(0, 0, 0, 0)')
              seen.push('no stand-in')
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
  const weight = ([r = 0, g = 0, b = 0]: number[]) =>
    0.2126 * light(r) + 0.7152 * light(g) + 0.0722 * light(b)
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
      await expect
        .poll(
          async () => {
            // Asked for each time, because the sheet may still be on its way up.
            const box = await panel.boundingBox()
            if (!box) return 0
            // The strip between the handle and the title holds glass and nothing else.
            const clip = {
              x: Math.round(box.x + box.width / 2 - 60),
              y: Math.round(box.y + 22),
              width: 40,
              height: 6,
            }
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
  const against = (a: number[], b: number[]) => {
    const [more = 0, less = 0] = [weight(a), weight(b)].sort((x, y) => y - x)
    return (more + 0.05) / (less + 0.05)
  }
  for (const scheme of ['light', 'dark'] as const) {
    test(`marks and words on small glass stand out from food of any colour in the ${scheme} theme`, async ({
      page,
    }) => {
      test.slow()
      await page.emulateMedia({ colorScheme: scheme })
      await page.goto('/#/plan')
      await expect(page.locator('.tabs')).toHaveAttribute('data-glass-shown', '', { timeout: 20_000 })
      await expect(page.locator('.ask')).toHaveAttribute('data-glass-shown', '', { timeout: 20_000 })
      await page.evaluate(() => {
        const wall = document.createElement('div')
        wall.id = 'wall'
        wall.style.cssText = 'position:fixed;inset:0;z-index:1'
        document.querySelector('.page-scroll')?.after(wall)
      })
      const at = async (x: number, y: number) => {
        const clip = { x: Math.round(x), y: Math.round(y), width: 2, height: 2 }
        return [
          ...(
            await sharp(await page.screenshot({ clip }))
              .raw()
              .toBuffer()
          ).subarray(0, 3),
        ]
      }
      // The middle greys and browns are where the glass is about to turn from dark to light.
      for (const colour of ['#666666', '#c0392b', '#d98e32', '#4a7a2a', '#999999']) {
        await page.evaluate(
          (flat) => document.getElementById('wall')?.style.setProperty('background', flat),
          colour,
        )
        await expect
          .poll(
            async () => {
              const seen = await page.evaluate(() => {
                const pen = new OffscreenCanvas(1, 1).getContext('2d')
                const paint = (node: Element | null, part?: string) => {
                  if (!pen || !node) return []
                  pen.clearRect(0, 0, 1, 1)
                  pen.fillStyle = getComputedStyle(node, part).color
                  pen.fillRect(0, 0, 1, 1)
                  return [...pen.getImageData(0, 0, 1, 1).data]
                }
                const box = (node: Element | null) => {
                  const { x = 0, y = 0, width = 0, height = 0 } = node?.getBoundingClientRect() ?? {}
                  return { x, y, width, height }
                }
                const open = document.querySelector('.tab-link[aria-current]')
                return {
                  open: paint(open),
                  shut: paint(document.querySelector('.tab-link:not([aria-current])')),
                  words: paint(document.querySelector('.ask input'), '::placeholder'),
                  tab: box(open),
                  field: box(document.querySelector('.ask')),
                }
              })
              const { tab, field } = seen
              const pill = await at(tab.x + 10, tab.y + tab.height / 2)
              const bar = await at(tab.x + tab.width * 1.5, tab.y + 6)
              const glass = await at(field.x + field.width * 0.8, field.y + field.height / 2)
              const over = ([r = 0, g = 0, b = 0, a = 0]: number[], under: number[]) =>
                [r, g, b].map((c, i) => c * (a / 255) + (under[i] ?? 0) * (1 - a / 255))
              return (
                against(over(seen.open, pill), pill) >= 3 &&
                against(over(seen.shut, bar), bar) >= 3 &&
                against(over(seen.words, glass), glass) >= 4.5
              )
            },
            { message: colour, timeout: 20_000 },
          )
          .toBe(true)
      }
    })
  }
  const middle = async (node: Locator) => {
    const box = await node.boundingBox()
    if (!box) throw new Error('not on the page')
    return [box.x + box.width / 2, box.y + box.height / 2] as const
  }
  test('a finger lifts the lens off the open tab, slides it, and opens the tab it is let go on', async ({
    page,
  }) => {
    await page.goto('/')
    const tabs = page.locator('.tabs')
    await expect(tabs).toHaveAttribute('data-glass-shown', '', { timeout: 20_000 })
    await tabs.evaluate((bar) => {
      bar.dataset.same = ''
    })
    await page.mouse.move(...(await middle(page.locator('.tab-link').nth(0))))
    await page.mouse.down()
    await expect(tabs).toHaveClass(/lifted/)
    await page.mouse.move(...(await middle(page.locator('.tab-link').last())), { steps: 6 })
    expect(page.url()).not.toContain('chefs')
    await page.mouse.up()
    await expect(page).toHaveURL(/#\/chefs$/)
    await expect(page.locator('.tab-link[aria-current]')).toHaveAccessibleName('Chefs')
    await expect(tabs).not.toHaveClass(/lifted/)
    // It is still the same piece of glass, so it never blinks while the page under it changes.
    await expect(tabs).toHaveCount(1)
    await expect(tabs).toHaveAttribute('data-same', '')
    await expect(tabs).toHaveAttribute('data-glass-shown', '')
    // The keyboard opens a tab as it opens any link.
    await page.locator('.tab-link').nth(1).focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#\/explore$/)
  })
  test('a row of choices has the same lens, and is chosen by a slide, a tap or a key', async ({ page }) => {
    await page.goto('/#/plan')
    const row = page.locator('.segments.drawn')
    const pick = row.getByRole('button')
    const picked = row.locator('[aria-pressed=true]')
    await expect(row.locator('.lens-pane')).toHaveAttribute('data-lg-surface', '', { timeout: 20_000 })
    await row.scrollIntoViewIfNeeded()
    // While one page still melts into the next, the browser itself takes every press.
    await expect
      .poll(() =>
        pick.nth(0).evaluate((node) => {
          const { x, y, width, height } = node.getBoundingClientRect()
          return node.contains(document.elementFromPoint(x + width / 2, y + height / 2))
        }),
      )
      .toBe(true)
    await page.mouse.move(...(await middle(pick.nth(0))))
    await page.mouse.down()
    await expect(row).toHaveClass(/lifted/)
    await page.mouse.move(...(await middle(pick.nth(2))), { steps: 6 })
    await page.mouse.up()
    await expect(picked).toHaveText('Lunch')
    await expect(row).not.toHaveClass(/lifted/)
    await pick.nth(1).click()
    await expect(picked).toHaveText('Breakfast')
    await pick.nth(3).focus()
    await page.keyboard.press('Space')
    await expect(picked).toHaveText('Dinner')
    // A thumb that means to scroll the page still does.
    expect(await row.evaluate((node) => getComputedStyle(node).touchAction)).toBe('pan-y')
  })
})
test('where the kit cannot draw, the page keeps its own glass', async ({ baseURL }, info) => {
  // A browser with no 3D drawing at all, which is how an old Android web view fails.
  const browser = await chromium.launch({
    executablePath: info.project.use.launchOptions?.executablePath,
    args: ['--disable-gpu', '--disable-software-rasterizer', '--disable-webgl', '--disable-webgl2'],
  })
  try {
    const page = await browser.newPage({ baseURL })
    await page.addInitScript(KIT)
    await page.goto('/#/plan')
    const field = page.locator('.ask.material')
    await expect(field).toHaveAttribute('data-lg-fallback', '', { timeout: 20_000 })
    await expect(field).not.toHaveAttribute('data-lg-entered')
    expect(await frost(page, '.ask.material')).toContain('blur')
    await page.goto('/#/explore')
    await page.getByRole('button', { name: 'Filters' }).click()
    await expect(page.locator('.sheet-panel')).toBeVisible()
    expect(await frost(page, '.sheet-panel')).toContain('blur')
  } finally {
    await browser.close()
  }
})
test('the page has its own glass where nobody turned the kit on', async ({ page }) => {
  await page.goto('/#/plan')
  await expect(page.locator('.ask')).toBeVisible()
  await expect(page.locator('[data-lg-canvas]')).toHaveCount(0)
  // Blurred, or blurred and bent (shell/bend.ts).
  expect(await frost(page, '.ask')).toMatch(/blur|#bend-glass/)
})
