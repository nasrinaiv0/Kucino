import { expect, test } from '@playwright/test'
import { openSettings } from './ways.ts'

test('the language is one row in settings that opens a list to search and choose from', async ({ page }) => {
  await page.goto('/?quality=lite#/recipe/adobo')
  await openSettings(page)
  await page.getByRole('button', { name: 'Language: English' }).click()
  const sheet = page.getByRole('dialog', { name: 'Language' })
  await expect(sheet.getByRole('listitem').first()).toBeVisible()
  // The language in use is marked, and each name is in its own language for a screen reader.
  await expect(sheet.locator('[aria-current="true"]')).toHaveText(/English/)
  await expect(sheet.locator('.own[lang="it"]')).toHaveText('Italiano')
  const find = sheet.getByRole('searchbox', { name: 'Find a language' })
  await find.fill('klingon')
  await expect(sheet.getByRole('listitem')).toHaveCount(0)
  await expect(sheet.getByRole('status')).toHaveText('No language by that name.')
  // Found by its English name as well as its own.
  await find.fill('ital')
  await expect(sheet.getByRole('listitem')).toHaveCount(1)
  await sheet.getByRole('button', { name: /Italiano/ }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('lang', 'it')
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  await expect(page.getByRole('heading', { name: 'Impostazioni' })).toBeVisible()
  // The choice is kept, and the way back to the page is still there.
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Impostazioni' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Lingua: Italiano' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Io')
  await page.goBack()
  await expect(page.getByRole('button', { name: 'Inizia a cucinare' })).toBeVisible()
})
