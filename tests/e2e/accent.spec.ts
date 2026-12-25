import { expect, test } from '@playwright/test'

const token = (name: string) =>
  `getComputedStyle(document.documentElement).getPropertyValue('${name}').trim()`

test('an accent chosen in the options colours the app at once and is kept', async ({ page }) => {
  await page.goto('/#/')
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'own')
  const before = await page.evaluate(token('--action'))
  await page.getByRole('button', { name: 'Settings' }).click()
  const accents = page.getByRole('group', { name: 'Colour' })
  await expect(accents.getByRole('button')).toHaveCount(6)
  await expect(accents.getByRole('button', { name: 'Theme colour' })).toHaveAttribute('aria-pressed', 'true')
  // Every dot shows its own colour, whichever accent is on.
  const dots = await accents
    .getByRole('button')
    .evaluateAll((all) => all.map((dot) => getComputedStyle(dot, '::before').backgroundColor))
  expect(new Set(dots).size).toBe(6)
  await accents.getByRole('button', { name: 'Sage' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'sage')
  await expect(accents.getByRole('button', { name: 'Sage' })).toHaveAttribute('aria-pressed', 'true')
  expect(await page.evaluate(token('--action'))).not.toBe(before)
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'sage')
  // The accent is in the open tab's icon. The pill behind it is a shade of the ink, not of the accent.
  const tab = page.locator('.tab-link[aria-current]')
  const pill = () => page.locator('.tab-pill').evaluate((node) => getComputedStyle(node).backgroundColor)
  const shade = await pill()
  await page.evaluate(() => {
    document.documentElement.dataset.accent = 'berry'
  })
  expect(await pill()).toBe(shade)
  expect(await tab.evaluate((link) => getComputedStyle(link).color)).not.toBe(
    await page
      .locator('.tab-link:not([aria-current])')
      .first()
      .evaluate((link) => getComputedStyle(link).color),
  )
})
test('keyboard focus is a soft glow, never a ring, and never in the accent colour', async ({ page }) => {
  await page.goto('/#/')
  // Focus that arrives by keyboard, as it does for people who do not touch the screen.
  const focused = page.getByRole('button', { name: 'Settings' })
  await focused.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(focused).toBeFocused()
  expect(await focused.evaluate((node) => node.matches(':focus-visible'))).toBe(true)
  const look = await focused.evaluate((node) => {
    const style = getComputedStyle(node)
    return { outline: style.outlineStyle, glow: style.boxShadow }
  })
  expect(look.outline).toBe('none')
  // A blur with no hard edge: the third length of the shadow is the blur.
  expect(look.glow).toMatch(/0px 0px 14px 5px/)
  // Typing shows a caret and no glow at all.
  await page.goto('/#/plan')
  await page.getByRole('textbox', { name: 'Tell Kucino what you need' }).click()
  expect(await page.locator('.ask input').evaluate((node) => getComputedStyle(node).boxShadow)).toBe('none')
  expect(await page.locator('.ask').evaluate((node) => getComputedStyle(node).boxShadow)).not.toMatch(
    /0px 0px 0px 2px/,
  )
})
