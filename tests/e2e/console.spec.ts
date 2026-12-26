import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import sharp from 'sharp'
import { assets, consoleServer } from '../../apps/console/server.ts'
import { Shelf } from '../../apps/console/shelf.ts'

const photo = async (name: string, red: number) => ({
  name,
  mimeType: 'image/jpeg',
  buffer: await sharp({
    create: { width: 900, height: 700, channels: 3, background: { r: red, g: 90, b: 60 } },
  })
    .jpeg()
    .toBuffer(),
})

test('the owner adds, reorders, removes and restores photos', async ({ page }) => {
  const root = await mkdtemp(join(tmpdir(), 'console-ui-'))
  const server = consoleServer({
    shelf: new Shelf(root, ['adobo']),
    key: 'key',
    names: { adobo: 'Chicken Adobo' },
    assets: await assets(),
    publish: async () => {},
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const address = server.address()
  if (!address || typeof address !== 'object') throw new Error('No port')
  const saved = async () =>
    (JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8')).adobo as { file: string }[]).map(
      (entry) => entry.file,
    )
  try {
    await page.goto(`http://127.0.0.1:${address.port}/#key=key`)
    await expect(page.getByText('No photos yet.')).toBeVisible()
    // The key must not stay in the address bar.
    expect(page.url()).not.toContain('key=')
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Add photos' }).click()
    await (await chooser).setFiles([await photo('one.jpg', 20), await photo('two.jpg', 200)])
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Photographer').fill('Owner')
    await dialog.getByRole('button', { name: 'Add 2 photos' }).click()
    // Permission has to be confirmed first.
    await expect(dialog).toBeVisible()
    await dialog.getByLabel('I have the right').check()
    await dialog.getByRole('button', { name: 'Add 2 photos' }).click()
    await expect(dialog).toBeHidden()
    const tiles = page.locator('.tile')
    await expect(tiles).toHaveCount(2)
    const [first, second] = await saved()
    await tiles.first().getByRole('button', { name: 'Move later' }).click()
    await expect.poll(saved).toEqual([second, first])
    await tiles.first().getByRole('button', { name: 'Remove' }).click()
    await expect(tiles).toHaveCount(1)
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(tiles).toHaveCount(2)
    expect(await saved()).toEqual([second, first])
    const scan = await new AxeBuilder({ page }).analyze()
    expect(scan.violations).toEqual([])
    await page.getByRole('button', { name: 'Update app' }).click()
    await expect(page.getByText('The app is up to date.')).toBeVisible()
  } finally {
    server.close()
    await rm(root, { recursive: true })
  }
})
