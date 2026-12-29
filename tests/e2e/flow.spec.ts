/** Explore's head: Filters and Me flow into one pill of two buttons as the search comes up to them. */
import { expect, type Page, test } from '@playwright/test'

const boxes = (page: Page) =>
  page.evaluate(() =>
    ['.me', '.filter-button', '.search input'].map((part) => {
      const box = document.querySelector(`.explore ${part}`)?.getBoundingClientRect()
      if (!box) throw new Error(`${part} is not there`)
      return { left: box.left, right: box.right, top: box.top, wide: box.width, tall: box.height }
    }),
  )
/** How many pieces the glass under the two buttons is cut into. */
const pieces = (page: Page) =>
  page.locator('.drops').evaluate((glass) => glass.style.clipPath.match(/Z/g)?.length ?? 0)
const roll = (page: Page, top: number) =>
  page.locator('.page-scroll').evaluate((box, to) => box.scrollTo({ top: to, behavior: 'instant' }), top)

for (const [width, height] of [
  [320, 568],
  [390, 844],
  [834, 1194],
  [1200, 800],
] as const)
  test(`Filters and Me become one pill with Me on the right, ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/#/explore')
    const me = page.getByRole('link', { name: 'Me', exact: true })
    const filters = page.getByRole('button', { name: 'Filters' })
    await expect(me).toBeVisible()
    await expect.poll(() => pieces(page)).toBe(2)
    const [personAtTop] = await boxes(page)

    await roll(page, 400)
    await expect(page.locator('.drops')).toHaveClass(/arrived/)
    expect(await pieces(page)).toBe(1)
    const [person, filter, search] = await boxes(page)
    // Me has not moved, the other button stands beside it on the left, and the field ends before both.
    expect(person).toEqual(personAtTop)
    expect(filter?.top).toBeCloseTo(person?.top ?? 0, 0)
    expect(filter?.right).toBeLessThanOrEqual(person?.left ?? 0)
    expect(search?.right).toBeLessThanOrEqual((filter?.left ?? 0) - 7)
    for (const box of [person, filter])
      expect(Math.min(box?.wide ?? 0, box?.tall ?? 0)).toBeGreaterThanOrEqual(44)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

    // Both answer in the pill.
    await filters.click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
    await me.click()
    await expect(page).toHaveURL(/profile$/)
  })

test('the pill comes apart again on the way back, and follows the finger anywhere', async ({ page }) => {
  await page.goto('/#/explore')
  await expect.poll(() => pieces(page)).toBe(2)
  const start = await boxes(page)
  await roll(page, 40)
  await expect.poll(() => pieces(page)).toBe(1)
  await expect(page.locator('.drops')).not.toHaveClass(/arrived/)
  await roll(page, 400)
  await expect(page.locator('.drops')).toHaveClass(/arrived/)
  await roll(page, 0)
  await expect.poll(() => pieces(page)).toBe(2)
  expect(await boxes(page)).toEqual(start)
})
test('with less motion there is no liquid in between: two buttons, then one pill', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/explore')
  await expect.poll(() => pieces(page)).toBe(2)
  await roll(page, 40)
  expect(await pieces(page)).toBe(2)
  await roll(page, 400)
  await expect.poll(() => pieces(page)).toBe(1)
})
test('in Arabic the pill is mirrored: Me on the left, Filters on its right', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kucino-ui-lang', 'ar'))
  await page.goto('/#/explore')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect.poll(() => pieces(page)).toBe(2)
  await roll(page, 400)
  await expect(page.locator('.drops')).toHaveClass(/arrived/)
  const [person, filter, search] = await boxes(page)
  expect(filter?.left).toBeGreaterThanOrEqual(person?.right ?? 0)
  expect(search?.left).toBeGreaterThanOrEqual((filter?.right ?? 0) + 7)
})
