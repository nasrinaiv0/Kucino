import { expect, type Page, test } from '@playwright/test'

/** A phone screen has three dots to a pixel. A picture with far more than that only costs time. */
const DOTS = 3
const ROOM = 1.6
const SMALL = 110

/** Pictures in small places that are far larger than any phone can show there. */
const wasteful = (page: Page) =>
  page.evaluate(
    ({ small, most }) =>
      [...document.images].flatMap((image) => {
        const { width, height } = image.getBoundingClientRect()
        const box = Math.max(width, height)
        if (!image.complete || !image.naturalWidth || !box || box > small) return []
        const large = Math.max(image.naturalWidth, image.naturalHeight)
        return large > box * most ? [`${new URL(image.src).pathname} ${large} in ${Math.round(box)}`] : []
      }),
    { small: SMALL, most: DOTS * ROOM },
  )
for (const path of ['/#/', '/#/explore', '/#/menu/europe/italy'])
  test(`small places on ${path} load small pictures`, async ({ page }) => {
    await page.goto(path)
    await expect(page.locator('.page-scroll img').first()).toHaveJSProperty('complete', true)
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
test('a phone that cannot keep up gets the page’s own glass, and nothing else changes', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.removeItem('kucino-ui-glass')
    localStorage.setItem('kucino-ui-pace', String(Date.now()))
  })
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
