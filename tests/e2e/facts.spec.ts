import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

const notice = (page: Page) => page.getByRole('region', { name: 'Allergy notice' })
const facts = (page: Page) => page.getByRole('region', { name: 'Nutrition facts' })

test('the allergy notice comes before the ingredients and says what is certain and what is not', async ({
  page,
}) => {
  await page.goto('/#/recipe/halo')
  await expect(notice(page)).toContainText('Contains')
  for (const allergen of ['Milk', 'Egg', 'Coconut']) await expect(notice(page)).toContainText(allergen)
  await expect(notice(page)).toContainText('Always check the label. This list may miss some.')
  const top = await notice(page).boundingBox()
  const list = await page.locator('.ingredients').boundingBox()
  expect(top && list && top.y < list.y).toBe(true)
  // Nothing found is not a promise: the notice stays, without a list.
  await page.goto('/#/recipe/gelato')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lemon Gelato')
  await expect(notice(page)).not.toContainText('ontains')
  await expect(notice(page)).toContainText('Always check the label.')
})

test('calories and macros show at once, the rest behind one tap, always as estimates', async ({ page }) => {
  await page.goto('/#/recipe/sinigang')
  const card = facts(page)
  await expect(card).toContainText('1 serving')
  await expect(card.locator('.energy')).toHaveText(/^\d[\d,]*\+? kcal$/)
  for (const macro of ['Protein', 'Carbs', 'Fat']) await expect(card.locator('.macros')).toContainText(macro)
  await expect(card).toContainText(
    'Estimates only. The nutrients and macros you get are not guaranteed to be the same.',
  )
  const sodium = card.getByText('Sodium', { exact: true })
  await expect(sodium).toBeHidden()
  await card.getByText('More', { exact: true }).click()
  await expect(sodium).toBeVisible()
  await expect(card).toContainText('Not counted: ')
  await expect(card).toContainText('We count 5 servings.')
  await expect(card).toContainText('Not medical advice.')
  await expect(card.getByRole('link')).toHaveAttribute('href', 'https://fdc.nal.usda.gov/')
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    const results = await new AxeBuilder({ page }).include('.allergy').include('.nutrition').analyze()
    expect(results.violations).toEqual([])
  }
})

test('one serving stays one serving when the batch grows, and another meat has its own numbers', async ({
  page,
}) => {
  await page.goto('/#/recipe/sinigang')
  const energy = facts(page).locator('.energy')
  const pork = await energy.innerText()
  await page.getByRole('button', { name: 'Increase quantity' }).click()
  await expect(page.locator('[data-line=beans] .amount')).toHaveText('300 g')
  await expect(energy).toHaveText(pork)
  await page.getByRole('button', { name: 'Change meat' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Chicken' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chicken Sinigang')
  await expect(energy).not.toHaveText(pork)
})

test('the facts fit a very small phone in a long language', async ({ page }) => {
  await page.setViewportSize({ width: 280, height: 653 })
  await page.addInitScript(() => localStorage.setItem('kucino-ui-lang', 'de'))
  await page.goto('/#/recipe/pancit')
  const card = page.getByRole('region', { name: 'Nährwerte' })
  await card.getByText('Mehr', { exact: true }).click()
  await expect(card).toContainText('Nur Schätzwerte.')
  const wide = await page.locator('.allergy, .allergy *, .nutrition, .nutrition *').evaluateAll((nodes) =>
    nodes
      .filter((node) => {
        const { left, right } = node.getBoundingClientRect()
        return left < 0 || right > innerWidth
      })
      .map((node) => node.className),
  )
  expect(wide).toEqual([])
})
