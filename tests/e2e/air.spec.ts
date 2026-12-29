import { expect, test } from '@playwright/test'

/** The recipes of the kitchen. Each has the owner's own pictures, so none shows its 3D still on a card. */
const DISHES = ['adobo', 'aglio', 'gelato', 'halo', 'kare', 'pancit', 'pears', 'sinigang', 'tinola']

test('every dish shows its photograph, which keeps its own air', async ({ page }) => {
  await page.goto('/#/')
  const card = (dish: string) => page.locator(`.deck [data-subject="${dish}"]`)
  await expect(card('adobo')).toHaveCount(1)
  // No steam is drawn over a photograph, and nothing of the 3D dish stands behind it.
  await expect(page.locator('.deck :is(.vapour, .behind)')).toHaveCount(0)
  await page.goto('/#/explore')
  const tiles = page.locator('.page-scroll > .collection .catalog-item')
  await expect(tiles).toHaveCount(DISHES.length)
  await expect(tiles.locator(':is(.vapour, .behind)')).toHaveCount(0)
})
for (const dish of [...DISHES, 'sinigang_beef', 'sinigang_chicken', 'sinigang_lamb'])
  test(`${dish} has its five pictures`, async ({ page }) => {
    await page.goto(`/#/recipe/${dish}`)
    await expect(page.locator('.strip .shot')).toHaveCount(5)
  })
