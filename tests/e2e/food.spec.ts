import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

test.use({ locale: 'en-PH', timezoneId: 'Asia/Manila' })
async function say(page: Page, text: string) {
  await page.getByRole('textbox', { name: 'Tell Kucino what you need' }).fill(text)
  await page.keyboard.press('Enter')
  await expect(page.locator('.plan')).not.toHaveAttribute('data-stage', 'loading')
}
const sheetOf = (page: Page) => page.getByRole('dialog', { name: 'Allergies and favourites' })
const allergy = (page: Page, name: string) =>
  sheetOf(page).getByRole('group', { name: 'Allergies' }).getByRole('button', { name, exact: true })
const favourite = (page: Page, name: string) =>
  sheetOf(page).getByRole('group', { name: 'Favourites' }).getByRole('button', { name, exact: true })
async function done(page: Page) {
  await sheetOf(page).getByRole('button', { name: 'Done' }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.locator('.plan')).not.toHaveAttribute('data-stage', 'loading')
}
const line = (page: Page) => page.locator('.food-line:visible')
const stored = (page: Page, key: string) => page.evaluate((name) => localStorage.getItem(name) ?? '', key)

test('allergies, favourites and balance are set by tapping pictures, and the plan keeps to them', async ({
  page,
}) => {
  const sent: string[] = []
  page.on('request', (request) => {
    if (request.url().endsWith('/v1/plans/generate')) sent.push(request.postData() ?? '')
  })
  await page.goto('/#/plan')
  // What was tapped before the sheet opens is still there after it closes.
  await page.getByRole('button', { name: 'More: Adults' }).click()
  await expect(line(page)).toHaveText('Allergies and favourites')
  await line(page).click()
  await expect(sheetOf(page)).toContainText('Always check the label')
  await expect(sheetOf(page)).toContainText('Not medical advice')
  await allergy(page, 'Peanuts').click()
  await expect(allergy(page, 'Peanuts')).toHaveAttribute('aria-pressed', 'true')
  await favourite(page, 'Chicken').click()
  await sheetOf(page).getByRole('switch', { name: 'Balanced macros' }).click()
  // Nothing is asked for while the sheet is open.
  expect(sent).toHaveLength(0)
  await done(page)
  await expect(line(page)).toContainText('No peanuts')
  await expect(line(page)).toContainText('You like chicken')
  await expect(line(page)).toContainText('Balanced macros')
  expect(sent).toHaveLength(0)
  await page.getByRole('button', { name: 'Show dishes' }).click()
  await expect(page.locator('.plan')).toHaveAttribute('data-stage', 'ready')
  expect(sent).toHaveLength(1)
  expect(sent[0]).toContain('"allergies":["peanut"]')
  expect(sent[0]).toContain('"adults":3')
  await expect(page.locator('.face', { hasText: 'Kare' })).toHaveCount(0)
  await expect(page.locator('.plan-wishes')).toContainText('You like chicken')
  // Three figures, said to be an estimate, and never called healthy or safe.
  await expect(page.locator('.plan-macros dt')).toHaveText(['Protein', 'Carbs', 'Fat'])
  await expect(page.locator('.plan-macros dd')).toHaveText([/^\d+ ?g\+?$/, /^\d+ ?g\+?$/, /^\d+ ?g\+?$/])
  await expect(page.locator('.plan-macros')).toContainText('estimated')
  await expect(page.locator('.plan')).not.toContainText(/\bsafe\b|healthy|-free|free of/i)
  // It is kept apart from the plan, comes back by itself, and starting over does not forget it.
  expect(await stored(page, 'kucino-food')).toContain('peanut')
  expect(await stored(page, 'kucino-plan')).not.toContain('peanut')
  await page.getByRole('button', { name: 'Start over' }).click()
  await expect(line(page)).toContainText('No peanuts')
  await page.reload()
  await expect(line(page)).toContainText('No peanuts')
  // Taken off again, it is gone from the device.
  await line(page).click()
  await allergy(page, 'Peanuts').click()
  await done(page)
  await expect(line(page)).not.toContainText('peanuts')
  expect(await stored(page, 'kucino-food')).not.toContain('peanut')
})
test('typed allergies and favourites are repeated back, with what Kucino cannot promise', async ({
  page,
}) => {
  await page.goto('/#/plan')
  await say(page, "500 for 2, dinner, I'm allergic to peanuts, I love chicken")
  await expect(page.locator('.plan-talk')).toContainText(
    'I left out dishes that have or may have peanuts. Always read the label.',
  )
  await expect(page.locator('.plan-talk')).toContainText('Dishes with chicken come first.')
  await expect(line(page)).toContainText('No peanuts')
  await expect(page.locator('.plan-wishes')).toContainText('You like chicken')
  // A favourite is not offered back as something to leave out.
  await expect(page.locator('.plan-steps')).not.toContainText('Without chicken')
  await say(page, 'balanced macros please')
  await expect(page.locator('.plan-talk')).toContainText('These are estimates.')
  await expect(page.locator('.plan-macros')).toBeVisible()
  await say(page, 'no more macros')
  await expect(page.locator('.plan-macros')).toHaveCount(0)
  // The sheet shows what was typed, pressed.
  await line(page).click()
  await expect(allergy(page, 'Peanuts')).toHaveAttribute('aria-pressed', 'true')
  await expect(favourite(page, 'Chicken')).toHaveAttribute('aria-pressed', 'true')
  await expect(sheetOf(page).getByRole('switch')).toHaveAttribute('aria-checked', 'false')
})
test('an allergy Kucino cannot check stops the dishes until the person decides', async ({ page }) => {
  await page.goto('/#/plan')
  await say(page, '500 for 2, dinner')
  await say(page, 'allergic to kiwi')
  await expect(page.locator('.kucino-says')).toHaveText(['I cannot check “kiwi”. Read every label.'])
  await expect(page.locator('.plan-dishes')).toBeHidden()
  const steps = page.locator('.plan-steps').getByRole('button')
  await expect(steps).toHaveText(['Choose allergies', 'Show dishes'])
  // Going on is the person's own choice, and the warning goes on with them.
  await steps.last().click()
  await expect(page.locator('.plan')).toHaveAttribute('data-stage', 'ready')
  await expect(page.locator('.plan-dishes')).toBeVisible()
  await expect(page.locator('.plan-talk')).toContainText('I cannot check “kiwi”. Read every label.')
  await say(page, 'allergic to sesame')
  await steps.first().click()
  await allergy(page, 'Milk').click()
  await done(page)
  await expect(line(page)).toContainText('No milk')
  await expect(page.locator('.plan-dishes')).toBeVisible()
})
test('when every dish may hold an allergen, none is shown and the reason is said', async ({ page }) => {
  await page.goto('/#/plan')
  await say(page, '900 for 2, dinner, allergic to milk, egg, fish, wheat, soy, peanuts and shrimp')
  await expect(page.locator('.kucino-says').first()).toContainText('has or may have')
  await expect(page.locator('.plan-dishes')).toBeHidden()
  await expect(page.locator('.plan-shop')).toBeHidden()
})
test('an allergy set with no connection takes the old dishes off the screen, and is kept', async ({
  page,
  context,
}) => {
  await page.goto('/#/plan')
  await say(page, '900 for 2, dinner')
  await expect(page.locator('.plan-dishes')).toBeVisible()
  await context.setOffline(true)
  await line(page).click()
  await allergy(page, 'Fish').click()
  await done(page)
  await expect(page.locator('.plan-note:not(:empty)')).toContainText('No connection.')
  await expect(page.locator('.plan-dishes')).toBeHidden()
  expect(await stored(page, 'kucino-food')).toContain('fish')
  await context.setOffline(false)
  await page.getByRole('button', { name: 'Try again' }).or(page.locator('.plan-dishes')).first().click()
  await expect(page.locator('.plan-dishes')).toBeVisible()
  await expect(line(page)).toContainText('No fish')
})
for (const [width, height] of [
  [320, 640],
  [834, 1112],
] as const)
  test(`the food sheet is accessible and stays inside a ${width}px screen, light and dark`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/#/plan')
    await line(page).click()
    await sheetOf(page).getByRole('button', { name: 'More', exact: true }).click()
    await allergy(page, 'Milk').click()
    await favourite(page, 'Rice').click()
    await sheetOf(page).getByRole('switch').click()
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      await page.waitForTimeout(700)
      const { violations } = await new AxeBuilder({ page }).include('.food-sheet').analyze()
      expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html.slice(0, 120))])).toEqual([])
    }
    const small = await sheetOf(page).evaluate((sheet) =>
      [...sheet.querySelectorAll('button')]
        .filter((node) => node.offsetParent)
        .map((node) => ({ name: node.textContent, box: node.getBoundingClientRect() }))
        .filter(({ box }) => box.width < 44 || box.height < 44 || box.right > innerWidth || box.left < 0)
        .map(({ name, box }) => `${name} ${Math.round(box.width)}x${Math.round(box.height)}`),
    )
    expect(small).toEqual([])
    // By keyboard as well: a tile is pressed with the space bar.
    await allergy(page, 'Egg').focus()
    await page.keyboard.press('Space')
    await expect(allergy(page, 'Egg')).toHaveAttribute('aria-pressed', 'true')
  })
