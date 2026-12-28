import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { z } from 'zod'
import { misfits, scrolled } from './ways.ts'

const title = (page: Page) => page.getByRole('heading', { level: 1 })
const text = (page: Page) => page.locator('.reading-text')
/** Where a screenshot of this run is kept, if the run was asked for any. */
const SHOTS = process.env.KUCINO_SHOTS
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}
/** The accessibility check the other pages pass. */
async function reads(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => `${v.id} ${v.nodes[0]?.target}`)).toEqual([])
}

const IN_APP = [
  ['#/legal/privacy', 'Privacy policy', 'In short'],
  ['#/legal/terms', 'Terms of use', 'Who provides Kucino'],
  ['#/legal/delete', 'Erase your data', 'Erase inside the app'],
  ['#/legal/account', 'Delete your account', 'Two choices'],
  ['#/help', 'Help', 'What do the allergy marks mean?'],
] as const
for (const [address, name, first] of IN_APP)
  test(`${address} opens as a page of the app, with one heading and words that read well`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(`/${address}`)
    await expect(title(page)).toHaveText(name)
    await expect(title(page)).toHaveCount(1)
    await expect(page).toHaveTitle(`${name} · Kucino`)
    await expect(text(page).getByRole('heading', { level: 2 }).first()).toHaveText(first)
    // The day is written the way the device writes days.
    await expect(text(page).getByText(/^Updated (?:28 December|December 28,) 2026$/)).toBeVisible()
    await expect(text(page).getByText('Version 2026-12-28.1')).toBeVisible()
    // One round arrow, and no tabs: this is a page beside the others.
    await expect(page.locator('main .circle')).toHaveCount(1)
    await expect(page.getByRole('link', { name: 'Back', exact: true })).toBeVisible()
    await expect(page.locator('nav.tabs')).toBeHidden()
    // The phone apps open no mail, so an address is words here and never a mail link.
    await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0)
    await expect(text(page).locator('section').first()).toHaveAttribute('lang', 'en')
    // A text with nothing to press can still be scrolled from a keyboard.
    await page.locator('.reading .page-scroll').focus()
    await page.keyboard.press('PageDown')
    await expect.poll(() => scrolled(page)).toBeGreaterThan(0)
    expect(await misfits(page)).toEqual([])
    await reads(page)
  })

test('the licences name what ships, and each opens to its whole text', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/legal/licences')
  await expect(title(page)).toHaveText('Licences')
  await expect(title(page)).toHaveCount(1)
  const all = page.locator('.reading-licence')
  for (const name of ['three', 'Google Sans Flex', 'Nunito', 'MingCute Icon', '@moerat/liquid-glass'])
    await expect(all.filter({ hasText: name }).first()).toBeVisible()
  // Nothing that only builds the app or runs on the server.
  await expect(all.filter({ hasText: /esbuild|typescript|playwright|zod/ })).toHaveCount(0)
  const icons = all.filter({ hasText: 'MingCute Icon' })
  await expect(icons.locator('pre')).toBeHidden()
  await icons.locator('summary').click()
  await expect(icons.locator('pre')).toContainText('Apache License')
  expect(await misfits(page)).toEqual([])
  await reads(page)
  await shot(page, 'app-licences-390-light')
})

test('help ends with the two addresses as words, each with a button that copies it', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/help')
  await expect(page.getByRole('heading', { level: 2, name: 'How do I reach you?' })).toBeVisible()
  expect(await text(page).locator('section[lang="en"]').count()).toBeGreaterThanOrEqual(8)
  expect(await text(page).locator('section[lang="en"]').count()).toBeLessThanOrEqual(10)
  await expect(page.getByRole('heading', { level: 2, name: 'Write to us' })).toBeVisible()
  for (const address of ['support@nasrinai.com', 'dpo@nasrinai.com']) {
    const copy = page.getByRole('button', { name: `Copy ${address}` })
    await copy.scrollIntoViewIfNeeded()
    await copy.click()
    await expect(copy).toHaveText('Copied')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(address)
  }
})

test('a page of Kucino named in a text opens inside the app, and the arrow leads back', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/')
  await expect(page.locator('.deck')).toBeVisible()
  await page.evaluate(() => {
    location.hash = '#/legal/privacy'
  })
  await expect(title(page)).toHaveText('Privacy policy')
  const inside = text(page).getByRole('link', { name: 'https://kucino.nasrinai.com/delete-data' })
  await inside.scrollIntoViewIfNeeded()
  await inside.click()
  await expect(page).toHaveURL(/#\/legal\/delete$/)
  await expect(title(page)).toHaveText('Erase your data')
  await page.getByRole('link', { name: 'Back', exact: true }).click()
  await expect(title(page)).toHaveText('Privacy policy')
  await page.getByRole('link', { name: 'Back', exact: true }).click()
  await expect(page.locator('.deck')).toBeVisible()
})

test('the address of the page being read stays words: it stands for the newest text on the web', async ({
  page,
}) => {
  for (const [inApp, own] of [
    ['#/legal/privacy', 'https://kucino.nasrinai.com/privacy'],
    ['#/legal/terms', 'https://kucino.nasrinai.com/terms'],
  ] as const) {
    await page.goto(`/${inApp}`)
    await expect(text(page).locator('.reading-address', { hasText: own }).first()).toBeAttached()
    await expect(text(page).getByRole('link', { name: own })).toHaveCount(0)
  }
})

// The rows that lead to these pages are on the settings pages, which another branch builds (work/ux).
const SETTINGS_HERE = existsSync('apps/mobile/settings/papers.ts')
test('from Me and its gear, Settings leads to the policy, the terms, the licences, help and “Your data”', async ({
  page,
}) => {
  test.skip(!SETTINGS_HERE, 'The settings pages with these rows are not in this branch yet (work/ux).')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/')
  await expect(page.locator('.deck')).toBeVisible()
  await page.getByRole('link', { name: 'Me', exact: true }).click()
  await expect(title(page)).toHaveText('Me')
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(title(page)).toHaveText('Settings')
  for (const [row, name] of [
    [/^Privacy policy/, 'Privacy policy'],
    [/^Terms of use/, 'Terms of use'],
    [/^Licences/, 'Licences'],
    [/^Help and contact/, 'Help'],
  ] as const) {
    await page.getByRole('link', { name: row }).click()
    await expect(title(page)).toHaveText(name)
    await expect(page.locator('.reading-text :is(h2, .reading-licence)').first()).toBeVisible()
    await page.getByRole('link', { name: 'Back', exact: true }).click()
    await expect(title(page)).toHaveText('Settings')
  }
  // What the texts name is there under that very name.
  await page.getByRole('link', { name: /^Your data/ }).click()
  await expect(title(page)).toHaveText('Your data')
  await expect(page.getByRole('button', { name: 'Download a copy' })).toBeVisible()
  await page.getByRole('button', { name: 'Erase my data' }).click()
  const sheet = page.getByRole('dialog', { name: 'Erase my data' })
  await expect(sheet.getByRole('button', { name: 'Erase it' })).toBeVisible()
  await sheet.getByRole('button', { name: 'Keep it' }).click()
  await expect(sheet).toBeHidden()
  // "Your data" leads to the policy, and the policy to the page about erasing.
  await page.getByRole('link', { name: 'Privacy policy', exact: true }).click()
  await expect(title(page)).toHaveText('Privacy policy')
  const erasing = text(page).getByRole('link', { name: 'https://kucino.nasrinai.com/delete-data' })
  await erasing.scrollIntoViewIfNeeded()
  await erasing.click()
  await expect(title(page)).toHaveText('Erase your data')
  await expect(text(page).getByText('Press “Erase it”. With “Keep it” nothing changes.')).toBeVisible()
})

test('an address that names no text shows no text', async ({ page }) => {
  await page.goto('/#/legal/nothing')
  await expect(page.locator('.reading')).toHaveCount(0)
  await page.goto('/#/help/more')
  await expect(page.locator('.reading')).toHaveCount(0)
})

for (const [width, height, theme] of [
  [320, 568, 'light'],
  [320, 568, 'dark'],
  [430, 932, 'dark'],
  [844, 390, 'light'],
  [834, 1112, 'light'],
  [1440, 900, 'dark'],
] as const)
  test(`the privacy policy fits and reads well in the app at ${width}×${height}, ${theme}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await page.goto('/#/legal/privacy')
    await expect(text(page).getByRole('heading', { level: 2 }).first()).toBeVisible()
    expect(await misfits(page)).toEqual([])
    await reads(page)
    await shot(page, `app-privacy-${width}x${height}-${theme}`)
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%'
    })
    expect(await misfits(page)).toEqual([])
  })

test('in a language written from the right the English text still reads from the left', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kucino-ui-lang', 'ar'))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/legal/terms')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  const first = text(page).locator('section').first()
  await expect(first).toHaveAttribute('dir', 'ltr')
  await expect(first.getByRole('heading', { level: 2 })).toHaveText('Who provides Kucino')
  // A line in the person's own language says why.
  await expect(page.locator('.page-head .quiet')).toBeVisible()
  // The day and the version are each kept whole, whichever way the words around them run.
  await expect(page.locator('.reading-dated bdi')).toHaveCount(2)
  await expect(page.locator('.reading-dated bdi').last()).toHaveText('2026-12-28.1')
  const apart = await page
    .locator('.reading-dated bdi')
    .evaluateAll((all) => all.map((node) => getComputedStyle(node).unicodeBidi))
  expect(apart).toEqual(['isolate', 'isolate'])
  expect(await misfits(page)).toEqual([])
  await shot(page, 'app-terms-390-arabic')
})

test('the texts open with no connection, once the app has been used with one', async ({ page, context }) => {
  await page.goto('/#/')
  await expect(page.locator('.deck')).toBeVisible()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, { timeout: 25000 })
  await context.setOffline(true)
  for (const [address, name, first] of IN_APP) {
    await page.evaluate((hash) => {
      location.hash = hash
    }, address)
    await expect(title(page)).toHaveText(name)
    await expect(text(page).getByRole('heading', { level: 2 }).first()).toHaveText(first)
  }
  await page.evaluate(() => {
    location.hash = '#/legal/licences'
  })
  await expect(page.locator('.reading-licence').first()).toBeVisible()
  await context.setOffline(false)
})

test('the words are not part of what the app loads first, and are kept for later', async () => {
  // What the build says of itself: which files hold what, and which of them start the app.
  const Built = z.object({
    outputs: z.record(
      z.string(),
      z.object({
        entryPoint: z.string().optional(),
        inputs: z.record(z.string(), z.unknown()),
        imports: z.array(z.object({ path: z.string(), kind: z.string() })),
      }),
    ),
  })
  const { outputs } = Built.parse(JSON.parse(await readFile('build/esbuild.json', 'utf8')))
  const [start] = Object.entries(outputs).filter(([, one]) => one.entryPoint === 'apps/mobile/main.ts')
  expect(start).toBeDefined()
  const first = new Set<string>()
  const take = (name: string) => {
    if (first.has(name)) return
    first.add(name)
    for (const link of outputs[name]?.imports ?? []) if (link.kind !== 'dynamic-import') take(link.path)
  }
  if (start) take(start[0])
  const words = Object.entries(outputs)
    .filter(([, one]) => Object.keys(one.inputs).some((input) => input.startsWith('content/legal/')))
    .map(([name]) => name)
  expect(words.length).toBe(1)
  for (const name of words) expect(first.has(name)).toBe(false)
  const worker = await readFile('build/web/worker.js', 'utf8')
  for (const name of words) expect(worker).toContain(`/${name.split('/').at(-1)}`)
  expect(worker).toContain('/licences.json')
  const files = z.array(z.string()).parse(JSON.parse(await readFile('build/files.json', 'utf8')))
  for (const file of [
    'privacy.html',
    'terms.html',
    'delete-data.html',
    'delete-account.html',
    'support.html',
    'licences.json',
  ])
    expect(files).toContain(file)
  expect(files.filter((file) => /^legal-[0-9a-f]{16}\.css$/.test(file))).toHaveLength(1)
})

const PUBLIC = [
  ['/privacy', 'Privacy policy'],
  ['/terms', 'Terms of use'],
  ['/delete-data', 'Erase your Kucino data'],
  ['/delete-account', 'Delete your Kucino account'],
  ['/support', 'Help'],
] as const
for (const [address, name] of PUBLIC)
  test(`${address} answers with a plain page of its own, without the app`, async ({ page }) => {
    const refused: string[] = []
    page.on('console', (message) => {
      if (/Content Security Policy/i.test(message.text())) refused.push(message.text())
    })
    const answer = await page.goto(address)
    expect(answer?.status()).toBe(200)
    expect(answer?.headers()['content-type']).toContain('text/html')
    expect(answer?.headers()['content-security-policy']).toContain("default-src 'self'")
    await expect(title(page)).toHaveText(name)
    await expect(title(page)).toHaveCount(1)
    await expect(page).toHaveTitle(`${name} · Kucino`)
    await expect(page.getByText('Updated 28 December 2026')).toBeVisible()
    await expect(page.getByText('Version 2026-12-28.1')).toBeVisible()
    await expect(page.getByText('Kucino is a product of NasrinAI.').last()).toBeVisible()
    // No app shell, no script, and no style written into the page.
    await expect(page.locator('script, style, [style], #app, .tabs')).toHaveCount(0)
    await expect(page.locator('link[rel="stylesheet"]')).toHaveCount(1)
    expect(await page.evaluate(() => getComputedStyle(document.body).maxWidth)).not.toBe('none')
    await expect(page.getByRole('link', { name: 'dpo@nasrinai.com' }).first()).toHaveAttribute(
      'href',
      'mailto:dpo@nasrinai.com',
    )
    await expect(page.getByRole('navigation').getByRole('link')).toHaveCount(5)
    await reads(page)
    expect(refused).toEqual([])
    // With a slash at its end it is the same page.
    expect((await page.request.get(`${address}/`)).status()).toBe(200)
  })

for (const theme of ['light', 'dark'] as const)
  test(`the public pages fit a small phone, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.emulateMedia({ colorScheme: theme })
    for (const [address] of PUBLIC) {
      await page.goto(address)
      await expect(title(page)).toBeVisible()
      const fit = await page.evaluate(() => {
        const wide = document.documentElement.scrollWidth - innerWidth
        const small = [...document.querySelectorAll<HTMLElement>('header a, nav a, footer a')]
          .filter((one) => Math.min(one.offsetWidth, one.offsetHeight) < 44)
          .map((one) => `${one.textContent} ${one.offsetWidth}x${one.offsetHeight}`)
        return [...(wide > 0 ? [`${wide} too wide`] : []), ...small]
      })
      expect(fit).toEqual([])
      await reads(page)
      await shot(page, `web${address.replace('/', '-')}-320-${theme}`)
    }
    const paper = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
    expect(paper).toBe(theme === 'dark' ? 'rgb(35, 22, 16)' : 'rgb(251, 247, 242)')
  })

test('a public page leads to the others and back to Kucino', async ({ page }) => {
  await page.goto('/privacy')
  await page.getByRole('navigation').getByRole('link', { name: 'Terms' }).click()
  await expect(page).toHaveURL(/\/terms$/)
  await expect(title(page)).toHaveText('Terms of use')
  await page.getByRole('link', { name: 'Kucino', exact: true }).click()
  await expect(page.locator('.deck')).toBeVisible()
})

test('the video part of a dish says that YouTube gets the internet address, before play is pressed', async ({
  page,
}) => {
  await page.goto('/#/dish/adobo')
  const videos = page.locator('.videos')
  await videos.scrollIntoViewIfNeeded()
  await expect(videos.getByText('YouTube gets your internet address.')).toBeVisible()
  await expect(videos.locator('iframe')).toHaveCount(0)
})
