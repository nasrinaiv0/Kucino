/**
 * The owner site in a browser, before the real server, with the real tables and functions
 * (supabase/migrations) on a throwaway Postgres. Only invented people. Sign-in is the stand-in's.
 */
import { AxeBuilder } from '@axe-core/playwright'
import { type Browser, expect, type Page, test } from '@playwright/test'
import { totp } from '../integration/supabase.ts'
import { installed, postgres } from '../storage/cluster.ts'
import { kept, owner, ownerNew, PASSWORD, purchased, setupOf, swept } from '../storage/console.ts'
import { doorway } from './doorway.ts'

const ME = 'owner@example.com'
const ANA = 'ana@example.com'
const BEN = 'ben@example.com'
const { psql, begin, end } = postgres()
let house: Awaited<ReturnType<typeof doorway>>

test.skip(!installed, 'Postgres is not installed here, so the owner site was NOT tested')
test.beforeAll(begin)
test.afterAll(end)
test.beforeEach(async () => {
  house = await doorway({}, kept(psql))
  owner(house.supabase, psql, ME)
})
test.afterEach(async ({ browser }) => {
  for (const context of browser.contexts()) await context.close()
  house.close()
  swept(psql)
})

type Look = { width?: number; height?: number; colorScheme?: 'light' | 'dark' }
/** A browser at the owner site. Whatever its rules refuse, or breaks, fails the test. */
async function open(
  browser: Browser,
  { width = 390, height = 844, colorScheme = 'light' }: Look = {},
  at = '',
) {
  const context = await browser.newContext({
    viewport: { width, height },
    colorScheme,
    hasTouch: width < 900,
  })
  const page = await context.newPage()
  page.on('pageerror', (error) => {
    throw error
  })
  page.on('console', (said) => {
    if (/Content Security Policy|Refused to/.test(said.text())) throw new Error(said.text())
  })
  await page.goto(`${house.url}/owner/${at}`)
  return page
}
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const title = (page: Page) => page.getByRole('heading', { level: 1 })
const code = () => totp(house.supabase.factors(ME).at(-1)?.secret ?? '')
async function password(page: Page, word = PASSWORD, setup = '') {
  await page.getByLabel('Email address').fill(ME)
  await page.getByLabel('Password').fill(word)
  if (setup) {
    const first = page.getByText('First time, or a new phone?')
    if (!(await page.getByLabel('Set-up code').isVisible())) await first.click()
    await page.getByLabel('Set-up code').fill(setup)
  }
  await button(page, 'Sign in').click()
}
const seated = () => psql(`select count(*) from private.owners where factor is not null`).trim() === '1'
/** All the way in, whatever the page was opened at. */
async function enter(page: Page) {
  await password(page, PASSWORD, seated() ? '' : setupOf(ME))
  await expect(title(page)).toHaveText(/^(Your code|Set up your code)$/)
  if ((await title(page).textContent()) === 'Set up your code')
    await expect(page.locator('.qr')).toBeVisible()
  await page.getByLabel('Code', { exact: true }).fill(code())
  await expect(page.getByRole('navigation')).toBeVisible()
}
const person = (email: string) => house.supabase.make(email, 'their own password')
const bought = (id: string, source: 'apple' | 'google') => purchased(psql, id, source, '2027-07-17T12:00:00Z')
const written = (section: string): unknown => {
  const found = psql(`select value from private.settings where section = '${section}'`).trim()
  return found ? JSON.parse(found) : null
}
const count = (sql: string) => Number(psql(sql).trim())

test('the first time an authenticator is set up, and from then on its code is asked', async ({ browser }) => {
  const page = await open(browser)
  await password(page, 'not the password')
  await expect(page.getByRole('status').first()).toHaveText('The sign-in did not work.')
  await expect(page.getByLabel('Password')).toHaveValue('')
  // The right password alone opens nothing before the owner has sat down, and says nothing else.
  await expect(page.getByLabel('Set-up code')).toBeHidden()
  await password(page)
  await expect(page.getByRole('status').first()).toHaveText('The sign-in did not work.')
  expect(house.supabase.factors(ME)).toEqual([])
  // Neither does a set-up code that is not the one the database gave.
  await password(page, PASSWORD, 'aaaa')
  await expect(page.getByLabel('Set-up code')).toHaveValue('AAAA')
  await expect(page.getByRole('status').first()).toHaveText('The set-up code has twelve letters and digits.')
  await password(page, PASSWORD, 'AAAA-BBBB-CCCC')
  await expect(page.getByRole('status').first()).toHaveText(
    'The sign-in did not work. A set-up code works for 30 minutes and a few tries.',
  )
  // Typed as people type it: small, without the lines.
  await password(page, PASSWORD, setupOf(ME).toLowerCase().replaceAll('-', ''))
  await expect(page.getByLabel('Set-up code')).toHaveValue(setupOf(ME))
  await expect(title(page)).toHaveText('Set up your code')
  const picture = page.getByRole('img', { name: 'QR code for your authenticator app' })
  await expect(picture).toHaveAttribute('src', /^data:image\/svg\+xml/)
  expect(await picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  const secret = house.supabase.factors(ME)[0]?.secret ?? 'none'
  expect((await page.locator('.secret').textContent())?.replaceAll(' ', '')).toBe(secret)
  const field = page.getByLabel('Code', { exact: true })
  await expect(field).toHaveAttribute('autocomplete', 'one-time-code')
  await field.fill(code() === '000000' ? '111111' : '000000')
  await expect(page.getByText('That code did not work. Wait for the next one.')).toBeVisible()
  await field.fill(code())
  await expect(title(page)).toHaveText('People')
  // Still in after the page is loaded again.
  await page.reload()
  await expect(title(page)).toHaveText('People')
  await button(page, 'Your sign-in').click()
  await button(page, 'Leave').click()
  await expect(title(page)).toHaveText('Kucino owner')
  await page.reload()
  await expect(title(page)).toHaveText('Kucino owner')
  // The second time there is no picture and no key any more, only the code. The set-up code is spent.
  expect(seated()).toBe(true)
  await password(page, PASSWORD, setupOf(ME))
  await expect(title(page)).toHaveText('Your code')
  await expect(page.locator('.qr, .secret')).toHaveCount(0)
  await page.getByLabel('Code', { exact: true }).fill(code())
  await expect(title(page)).toHaveText('People')
  // A new phone: a new set-up code unseats, the old authenticator is taken away, and a new one is set up.
  await button(page, 'Your sign-in').click()
  await button(page, 'Leave').click()
  house.supabase.unfactor(ME)
  const again = ownerNew(psql, ME)
  await password(page)
  await expect(page.getByRole('status').first()).toHaveText('The sign-in did not work.')
  await password(page, PASSWORD, again)
  await expect(title(page)).toHaveText('Set up your code')
  await expect(page.locator('.qr')).toBeVisible()
  await page.getByLabel('Code', { exact: true }).fill(code())
  await expect(title(page)).toHaveText('People')
  expect(seated()).toBe(true)
})
test('Premium is given for a month and ended, and the history says both', async ({ browser }) => {
  const ana = person(ANA)
  person(BEN)
  const page = await open(browser)
  await enter(page)
  await page.getByRole('searchbox').fill('an')
  await expect(page.getByRole('link', { name: BEN })).toHaveCount(0)
  await page.getByRole('link', { name: ANA }).click()
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(ANA)
  await button(page, 'Give Premium').click()
  const sheet = page.getByRole('dialog', { name: 'Give Premium' })
  await sheet.getByText('Until a day').click()
  await sheet.getByRole('button', { name: 'Give Premium' }).click()
  await expect(sheet.getByText('Choose a day that is still to come.')).toBeVisible()
  await sheet.getByText('A month').click()
  await expect(sheet.getByText(/^Until \d+ \w+ \d{4}$/)).toBeVisible()
  await sheet.getByRole('button', { name: 'Give Premium' }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByText(/^A gift, until /)).toBeVisible()
  const days = `select round(extract(epoch from until - now()) / 86400) from private.plans where user_id = '${ana}'`
  expect(count(days)).toBeGreaterThanOrEqual(28)
  expect(count(days)).toBeLessThanOrEqual(32)
  // The end can be changed from the menu, also to none.
  await button(page, 'More').click()
  await button(page, 'Change the end').click()
  await page.getByRole('dialog').getByText('No end').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Change the end' }).click()
  await expect(page.getByText('A gift, with no end.')).toBeVisible()
  await button(page, 'End Premium').click()
  await page.getByRole('dialog').getByRole('button', { name: 'End Premium' }).click()
  await expect(button(page, 'Give Premium')).toBeVisible()
  expect(count('select count(*) from private.plans')).toBe(0)
  await page.getByRole('link', { name: 'History' }).click()
  await expect(page.locator('.log li')).toHaveCount(3)
  await expect(page.locator('.log li').first()).toContainText(`Premium of ${ANA} ended`)
  await expect(page.locator('.log li').nth(1)).toContainText(`Premium given to ${ANA} with no end`)
  await expect(page.locator('.log li').nth(2)).toContainText(/given to ana@example.com until \d+ \w+/)
})
test('a plan from a store has no button, and neither it nor an owner can be deleted', async ({ browser }) => {
  bought(person(ANA), 'apple')
  bought(person(BEN), 'google')
  const page = await open(browser)
  await enter(page)
  for (const [who, store] of [
    [ANA, 'the App Store'],
    [BEN, 'Google Play'],
  ]) {
    await page.getByRole('link', { name: who }).click()
    await expect(
      page.getByText(`Bought in ${store}, paid until 17 July 2027. It can only be changed there.`),
    ).toBeVisible()
    await expect(page.locator('.beside button')).toHaveCount(0)
    await page.goBack()
  }
  await page.getByRole('link', { name: ME }).click()
  await expect(page.getByText('Owner of Kucino')).toBeVisible()
  await expect(button(page, 'More')).toHaveCount(0)
})
test('a person is deleted only once their address was typed', async ({ browser }) => {
  const ana = person(ANA)
  const page = await open(browser)
  await enter(page)
  await page.getByRole('link', { name: ANA }).click()
  await button(page, 'More').click()
  await button(page, 'Delete this person').click()
  const sheet = page.getByRole('dialog', { name: 'Delete this person?' })
  const go = sheet.getByRole('button', { name: 'Delete for good' })
  await expect(go).toBeDisabled()
  await sheet.getByLabel('Type the address').fill('anna@example.com')
  await expect(go).toBeDisabled()
  await page.keyboard.press('Enter')
  expect(count(`select count(*) from auth.users where id = '${ana}'`)).toBe(1)
  await sheet.getByLabel('Type the address').fill('ANA@example.com')
  await go.click()
  await expect(title(page)).toHaveText('People')
  await expect(page.getByRole('link', { name: ANA })).toHaveCount(0)
  expect(count(`select count(*) from auth.users where id = '${ana}'`)).toBe(0)
  await page.goto(`${house.url}/owner/#people/${ana}`)
  await expect(page.getByText('This person is no longer in Kucino.')).toBeVisible()
})
test('every group of the settings is written, and read back after a new start', async ({ browser }) => {
  const page = await open(browser, {}, '#settings')
  await enter(page)
  await expect(title(page)).toHaveText('Settings')
  const videos = page.getByRole('switch', { name: 'Videos' })
  await videos.click()
  await page.getByRole('switch', { name: 'Steam' }).click()
  await expect(videos).toHaveAttribute('aria-checked', 'false')
  await expect.poll(() => written('parts')).toMatchObject({ videos: false, steam: false, chat: true })

  const saved = page.getByRole('textbox', { name: 'Saved dishes' })
  const before = count('select count(*) from private.owner_log')
  for (let n = 0; n < 3; n++) await button(page, 'More: Saved dishes').click()
  await expect(saved).toHaveValue('23')
  await expect.poll(() => written('limits')).toEqual({ hearts: 23, days: 3 })
  // Three presses were one change.
  expect(count('select count(*) from private.owner_log')).toBe(before + 1)
  await button(page, 'No limit: Planned days').click()
  await expect.poll(() => written('limits')).toEqual({ hearts: 23, days: null })
  await saved.fill('9000')
  await saved.press('Enter')
  await expect(saved).toHaveValue('500')

  await page.getByText('Olive', { exact: true }).click()
  await page.getByText('Dark', { exact: true }).click()
  await expect.poll(() => written('look')).toEqual({ palette: 'olive', theme: 'dark' })

  await expect(button(page, 'Save')).toHaveCount(0)
  await page.getByLabel('English').fill('New: 12 dishes from Vietnam')
  await page.getByLabel('Italian').fill('Novità')
  await expect(page.locator('.preview')).toHaveText('Novità')
  await page.getByLabel('Last day', { exact: true }).fill('2099-01-31')
  await button(page, 'Save').click()
  await expect(button(page, 'Save')).toHaveCount(0)
  expect(written('notice')).toEqual({
    en: 'New: 12 dishes from Vietnam',
    fil: '',
    it: 'Novità',
    until: '2099-01-31',
  })

  await button(page, /^Hidden/).click()
  await page.getByRole('searchbox', { name: 'Search the menu' }).fill('sinigang')
  await page.getByRole('dialog').locator('.found .row').first().click()
  await button(page, 'Save').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await button(page, /^Chef’s picks/).click()
  const picks = page.getByRole('dialog')
  for (const dish of ['Adana Kebap', 'Adas Polo', 'Affogato'])
    await picks.locator('.found').getByRole('button', { name: dish, exact: true }).click()
  await picks.getByRole('button', { name: 'Earlier: Affogato' }).click()
  await picks.getByRole('button', { name: 'Take out: Adana Kebap' }).click()
  await expect(picks.locator('.chosen .row-name')).toHaveText(['Affogato', 'Adas Polo'])
  await button(page, 'Save').click()
  await expect(picks).toHaveCount(0)
  expect(written('dishes')).toMatchObject({
    picks: ['affogato', 'adas-polo'].map((id) => expect.stringMatching(id.replace('-', '.'))),
  })
  await expect(button(page, /^Chef’s picks/)).toContainText('2 dishes')

  // Nothing was ever bought: the switch goes back, and says when it will work.
  const needed = page.getByRole('switch', { name: 'A plan is needed after the free days' })
  await needed.click()
  await expect(page.getByText('This can be switched on after the first real purchase.')).toBeVisible()
  await expect(needed).toHaveAttribute('aria-checked', 'false')
  await button(page, 'More: Free days').click()
  await expect.poll(() => written('plans')).toEqual({ required: false, freeDays: 8 })
  bought(person(ANA), 'google')
  await needed.click()
  await expect.poll(() => written('plans')).toEqual({ required: true, freeDays: 8 })

  await expect(page.getByText('Prices are set in the App Store and Google Play.')).toBeVisible()
  await expect(page.getByText(/^Never set here: allergy notices, .*3D models and pictures\.$/)).toBeVisible()
  await page.reload()
  await expect(videos).toHaveAttribute('aria-checked', 'false')
  await expect(saved).toHaveValue('500')
  await expect(button(page, 'No limit: Planned days')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('radio', { name: 'Olive' })).toBeChecked()
  await expect(page.getByLabel('English')).toHaveValue('New: 12 dishes from Vietnam')
  await expect(needed).toHaveAttribute('aria-checked', 'true')
})
test('a stepper that was just pressed is saved although the page is left at once', async ({ browser }) => {
  const page = await open(browser, {}, '#settings')
  await enter(page)
  await button(page, 'Fewer: Saved dishes').click()
  await page.getByRole('link', { name: 'History' }).click()
  await expect.poll(() => written('limits')).toEqual({ hearts: 19, days: 3 })
})
test('what somebody else changed is shown, and what was typed stays', async ({ browser }) => {
  const page = await open(browser, {}, '#settings')
  await enter(page)
  const elsewhere = (section: string, value: object) =>
    psql(`insert into private.settings (section, value) values ('${section}', '${JSON.stringify(value)}')
      on conflict (section) do update set value = excluded.value, revision = private.settings.revision + 1`)
  await page.getByLabel('English').fill('Mine')
  elsewhere('notice', { en: 'Theirs', fil: '', it: '', until: null })
  await button(page, 'Save').click()
  await expect(page.getByText(/changed somewhere else\. There now: “Theirs”/)).toBeVisible()
  await expect(page.getByLabel('English')).toHaveValue('Mine')
  expect(written('notice')).toMatchObject({ en: 'Theirs' })
  await button(page, 'Save').click()
  await expect.poll(() => written('notice')).toMatchObject({ en: 'Mine' })
  // A switch shows how it is now.
  elsewhere('look', { palette: 'mono', theme: 'light' })
  await page.getByText('Dark', { exact: true }).click()
  await expect(page.getByText('This was changed somewhere else. This is how it is now.')).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Mono' })).toBeChecked()
  await expect(page.getByRole('radio', { name: 'Light' })).toBeChecked()
})
test('when the hour is over the page asked for is kept', async ({ browser }) => {
  const page = await open(browser, {}, '#settings')
  await page.clock.install()
  await enter(page)
  await expect(title(page)).toHaveText('Settings')
  house.anHourLater()
  await page.getByRole('link', { name: 'History' }).click()
  await expect(page.getByText('Your hour is over. Sign in again.')).toBeVisible()
  expect(page.url()).toContain('#history')
  house.supabase.life = 7200
  await enter(page)
  await expect(title(page)).toHaveText('History')
  // And by the page's own clock, with nothing pressed at all.
  await page.clock.fastForward('01:00:01')
  await expect(page.getByText('Your hour is over. Sign in again.')).toBeVisible()
  expect(page.url()).toContain('#history')
})
test('no answer is said plainly, and trying again helps', async ({ browser }) => {
  person(ANA)
  const page = await open(browser)
  await enter(page)
  await page.route('**/owner/v1/log', (route) => route.abort())
  await page.getByRole('link', { name: 'History' }).click()
  await expect(page.getByText('No connection. Try again.')).toBeVisible()
  await page.unroute('**/owner/v1/log')
  await button(page, 'Try again').click()
  await expect(page.getByText('Nothing yet')).toBeVisible()
  await page.getByRole('link', { name: 'People' }).click()
  await page.getByRole('searchbox').fill('zz')
  await expect(page.getByText('No address begins with “zz”.')).toBeVisible()
  // Leaving that did not reach the server is not called leaving.
  await page.route('**/owner/v1/leave', (route) => route.abort())
  await button(page, 'Your sign-in').click()
  await button(page, 'Leave').click()
  await expect(page.getByText('You are still signed in. Try again.')).toBeVisible()
  await expect(title(page)).toHaveText('People')
})
for (const colorScheme of ['light', 'dark'] as const)
  for (const width of [320, 390, 834, 1440])
    test(`every page reads well at ${width} in the ${colorScheme}`, async ({ browser }) => {
      const ana = person('a.very.long.address.of.somebody@a-long-name-of-a-house.example.com')
      psql(`insert into private.plans (user_id, source) values ('${ana}', 'gift')`)
      const page = await open(browser, { width, colorScheme })
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      const sound = async (what: string) => {
        const found = await new AxeBuilder({ page }).analyze()
        expect(found.violations.map(({ id, nodes }) => [what, id, nodes[0]?.html])).toEqual([])
        const { wide, small } = await page.evaluate(() => ({
          wide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          small: [
            ...document.querySelectorAll<HTMLElement>(
              'button, a, summary, input:not(.unseen), label:has(> .unseen)',
            ),
          ]
            .filter((one) => one.checkVisibility() && one.getBoundingClientRect().height < 44)
            .map((one) => one.outerHTML.slice(0, 90)),
        }))
        expect(wide, `${what} is too wide`).toBeLessThanOrEqual(0)
        expect(small, what).toEqual([])
      }
      await sound('sign in')
      await page.getByText('First time, or a new phone?').click()
      await expect(page.getByLabel('Set-up code')).toBeVisible()
      await sound('sign in, the first time')
      await password(page, PASSWORD, setupOf(ME))
      await expect(page.locator('.qr')).toBeVisible()
      await sound('first code')
      await page.getByLabel('Code', { exact: true }).fill(code())
      await page.getByRole('link', { name: /a\.very/ }).waitFor()
      await sound('people')
      await page.getByRole('link', { name: /a\.very/ }).click()
      await expect(button(page, 'End Premium')).toBeVisible()
      // On a computer and a tablet the list stays beside the person; on a phone the person takes its place.
      await expect(page.getByRole('searchbox')).toBeVisible({ visible: width >= 768 })
      await button(page, 'More').click()
      await sound('a person')
      await button(page, 'Delete this person').click()
      await sound('deleting')
      await page.keyboard.press('Escape')
      await button(page, 'More').click()
      await button(page, 'Change the end').click()
      await sound('giving')
      await page.keyboard.press('Escape')
      await page.getByRole('link', { name: 'Settings' }).click()
      await page.getByLabel('English').fill('Hello')
      await page.getByRole('switch', { name: /A plan is needed/ }).click()
      await expect(page.getByText(/first real purchase/)).toBeVisible()
      await sound('settings')
      await button(page, /^Chef’s picks/).click()
      await page.getByRole('button', { name: 'Adas Polo', exact: true }).click()
      await sound('picking')
      await page.keyboard.press('Escape')
      await button(page, 'More: Saved dishes').click()
      await expect.poll(() => written('limits')).toBeTruthy()
      await page.getByRole('link', { name: 'History' }).click()
      await expect(page.locator('.log li')).toHaveCount(1)
      await sound('history')
      if (width === 1440) {
        await page.setViewportSize({ width: 2560, height: 1200 })
        for (const at of ['History', 'Settings', 'People']) {
          await page.getByRole('link', { name: at }).click()
          await expect(title(page)).toHaveText(at)
          await sound(`${at} at 2560`)
        }
      }
    })
