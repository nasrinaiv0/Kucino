import { expect, type Page } from '@playwright/test'

const title = (page: Page) => page.getByRole('heading', { level: 1 })
/** "Me", by the small button with a person that all five tabs and a recipe have. */
export async function openMe(page: Page) {
  await page.getByRole('link', { name: 'Me', exact: true }).click()
  await expect(title(page)).toHaveText('Me')
}
/** The settings, the way a person gets there: by "Me", and the gear at its top. */
export async function openSettings(page: Page) {
  await openMe(page)
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(title(page)).toHaveText('Settings')
}
/** The page about the look, one row further. */
export async function openLook(page: Page) {
  await openSettings(page)
  await page.getByRole('link', { name: /^Appearance/ }).click()
  await expect(title(page)).toHaveText('Appearance')
}
/** "Your data", one row further than the settings. */
export async function openData(page: Page) {
  await openSettings(page)
  await page.getByRole('link', { name: /^Your data/ }).click()
  await expect(title(page)).toHaveText('Your data')
}
/** By the round arrow, from "Me" to the page that was open before. */
export async function leaveMe(page: Page) {
  await page.getByRole('link', { name: 'Back', exact: true }).click()
  await expect(page).not.toHaveURL(/#\/(profile|settings)/)
}
/** By the round arrow, from the settings to "Me" and on to the page before. */
export async function leaveSettings(page: Page) {
  await page.getByRole('link', { name: 'Me', exact: true }).click()
  await expect(title(page)).toHaveText('Me')
  await leaveMe(page)
}
/** By the round arrow, from a page under the settings all the way out. */
export async function leaveUnder(page: Page) {
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(title(page)).toHaveText('Settings')
  await leaveSettings(page)
}
/** The sheet that asks before erasing, from wherever the app is. Its button "Erase it" is not pressed yet. */
export async function eraseSheet(page: Page) {
  await openData(page)
  await page.getByRole('button', { name: 'Erase my data' }).click()
  const sheet = page.getByRole('dialog', { name: 'Erase my data' })
  await expect(sheet.getByRole('button', { name: 'Keep it' })).toBeFocused()
  return sheet
}
/** Erases everything and reads what the app says happened. The app starts again after the last press. */
export async function eraseAll(page: Page, says = 'Erased on this device and on Kucino’s server.') {
  const sheet = await eraseSheet(page)
  await sheet.getByRole('button', { name: 'Erase it' }).click()
  await expect(sheet).toContainText(says)
  await sheet.getByRole('button', { name: 'Start again' }).click()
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
