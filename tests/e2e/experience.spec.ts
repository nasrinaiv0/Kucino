import { expect, type Page, test } from '@playwright/test'

async function historyFor(page: Page) {
  const origin = new URL(page.url()).origin
  const bootstrap = await page.request.post('/v1/demo', {
    headers: { origin, 'X-Kucino': 'recipe' },
    data: {},
  })
  expect(bootstrap.ok()).toBe(true)
  const { account } = await bootstrap.json()
  const response = await page.request.get('/v1/me/cooking-history', {
    headers: { 'X-Kucino-Profile': account },
  })
  expect(response.ok()).toBe(true)
  return response.json()
}

async function open(page: Page, path = '/#/recipe/adobo') {
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('.viewer')).toHaveAttribute('data-state', 'ASSEMBLED')
}
test('30% viewer, gestures, reversible real geometry and list synchronization', async ({ page }) => {
  await open(page)
  const viewer = page.locator('.viewer')
  const canvas = viewer.locator('canvas.turntable')
  const bounds = await canvas.boundingBox()
  expect(bounds).toBeTruthy()
  if (!bounds) throw new Error('No canvas')
  expect(bounds.height).toBeCloseTo(844 * 0.3, 0)
  const x = bounds.width / 2,
    y = bounds.height / 2
  // A sideways drag now changes dish, so turning takes Shift (or two fingers).
  await page.keyboard.down('Shift')
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 90, y + 26, { steps: 10 })
  await page.mouse.up()
  await page.keyboard.up('Shift')
  await expect(viewer).toHaveAttribute('data-state', 'ASSEMBLED')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chicken Adobo')
  await expect.poll(() => viewer.getAttribute('data-yaw')).not.toBe('0')
  await canvas.tap({ position: { x, y } })
  await expect(viewer).toHaveAttribute('data-state', 'DECONSTRUCTED')
  await expect(page.locator('.label').first()).toContainText('Chicken')
  await page.locator('.label').first().click()
  await expect(page.locator('[data-line=chicken] .select')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('[data-line=garlic] .select').click()
  await expect(viewer.locator('button.label[aria-pressed=true]')).toContainText('4 cloves')
  await page.getByRole('button', { name: 'Increase quantity' }).click()
  await expect(viewer.locator('button.label[aria-pressed=true]')).toContainText('6 cloves')
  await page.getByRole('button', { name: 'Back to dish', exact: true }).click()
  await expect(viewer).toHaveAttribute('data-state', 'ASSEMBLED')
  await expect(page.locator('[data-line=rice]')).toContainText('As needed')
  await expect(page.getByRole('button', { name: 'Start cooking' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Cooking instructions' })).toBeAttached()
  expect(await historyFor(page)).toEqual([])
})
test('swiping or tapping the next dish changes recipe without stacking history', async ({ page }) => {
  await open(page)
  const title = page.getByRole('heading', { level: 1 })
  const viewer = page.locator('.viewer')
  await expect(viewer).toHaveAttribute('data-state', 'ASSEMBLED', { timeout: 25_000 })
  const length = () => page.evaluate(() => history.length)
  const before = await length()
  const bounds = await viewer.boundingBox()
  if (!bounds) throw new Error('No viewer')
  const y = bounds.height / 2
  await page.mouse.move(bounds.width * 0.8, y)
  await page.mouse.down()
  await page.mouse.move(bounds.width * 0.2, y, { steps: 8 })
  await page.mouse.up()
  await expect(title).not.toHaveText('Chicken Adobo')
  await page.getByRole('button', { name: 'Previous dish: Chicken Adobo' }).click()
  await expect(title).toHaveText('Chicken Adobo')
  expect(await length()).toBe(before)
})

test('typed servings are tidied, bounded and recalculated by the server', async ({ page }) => {
  await open(page, '/#/recipe/aglio')
  const field = page.getByRole('textbox', { name: 'Number of servings' })
  const spaghetti = page.locator('[data-line] .amount').first()
  for (const [typed, shown, amount] of [
    ['7', '7', '560 g'],
    ['99', '24', '1920 g'],
    ['many', '24', '1920 g'],
    ['3', '3', '240 g'],
  ] as const) {
    await field.fill(typed)
    await field.press('Enter')
    await expect(field).toHaveValue(shown)
    await expect(spaghetti).toHaveText(amount)
  }
})

test('photos enlarge on a cylinder that turns both ways and closes', async ({ page }) => {
  await open(page)
  const shots = page.locator('.shot')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  test.skip((await shots.count()) === 0, 'No licensed photos are bundled in this build')
  expect(await shots.count()).toBeGreaterThan(5)
  const total = await shots.count()
  await shots.nth(1).click()
  const dialog = page.getByRole('dialog')
  const title = dialog.getByRole('heading')
  await expect(title).toHaveText(`2 / ${total}`)
  await expect(dialog.locator('.credit a').first()).toHaveAttribute('href', /^https:/)
  await page.keyboard.press('ArrowRight')
  await expect(title).toHaveText(`3 / ${total}`)
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(title).toHaveText(`${total} / ${total}`)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(shots.nth(1)).toBeFocused()
})

test.describe('Media failure injection', () => {
  // A controlling worker can bypass Playwright request routing on WebKit.
  // Block its installation only in these transport fault fixtures.
  test.use({ serviceWorkers: 'block' })
  test('blocked 3D and blocked preview preserve every ingredient, safety statement and step', async ({
    page,
  }) => {
    let blocked = 0
    await page.route('**/media/**', (route) => {
      blocked++
      return route.fulfill({ status: 404, body: 'Unavailable' })
    })
    await page.goto('/#/recipe/sinigang')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Sinigang')
    await expect(page.locator('[data-line]')).toHaveCount(15)
    await expect(page.locator('.viewer')).toHaveAttribute('data-state', 'UNAVAILABLE')
    await expect(page.getByRole('button', { name: 'Start cooking' })).toBeEnabled()
    await expect(page.locator('.instructions li').last()).toBeAttached()
    expect(blocked).toBeGreaterThan(1)
  })
})
test('guided cooking, save, explicit safety checks and idempotent history', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Save recipe', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Remove bookmark' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Start cooking' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.ingredients-total li')).toHaveCount(await page.locator('[data-line]').count())
  await expect(dialog.locator('.ingredients-total')).toContainText('4 cloves')
  await dialog.getByRole('button', { name: 'Begin step 1' }).click()
  for (let i = 0; i < 6; i++) {
    await expect(dialog.getByText(`Step ${i + 1} of 6`)).toBeVisible()
    const heading = dialog.locator('h3.step-title')
    await expect(heading).toBeFocused()
    const check = dialog.getByRole('checkbox')
    if (await check.count()) {
      await check.check()
      await expect(heading).toBeFocused()
    }
    await dialog.getByRole('button', { name: i === 5 ? 'Review and finish' : 'Next step' }).click()
  }
  expect(await historyFor(page)).toEqual([])
  await dialog.getByRole('combobox', { name: 'Batches cooked' }).selectOption('1.5')
  await dialog.getByRole('button', { name: 'Confirm cooked' }).click()
  await expect(dialog.getByRole('heading', { name: 'Cooking complete' })).toBeVisible()
  const saved = await historyFor(page)
  expect(saved).toHaveLength(1)
  expect(saved[0].actualPortions).toBe('1.5')
  await dialog.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: 'Recipe collection' }).click()
  await page.getByRole('button', { name: 'History' }).click()
  const meal = page.getByRole('button', { name: /Chicken Adobo.*1½ batches.*wikibooks\.4630209\.1/ })
  await expect(meal).toContainText(/\d+:\d+/)
  await meal.click()
  await expect(page.locator('[data-line=garlic]')).toContainText('6 cloves')
  expect(page.url()).not.toContain('1.5')
})

test('opening after idle loads every model on the first animated page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page, '/?probe=1#/recipe/adobo')
  const viewer = page.locator('.viewer')
  await expect(viewer).toHaveAttribute('data-probe', /"frames":/)
  await viewer.locator('.explode').click()
  await expect(viewer).toHaveAttribute('data-state', 'DECONSTRUCTED')
  const labels = await viewer.locator('button.label').count()
  expect(labels).toBeGreaterThan(0)
  await expect
    .poll(async () => {
      const report = JSON.parse((await viewer.getAttribute('data-probe')) ?? '{}')
      return { models: report.projected.length, failed: report.failed }
    })
    .toEqual({ models: labels + 1, failed: [] })
})

test('guide warns about a clock jump without claiming completion', async ({ page }) => {
  await page.addInitScript(() => {
    const wall = Date.now
    let offset = 0
    Date.now = () => wall() + offset
    window.addEventListener('jump-clock', () => {
      offset = 60_000
    })
  })
  await open(page)
  await page.getByRole('button', { name: 'Start cooking' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Begin step 1' }).click()
  await dialog.getByRole('spinbutton', { name: 'Seconds' }).fill('45')
  await dialog.getByRole('button', { name: 'Add timer' }).click()
  await expect(dialog.locator('.timer-row .time')).toContainText('0:')
  await page.evaluate(() => {
    window.dispatchEvent(new Event('jump-clock'))
  })
  await expect(dialog.getByRole('status').filter({ hasText: 'Clock changed' })).toBeVisible()
  await expect(dialog.locator('.timer-row .time')).not.toContainText('Time’s up')
  expect(await historyFor(page)).toEqual([])
})

test('a video tutorial asks nothing of YouTube until it is played', async ({ page }) => {
  const outside: string[] = []
  await page.route(/youtube|ytimg|googlevideo/, async (route) => {
    outside.push(route.request().url())
    await route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>stub</title>' })
  })
  await page.goto('/#/recipe/adobo')
  const videos = page.locator('.videos')
  await expect(videos.getByRole('button', { name: /^Play video:/ })).toBeVisible()
  expect(outside).toEqual([])
  const other = videos.getByRole('button', { name: /^Easy Chicken Adobo/ })
  // Its title must be on screen, not only announced.
  await expect(other).toContainText('Easy Chicken Adobo')
  await other.click()
  const frame = videos.locator('iframe')
  await expect(frame).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/mtyULaM6RfQ\?/)
  await expect(frame).toHaveAttribute('title', 'Easy Chicken Adobo')
  await expect.poll(() => outside.length).toBeGreaterThan(0)
  // YouTube's terms ask for a player of at least 200 by 200 pixels.
  await page.setViewportSize({ width: 320, height: 568 })
  expect((await frame.boundingBox())?.height).toBeGreaterThanOrEqual(200)
  await page.getByRole('button', { name: 'Start cooking' }).click()
  await expect(videos.locator('iframe')).toHaveCount(0)
})
