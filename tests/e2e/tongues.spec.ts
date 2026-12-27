import { expect, type Page, test } from '@playwright/test'

/** Read in this language, as if it had been chosen before. */
async function read(page: Page, tag: string) {
  await page.addInitScript((chosen) => {
    localStorage.setItem('kucino-ui-lang', chosen)
    localStorage.setItem('kucino-intro-seen', '1')
    localStorage.setItem('kucino-diet', '{"eat":"any","countries":[]}')
  }, tag)
}
/** Words on the screen that stand on two lines, unless a hyphen divides them. */
const broken = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = []
    const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (words.nextNode()) {
      const text = words.currentNode
      const own = text.parentElement
      if (!own?.checkVisibility() || own.getBoundingClientRect().width < 2) continue
      if (getComputedStyle(own).hyphens === 'auto') continue
      for (const word of (text.textContent ?? '').matchAll(/[^\s-]+/g)) {
        const range = document.createRange()
        range.setStart(text, word.index)
        range.setEnd(text, word.index + word[0].length)
        const lines = new Set([...range.getClientRects()].map((line) => Math.round(line.top / 6)))
        if (lines.size > 1) found.push(word[0])
      }
    }
    return found
  })

// The longest words, other scripts, and both directions of reading.
for (const [tag, heading, dir] of [
  ['de', 'Was wollen wir kochen?', 'ltr'],
  ['ru', null, 'ltr'],
  ['hy', null, 'ltr'],
  ['ta', null, 'ltr'],
  ['ar', 'ماذا سنطهو؟', 'rtl'],
  ['he', null, 'rtl'],
] as const) {
  test(`${tag} fits the smallest phone with its words whole`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 })
    await read(page, tag)
    for (const path of ['/', '/#/explore', '/#/plan', '/#/chefs']) {
      await page.goto(`/?quality=lite${path.slice(1)}`)
      await expect(page.locator('html')).toHaveAttribute('lang', tag)
      await expect(page.locator('html')).toHaveAttribute('dir', dir)
      await expect(page.locator('.page h1, .page h2').first()).toBeAttached()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
      expect(await broken(page), path).toEqual([])
      if (heading && path === '/#/plan')
        await expect(page.locator('.plan-head h1, h1').first()).toHaveText(heading)
    }
  })
}

test('a language can be read again without a connection', async ({ page, context }) => {
  await read(page, 'ja')
  await page.goto('/?quality=lite#/plan')
  await expect(page.getByRole('button', { name: '料理を表示' })).toBeVisible()
  await page.evaluate(async () => (await navigator.serviceWorker?.ready)?.active?.state)
  await page.reload()
  await expect(page.getByRole('button', { name: '料理を表示' })).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
  await expect(page.getByRole('link', { name: 'ホーム' })).toBeVisible()
})
