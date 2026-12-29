/** Tablets, open foldables and an iPhone Duo: the food has a side of its own, and nothing is on the bend. */
import { expect, type Locator, type Page, test } from '@playwright/test'

type Box = { x: number; y: number; width: number; height: number }
async function box(at: Locator): Promise<Box> {
  const found = await at.boundingBox()
  if (!found) throw new Error('not on the page')
  return found
}
const meet = (a: Box, b: Box) =>
  Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 1 &&
  Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 1
/** What the app around the page says of its window (shell/room.ts). */
const say = (page: Page, room: string) =>
  page.evaluate(
    (detail) => document.dispatchEvent(new CustomEvent('kucino-room', { detail })),
    `room:${room}`,
  )
const start = async (page: Page) => {
  await page.goto('/#/recipe/adobo')
  await page.getByRole('button', { name: 'Start cooking' }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(sheet.getByText('Step 1 of')).toBeVisible()
  return sheet
}

test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }))

for (const [width, height] of [
  [884, 768],
  [951, 669],
  [1032, 1376],
  [1280, 800],
  [1376, 1032],
] as const)
  test(`a dish and its pictures stay while its recipe scrolls, ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    for (const [address, scroller] of [
      ['recipe/halo', '.recipe .scroll'],
      ['dish/masala_dosa', '.page-scroll'],
    ] as const) {
      await page.goto(`/#/${address}`)
      const dish = page.locator('main .viewer')
      const photos = page.locator('main .photos')
      const scroll = page.locator(scroller)
      await expect(photos).toBeVisible()
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      // The words of a menu dish come from the server.
      await expect(page.locator('.instructions > li').first()).toBeAttached()
      const [first, below] = [await box(dish), await box(photos)]
      expect(first.width).toBeGreaterThan(width * 0.45)
      expect(below.y).toBeGreaterThanOrEqual(first.y + first.height - 1)
      expect(below.y + below.height).toBeLessThanOrEqual(height + 1)
      const words = await box(page.getByRole('heading', { level: 1 }))
      expect(words.x).toBeGreaterThanOrEqual(first.x + first.width - 1)
      await scroll.evaluate((e) => e.scrollTo({ top: 700, behavior: 'instant' }))
      expect(await scroll.evaluate((e) => e.scrollTop)).toBeGreaterThan(300)
      expect(await box(dish)).toEqual(first)
      expect(await box(photos)).toEqual(below)
    }
  })

test('the button to start cooking has a row of its own wherever there is room', async ({ page }) => {
  for (const [width, height] of [
    [669, 951],
    [800, 1280],
    [951, 669],
    [1376, 1032],
  ] as const) {
    await page.setViewportSize({ width, height })
    await page.goto('/#/recipe/halo')
    const button = page.getByRole('button', { name: 'Start cooking' })
    // The same address does not load again: the page lays itself out anew in the new window.
    await expect(async () => {
      const start = await box(button)
      for (const part of ['.recipe .scroll', '.recipe .viewer'])
        expect(meet(start, await box(page.locator(part))), `${width} ${part}`).toBe(false)
    }).toPass({ timeout: 10000 })
  }
})

test('the pictures go back among the words when the window becomes a phone', async ({ page }) => {
  await page.setViewportSize({ width: 951, height: 669 })
  await page.goto('/#/recipe/halo')
  await expect(page.locator('.recipe > .photos')).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.content > .photos + .sections')).toHaveCount(1)
  await page.setViewportSize({ width: 951, height: 669 })
  await expect(page.locator('.recipe > .viewer + .photos')).toHaveCount(1)
})

test('cooking has its pictures on one side and its words on the other', async ({ page }) => {
  await page.setViewportSize({ width: 1376, height: 1032 })
  const sheet = await start(page)
  const pictures = await box(sheet.locator('.gather'))
  const words = await box(sheet.locator('.step-lines'))
  expect(pictures.x + pictures.width).toBeLessThanOrEqual(words.x)
  expect(pictures.height).toBeGreaterThan(400)
  const next = await box(sheet.getByRole('button', { name: 'Next' }))
  expect(next.x).toBeGreaterThanOrEqual(words.x)
})

for (const [posture, width, height, room] of [
  ['like a book', 951, 669, 'right:150:465,0,20,669'],
  ['like a laptop', 669, 951, 'foot:0:0,465,669,20'],
] as const)
  test(`half open ${posture}, no part of a step lies on the bend`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeAttached()
    await say(page, room)
    const sheet = await start(page)
    const [x = 0, y = 0, w = 0, h = 0] = (room.split(':')[2] ?? '').split(',').map(Number)
    const bend = { x, y, width: w, height: h }
    const parts = sheet.locator(
      '.count, .step-title, .gather, .gather li, .step-lines, .step-tools button, .step-actions button',
    )
    await expect(sheet.locator('.gather')).toBeVisible()
    for (const part of await parts.all())
      expect(meet(await box(part), bend), (await part.textContent()) ?? '').toBe(false)
    // The pictures are on the side the food is on: before the bend, whichever way it runs.
    const pictures = await box(sheet.locator('.gather'))
    expect(w < h ? pictures.x + pictures.width : pictures.y + pictures.height).toBeLessThanOrEqual(
      w < h ? x : y,
    )
  })

test.describe('on an iPad', () => {
  test.use({
    viewport: { width: 1376, height: 1032 },
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.1 Safari/605.1.15',
  })
  test('the search stays below the tabs', async ({ page }) => {
    await page.goto('/#/explore')
    await expect(page.locator('html')).toHaveAttribute('data-bars', 'head')
    await expect(page.locator('.catalog-item').first()).toBeVisible()
    for (const far of [0, 60, 500]) {
      await page.locator('.page-scroll').evaluate((e, top) => e.scrollTo({ top, behavior: 'instant' }), far)
      const [tabs, search] = [await box(page.locator('.tabs')), await box(page.locator('.search'))]
      expect(meet(tabs, search), `at ${far}`).toBe(false)
      expect(search.y).toBeGreaterThan(0)
    }
  })
})
