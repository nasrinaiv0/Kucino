import { expect, test } from '@playwright/test'
import { eraseSheet } from './ways.ts'

// With the worker, as on a phone: the app itself still loads without a connection.
test.use({ reducedMotion: 'reduce' })

test('after erasing without a connection, "Start again" says the app waits, and it opens by itself when online', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000)
  await page.goto('/#/recipe/adobo')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, { timeout: 25000 })
  const sheet = await eraseSheet(page)
  await context.setOffline(true)
  await page.waitForFunction(() => !navigator.onLine)
  await sheet.getByRole('button', { name: 'Erase it' }).click()
  await expect(sheet.locator('.erase-said')).toHaveText(
    'Erased on this device. Kucino’s server will be told as soon as it can be reached.',
  )
  await expect(sheet.locator('p')).toHaveText([
    'Erased on this device. Kucino’s server will be told as soon as it can be reached.',
    'Kucino opens again once there is a connection.',
  ])
  await sheet.getByRole('button', { name: 'Start again' }).click()
  // Not the first questions over empty picture tiles, and nothing that sounds like a fault.
  const waits = page.getByText('Kucino opens again once there is a connection.')
  await expect(waits).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await expect(page.locator('.ask-screen')).toHaveCount(0)
  await expect(page.getByText('This did not open. Try again.')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
  // The connection returns. Nobody presses anything: the questions come, with their pictures.
  await context.setOffline(false)
  await expect(page.getByRole('heading', { name: 'How do you eat?' })).toBeVisible({ timeout: 30_000 })
  await expect(waits).toHaveCount(0)
  await expect(page.locator('.ask-diets img').first()).toBeVisible()
  for (const name of ['Skip', 'No allergies', 'All countries'])
    await page.getByRole('button', { name }).click()
  await expect(page.locator('.deck')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('kucino-erase'))).toBeNull()
})
