import { AxeBuilder } from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('dishes that can be cooked halal carry the mark, and the pork dish does not', async ({ page }) => {
  await page.goto('/#/explore')
  const dishes = page.locator('.page-scroll > .collection .catalog-item')
  await expect(dishes.filter({ hasText: 'Chicken Adobo' })).toHaveAccessibleName(/Halal-friendly$/)
  await expect(dishes.filter({ hasText: 'Sinigang' }).locator('.halal')).toHaveCount(0)
  await expect(page.locator('.catalog-item .halal')).toHaveCount((await dishes.count()) - 1)
  // The mark keeps to its corner and never touches a dish's name, however long.
  for (const width of [320, 390, 834]) {
    await page.setViewportSize({ width, height: 844 })
    const touching = await page.locator('.catalog-item').evaluateAll((cards) =>
      cards.flatMap((card) => {
        const mark = card.querySelector('.halal svg')?.getBoundingClientRect()
        const name = card.querySelector('strong')
        if (!mark || !name) return []
        const line = document.createRange()
        line.selectNodeContents(name)
        const met = [...line.getClientRects()].some(
          (box) => box.right > mark.left && box.bottom > mark.top + 4 && box.left < mark.right,
        )
        return met ? [name.textContent] : []
      }),
    )
    expect(touching, `at ${width}px`).toEqual([])
  }
})
test('the same dish earns the mark once its meat is not pork', async ({ page }) => {
  await page.goto('/?quality=lite#/recipe/sinigang')
  await expect(page.getByRole('heading', { level: 1, name: 'Sinigang' })).toBeVisible()
  const mark = page.getByRole('button', { name: 'Halal-friendly' })
  await expect(mark).toHaveCount(0)
  await page.getByRole('button', { name: 'Change meat' }).click()
  await page.getByRole('button', { name: 'Beef' }).click()
  await expect(mark).toBeVisible()
})
test('the mark opens to what it means, what to buy certified and what it does not promise', async ({
  page,
}) => {
  await page.goto('/?quality=lite#/recipe/pancit')
  const mark = page.getByRole('button', { name: 'Halal-friendly' })
  const box = await mark.boundingBox()
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44)
  await mark.click()
  const about = page.getByRole('dialog')
  await expect(about.getByText('No pork and no alcohol in the recipe.')).toBeVisible()
  await expect(about.locator('dl')).toContainText('Buy halal-certifiedCooked chicken, Chicken stock')
  await expect(about.locator('dl')).toContainText('Check the labelSoy sauce, Fish sauce')
  await expect(about.locator('dl')).toContainText('Opinions differShrimp')
  await expect(about.getByText('Not a halal certificate.')).toBeVisible()
  const found = await new AxeBuilder({ page }).include('dialog').analyze()
  expect(found.violations.map(({ id }) => id)).toEqual([])
})
test('Explore can show only halal-friendly dishes, from an address that can be shared', async ({ page }) => {
  await page.goto('/#/explore?diet=halal')
  await expect(page.locator('.catalog-item')).not.toHaveCount(0)
  // The pork soup leaves, and the same soup cooked with beef stands in for it.
  await expect(page.getByRole('button', { name: /^Sinigang/ })).toHaveCount(0)
  await expect(
    page.locator('.page-scroll > .collection .catalog-item').filter({ hasText: 'Beef Sinigang' }),
  ).toHaveCount(1)
  await expect(page.locator('.chosen').getByRole('button')).toHaveText(['Halal-friendly'])
})
