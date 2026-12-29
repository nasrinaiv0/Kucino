/** The free days, and the page that asks for a plan after them. Nothing is ever bought here. */
import { AxeBuilder } from '@axe-core/playwright'
import { type Browser, expect, type Page, test } from '@playwright/test'
import { doorway } from './doorway.ts'

const ANA = 'ana@kucino.test'
const DAY = 86_400_000
let house: Awaited<ReturnType<typeof doorway>>
test.beforeEach(async () => {
  house = await doorway()
  house.supabase.memory.owner.settings = { plans: { required: true, freeDays: 7 } }
  // The server reads the settings behind the first question, and never makes anybody wait for them.
  const told = () =>
    fetch(`${house.url}/v1/demo`, {
      ...{ method: 'POST', body: '{}' },
      headers: { 'content-type': 'application/json', origin: house.url, 'x-kucino': 'recipe' },
    }).then((answer) => answer.text())
  await expect.poll(told).toContain('"required":true')
})
test.afterEach(async ({ browser }) => {
  for (const context of browser.contexts()) await context.close()
  house.close()
})

/** A device on which Kucino was first opened so many days ago. */
async function device(browser: Browser, daysAgo: number, dark = false) {
  const context = await browser.newContext({
    ...{ viewport: { width: 390, height: 844 }, hasTouch: true },
    colorScheme: dark ? 'dark' : 'light',
  })
  await context.addInitScript(
    (first) => {
      if (localStorage.getItem('kucino-intro-seen')) return
      localStorage.setItem('kucino-intro-seen', '1')
      localStorage.setItem('kucino-diet', '{"eat":"any","countries":[]}')
      localStorage.setItem('kucino-first-day', first)
    },
    String(Date.now() - daysAgo * DAY),
  )
  return context.newPage()
}
const over = (page: Page) => page.getByRole('heading', { level: 1, name: 'Keep cooking with Kucino' })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('in the free days Kucino opens, and "Me" says from the first day what comes after', async ({
  browser,
}) => {
  const page = await device(browser, 0)
  await page.goto(`${house.url}/#/`)
  await expect(page.locator('main.page.home')).toBeVisible()
  await page.goto(`${house.url}/#/profile`)
  const row = page.getByRole('link', { name: /Kucino Premium/ })
  await expect(row).toContainText('Free for 7 more days. After that you need a plan.')
  await row.click()
  await expect(page.getByRole('heading', { level: 1, name: 'Kucino Premium' })).toBeVisible()
  await expect(page.locator('main')).toContainText('Free for 7 more days')
  await page.locator('main .circle.back, main a.back').first().click()
  await expect(page.locator('main.page.profile')).toBeVisible()
})
test('after the free days every page asks for a plan, except help, papers and own data', async ({
  browser,
}) => {
  const page = await device(browser, 8)
  for (const address of ['', 'explore', 'planner', 'plan', 'profile', 'dish/masala_dosa']) {
    await page.goto(`${house.url}/#/${address}`)
    await expect(over(page)).toBeVisible()
  }
  for (const address of ['help', 'legal/privacy', 'legal/terms', 'settings/data', 'account']) {
    await page.goto(`${house.url}/#/${address}`)
    await expect(page.locator('main h1')).toBeVisible()
    await expect(over(page)).toBeHidden()
  }
})
for (const dark of [false, true])
  test(`the plan page is easy to read and never too wide, ${dark ? 'dark' : 'light'}`, async ({
    browser,
  }) => {
    const page = await device(browser, 8, dark)
    for (const width of [320, 390, 834, 1440]) {
      await page.setViewportSize({ width, height: 844 })
      await page.goto(`${house.url}/#/explore`)
      await expect(over(page)).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    }
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  })
test('signing in on the way to a plan leads back to it, and a plan that was given opens Kucino', async ({
  browser,
}) => {
  const page = await device(browser, 8)
  await page.goto(`${house.url}/#/explore`)
  await over(page).waitFor()
  await page
    .getByRole('link', { name: /^Sign in/ })
    .or(page.getByRole('button', { name: /^Sign in/ }))
    .first()
    .click()
  await page.getByRole('textbox', { name: 'Email' }).fill(ANA)
  await button(page, 'Send code').click()
  await expect.poll(() => house.supabase.mail.get(ANA)).toBeTruthy()
  await page.getByRole('textbox', { name: 'Code' }).fill(house.supabase.mail.get(ANA) ?? '')
  await button(page, 'Sign in').click()
  await expect(over(page)).toBeVisible()
  // The owner gives this person Premium, or a store says it was bought.
  house.supabase.memory.owner.plans.set(house.supabase.id(ANA) ?? '', { source: 'gift', until: null })
  await page.goto(`${house.url}/#/profile`)
  await page.reload()
  await expect(page.getByRole('link', { name: /Kucino Premium/ })).toContainText('You have it')
  await page.goto(`${house.url}/#/explore`)
  await expect(page.locator('.photo-card').first()).toBeVisible()
})
test('a dish on the stove is finished, whatever day it is', async ({ browser }) => {
  const page = await device(browser, 6)
  await page.goto(`${house.url}/#/`)
  await page.getByRole('button', { name: 'See recipe' }).click()
  await page.getByRole('button', { name: 'Start cooking' }).click()
  const guide = page.getByRole('dialog')
  await guide.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(guide.getByText(/^Step 1 of/)).toBeVisible()
  const recipe = page.url()
  await page.evaluate(
    (first) => localStorage.setItem('kucino-first-day', first),
    String(Date.now() - 8 * DAY),
  )
  await page.goto(`${house.url}/#/explore`)
  await page.reload()
  await expect(over(page)).toBeVisible()
  await page.goto(recipe)
  await expect(over(page)).toBeHidden()
})
test('while no plan is needed the first day is not kept, and the free days begin with the rule', async ({
  browser,
}) => {
  const page = await device(browser, 90)
  const kept = () => page.evaluate(() => localStorage.getItem('kucino-first-day'))
  const heard = () => page.waitForResponse((answer) => answer.url().endsWith('/v1/demo') && answer.ok())
  await page.addInitScript(() => {
    if (localStorage.getItem('forgot-once')) return
    localStorage.setItem('forgot-once', '1')
    localStorage.removeItem('kucino-first-day')
  })
  await page.route('**/v1/demo', async (route) => {
    const answer = await route.fetch()
    const said = JSON.parse(await answer.text())
    said.settings.plans.required = needed
    await route.fulfill({ response: answer, body: JSON.stringify(said) })
  })
  let needed = false
  for (const address of ['', 'profile', 'settings']) {
    const answer = heard()
    await page.goto(`${house.url}/#/${address}`)
    await page.reload()
    await answer
    await expect(page.locator('main h1').first()).toBeAttached()
  }
  expect(await kept()).toBeNull()
  needed = true
  const answer = heard()
  await page.reload()
  await answer
  await page.goto(`${house.url}/#/profile`)
  await expect(page.getByRole('link', { name: /Kucino Premium/ })).toContainText('Free for 7 more days')
  expect(Date.now() - Number(await kept())).toBeLessThan(DAY)
})
