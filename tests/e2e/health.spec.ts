import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

const ring = (page: Page) => page.getByRole('button', { name: /^Health score \d{1,3}%, / })

test('a dish says how healthy it is, and the ring leads to where that is explained', async ({ page }) => {
  await page.goto('/#/dish/spanakopita')
  await expect(ring(page)).toBeVisible()
  const said = (await ring(page).getAttribute('aria-label')) ?? ''
  // The number in the ring is the one that is read aloud, and the ring is as full as it says.
  const score = /\d+/.exec(said)?.[0] ?? ''
  await expect(ring(page).locator('.ring-number')).toHaveText(`${score}%`)
  await expect(ring(page).locator('.ring-full')).toHaveCSS('stroke-dasharray', `${score}px, 100px`)
  // Never by colour alone.
  expect(said).toMatch(/healthier|in between|less healthy/i)
  await expect(page.getByRole('heading', { name: 'Nutrition facts' })).toBeAttached()
  await ring(page).click()
  await expect(page.getByRole('heading', { name: 'Nutrition facts' })).toBeFocused()
  await expect(page.getByRole('heading', { name: 'Nutrition facts' })).toBeInViewport()
  await page.locator('.nutrition-more summary').click()
  await expect(page.getByText('The score comes from the energy, saturated fat')).toBeVisible()
  await expect(page.getByText('Not medical advice.')).toBeVisible()
})
test('a dish whose recipe is still to come has no ring', async ({ page }) => {
  await page.goto('/#/dish/khorkhog')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Khorkhog')
  await expect(ring(page)).toHaveCount(0)
})
for (const width of [320, 390, 834])
  test(`rings on cards cover neither a name nor another mark at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    for (const address of ['/#/explore', '/#/menu/europe']) {
      await page.goto(address)
      await expect(page.locator('.photo-card .health').first()).toBeVisible()
      const over = await page.evaluate(() =>
        [...document.querySelectorAll('.photo-card:has(.health)')].flatMap((card) => {
          const box = card.querySelector('.health')?.getBoundingClientRect()
          const words = [...card.querySelectorAll(':scope > :is(strong, small)')].flatMap((line) => {
            const range = document.createRange()
            range.selectNodeContents(line)
            return [...range.getClientRects()]
          })
          const others = [...card.querySelectorAll('.marks > :not(.health)')].map((one) =>
            one.getBoundingClientRect(),
          )
          const meets = [...words, ...others].some(
            (one) =>
              box &&
              one.width > 0 &&
              one.right > box.left + 1 &&
              one.left < box.right - 1 &&
              one.bottom > box.top + 3 &&
              one.top < box.bottom - 3,
          )
          return meets ? [card.querySelector('strong')?.textContent] : []
        }),
      )
      expect(over).toEqual([])
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBe(0)
    }
  })
for (const colorScheme of ['light', 'dark'] as const)
  test(`the ring passes an accessibility scan in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await page.goto('/#/dish/spanakopita')
    await expect(ring(page)).toBeVisible()
    const { violations } = await new AxeBuilder({ page }).include('.dish-head').analyze()
    expect(violations.map(({ id, nodes }) => `${id} ${nodes[0]?.target}`)).toEqual([])
    const box = await ring(page).boundingBox()
    expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(44)
  })
