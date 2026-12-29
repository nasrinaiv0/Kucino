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

/** Me has not moved, the other button stands beside it on the left, and the field ends before both. */
const onePill = (page: Page) =>
  expect(async () => {
    await expect(page.locator('.drops')).toHaveClass(/arrived/)
    expect(await pieces(page)).toBe(1)
    const [person, filter, search] = await boxes(page)
    expect(filter?.top).toBeCloseTo(person?.top ?? 0, 0)
    expect(filter?.right).toBeLessThanOrEqual(person?.left ?? 0)
    expect(search?.right).toBeLessThanOrEqual((filter?.left ?? 0) - 7)
    for (const box of [person, filter])
      expect(Math.min(box?.wide ?? 0, box?.tall ?? 0)).toBeGreaterThanOrEqual(44)
  }).toPass({ timeout: 12_500 })
const bothAnswer = async (page: Page) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Filters' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.getByRole('link', { name: 'Me', exact: true }).click()
  await expect(page).toHaveURL(/profile$/)
}

for (const [width, height] of [
  [320, 568],
  [390, 844],
] as const)
  test(`Filters and Me become one pill with Me on the right, ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/#/explore')
    await expect.poll(() => pieces(page)).toBe(2)
    const [person] = await boxes(page)
    await roll(page, 400)
    await onePill(page)
    expect((await boxes(page))[0]).toEqual(person)
    await bothAnswer(page)
  })
test('on a tablet the search stands beside Me from the start, so they are one pill', async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1194 })
  await page.goto('/#/explore')
  await onePill(page)
  await roll(page, 400)
  await onePill(page)
  await bothAnswer(page)
})
test('where Me stands with the tabs nothing flows, and each keeps its own glass', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 })
  await page.goto('/#/explore')
  await expect(page.locator('.explore .filter-button')).toHaveClass(/material/)
  await expect(page.locator('.explore .me')).toHaveClass(/material/)
  await expect(page.locator('.drops')).toBeHidden()
  await roll(page, 400)
  // The button stays at the end of the row, right beside the field.
  await expect(async () => {
    const [, filter, search] = await boxes(page)
    expect(filter?.top).toBeCloseTo(search?.top ?? 0, 0)
    expect((filter?.left ?? 0) - (search?.right ?? 0)).toBeCloseTo(8, 0)
  }).toPass({ timeout: 12_500 })
  await bothAnswer(page)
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
  await expect.poll(() => boxes(page)).toEqual(start)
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
  await expect(async () => {
    const [person, filter, search] = await boxes(page)
    expect(filter?.left).toBeGreaterThanOrEqual(person?.right ?? 0)
    expect(search?.left).toBeGreaterThanOrEqual((filter?.right ?? 0) + 7)
  }).toPass({ timeout: 12_500 })
})
