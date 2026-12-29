/** Where the window has room for two panes: the chat, the settings and the week use both. */
import { expect, type Page, test } from '@playwright/test'

test.use({ viewport: { width: 1194, height: 834 } })
const box = async (page: Page, what: string) => {
  const found = await page.locator(what).first().boundingBox()
  if (!found) throw new Error(`Nothing at ${what}`)
  return found
}
const inside = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)

test('the chat shows the dish in 3D on the first side and the talk on the other', async ({ page }) => {
  await page.goto('/#/plan')
  await expect(page.locator('.plan-window .viewer')).toBeVisible()
  const [shown, talk, field] = [
    await box(page, '.plan-window'),
    await box(page, '.plan-talking'),
    await box(page, '.plan .ask'),
  ]
  expect(shown.x + shown.width).toBeLessThanOrEqual(talk.x)
  expect(shown.width).toBeGreaterThan(talk.width)
  // The field belongs to the talk and stands at its foot.
  expect(field.x).toBeGreaterThanOrEqual(talk.x)
  expect(field.x + field.width).toBeLessThanOrEqual(talk.x + talk.width + 1)
  await page.getByRole('button', { name: 'Show dishes' }).click()
  await expect(page.locator('.plan-dishes .viewer')).toBeVisible()
  // Never two dishes drawn at once.
  await expect(page.locator('.plan-window')).toBeHidden()
  await expect(page.locator('.plan canvas.turntable')).toHaveCount(1)
  const answer = await box(page, '.plan-dishes')
  expect(answer.x + answer.width).toBeLessThanOrEqual((await box(page, '.plan-talking')).x)
  expect(await inside(page)).toBe(0)
})
test('folded together, the chat is one column with its pictures again', async ({ page }) => {
  await page.goto('/#/plan')
  await expect(page.locator('.plan-window .viewer')).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.plan-window')).toBeHidden()
  await expect(page.locator('.plan canvas')).toHaveCount(0)
  await page.getByRole('button', { name: 'Show dishes' }).click()
  await expect(page.locator('.plan-dishes .deck')).toBeVisible()
  expect(await inside(page)).toBe(0)
})
test('the settings keep their list beside what is opened from it', async ({ page }) => {
  await page.goto('/#/settings')
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
  await expect(page.locator('.desk-detail .look-sample')).toBeVisible()
  await expect(page.getByRole('main')).toHaveCount(1)
  await page.getByRole('link', { name: 'Your data' }).click()
  await expect(
    page.locator('.desk-detail').getByRole('heading', { level: 1, name: 'Your data' }),
  ).toBeVisible()
  await expect(page.locator('.desk-list a[aria-current="page"]')).toHaveText(/Your data/)
  await page.getByRole('link', { name: 'Privacy policy' }).first().click()
  await expect(page.locator('.desk-detail .reading-heading')).toContainText('Privacy policy')
  await expect(page.locator('.desk-list a[aria-current="page"]')).toHaveText(/Privacy policy/)
  const [list, detail] = [await box(page, '.desk-list'), await box(page, '.desk-detail')]
  expect(list.x + list.width).toBeLessThanOrEqual(detail.x)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.desk')).toHaveCount(0)
  await expect(page.locator('.reading')).toBeVisible()
})
test('the planner has all seven days on the screen', async ({ page }) => {
  await page.goto('/#/planner')
  await expect(page.locator('.day')).toHaveCount(7)
  for (const day of await page.locator('.day').all()) await expect(day).toBeInViewport({ ratio: 0.95 })
  await expect(page.locator('.week-strip')).toBeHidden()
  expect(await inside(page)).toBe(0)
})
