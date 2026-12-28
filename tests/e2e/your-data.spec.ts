import { readFile } from 'node:fs/promises'
import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { eraseAll, eraseSheet, openData } from './ways.ts'

// Without the worker every request is a real one, so a blocked or lost connection is seen as it is.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' })

const heart = (page: Page) => page.getByRole('button', { name: 'Love this dish' })
const keys = (page: Page) =>
  page.evaluate(() =>
    Object.keys(localStorage)
      .filter((key) => key.startsWith('kucino-'))
      .sort(),
  )
/** Loves adobo and waits until Kucino's server has it too. */
async function love(page: Page) {
  await page.goto('/#/recipe/adobo')
  const kept = page.waitForResponse((reply) => reply.url().includes('/v1/me/bookmarks/') && reply.ok())
  await heart(page).click()
  await kept
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'true')
}
/** How many things the copy for use without a connection holds (apps/mobile/offline/vault.ts). */
const keptOffline = (page: Page) =>
  page.evaluate(async () => {
    const all = await indexedDB.databases()
    if (!all.some(({ name }) => name === 'kucino-offline')) return 0
    return new Promise<number>((resolve, reject) => {
      const opening = indexedDB.open('kucino-offline')
      opening.onerror = () => reject(opening.error)
      opening.onsuccess = () => {
        const count = opening.result.transaction('secure').objectStore('secure').count()
        count.onsuccess = () => {
          opening.result.close()
          resolve(count.result)
        }
      }
    })
  })
/** Every request to Kucino's server from now on, as "DELETE /v1/demo". */
function calls(page: Page) {
  const seen: string[] = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (pathname.startsWith('/v1/')) seen.push(`${request.method()} ${pathname}`)
  })
  return seen
}
/** The first questions, answered as a new device would. */
async function afresh(page: Page) {
  await expect(page.getByRole('heading', { name: 'How do you eat?' })).toBeVisible()
  for (const name of ['Skip', 'No allergies', 'All countries'])
    await page.getByRole('button', { name }).click()
  await expect(page.locator('.ask-screen')).toHaveCount(0)
}

test('"Your data" says in a few lines what is where, and has two things to do', async ({ page }) => {
  await page.goto('/#/settings/data')
  await expect(page).toHaveTitle('Your data · Kucino')
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['On this device', 'On Kucino’s server'])
  const body = page.locator('.data-body')
  await expect(body).toContainText('Your answers, allergies, planner, hearts and cooked dishes.')
  await expect(body).toContainText('Hearts, cooked dishes and cooking in progress, under a random number.')
  // What the old lines left out: the answers travel with a plan, and so do the hour and a country.
  await expect(body).toContainText(
    'Each plan sends what you asked for, your answers and allergies, the hour and',
  )
  // The country is not always that of the time zone (plan/wish.ts, placeOf), so it is not called that.
  await expect(body).toContainText('a country taken from your time zone or language. None of it is kept.')
  await expect(body).toContainText('Kucino never asks where you are.')
  await expect(page.getByText('the country of your device’s time zone')).toHaveCount(0)
  // Two short parts, and no more than three lines in the longer one.
  await expect(body.locator('.data-part p')).toHaveCount(5)
  for (const gone of ['No location', 'are counted', 'stay on this device until'])
    await expect(page.getByText(gone)).toHaveCount(0)
  await expect(body.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute('href', '#/legal/privacy')
  await expect(body.getByRole('button')).toHaveText(['Download a copy', 'Erase my data'])
  // One main button. Erasing is the one red thing, as words on the soft surface.
  await expect(page.locator('main .primary')).toHaveCount(1)
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => `${v.id} ${v.nodes[0]?.target}`)).toEqual([])
})

test('a copy of my data is one file with names that can be read, from this device and from the server', async ({
  page,
}) => {
  await love(page)
  await openData(page)
  const coming = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download a copy' }).click()
  const file = await coming
  await expect(page.locator('.toast')).toHaveText('Download started')
  const today = new Date().toISOString().slice(0, 10)
  expect(file.suggestedFilename()).toBe(`kucino-my-data-${today}.json`)
  const copy = JSON.parse(await readFile(await file.path(), 'utf8'))
  expect(Object.keys(copy)).toEqual([
    'about',
    'made',
    'app',
    'onThisDevice',
    'onKucinosServer',
    'notInThisFile',
  ])
  expect(Math.abs(Date.now() - Date.parse(copy.made))).toBeLessThan(120_000)
  expect(copy.app).toMatch(/^Kucino \d+\.\d+\.\d+ \([0-9a-f]{7}\+?\)$/)
  expect(copy.onThisDevice['How you eat and countries you love']).toEqual({ eat: 'any', countries: [] })
  expect(JSON.stringify(copy.onThisDevice['Dishes you love'])).toContain('adobo')
  // No name of the storage is left for the person to puzzle over.
  expect(Object.keys(copy.onThisDevice).filter((name) => name.startsWith('kucino-'))).toEqual([])
  expect(copy.onKucinosServer['Your random number']).toMatch(/^[\w-]{8,}$/)
  expect(copy.onKucinosServer['Dishes you love']).toEqual([expect.objectContaining({ recipeId: 'adobo' })])
  expect(copy.onKucinosServer['Dishes you cooked']).toEqual([])
  expect(copy.onKucinosServer['Cooking in progress']).toEqual([])
  expect(copy.notInThisFile.join(' ')).toContain('cookie')
})

test('with the server out of reach the copy still comes, and says what it lacks', async ({ page }) => {
  await love(page)
  await openData(page)
  await page.route('**/v1/me/**', (route) => route.abort())
  const coming = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download a copy' }).click()
  const copy = JSON.parse(await readFile(await (await coming).path(), 'utf8'))
  await expect(page.locator('.toast')).toHaveText(
    'Kucino’s server could not be reached. The copy holds what is on this device.',
  )
  expect(copy.onKucinosServer).toBe('Kucino’s server could not be reached when this copy was made.')
  expect(JSON.stringify(copy.onThisDevice['Dishes you love'])).toContain('adobo')
})

test('in the phone app the copy is shared, and where that cannot be done it is shown with a button to copy it', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/#/settings/data')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your data')
  // The Android app marks the page so. Its web view cannot save a file.
  await page.evaluate(() => {
    document.documentElement.dataset.phone = 'android'
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true })
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async ({ files }: ShareData) => {
        document.body.dataset.shared = `${files?.[0]?.name} ${files?.[0]?.type}`
      },
    })
  })
  await page.getByRole('button', { name: 'Download a copy' }).click()
  await expect(page.locator('body')).toHaveAttribute(
    'data-shared',
    /^kucino-my-data-\d{4}-\d\d-\d\d\.json application\/json$/,
  )
  await expect(page.locator('dialog')).toHaveCount(0)
  // No way to share: the text itself, and one press to take it along.
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => false }),
  )
  await page.getByRole('button', { name: 'Download a copy' }).click()
  const sheet = page.getByRole('dialog', { name: 'Your copy' })
  await expect(sheet.locator('.copy-text')).toContainText('"about": "A copy of what Kucino holds about you.')
  await sheet.getByRole('button', { name: 'Copy', exact: true }).click()
  await expect(page.locator('.toast')).toHaveText('Copied')
  const taken = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()))
  expect(taken.onThisDevice['How you eat and countries you love']).toEqual({ eat: 'any', countries: [] })
})

test('the sheet before erasing says what goes and what stays, and "Keep it" is the safe way out', async ({
  page,
}) => {
  await love(page)
  const before = await keys(page)
  const sheet = await eraseSheet(page)
  await expect(sheet).toContainText('This goes: your answers, allergies, planner, hearts, cooked dishes')
  await expect(sheet).toContainText('This stays: your language and the look you chose.')
  await expect(sheet).toContainText('This cannot be undone.')
  await expect(sheet.getByRole('button')).toHaveText(['', 'Keep it', 'Erase it'])
  await page.keyboard.press('Enter')
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Erase my data' })).toBeFocused()
  expect(await keys(page)).toEqual(before)
  await page.goto('/#/recipe/adobo')
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'true')
})

test('erasing with a connection clears this device and the server, and leaves the language and the look', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', 'yes')
    localStorage.setItem('kucino-ui-lang', 'en')
    localStorage.setItem('kucino-ui-palette', 'olive')
    localStorage.setItem('kucino-week', '{}')
  })
  await love(page)
  const again = page.waitForEvent('load')
  await eraseAll(page)
  await again
  expect(await keys(page)).toEqual([
    'kucino-intro-seen',
    'kucino-ui-glass',
    'kucino-ui-lang',
    'kucino-ui-palette',
  ])
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'olive')
  await expect(page).toHaveURL(/\/#\/$/)
  await afresh(page)
  await page.goto('/#/recipe/adobo')
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'false')
})

test('erasing without a connection clears this device at once, and tells the server first thing when it is reached', async ({
  page,
  context,
}) => {
  await love(page)
  const sheet = await eraseSheet(page)
  await context.setOffline(true)
  await page.waitForFunction(() => !navigator.onLine)
  await sheet.getByRole('button', { name: 'Erase it' }).click()
  // Said plainly: this device yes, the server not yet.
  const said = sheet.locator('.erase-said')
  await expect(said).toHaveText(
    'Erased on this device. Kucino’s server could not be reached. Kucino will tell it the next time it is online, before it sends anything else. If 7 days pass first, Kucino will show you whom to write to.',
  )
  await expect(said).toBeFocused()
  // Said before "Start again" is pressed: without a connection there is nothing to start.
  await expect(sheet).toContainText('Kucino opens again once there is a connection.')
  // Nothing of the person is left here but the note of what the server is still owed.
  expect(await keys(page)).toEqual(['kucino-erase', 'kucino-intro-seen', 'kucino-ui-glass'])
  expect(await keptOffline(page)).toBe(0)
  const seen = calls(page)
  await context.setOffline(false)
  const again = page.waitForEvent('load')
  await sheet.getByRole('button', { name: 'Start again' }).click()
  await again
  await afresh(page)
  // The erasing went first, and only then did the app ask for anything.
  expect(seen[0]).toBe('DELETE /v1/demo')
  expect(seen[1]).toBe('POST /v1/demo')
  expect(await page.evaluate(() => localStorage.getItem('kucino-erase'))).toBeNull()
  await page.goto('/#/recipe/adobo')
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'false')
})

test('while the server cannot be told, nothing else is sent to it, however often the app is opened', async ({
  page,
}) => {
  await love(page)
  const number = await page.evaluate(() =>
    fetch('/v1/demo', {
      method: 'POST',
      headers: { 'X-Kucino': 'recipe', 'Content-Type': 'application/json' },
      body: '{}',
    })
      .then((reply) => reply.json())
      .then(({ account }) => String(account)),
  )
  const sheet = await eraseSheet(page)
  // The phone is online, and Kucino's server does not answer.
  await page.route('**/v1/**', (route) => route.abort())
  await sheet.getByRole('button', { name: 'Erase it' }).click()
  await expect(sheet.locator('.erase-said')).toContainText('Kucino’s server could not be reached.')
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem('kucino-erase'))) ?? '{}').account).toBe(
    number,
  )
  const seen = calls(page)
  const again = page.waitForEvent('load')
  await sheet.getByRole('button', { name: 'Start again' }).click()
  await again
  await expect(page.getByText('This did not open. Try again.')).toBeVisible()
  expect(new Set(seen)).toEqual(new Set(['DELETE /v1/demo']))
  expect(await page.evaluate(() => localStorage.getItem('kucino-erase'))).not.toBeNull()
  // Reached again: the erasing first, then everything else.
  await page.unroute('**/v1/**')
  seen.length = 0
  await page.reload()
  await afresh(page)
  expect(seen.slice(0, 2)).toEqual(['DELETE /v1/demo', 'POST /v1/demo'])
  await page.goto('/#/recipe/adobo')
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'false')
})

test('where the server no longer knows this device, the app says so and says whom to write to', async ({
  page,
  context,
}) => {
  await love(page)
  const sheet = await eraseSheet(page)
  // The key lasts seven days. Without it the server cannot tell whose rows these are.
  await context.clearCookies()
  await sheet.getByRole('button', { name: 'Erase it' }).click()
  const said = sheet.locator('.erase-said')
  await expect(said).toContainText('Erased on this device. Kucino’s server no longer knows this device')
  await expect(said).toContainText(/write to dpo@nasrinai\.com with this number: [\w-]{8,}$/)
  // Asking again could never help, so no note is kept.
  expect(await page.evaluate(() => localStorage.getItem('kucino-erase'))).toBeNull()
})

test('with a server that does not answer, the sheet says at once that the device is cleared and what it waits for', async ({
  page,
}) => {
  await love(page)
  const sheet = await eraseSheet(page)
  // The phone is online and the request is taken, but no answer ever comes.
  await page.route('**/v1/demo', (route) =>
    route.request().method() === 'DELETE' ? undefined : route.continue(),
  )
  await sheet.getByRole('button', { name: 'Erase it' }).click()
  const said = sheet.locator('.erase-said')
  await expect(said).toHaveText('Erased on this device. Telling Kucino’s server…', { timeout: 3000 })
  await expect(said).toBeFocused()
  await expect(said).toHaveAttribute('role', 'status')
  // Nothing is left to press that could look like a way back.
  await expect(sheet.getByRole('button', { name: /Keep it|Erase it/ })).toHaveCount(0)
  expect(await keys(page)).toEqual(['kucino-erase', 'kucino-intro-seen', 'kucino-ui-glass'])
  // The app gives up by itself, and then says how things stand.
  await expect(said).toContainText('Kucino’s server could not be reached.', { timeout: 15_000 })
  await expect(said).toBeFocused()
  await expect(sheet.getByRole('button', { name: 'Start again' })).toBeVisible()
})

test('a start that can no longer tell the server of an erasing says so once, with the number and whom to write to', async ({
  page,
  context,
}) => {
  await love(page)
  const sheet = await eraseSheet(page)
  await context.setOffline(true)
  await page.waitForFunction(() => !navigator.onLine)
  await sheet.getByRole('button', { name: 'Erase it' }).click()
  await expect(sheet.locator('.erase-said')).toContainText('If 7 days pass first')
  const number = JSON.parse((await page.evaluate(() => localStorage.getItem('kucino-erase'))) ?? '{}').account
  expect(number).toMatch(/^[\w-]{8,}$/)
  // The key of this device ends, as it does after seven days, before the server is reached again.
  await context.clearCookies()
  await context.setOffline(false)
  const again = page.waitForEvent('load')
  await sheet.getByRole('button', { name: 'Start again' }).click()
  await again
  const told = page.getByRole('dialog', { name: 'Erase my data' })
  await expect(told.locator('.erase-said')).toHaveText(
    `Erased on this device. Kucino’s server no longer knows this device, so the app cannot erase what it may still hold. To ask for that, write to dpo@nasrinai.com with this number: ${number}`,
  )
  await expect(told.locator('.erase-said')).toBeFocused()
  await told.getByRole('button', { name: 'Close' }).last().click()
  await expect(told).toHaveCount(0)
  // Once: the next start says nothing of it, and the app is as on a new device.
  expect(await page.evaluate(() => localStorage.getItem('kucino-erase-lost'))).toBeNull()
  await page.reload()
  await afresh(page)
  await expect(page.getByRole('dialog', { name: 'Erase my data' })).toHaveCount(0)
})

test('a note of an erasing that waited longer than seven days is not dropped without a word', async ({
  page,
}) => {
  const number = '3f2a9c10-7b1d-4e55-9a01-0c1d2e3f4a5b'
  await page.addInitScript((account) => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', 'yes')
    localStorage.setItem('kucino-erase', JSON.stringify({ account, at: Date.now() - 8 * 86_400_000 }))
  }, number)
  const seen = calls(page)
  await page.goto('/#/')
  const told = page.getByRole('dialog', { name: 'Erase my data' })
  await expect(told.locator('.erase-said')).toContainText(
    `write to dpo@nasrinai.com with this number: ${number}`,
  )
  // Nothing was asked of the server under the old number.
  expect(seen).not.toContain('DELETE /v1/demo')
  expect(await page.evaluate(() => localStorage.getItem('kucino-erase'))).toBeNull()
  await told.getByRole('button', { name: 'Close' }).last().click()
  await expect(page.locator('.deck')).toBeVisible()
})

test('after an erasing the server could not be told of, the app opens by itself once the connection is back', async ({
  page,
  context,
}) => {
  await love(page)
  const sheet = await eraseSheet(page)
  // Kucino's server is out of reach. The page itself still loads, as it does from the phone's own copy.
  await page.route('**/v1/**', (route) => route.abort())
  await sheet.getByRole('button', { name: 'Erase it' }).click()
  await expect(sheet).toContainText('Kucino opens again once there is a connection.')
  const again = page.waitForEvent('load')
  await sheet.getByRole('button', { name: 'Start again' }).click()
  await again
  // The questions are asked, and behind them nothing could be opened.
  await expect(page.getByRole('heading', { name: 'How do you eat?' })).toBeVisible()
  await expect(page.getByText('This did not open. Try again.')).toBeAttached()
  // The connection goes and comes back, and this time the server answers.
  await context.setOffline(true)
  await page.waitForFunction(() => !navigator.onLine)
  await page.unroute('**/v1/**')
  const seen = calls(page)
  await context.setOffline(false)
  // Nobody presses "Try again": the page comes when the server is reached.
  await expect(page.getByText('This did not open. Try again.')).toHaveCount(0)
  expect(seen.slice(0, 2)).toEqual(['DELETE /v1/demo', 'POST /v1/demo'])
  await afresh(page)
  await expect(page.locator('.deck')).toBeVisible()
  await expect(page.getByText('This did not open. Try again.')).toHaveCount(0)
})

test('with a server that does not answer, the copy is announced at once and comes within a few seconds', async ({
  page,
}) => {
  await love(page)
  await openData(page)
  // Taken and never answered.
  await page.route('**/v1/me/**', () => {})
  const coming = page.waitForEvent('download', { timeout: 7000 })
  const started = Date.now()
  await page.getByRole('button', { name: 'Download a copy' }).click()
  await expect(page.locator('.toast')).toHaveText('Making your copy…', { timeout: 1000 })
  const copy = JSON.parse(await readFile(await (await coming).path(), 'utf8'))
  expect(Date.now() - started).toBeLessThan(7000)
  expect(copy.onKucinosServer).toBe('Kucino’s server could not be reached when this copy was made.')
  await expect(page.locator('.toast')).toHaveText(
    'Kucino’s server could not be reached. The copy holds what is on this device.',
  )
})
