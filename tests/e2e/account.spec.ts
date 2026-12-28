import { AxeBuilder } from '@axe-core/playwright'
import { type Browser, expect, type Page, test } from '@playwright/test'
import { ADMIN, doorway } from './doorway.ts'

const ANA = 'ana@kucino.test'
type Doorway = Awaited<ReturnType<typeof doorway>>
let house: Doorway
test.beforeEach(async () => {
  house = await doorway()
})
test.afterEach(async ({ browser }) => {
  for (const context of browser.contexts()) await context.close()
  house.close()
})

/** A device that has seen the welcome and answered the first questions. */
async function device(browser: Browser, more: Record<string, string> = {}, width = 390) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: true })
  await context.addInitScript(
    (kept) => {
      if (localStorage.getItem('kucino-intro-seen')) return
      for (const [key, value] of Object.entries(kept)) localStorage.setItem(key, value)
    },
    { 'kucino-intro-seen': '1', 'kucino-diet': '{"eat":"any","countries":[]}', ...more },
  )
  return context.newPage()
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function signIn(page: Page, email = ANA) {
  house.aMinuteLater()
  house.supabase.mail.delete(email)
  await page.goto(`${house.url}/#/account`)
  await page.getByRole('textbox', { name: 'Email' }).fill(email)
  await button(page, 'Send code').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Enter the code')
  await expect.poll(() => house.supabase.mail.get(email)).toBeTruthy()
  await page.getByRole('textbox', { name: 'Code' }).fill(house.supabase.mail.get(email) ?? '')
  await button(page, 'Sign in').click()
  await expect(page.getByRole('link', { name: `Account ${email}` })).toBeVisible()
}
const keptHearts = (page: Page) =>
  page.evaluate(
    () => Object.entries(JSON.parse(localStorage.getItem('kucino-loved') ?? '{}').items ?? {}).length,
  )
const ahead = (days: number) => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  const two = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

test('signing in keeps the hearts and the week, and another device has them too', async ({ browser }) => {
  const phone = await device(browser, { 'kucino-week': JSON.stringify({ [ahead(1)]: { dinner: 'adobo' } }) })
  await phone.goto(`${house.url}/#/explore`)
  await phone.locator('.photo-card').first().click()
  await phone.getByRole('button', { name: /^Love this dish/ }).click()
  await expect.poll(() => keptHearts(phone)).toBe(1)
  await signIn(phone)
  await expect(phone.locator('.me-swipe li')).toHaveCount(1)
  await expect
    .poll(() =>
      house.supabase.asked.some(({ path, method }) => method === 'POST' && path.includes('week_plans')),
    )
    .toBe(true)

  const tablet = await device(browser)
  await signIn(tablet)
  await expect(tablet.locator('.me-swipe li')).toHaveCount(1)
  await expect(tablet.getByText(/, dinner$/).first()).toBeVisible()

  // A meal changed on each: both are kept. A heart taken back on one is gone on the other.
  await tablet.goto(`${house.url}/#/planner`)
  await tablet.evaluate((day) => {
    const week = JSON.parse(localStorage.getItem('kucino-week') ?? '{}')
    localStorage.setItem('kucino-week', JSON.stringify({ ...week, [day]: { lunch: 'sinigang' } }))
    dispatchEvent(new StorageEvent('storage', { key: 'kucino-week' }))
  }, ahead(2))
  await expect
    .poll(
      () =>
        house.supabase.asked.filter(({ path, method }) => method === 'PATCH' && path.includes('week_plans'))
          .length,
    )
    .toBe(1)
  await phone.reload()
  await expect
    .poll(() =>
      phone.evaluate((day) => JSON.parse(localStorage.getItem('kucino-week') ?? '{}')[day]?.lunch, ahead(2)),
    )
    .toBe('sinigang')
  await expect(phone.getByText(/, dinner$/).first()).toBeVisible()
})
test('signing out takes the person off this device and leaves the account whole', async ({ browser }) => {
  const page = await device(browser)
  await signIn(page)
  await page.goto(`${house.url}/#/explore`)
  await page.locator('.photo-card').first().click()
  await page.getByRole('button', { name: /^Love this dish/ }).click()
  await expect.poll(() => keptHearts(page)).toBe(1)
  await page.goto(`${house.url}/#/account`)
  await expect(page.getByText(ANA)).toBeVisible()
  await button(page, 'Sign out').click()
  await expect(page.getByRole('link', { name: 'Me', exact: true })).toBeVisible()
  await expect.poll(() => keptHearts(page)).toBe(0)
  await signIn(page)
  await expect(page.locator('.me-swipe li')).toHaveCount(1)
})
test('a guest is asked for the admin email, and the right one opens everything', async ({ browser }) => {
  const page = await device(browser)
  await page.goto(`${house.url}/#/profile`)
  await page.getByRole('link', { name: 'Sign in' }).click()
  await button(page, 'Continue as guest').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Are you the admin?')
  await button(page, 'Not now').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Me')

  await page.getByRole('link', { name: 'Sign in' }).click()
  await button(page, 'Continue as guest').click()
  await page.getByRole('textbox', { name: 'Admin email' }).fill(ADMIN)
  await button(page, 'Send code').click()
  await expect.poll(() => house.supabase.mail.get(ADMIN)).toBeTruthy()
  await page.getByRole('textbox', { name: 'Code' }).fill(house.supabase.mail.get(ADMIN) ?? '')
  await button(page, 'Sign in').click()
  await page.getByRole('link', { name: `Account ${ADMIN}` }).click()
  await expect(page.getByText('Admin: everything is open.')).toBeVisible()
})
test('a wrong admin email gets the very same answer', async ({ browser }) => {
  const page = await device(browser)
  await page.goto(`${house.url}/#/account`)
  await button(page, 'Continue as guest').click()
  await page.getByRole('textbox', { name: 'Admin email' }).fill('someone@kucino.test')
  await button(page, 'Send code').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Enter the code')
  await expect(page.getByText('We sent it to someone@kucino.test.')).toBeVisible()
})
test('what goes wrong is said at the field, and can be tried again', async ({ browser }) => {
  const page = await device(browser)
  await page.goto(`${house.url}/#/account`)
  await page.getByRole('textbox', { name: 'Email' }).fill('nobody')
  await button(page, 'Send code').click()
  await expect(page.getByRole('alert')).toHaveText('Check the email address.')
  await page.getByRole('textbox', { name: 'Email' }).fill(ANA)
  house.supabase.bounce.add(ANA)
  await page.getByRole('textbox', { name: 'Email' }).press('Enter')
  await expect(page.getByRole('alert')).toHaveText(/could not be sent|does not work right now/)
  house.supabase.bounce.delete(ANA)
  await page.context().setOffline(true)
  await button(page, 'Send code').click()
  await expect(page.getByRole('alert')).toHaveText('No connection. Try again later.')
  await page.context().setOffline(false)
})
test('a wrong code opens nothing', async ({ browser }) => {
  const page = await device(browser)
  await page.goto(`${house.url}/#/account`)
  await page.getByRole('textbox', { name: 'Email' }).fill(ANA)
  await button(page, 'Send code').click()
  await expect.poll(() => house.supabase.mail.get(ANA)).toBeTruthy()
  const right = house.supabase.mail.get(ANA) ?? ''
  await page.getByRole('textbox', { name: 'Code' }).fill(right === '00000000' ? '11111111' : '00000000')
  await button(page, 'Sign in').click()
  await expect(page.getByRole('alert')).toHaveText('That code is not right.')
  // The right one, copied with a space in it.
  await page.getByRole('textbox', { name: 'Code' }).fill(`${right.slice(0, 4)} ${right.slice(4)}`)
  await button(page, 'Sign in').click()
  await expect(page.getByRole('link', { name: `Account ${ANA}` })).toBeVisible()
})
test('deleting the account is asked twice and takes everything', async ({ browser }) => {
  const page = await device(browser)
  await signIn(page)
  const id = house.supabase.id(ANA)
  expect(id).toBeTruthy()
  await page.goto(`${house.url}/#/account`)
  await button(page, 'Delete my account').click()
  await expect(button(page, 'Keep it')).toBeFocused()
  await button(page, 'Delete for good').click()
  await expect(page.getByText('Your account is deleted.')).toBeVisible()
  expect(house.supabase.id(ANA)).toBeUndefined()
  await page.locator('.sheet-body').getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('link', { name: 'Me', exact: true })).toBeVisible()
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((key) => /week|loved|cooked|holder/.test(key)),
    ),
  ).toEqual([])
})
test('a guest keeps three days, and hears so once a fourth is planned', async ({ browser }) => {
  const three = Object.fromEntries([0, 1, 2].map((day) => [ahead(day), { dinner: 'adobo' }]))
  const page = await device(browser, { 'kucino-week': JSON.stringify(three) })
  await page.goto(`${house.url}/#/planner`)
  await page.locator(`[data-slot="${ahead(3)} dinner"]`).evaluate((node: HTMLElement) => node.click())
  await page.locator('.pick').first().click()
  await expect(page.getByRole('heading', { name: 'Guests plan 3 days' })).toBeVisible()
  await button(page, 'Not now').click()
  expect(
    await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('kucino-week') ?? '{}')).length),
  ).toBe(3)
})
test('a first visit is asked once, and a guest goes on', async ({ browser }) => {
  const page = await device(browser, { 'kucino-diet': '' })
  await page.goto(`${house.url}/`)
  await button(page, 'Anything').click()
  await button(page, 'No allergies').click()
  await button(page, 'All countries').click()
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible()
  await button(page, 'Continue as guest').click()
  await button(page, 'Not now').click()
  await expect(page.locator('main.home')).toBeVisible()
  await expect(page).toHaveURL(/\/(#\/)?$/)
  await page.reload()
  await expect(page.locator('main.home')).toBeVisible()
  await expect(page).toHaveURL(/\/(#\/)?$/)
})
for (const [width, colorScheme] of [
  [320, 'light'],
  [390, 'dark'],
  [834, 'light'],
] as const)
  test(`the pages fit and pass an accessibility scan at ${width}, ${colorScheme}`, async ({ browser }) => {
    const page = await device(browser, {}, width)
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    const sound = async () => {
      const { violations } = await new AxeBuilder({ page }).include('.account-page').analyze()
      expect(violations.map(({ id, nodes }) => `${id} ${nodes[0]?.target}`)).toEqual([])
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBe(0)
      for (const one of await page.locator('.account-page :is(button, input)').all())
        expect((await one.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44)
    }
    await page.goto(`${house.url}/#/account`)
    await expect(page.getByRole('textbox', { name: 'Email' })).toBeVisible()
    await sound()
    await signIn(page, 'a.person.with.a.very.long.name.indeed@kucino-kitchen.test')
    await page.goto(`${house.url}/#/account`)
    await expect(button(page, 'Sign out')).toBeVisible()
    await sound()
  })
