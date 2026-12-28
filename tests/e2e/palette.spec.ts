import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { leaveMe, leaveSettings, leaveUnder, openLook, openMe } from './ways.ts'

const value = (page: Page, name: string) =>
  page.evaluate((token) => getComputedStyle(document.documentElement).getPropertyValue(token).trim(), name)
const root = (page: Page) => page.locator('html')

test('a theme changes the whole look at once, is kept, and an accent still goes on top', async ({ page }) => {
  await page.goto('/#/')
  await expect(root(page)).toHaveAttribute('data-palette', 'cozy')
  const cozy = await value(page, '--paper')
  await openLook(page)
  const themes = page.getByRole('group', { name: 'Theme', exact: true })
  await expect(themes.getByRole('button')).toHaveText(['Cozy', 'Mono', 'Olive'])
  await expect(themes.getByRole('button', { name: 'Cozy' })).toHaveAttribute('aria-pressed', 'true')
  // Each sample is painted in its own colours, whichever theme is on.
  const samples = () =>
    themes.getByRole('button').evaluateAll((all) => all.map((one) => getComputedStyle(one).backgroundColor))
  const painted = await samples()
  expect(new Set(painted).size).toBe(3)

  const accents = page.getByRole('group', { name: 'Colour' })
  await accents.getByRole('button', { name: 'Berry' }).click()
  await themes.getByRole('button', { name: 'Olive' }).click()
  await expect(root(page)).toHaveAttribute('data-palette', 'olive')
  await expect(themes.getByRole('button', { name: 'Olive' })).toHaveAttribute('aria-pressed', 'true')
  // A theme starts from its own accent.
  await expect(accents.getByRole('button', { name: 'Theme colour' })).toHaveAttribute('aria-pressed', 'true')
  const olive = await value(page, '--paper')
  expect(olive).not.toBe(cozy)
  expect(await samples()).toEqual(painted)
  // The browser's own bars take the new paper too.
  await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content', olive)
  await accents.getByRole('button', { name: 'Plum' }).click()
  await leaveUnder(page)
  await page.reload()
  await expect(root(page)).toHaveAttribute('data-palette', 'olive')
  await expect(root(page)).toHaveAttribute('data-accent', 'plum')
})

test('mono has no colour of its own, in light and in dark', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kucino-ui-palette', 'mono'))
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    await page.goto('/#/')
    await expect(root(page)).toHaveAttribute('data-appearance', colorScheme)
    for (const name of ['--paper', '--soft', '--card', '--ink', '--muted', '--action', '--sub', '--chosen']) {
      const spread = await page.evaluate((token) => {
        const probe = document.createElement('i')
        probe.style.color = `var(${token})`
        document.body.append(probe)
        const [r = 0, g = 0, b = 0] = (getComputedStyle(probe).color.match(/[\d.]+/g) ?? []).map(Number)
        probe.remove()
        return Math.max(r, g, b) - Math.min(r, g, b)
      }, name)
      // A cool grey may lean a hair towards blue. It never reads as a colour.
      expect(spread, `${name} ${colorScheme}`).toBeLessThanOrEqual(6)
    }
  }
})

for (const palette of ['mono', 'olive'] as const)
  for (const colorScheme of ['light', 'dark'] as const)
    test(`every main screen reads well in ${palette}, ${colorScheme}`, async ({ page }) => {
      test.setTimeout(90_000)
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await page.addInitScript((name) => localStorage.setItem('kucino-ui-palette', name), palette)
      const scan = async (where: string) => {
        const { violations } = await new AxeBuilder({ page }).analyze()
        expect(violations.map((v) => `${where} ${v.id} ${v.nodes[0]?.target}`)).toEqual([])
      }
      for (const path of ['/#/', '/#/explore', '/#/plan', '/#/chefs', '/?quality=lite#/recipe/adobo']) {
        await page.goto(path)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await scan(path)
      }
      await openMe(page)
      await scan('me')
      await leaveMe(page)
      await openLook(page)
      await scan('look')
      await page.getByRole('link', { name: 'Settings', exact: true }).click()
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings')
      await scan('settings')
      await page.getByRole('link', { name: /^Your data/ }).click()
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your data')
      await scan('data')
      await page.goBack()
      await leaveSettings(page)
      await page.getByRole('button', { name: 'Start cooking' }).click()
      await expect(page.getByRole('dialog').getByRole('button', { name: 'Start', exact: true })).toBeVisible()
      await scan('cooking')
    })

test('the pill sets out from the tab that was open, and stays put when motion is not wanted', async ({
  page,
}) => {
  await page.goto('/#/')
  const pill = page.locator('.tab-pill')
  const inside = async (name: string) => {
    const shape = await pill.boundingBox()
    const link = await page.locator('.tabs').getByRole('link', { name }).boundingBox()
    return Math.abs((shape?.x ?? 0) - (link?.x ?? 99)) + Math.abs((shape?.width ?? 0) - (link?.width ?? 0))
  }
  await expect.poll(() => inside('Home')).toBeLessThan(1)
  await page.locator('.tabs').getByRole('link', { name: 'Chefs' }).click()
  await expect(page.locator('.tab-link[aria-current]')).toHaveText('Chefs')
  expect(await pill.evaluate((node) => node.style.getPropertyValue('--from'))).toBe('-4')
  await expect.poll(() => inside('Chefs')).toBeLessThan(1)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('.tabs').getByRole('link', { name: 'Explore' }).click()
  await expect(page.locator('.tab-link[aria-current]')).toHaveText('Explore')
  expect(await pill.evaluate((node) => node.getAnimations().length)).toBe(0)
  expect(await inside('Explore')).toBeLessThan(1)
})
