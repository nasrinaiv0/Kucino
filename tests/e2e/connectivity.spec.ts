import { expect, test } from '@playwright/test'

// Keep the service worker enabled to exercise the shipped shell and the actual
// encrypted profile. Do not substitute the isolated queue test harness here.
test('offline recipe reload restores a guided session and confirms a queued meal exactly once', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000)
  await page.goto('/#/recipe/adobo')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, { timeout: 25000 })
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: 'Start cooking' }).click()
  await dialog.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(dialog.getByText('Step 1 of 6')).toBeVisible()
  await context.setOffline(true)
  await page.waitForFunction(() => !navigator.onLine)
  await dialog.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(dialog.getByText('Step 2 of 6')).toBeVisible()
  await expect(dialog.getByText('Offline. Saved on this device.')).toBeVisible()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chicken Adobo')
  await expect(page.locator('[data-line]')).toHaveCount(8)
  await expect(page.locator('.instructions li').last()).toBeAttached()
  await page.getByRole('button', { name: 'Continue cooking' }).click()
  await dialog.getByRole('button', { name: 'Resume', exact: true }).click()
  for (let i = 2; i <= 6; i++) {
    await expect(dialog.getByText(`Step ${i} of 6`)).toBeVisible()
    const check = dialog.getByRole('checkbox')
    if (await check.count()) {
      await check.check()
      await expect(dialog.locator('h3.step-title')).toBeFocused()
    }
    await dialog.getByRole('button', { name: i === 6 ? 'Finish' : 'Next', exact: true }).click()
  }
  await dialog.getByRole('button', { name: 'Yes, I cooked it' }).click()
  await expect(dialog.getByRole('heading', { name: 'Saved here for now' })).toBeVisible()
  const confirmed = page.waitForResponse((r) => r.url().endsWith('/complete') && r.ok())
  await context.setOffline(false)
  await confirmed
  await expect(dialog.getByRole('heading', { name: 'Enjoy your meal!' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Done' }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Recipe collection' }).click()
  await page.getByRole('button', { name: 'History' }).click()
  await expect(page.locator('.page-scroll > .collection .catalog-item')).toHaveCount(1)
  await expect(page.locator('.page-scroll > .collection .catalog-item')).toContainText('1 batch')
})

test('a conflicting server edit cannot silently complete the offline meal', async ({ page, context }) => {
  test.setTimeout(100_000)
  await page.goto('/#/recipe/gelato')
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: 'Start cooking' }).click()
  const started = page.waitForResponse((r) => r.url().endsWith('/cooking-sessions') && r.status() === 201)
  await dialog.getByRole('button', { name: 'Start', exact: true }).click()
  const response = await started
  const { id, revision } = await response.json()
  const account = await response.request().headerValue('X-Kucino-Profile')
  expect(account).toBeTruthy()
  const headers = {
    'X-Kucino-Profile': account ?? '',
    origin: new URL(page.url()).origin,
    'X-Kucino': 'recipe',
  }
  // A separate API client makes progress without notifying the original page.
  await expect(dialog.getByText('Step 1 of 5')).toBeVisible()
  const remote = await page.request.post(`/v1/cooking-sessions/${id}/events`, {
    headers: { ...headers, 'Idempotency-Key': crypto.randomUUID() },
    data: { expectedRevision: revision, event: { kind: 'step', stepId: 'boil' } },
  })
  expect(remote.ok()).toBe(true)
  await context.setOffline(true)
  await page.waitForFunction(() => !navigator.onLine)
  for (let i = 1; i <= 5; i++) {
    await expect(dialog.getByText(`Step ${i} of 5`)).toBeVisible()
    const check = dialog.getByRole('checkbox')
    if (await check.count()) {
      await check.check()
      await expect(dialog.locator('h3.step-title')).toBeFocused()
    }
    await dialog.getByRole('button', { name: i === 5 ? 'Finish' : 'Next', exact: true }).click()
  }
  await dialog.getByRole('button', { name: 'Yes, I cooked it' }).click()
  await expect(dialog.getByRole('heading', { name: 'Saved here for now' })).toBeVisible()
  await context.setOffline(false)
  await expect(dialog.getByRole('heading', { name: 'Steps changed' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Get the latest' }).click()
  await expect(dialog.getByText('Step 2 of 5')).toBeVisible()
  const entries = await page.request.get('/v1/me/cooking-history', { headers })
  expect(entries.ok()).toBe(true)
  expect(await entries.json()).toEqual([])
})
