/** What only a screen reader begins at is never drawn as if it could be pressed. */
import { expect, test } from '@playwright/test'

for (const contrast of ['no-preference', 'more'] as const)
  test(`the heading of a step has no box around it, contrast ${contrast}`, async ({ page }) => {
    await page.emulateMedia({ contrast })
    await page.goto('/#/recipe/halo')
    // With the keyboard, which is when a browser draws the focus. Safari draws it after a tap as well.
    const start = page.getByRole('button', { name: 'Start cooking' })
    await start.focus()
    await page.keyboard.press('Enter')
    const heading = page.getByRole('heading', { level: 3, name: 'Get ready' })
    await expect(heading).toBeFocused()
    const drawn = await heading.evaluate((node) => {
      const { boxShadow, outlineStyle } = getComputedStyle(node)
      return { seen: node.matches(':focus-visible'), boxShadow, outlineStyle }
    })
    expect(drawn).toEqual({ seen: true, boxShadow: 'none', outlineStyle: 'none' })
    // What can be pressed keeps its glow.
    await page.keyboard.press('Tab')
    const pressed = page.locator(':focus-visible')
    await expect(pressed).toHaveCount(1)
    const mark = await pressed.evaluate((node) => {
      const { boxShadow, outlineStyle } = getComputedStyle(node)
      return boxShadow !== 'none' || outlineStyle !== 'none'
    })
    expect(mark).toBe(true)
  })
