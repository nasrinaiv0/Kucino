import { expect, type Page, test } from '@playwright/test'

/** A phone screen has three dots to a pixel. A picture with far more than that only costs time. */
const DOTS = 3
const ROOM = 1.6
const SMALL = 110
/** The long side of the smallest copy that is made. No place can ask for less. */
const LEAST = 360

/** Pictures in small places that are far larger than any phone can show there. */
const wasteful = (page: Page) =>
  page.evaluate(
    ({ small, most, least }) =>
      [...document.images].flatMap((image) => {
        const { width, height } = image.getBoundingClientRect()
        const box = Math.max(width, height)
        if (!image.complete || !image.naturalWidth || !box || box > small) return []
        const large = Math.max(image.naturalWidth, image.naturalHeight)
        return large > Math.max(least, box * most)
          ? [`${new URL(image.src).pathname} ${large} in ${Math.round(box)}`]
          : []
      }),
    { small: SMALL, most: DOTS * ROOM, least: LEAST },
  )
for (const path of ['/#/', '/#/explore', '/#/menu/europe/italy'])
  test(`small places on ${path} load small pictures`, async ({ page }) => {
    await page.goto(path)
    // The first picture can sit behind the 3D dish and never be asked for, so any few will do.
    await expect
      .poll(() => page.evaluate(() => [...document.images].filter((image) => image.naturalWidth).length))
      .toBeGreaterThan(3)
    await page.waitForLoadState('networkidle')
    expect(await wasteful(page)).toEqual([])
  })
test('nothing on Home jumps when the rest of it arrives', async ({ page }) => {
  await page.addInitScript(() => {
    let moved = 0
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        if ('value' in entry && typeof entry.value === 'number') moved += entry.value
      document.documentElement.dataset.moved = String(moved)
    }).observe({ type: 'layout-shift', buffered: true })
  })
  await page.goto('/')
  await expect(page.locator('.table-card:not(.ghost)').first()).toBeAttached()
  await page.waitForLoadState('networkidle')
  // Good is under 0.1 (CLAUDE.md, targets for the web).
  expect(Number((await page.locator('html').getAttribute('data-moved')) ?? 0)).toBeLessThan(0.1)
})
test('the glass is the page’s own: no picture is copied and no kit is fetched', async ({ page }) => {
  const kit: string[] = []
  page.on('request', (request) => {
    if (/liquid|glass/i.test(request.url())) kit.push(request.url())
  })
  await page.goto('/')
  await expect(page.getByRole('navigation').getByRole('link').first()).toBeVisible()
  await page.waitForLoadState('networkidle')
  await expect(page.locator('[data-glass-shown]')).toHaveCount(0)
  await expect(page.locator('.material canvas')).toHaveCount(0)
  expect(kit).toEqual([])
})
test('the letters and the parts the app opens with are asked for with the page, each once', async ({
  page,
  request,
}) => {
  const html = await (await request.get('/')).text()
  const early = (rel: string) =>
    [...html.matchAll(new RegExp(`<link rel="${rel}"[^>]* href="([^"]+)"`, 'g'))].map(([, href]) => href)
  const [entry] = /src="(\/main-[^"]+)"/.exec(html)?.slice(1) ?? []
  if (!entry) throw new Error('No entry in the page')
  // What the first file cannot start without. `import(` with a bracket is fetched later, on use.
  const code = await (await request.get(entry)).text()
  const needed = [...code.matchAll(/(?:from|import)\s*"\.(\/part-[A-Z0-9]+\.js)"/g)].map(([, part]) => part)
  expect(needed.length).toBeGreaterThan(0)
  expect(early('modulepreload')).toEqual(expect.arrayContaining([...new Set(needed)]))
  expect(early('preload')).toHaveLength(1)
  await page.goto('/')
  await expect(page.getByRole('navigation').getByRole('link').first()).toBeVisible()
  await page.waitForLoadState('networkidle')
  // Fetched twice would mean the page asked in one way and used it in another.
  const fetched = await page.evaluate(() =>
    performance.getEntriesByType('resource').map(({ name }) => new URL(name).pathname),
  )
  for (const href of [...early('preload'), ...early('modulepreload')])
    expect(fetched.filter((path) => path === href)).toHaveLength(1)
})
test('a page is not made again when the server says what is known already', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.table-card:not(.ghost)').first()).toBeAttached()
  await page.waitForLoadState('networkidle')
  const asked: string[] = []
  page.on('requestfinished', (request) => {
    if (request.url().includes('/v1/me/')) asked.push(request.url())
  })
  await page.getByRole('navigation').getByRole('link', { name: 'Explore' }).click()
  const first = page.locator('.explore .collection > *').first()
  await expect(first).toBeVisible()
  await first.evaluate((node) => node.setAttribute('data-first', ''))
  // Explore asks the server again when it opens. The answer is the same as a moment ago.
  await expect.poll(() => asked.length).toBeGreaterThan(1)
  await page.waitForLoadState('networkidle')
  await expect(page.locator('.explore .collection > [data-first]')).toHaveCount(1)
})
test('scrolling a page does not look up what is under the eye in every frame', async ({ page }) => {
  await page.addInitScript(() => {
    const looked = document.elementFromPoint.bind(document)
    document.elementFromPoint = (x, y) => {
      document.documentElement.dataset.looked = String(
        Number(document.documentElement.dataset.looked ?? 0) + 1,
      )
      return looked(x, y)
    }
    // A slow computer pauses in the middle of a swipe. The page then rests, and may look.
    let last = Number.NaN
    let rests = 1
    document.addEventListener(
      'scroll',
      () => {
        const now = performance.now()
        if (now - last > 100) rests++
        last = now
        document.documentElement.dataset.rests = String(rests)
      },
      { capture: true, passive: true },
    )
  })
  await page.goto('/#/explore')
  const scroll = page.locator('.explore .page-scroll')
  await expect(scroll.locator('.collection > *').first()).toBeVisible()
  const client = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: 195, y }] })
  const STEPS = 20
  for (let swipe = 0; swipe < 2; swipe++) {
    await touch('touchStart', 700)
    for (let step = 1; step <= STEPS; step++) await touch('touchMove', 700 - step * 25)
    await touch('touchEnd')
  }
  await expect.poll(() => scroll.evaluate((node) => node.scrollTop)).toBeGreaterThan(300)
  // Once the page rests it does look, so that a turned phone still shows the same part.
  await expect.poll(() => page.locator('html').getAttribute('data-looked')).not.toBeNull()
  const { looked, rests } = await page
    .locator('html')
    .evaluate(({ dataset }) => ({ looked: Number(dataset.looked), rests: Number(dataset.rests) }))
  expect(looked).toBeLessThanOrEqual(rests)
  const before = await scroll.evaluate((node) => node.scrollTop)
  await page.setViewportSize({ width: 600, height: 844 })
  await expect.poll(() => scroll.evaluate((node) => node.scrollTop)).not.toBe(before)
})
test('a page opened by its address asks the server once', async ({ page }) => {
  const asked: string[] = []
  page.on('request', (request) => {
    if (request.url().endsWith('/v1/me/bookmarks')) asked.push(request.url())
  })
  await page.goto('/#/plan')
  await expect(page.getByRole('navigation').getByRole('link').first()).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(asked).toHaveLength(1)
  // Coming to it later does ask: something may have changed meanwhile.
  await page.getByRole('navigation').getByRole('link', { name: 'Explore' }).click()
  await expect.poll(() => asked.length).toBe(2)
})
