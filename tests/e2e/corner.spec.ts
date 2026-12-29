import { expect, type Page, test } from '@playwright/test'

/** Where a round button of the head stands, once the page has come to rest. */
async function place(page: Page, address: string, button: string) {
  // A fresh start each time, so that the button is never the one of the page before.
  await page.goto('about:blank')
  await page.goto(address)
  const at = page.locator(button).first()
  await expect(at).toBeVisible()
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((one) => one.finished.catch(() => null))),
  )
  const box = await at.boundingBox()
  if (!box) throw new Error(`${button} is not on ${address}`)
  return [box.x, box.y, box.width, box.height].map((one) => Math.round(one * 10) / 10)
}
for (const [width, height] of [
  [390, 844],
  [834, 1194],
] as const)
  test(`the corner buttons keep one place from page to page, ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    // A phone with a notch: what floats stays below the clock on every page.
    await page.addInitScript(() =>
      new MutationObserver(() => document.documentElement?.style.setProperty('--top', '59px')).observe(
        document,
        {
          childList: true,
        },
      ),
    )
    const person = await place(page, '/#/explore', '.top .me')
    expect(person[1]).toBeGreaterThan(59)
    expect(await place(page, '/#/chefs', '.top .me')).toEqual(person)
    expect(await place(page, '/#/planner', '.top .me')).toEqual(person)
    expect(await place(page, '/#/profile', '.gear')).toEqual(person)
    const arrow = await place(page, '/#/profile', '.back')
    expect(arrow.slice(1)).toEqual(person.slice(1))
    expect(await place(page, '/#/settings', '.back')).toEqual(arrow)
    expect(await place(page, '/#/menu/vegetarian', '.back')).toEqual(arrow)
    // In line with the title under it.
    const title = await page.getByRole('heading', { level: 1 }).boundingBox()
    expect(Math.abs((title?.x ?? 0) - (arrow[0] ?? 0))).toBeLessThan(1)
  })
