import { expect, type Page, test } from '@playwright/test'

/** The dishes whose vapour is moving by itself. The turn of the counter does not count. */
const moving = (page: Page) =>
  page.evaluate(() => {
    const ids = document.getAnimations().flatMap(({ effect, playState, timeline }) => {
      if (playState !== 'running' || timeline !== document.timeline) return []
      const target = effect instanceof KeyframeEffect ? effect.target : null
      const card = target?.closest('.deck .melt')
      return card instanceof HTMLElement && target !== card ? [card.dataset.subject ?? ''] : []
    })
    return [...new Set(ids)]
  })
const turnTo = (page: Page, dish: string) =>
  page
    .locator(`.deck li:has([data-subject="${dish}"])`)
    .evaluate((item) => item.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'instant' }))

test('only the dish in front has moving vapour, and only while it is seen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#/')
  await turnTo(page, 'adobo')
  await expect.poll(() => moving(page)).toEqual(['adobo'])
  await turnTo(page, 'kare')
  await expect.poll(() => moving(page)).toEqual(['kare'])
  await page
    .locator('.chef-row')
    .evaluate((row) => row.scrollIntoView({ block: 'start', behavior: 'instant' }))
  await expect.poll(() => moving(page)).toEqual([])
})
test('hot dishes steam, frozen ones shed mist, and a photograph keeps its own air', async ({ page }) => {
  await page.goto('/#/')
  const card = (dish: string) => page.locator(`.deck [data-subject="${dish}"]`)
  await expect(card('adobo').locator('.vapour.hot')).toHaveCount(1)
  await expect(card('gelato').locator('.vapour.cold')).toHaveCount(1)
  await expect(card('pears').locator('.vapour')).toHaveCount(0)
  await expect(card('halo').locator(':is(.vapour, .behind)')).toHaveCount(0)
  for (const dish of ['adobo', 'gelato', 'pears']) await expect(card(dish).locator('.behind')).toHaveCount(1)
})
test('steam turned off in the settings stills the cards too', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kucino-ui-steam', 'off'))
  await page.goto('/#/')
  await turnTo(page, 'adobo')
  await expect(page.locator('.deck li[data-alive]')).toHaveCount(1)
  expect(await moving(page)).toEqual([])
  await expect(page.locator('.vapour').first()).toBeHidden()
})
test('with less motion nothing moves, and the vapour is still there', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/')
  await turnTo(page, 'adobo')
  await expect(page.locator('.deck li[data-alive]')).toHaveCount(1)
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  await expect(page.locator('.deck li[data-alive] .vapour i').first()).toHaveCSS('opacity', '1')
})
