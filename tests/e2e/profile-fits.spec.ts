import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

test.use({ reducedMotion: 'reduce' })

const part = (page: Page, name: string) => page.getByRole('region', { name })
const LIST = '**/v1/me/cooking-history'
type Card = { id: string; version: string }
const dishes = (page: Page): Promise<Card[]> => page.request.get('/v1/recipes').then((reply) => reply.json())
const speaks = (page: Page, tongue: string) =>
  page.addInitScript((lang) => localStorage.setItem('kucino-ui-lang', lang), tongue)
/** As many dishes cooked, one a day. */
async function cooked(page: Page, many: number) {
  const rows = (await dishes(page)).slice(0, many).map(({ id, version }, at) => ({
    id: `row-${at}`,
    sessionId: `session-${at}`,
    recipeId: id,
    version,
    actualPortions: '4',
    completedAt: Date.UTC(2026, 11, 20 - at, 12),
  }))
  await page.route(LIST, (route) => route.fulfill({ json: rows }))
}
/** How far the words of something reach past the column they stand in, and past the screen. */
const spills = (page: Page, words: string, column: string) =>
  page.locator(words).evaluate((node, around) => {
    const range = document.createRange()
    range.selectNodeContents(node)
    const text = range.getBoundingClientRect()
    const box = node.closest(around)?.getBoundingClientRect()
    if (!box) return [Number.NaN]
    return [box.left - text.left, text.right - box.right, text.right - innerWidth, -text.left].map(Math.ceil)
  }, column)

for (const [lang, show] of [
  ['en', 'Show all'],
  ['it', 'Mostra tutti'],
] as const)
  for (const size of [100, 200] as const)
    test(`"${show}" keeps its words inside its column at 320 with text at ${size} percent`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 640 })
      await speaks(page, lang)
      await cooked(page, 12)
      await page.goto('/#/profile')
      const button = page.getByRole('button', { name: show })
      await expect(button).toBeVisible()
      if (size > 100)
        await page.evaluate((percent) => {
          document.documentElement.style.fontSize = `${percent}%`
        }, size)
      // The words themselves, not the button's box: a box can shrink under its own words.
      for (const past of await spills(page, '.mine-part .section-top .more', '.mine-part'))
        expect(past).toBeLessThanOrEqual(0)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(0)
      // It reads as something to press, as "See all" beside it does.
      const colours = await page.evaluate(() => {
        const probe = document.createElement('i')
        probe.style.color = 'var(--sub)'
        document.body.append(probe)
        const pressed = getComputedStyle(probe).color
        probe.remove()
        const more = document.querySelector('.mine-part .section-top .more')
        return [pressed, more ? getComputedStyle(more).color : '']
      })
      expect(colours[1]).toBe(colours[0])
      // The number stays with the last word of its heading.
      const heading = button.locator('xpath=ancestor::section[1]').getByRole('heading')
      expect(await heading.evaluate((node) => node.textContent)).toMatch(/\S\u00a012$/)
      const lines = await heading.evaluate((node) => {
        const count = node.querySelector('.me-count')?.getBoundingClientRect()
        const word = document.createRange()
        const text = node.firstChild
        if (!count || !text?.textContent) return [0, 1]
        word.setStart(text, text.textContent.length - 2)
        word.setEnd(text, text.textContent.length - 1)
        return [Math.round(count.bottom), Math.round(word.getBoundingClientRect().bottom)]
      })
      expect(Math.abs((lines[0] ?? 0) - (lines[1] ?? 99))).toBeLessThanOrEqual(4)
    })

for (const lang of ['en', 'de'] as const)
  test(`many countries are two names and a count on Me at 390 in ${lang}, and nothing is cut`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await speaks(page, lang)
    await page.addInitScript(() =>
      localStorage.setItem(
        'kucino-diet',
        JSON.stringify({ eat: 'any', countries: ['PH', 'IT', 'GB', 'JP'] }),
      ),
    )
    await page.goto('/#/profile')
    const answer = page.locator('.entries .entry').nth(2).locator('small')
    await expect(answer).toHaveText(/^[^,]+, [^,]+ \+2$/)
    // Nothing is clamped or hidden: the row is as tall and as wide as its words.
    expect(await answer.evaluate((node) => getComputedStyle(node).overflow)).toBe('visible')
    expect(await answer.evaluate((node) => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1)
    for (const past of await spills(page, '.entries .entry:nth-child(3) small', '.entry'))
      expect(past).toBeLessThanOrEqual(0)
    if (lang !== 'en') return
    await expect(answer).toHaveText('Philippines, Italy +2')
    // A screen reader and voice control are given the very words that are seen.
    await expect(page.locator('.entries .entry').nth(2)).toHaveAccessibleName(
      'Countries you love: Philippines, Italy +2',
    )
    const { violations } = await new AxeBuilder({ page }).include('.entries').analyze()
    expect(violations.map((v) => `${v.id} ${v.nodes[0]?.target}`)).toEqual([])
  })

for (const width of [390, 834])
  test(`chosen allergies and countries stand under their name and start where it starts at ${width}, as in the settings`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    /** Where the name and the answer of a row stand. */
    const laid = (at: number) =>
      page
        .locator('.entries .entry')
        .nth(at)
        .evaluate((row) => {
          const box = (one: Element | null) => {
            const range = document.createRange()
            if (one) range.selectNodeContents(one)
            return range.getBoundingClientRect()
          }
          const [name, answer] = [box(row.querySelector('strong')), box(row.querySelector('small'))]
          return {
            under: answer.top >= name.bottom - 1,
            start: Math.round(answer.left - name.left),
          }
        })
    await page.goto('/#/profile')
    // Nothing chosen: a short word on the far side of its name, as before.
    for (const at of [1, 2]) expect((await laid(at)).under, String(at)).toBe(false)
    await page.evaluate(() => {
      localStorage.setItem(
        'kucino-food',
        JSON.stringify({ allergies: ['milk', 'egg', 'fish', 'shrimp', 'peanut', 'nut', 'soy'] }),
      )
      localStorage.setItem('kucino-diet', JSON.stringify({ eat: 'any', countries: ['GB', 'BA', 'PH', 'IT'] }))
    })
    await page.reload()
    const answer = page.locator('.entries .entry').nth(2).locator('small')
    await expect(answer).toHaveText('United Kingdom, Bosnia & Herzegovina +2')
    for (const at of [1, 2]) {
      const row = await laid(at)
      expect(row.under, String(at)).toBe(true)
      expect(row.start, String(at)).toBe(0)
    }
    // The count is never left alone on a line of its own at the far side.
    const words = await answer.evaluate((node) => {
      const range = document.createRange()
      range.selectNodeContents(node)
      return [...range.getClientRects()].length
    })
    expect(words).toBeLessThanOrEqual(2)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  })

test('when the connection comes back the parts wait for the answer, and do not say Kucino did not answer', async ({
  page,
  context,
}) => {
  let lose = () => {}
  const lost = new Promise<void>((done) => {
    lose = done
  })
  let asked = 0
  let answer = () => {}
  const held = new Promise<void>((done) => {
    answer = done
  })
  await page.route(LIST, async (route) => {
    asked += 1
    if (asked === 1) {
      await lost
      return route.abort()
    }
    // Asked again once the connection is back, and slow to answer.
    await held
    await route.fulfill({ json: [] })
  })
  await page.goto('/#/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await context.setOffline(true)
  lose()
  await page.getByRole('link', { name: 'Me', exact: true }).click()
  const done = part(page, 'Dishes you cooked')
  await expect(done.getByRole('button')).toHaveText(/No connection\..*Try again/)
  await context.setOffline(false)
  await expect.poll(() => asked).toBeGreaterThan(1)
  // The server is being asked. That it did not answer is not known yet, so it is not said.
  await expect(done).toContainText('One moment…')
  await expect(done).toHaveAttribute('aria-busy', 'true')
  await expect(page.getByText('Kucino did not answer.')).toHaveCount(0)
  await expect(page.getByText('No connection.')).toHaveCount(0)
  answer()
  await expect(done).toContainText('Nothing cooked yet.')
})

for (const lang of ['en', 'fil', 'it'] as const)
  test(`where things are kept is one line with its link at 390 in ${lang}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await speaks(page, lang)
    await page.goto('/#/profile')
    const kept = page.locator('.me-kept')
    await expect(kept.getByRole('link')).toBeVisible()
    expect(await kept.evaluate((node) => node.getBoundingClientRect().height)).toBeLessThanOrEqual(48)
  })
