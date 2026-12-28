import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

test.use({ reducedMotion: 'reduce' })

const FIVE = ['milk', 'egg', 'fish', 'shrimp', 'peanut']
const WORDS = {
  en: ['Milk', 'Egg', 'Fish', 'Shellfish', 'Peanuts'],
  it: ['Latte', 'Uovo', 'Pesce', 'Crostacei e molluschi', 'Arachidi'],
}
const ROWS = { en: ['Allergies', 'Countries you love'], it: ['Allergie', 'Paesi che ami'] }
/** A device where this was answered before, in this language. */
async function answered(page: Page, tongue: string, allergies: string[], countries: string[]) {
  await page.addInitScript(
    ([lang, food, diet]) => {
      // Once: what the test changes later must outlast a reload.
      if (sessionStorage.getItem('seeded')) return
      sessionStorage.setItem('seeded', 'yes')
      localStorage.setItem('kucino-ui-lang', lang ?? 'en')
      localStorage.setItem('kucino-food', food ?? '')
      localStorage.setItem('kucino-diet', diet ?? '')
    },
    [tongue, JSON.stringify({ allergies }), JSON.stringify({ eat: 'any', countries })],
  )
}
/** Whether every line of a value can be seen: nothing is clamped, clipped or pushed off the screen. */
const whole = (page: Page, row: string) =>
  page
    .locator('.set-row', { has: page.locator('.set-name', { hasText: row }) })
    .locator('.set-now')
    .evaluate((now) => {
      const range = document.createRange()
      range.selectNodeContents(now)
      const box = now.getBoundingClientRect()
      const inside = [...range.getClientRects()].every(
        (line) =>
          line.top >= box.top - 1 &&
          line.bottom <= box.bottom + 1 &&
          line.left >= 0 &&
          line.right <= innerWidth,
      )
      return { inside, text: now.textContent ?? '', clamp: getComputedStyle(now).webkitLineClamp }
    })

for (const tongue of ['en', 'it'] as const)
  for (const width of [320, 390])
    test(`five allergies are all shown on their row at ${width}, ${tongue}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 700 })
      await answered(page, tongue, FIVE, [])
      await page.goto('/#/settings')
      const [row = ''] = ROWS[tongue]
      const value = await whole(page, row)
      for (const word of WORDS[tongue]) expect(value.text).toContain(word)
      expect(value.clamp).toBe('none')
      expect(value.inside).toBe(true)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      // All fourteen, and still none is hidden.
      await page.evaluate(() =>
        localStorage.setItem(
          'kucino-food',
          JSON.stringify({
            allergies: [
              ...['milk', 'egg', 'fish', 'shrimp', 'peanut', 'nut', 'soy', 'wheat', 'sesame', 'coconut'],
              ...['celery', 'mustard', 'lupin', 'sulphites'],
            ],
          }),
        ),
      )
      await page.reload()
      const all = await whole(page, row)
      // The last one chosen is there, however a language joins its list.
      expect(all.text.length).toBeGreaterThan(value.text.length * 2)
      expect(all.text).toMatch(tongue === 'en' ? /Sulphites$/ : /Solfiti$/)
      expect(all.inside).toBe(true)
    })

for (const width of [320, 390])
  test(`more than two countries are the first two and a count at ${width}, never a list that just stops`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 700 })
    await answered(page, 'en', [], ['PH', 'IT', 'JP', 'FR'])
    await page.goto('/#/settings')
    const value = await whole(page, 'Countries you love')
    expect(value.text).toBe('Philippines, Italy +2')
    expect(value.inside).toBe(true)
    // A screen reader and voice control are given the very words that are seen, not ninety names.
    await expect(
      page.getByRole('button', { name: 'Countries you love: Philippines, Italy +2' }),
    ).toBeVisible()
    const { violations } = await new AxeBuilder({ page }).include('.set-groups').analyze()
    expect(violations.map((v) => `${v.id} ${v.nodes[0]?.target}`)).toEqual([])
    // Two are simply named.
    await page.evaluate(() =>
      localStorage.setItem('kucino-diet', JSON.stringify({ eat: 'any', countries: ['PH', 'IT'] })),
    )
    await page.reload()
    expect((await whole(page, 'Countries you love')).text).toBe('Philippines, Italy')
  })

test('with nothing chosen the two rows say so on their far side, as before', async ({ page }) => {
  await page.goto('/#/settings')
  await expect(page.getByRole('button', { name: 'Allergies None chosen' })).toBeVisible()
  await expect(page.locator('.set-whole')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Countries you love: All countries' })).toBeVisible()
})

/** Text twice as large, as a person may set it on their phone. */
const veryLarge = (page: Page) =>
  page.evaluate(() => {
    document.documentElement.style.fontSize = '200%'
  })
/** What ends beyond the edge of the screen, by its words. */
const cut = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((all) =>
    all
      .filter((one) => {
        const { left, right } = one.getBoundingClientRect()
        return left < -0.5 || right > innerWidth + 0.5
      })
      .map((one) => one.textContent),
  )

test('in Italian and very large text the link to the privacy policy is read to its end', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.addInitScript(() => localStorage.setItem('kucino-ui-lang', 'it'))
  await page.goto('/#/settings/data')
  const link = page.locator('.data-body').getByRole('link', { name: 'Informativa sulla privacy' })
  await expect(link).toBeVisible()
  await veryLarge(page)
  expect(await cut(page, '.data-body :is(a, p, h2, button)')).toEqual([])
  const box = await link.boundingBox()
  expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThanOrEqual(320)
})

test('in German and very large text all three themes can be read and pressed', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.addInitScript(() => localStorage.setItem('kucino-ui-lang', 'de'))
  await page.goto('/#/settings/look')
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  const tiles = page.locator('.look-part .look')
  await expect(tiles).toHaveCount(3)
  // At the usual size they stand side by side.
  const tops = () => tiles.evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().top)))
  expect(new Set(await tops()).size).toBe(1)
  await veryLarge(page)
  expect(await cut(page, '.look-part .look, .look-part .look span')).toEqual([])
  await tiles.last().click()
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'olive')
})
for (const lang of ['en', 'fil', 'it', 'de'] as const)
  test(`the hint in the search field is read to its last letter at very large text in ${lang}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.addInitScript((tongue) => localStorage.setItem('kucino-ui-lang', tongue), lang)
    await page.goto('/#/settings')
    await expect(page.locator('.set-find input')).toBeVisible()
    await veryLarge(page)
    const [words, room] = await page.locator('.set-find input').evaluate((field) => {
      if (!(field instanceof HTMLInputElement)) return [1, 0]
      const style = getComputedStyle(field)
      const probe = document.createElement('span')
      probe.textContent = field.placeholder
      probe.style.font = style.font
      probe.style.letterSpacing = style.letterSpacing
      probe.style.position = 'absolute'
      probe.style.whiteSpace = 'nowrap'
      document.body.append(probe)
      const wide = probe.getBoundingClientRect().width
      probe.remove()
      return [
        wide,
        field.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight),
      ]
    })
    expect(words).toBeGreaterThan(0)
    expect(words).toBeLessThanOrEqual(room ?? 0)
    // What the field is for is still said in full to a screen reader.
    if (lang === 'en') await expect(page.getByRole('searchbox', { name: 'Search settings' })).toBeVisible()
  })
