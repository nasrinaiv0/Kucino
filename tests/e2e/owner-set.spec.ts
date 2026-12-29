import { expect, test } from '@playwright/test'
import { doorway } from './doorway.ts'

type Doorway = Awaited<ReturnType<typeof doorway>>
let house: Doorway | undefined
test.afterEach(async ({ browser }) => {
  for (const context of browser.contexts()) await context.close()
  house?.close()
})
const SEEN = { 'kucino-intro-seen': '1', 'kucino-diet': '{"eat":"any","countries":[]}' }

test('what the owner switched off is not there, and the owner’s line stands on Home', async ({ browser }) => {
  house = await doorway({
    parts: { planner: false, chat: false },
    notice: { en: 'Closed on New Year’s Day', fil: '', it: '', until: null },
  })
  const { url, supabase } = house
  // The server answers at once and asks the project behind the answer: it has to have heard.
  await expect.poll(() => supabase.asked.some(({ path }) => path.endsWith('/rpc/kucino_settings'))).toBe(true)
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await context.addInitScript((kept) => {
    for (const [key, value] of Object.entries(kept)) localStorage.setItem(key, value)
  }, SEEN)
  const page = await context.newPage()
  await page.goto(`${url}/#/`)
  await expect(page.locator('.owner-notice')).toHaveText('Closed on New Year’s Day')
  const tabs = page.locator('nav.tabs a')
  await expect(tabs).toHaveCount(3)
  expect(await tabs.evaluateAll((links) => links.map((link) => link.getAttribute('href')))).toEqual([
    '#/',
    '#/explore',
    '#/chefs',
  ])
  // Its address leads home, not to an empty page.
  await page.goto(`${url}/#/planner`)
  await expect(page.locator('.page.home')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.dataset.off)).toContain('planner')
  expect(await page.evaluate(() => localStorage.getItem('kucino-plan'))).toBeNull()
})
test('with nothing set, Kucino is as it was: five tabs and no line', async ({ browser }) => {
  house = await doorway()
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await context.addInitScript((kept) => {
    for (const [key, value] of Object.entries(kept)) localStorage.setItem(key, value)
  }, SEEN)
  const page = await context.newPage()
  await page.goto(`${house.url}/#/`)
  await expect(page.locator('nav.tabs a')).toHaveCount(5)
  await expect(page.locator('.owner-notice')).toBeHidden()
})
