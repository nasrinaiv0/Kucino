/** What floats over a page never lies on anything else that floats: one row at the head, one at the foot. */
import { expect, type Page, test } from '@playwright/test'

const SIZES = [
  [320, 568],
  [390, 844],
  [466, 678],
  [669, 951],
  [951, 669],
  [844, 390],
  [834, 1194],
  [1376, 1032],
] as const
const PAGES = [
  '',
  'explore',
  'menu/vegetarian',
  'menu/europe',
  'dish/masala_dosa',
  'recipe/halo',
  'chefs',
  'chefs/massimo-bottura',
  'plan',
  'planner',
  'profile',
  'settings',
  'settings/data',
  'legal/privacy',
  'help',
]
/** The floating parts in sight whose boxes meet, by name. */
const meeting = (page: Page) =>
  page.evaluate(() => {
    const parts =
      '.top > *, .top-name > .material, .search > *, .circle.back, .tabs, .fold, .ask, .dock button'
    const seen = [...document.querySelectorAll<HTMLElement>(`main :is(${parts})`)].filter((one) => {
      const box = one.getBoundingClientRect()
      const there = box.width > 1 && box.bottom > 1 && box.top < innerHeight - 1
      const floats =
        !!one.closest('.top, .dock, .back') ||
        getComputedStyle(one.closest('.search') ?? one).position === 'sticky'
      return (
        there &&
        floats &&
        // A glass or its shadow under two buttons is no part of its own.
        !one.matches('.top-name, [aria-hidden="true"]') &&
        one.checkVisibility({ opacityProperty: true, visibilityProperty: true })
      )
    })
    const name = (one: HTMLElement) => one.getAttribute('aria-label') || one.className || one.tagName
    return seen.flatMap((one, index) =>
      seen.slice(index + 1).flatMap((other) => {
        if (one.contains(other) || other.contains(one)) return []
        const a = one.getBoundingClientRect()
        const b = other.getBoundingClientRect()
        const wide = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const tall = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        return wide > 1 && tall > 1 ? [`${name(one)} × ${name(other)}`] : []
      }),
    )
  })

for (const [width, height] of SIZES)
  test(`nothing that floats lies on another, ${width} by ${height}`, async ({ page }) => {
    test.slow()
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const faults: string[] = []
    for (const address of PAGES) {
      await page.goto(`/#/${address}`)
      const scroll = page.locator('main .page-scroll, main.recipe .scroll').first()
      await expect(scroll).toBeVisible()
      for (const far of [0, 90, 400, 1200, 99_999]) {
        await scroll.evaluate((box, top) => box.scrollTo({ top, behavior: 'instant' }), far)
        // The head changes over within a quarter of a second.
        await page.waitForTimeout(330)
        for (const fault of await meeting(page)) faults.push(`/${address} at ${far}: ${fault}`)
      }
    }
    expect([...new Set(faults)]).toEqual([])
  })
