import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

const card = (page: Page, name: string) => page.locator('.catalog-item').filter({ hasText: name })
const fits = async (page: Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  ).toBe(0)
const sound = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((one) => `${one.id} ${one.nodes[0]?.target}`)).toEqual([])
}
/** The classes of what stands directly in the page's text, in order. */
const order = (page: Page) =>
  page.locator('.chef-text > *').evaluateAll((parts) => parts.map(({ className }) => className))

test('a poisonous dish warns under its name, before the allergies, and has no recipe', async ({ page }) => {
  await page.goto('/#/dish/isombe')
  const notice = page.getByRole('alert', { name: 'Danger: poisonous' })
  await expect(notice).toBeVisible()
  await expect(notice).toContainText('Raw cassava sets free cyanide.')
  await expect(notice).toContainText('Do not cook this without an expert.')
  expect((await order(page)).slice(0, 2)).toEqual(['dish-head', 'heed poison'])
  await expect(page.getByText('Coming soon', { exact: true })).toBeVisible()
  await expect(page.getByText('The recipe opens when a food expert has checked it.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Steps' })).toHaveCount(0)
  await sound(page)
})
test('its card says Danger in a search', async ({ page }) => {
  await page.goto('/#/explore')
  await page.getByRole('searchbox').fill('matapa')
  const sign = card(page, 'Matapa').locator('.danger-sign')
  await expect(sign).toHaveText('Danger')
  // No fill behind it: the triangle and the word stand on the card itself.
  await expect(sign).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(sign).toHaveCSS('color', 'rgb(255, 194, 189)')
  await page.getByRole('searchbox').fill('horiatiki')
  await expect(card(page, 'Horiatiki').first()).toBeVisible()
  await expect(page.locator('.danger-sign')).toHaveCount(0)
})
test('a dish with wine says so, and its card has only the glass', async ({ page }) => {
  await page.goto('/#/dish/boeuf_bourguignon')
  const notice = page.getByRole('region', { name: 'Contains alcohol' })
  await expect(notice).toContainText('Not for children or during pregnancy.')
  await expect(notice).toContainText('Cooking does not remove all of it.')
  await expect(notice).not.toContainText('Adults only')
  expect((await order(page)).slice(0, 3)).toEqual(['dish-head', 'heed alcohol', 'allergy'])
  await sound(page)
  await page.goto('/#/menu/europe/france')
  const mark = card(page, 'Bœuf Bourguignon').locator('.glass-mark')
  await expect(mark.locator('svg')).toBeVisible()
  await expect(mark.locator('.sr')).toHaveText('Contains alcohol')
  await expect(mark).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  // Vinegar is not alcohol, and neither is a dish that never had any.
  await page.goto('/#/dish/horiatiki_salata')
  await expect(page.getByRole('heading', { name: 'Allergy notice' })).toBeVisible()
  await expect(page.locator('.heed')).toHaveCount(0)
})
test('Home shows neither mark', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.deck .face').first()).toBeVisible()
  await expect(page.locator('.glass-mark, .danger-sign')).toHaveCount(0)
})
test('someone who chose halal is not shown a dish with alcohol, as before', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kucino-diet', '{"eat":"halal","countries":[]}'))
  await page.goto('/#/menu/europe/france')
  await expect(card(page, 'Ratatouille Niçoise')).toBeVisible()
  await expect(card(page, 'Bœuf Bourguignon')).toHaveCount(0)
})
test('at 320 points with large letters, and in Arabic, nothing runs over', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      document.documentElement.style.fontSize = '200%'
    })
  })
  await page.goto('/#/dish/isombe')
  await expect(page.getByRole('alert')).toBeVisible()
  await fits(page)
  await page.evaluate(() => localStorage.setItem('kucino-ui-lang', 'ar'))
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.getByRole('alert', { name: 'خطر: سام' })).toBeVisible()
  await fits(page)
  await page.goto('/#/dish/boeuf_bourguignon')
  await expect(page.locator('.heed.alcohol')).toBeVisible()
  await fits(page)
})
test.describe('a dangerous dish whose recipe is open', () => {
  test.use({ serviceWorkers: 'block' })
  /** Two dishes that are not dangerous are said to be, on the way to the app. */
  test.beforeEach(({ page }) =>
    page.route('**/*.js', async (route) => {
      const response = await route.fetch()
      const body = (await response.text())
        .replace(/(id:"horiatiki_salata",)/, '$1danger:"cassava",')
        .replace(/(adobo:\{)(type:"rice")/, '$1danger:"ackee",$2')
      await route.fulfill({ response, body })
    }),
  )
  test('asks before the recipe of a menu dish, and goes on only with an expert', async ({ page }) => {
    let asked = 0
    page.on('request', (request) => {
      if (request.url().includes('/v1/menu/horiatiki_salata')) asked++
    })
    await page.goto('/#/dish/horiatiki_salata')
    await expect(page.getByRole('alert')).toContainText('Raw cassava')
    await expect(page.getByText('Coming soon')).toHaveCount(0)
    const see = page.getByRole('button', { name: 'See recipe' })
    await see.click()
    const sheet = page.getByRole('dialog', { name: 'Only with an expert' })
    await expect(sheet).toContainText('Raw cassava sets free cyanide.')
    await expect(sheet.getByRole('button', { name: 'Go back' })).toBeFocused()
    await sound(page)
    await page.keyboard.press('Enter')
    await expect(sheet).toHaveCount(0)
    await expect(see).toBeFocused()
    expect(asked).toBe(0)
    await see.click()
    await sheet.getByRole('button', { name: 'An expert is with me' }).click()
    await expect(page.getByRole('heading', { name: 'Steps' })).toBeVisible()
    await expect(page).toHaveURL(/#\/dish\/horiatiki_salata$/)
  })
  test('asks before cooking starts in the kitchen, and Home and the planner leave it out', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page.locator('.deck .face').first()).toBeVisible()
    await expect(page.locator('.deck .face').filter({ hasText: 'Adobo' })).toHaveCount(0)
    await page.goto('/#/explore')
    await expect(card(page, 'Adobo').first().locator('.danger-sign')).toBeVisible()
    await card(page, 'Adobo').first().click()
    await expect(page.getByRole('alert')).toContainText('Unripe ackee')
    await page.getByRole('button', { name: 'Start cooking' }).click()
    const sheet = page.getByRole('dialog', { name: 'Only with an expert' })
    await expect(sheet.getByRole('button', { name: 'Go back' })).toBeFocused()
    await sheet.getByRole('button', { name: 'Go back' }).click()
    await expect(page.locator('dialog.guided')).toHaveCount(0)
    await page.getByRole('button', { name: 'Start cooking' }).click()
    await sheet.getByRole('button', { name: 'An expert is with me' }).click()
    await expect(page.locator('dialog.guided')).toBeVisible()
    await page.goto('/#/planner')
    await page.getByRole('button', { name: 'Add dinner' }).first().click()
    await expect(page.locator('.pick').first()).toBeVisible()
    await expect(page.locator('.pick').filter({ hasText: 'Adobo' })).toHaveCount(0)
  })
})
