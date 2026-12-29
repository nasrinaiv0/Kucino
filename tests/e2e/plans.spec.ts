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

/** The App Store as the iPhone app speaks for it. The price texts are invented. */
const OFFERS = [
  { plan: 'yearly', price: '¤ 9.87', period: 'year', title: 'Made-up yearly' },
  { plan: 'monthly', price: '¤ 1.23', period: 'month', title: 'Made-up monthly' },
]
async function inIPhone(page: Page) {
  await page.addInitScript((plans) => {
    const orders: unknown[] = []
    const shop = {
      postMessage(order: { do: string }) {
        orders.push(order)
        const detail = { plans }
        if (order.do === 'plans') setTimeout(() => dispatchEvent(new CustomEvent('kucino-shop', { detail })))
      },
    }
    const messageHandlers = { shop, shell: { postMessage() {} } }
    Object.defineProperty(window, 'webkit', { value: { messageHandlers } })
    Object.defineProperty(window, 'shopOrders', { value: orders })
  }, OFFERS)
}
test('beside the button to buy stand the plan, its price, how it ends, and every paper Apple asks for', async ({
  browser,
}) => {
  const page = await device(browser, 2)
  await inIPhone(page)
  await page.goto(`${house.url}/#/premium`)
  const body = page.locator('.plan-body')
  const line = body.locator('.plan-terms')
  await expect(line).toContainText('Kucino Premium · Yearly')
  await expect(line).toContainText('¤ 9.87 every year. Renews by itself until you cancel.')
  await body.getByRole('radio', { name: /Monthly/ }).check()
  await expect(line).toContainText('Kucino Premium · Monthly')
  await expect(line).toContainText('¤ 1.23 every month')
  await expect(button(page, 'Restore purchase')).toBeVisible()
  const paper = (name: string) => body.getByRole('link', { name, exact: true })
  await expect(paper('Apple’s Terms of Use (EULA)')).toHaveAttribute(
    'href',
    'https://www.apple.com/legal/internet-services/itunes/appstore/dev/stdeula/',
  )
  for (const width of [320, 390, 834]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  for (const [name, title] of [
    ['Terms of Use', 'Terms of use'],
    ['Privacy Policy', 'Privacy policy'],
  ] as const) {
    await page.goto(`${house.url}/#/premium`)
    await paper(name).click()
    await expect(page.locator('main h1')).toHaveText(title)
  }
})
test('in a browser the terms and the policy are there too, and Apple’s agreement is not', async ({
  browser,
}) => {
  const page = await device(browser, 2)
  await page.goto(`${house.url}/#/premium`)
  await expect(page.getByRole('link', { name: 'Terms of Use', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Privacy Policy', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: /EULA/ })).toHaveCount(0)
})
test('whoever deletes an account while a plan runs is told that the store goes on charging', async ({
  browser,
}) => {
  const page = await device(browser, 2)
  await inIPhone(page)
  await page.goto(`${house.url}/#/account`)
  await page.getByRole('textbox', { name: 'Email' }).fill(ANA)
  await button(page, 'Send code').click()
  await expect.poll(() => house.supabase.mail.get(ANA)).toBeTruthy()
  await page.getByRole('textbox', { name: 'Code' }).fill(house.supabase.mail.get(ANA) ?? '')
  await button(page, 'Sign in').click()
  const warning = page.getByText('This does not cancel your plan.')
  const open = async () => {
    await page.goto(`${house.url}/#/account`)
    await page.reload()
    await button(page, 'Delete my account').click()
    await expect(page.getByRole('dialog')).toBeVisible()
  }
  await expect(page.getByRole('link', { name: `Account ${ANA}` })).toBeVisible()
  await open()
  await expect(warning).toHaveCount(0)
  const until = new Date(Date.now() + 20 * DAY).toISOString()
  const id = house.supabase.id(ANA) ?? ''
  house.supabase.memory.owner.plans.set(id, { source: 'apple', until })
  await open()
  await expect(warning).toBeVisible()
  // The same way out stands in the account itself, behind the sheet.
  const manage = page.getByRole('dialog').getByRole('button', { name: 'Manage plan', exact: true })
  await manage.click()
  expect(await page.evaluate(() => Reflect.get(window, 'shopOrders'))).toContainEqual({ do: 'manage' })
  // Bought at the other store: nothing here can end it, so there is no button.
  house.supabase.memory.owner.plans.set(id, { source: 'google', until })
  await open()
  await expect(warning).toBeVisible()
  await expect(manage).toHaveCount(0)
})
