import { expect, type Page } from '@playwright/test'

const title = (page: Page) => page.getByRole('heading', { level: 1 })
/** "Me", by the small button with a person that Home, the planner, the plan and a recipe have. */
export async function openMe(page: Page) {
  await page.getByRole('link', { name: 'Me', exact: true }).click()
  await expect(title(page)).toHaveText('Me')
}
/** The settings, the way a person gets there: by "Me", and one tap further. */
export async function openSettings(page: Page) {
  await openMe(page)
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(title(page)).toHaveText('Settings')
}
/** By the round arrow, from "Me" to the page that was open before. */
export async function leaveMe(page: Page) {
  await page.getByRole('link', { name: 'Back', exact: true }).click()
  await expect(page).not.toHaveURL(/#\/(profile|settings)$/)
}
/** By the round arrow, from the settings to "Me" and on to the page before. */
export async function leaveSettings(page: Page) {
  await page.getByRole('link', { name: 'Me', exact: true }).click()
  await expect(title(page)).toHaveText('Me')
  await leaveMe(page)
}
/** How far the page has been scrolled. */
export const scrolled = (page: Page) =>
  page.locator('.page-scroll, .scroll').evaluate((node) => Math.round(node.scrollTop))
/** What is wrong with how a page fits: wider than the screen, or too small to press. */
export const misfits = (page: Page, least = 44) =>
  page.evaluate((size) => {
    const wide = document.documentElement.scrollWidth - innerWidth
    const small = [...document.querySelectorAll<HTMLElement>('main :is(button, a, input)')]
      .filter((one) => one.offsetWidth > 0 && getComputedStyle(one).pointerEvents !== 'none')
      .filter((one) => Math.min(one.offsetWidth, one.offsetHeight) < size)
      .map((one) => `${one.textContent || one.ariaLabel} ${one.offsetWidth}x${one.offsetHeight}`)
    const out = [...document.querySelectorAll<HTMLElement>('.page-scroll :is(h1, h2, strong, small, p)')]
      .filter((one) => one.offsetWidth > 0)
      .filter((one) => {
        const { left, right } = one.getBoundingClientRect()
        return left < 0 || right > innerWidth + 0.5
      })
      .map((one) => `cut off: ${one.textContent}`)
    return [...(wide > 0 ? [`${wide} too wide`] : []), ...small, ...out]
  }, least)
