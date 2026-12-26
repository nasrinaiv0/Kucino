import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { layout, plan } from '../../apps/mobile/viewer/space.ts'
import { records, SHOTS } from '../../tools/menu.ts'
import { digest, filesOf, plateLibrary, RECORD, readPlates } from '../../tools/plates.ts'

const PLATED = 'content/plated'
const emit = async (file: string) => `/${file}`
const kept = await readPlates(PLATED)
const root = await mkdtemp(join(tmpdir(), 'plates-'))
after(() => rm(root, { recursive: true, force: true }))

test('every dish in 3D is on the menu and was raised from the photograph shown there', async () => {
  const { held } = await records('content/menu')
  assert.ok(Object.keys(kept).length > 0)
  for (const [dish, { photo, full, lite }] of Object.entries(kept)) {
    assert.equal(photo, held[dish]?.find(({ shot }) => shot === SHOTS.above)?.from, dish)
    assert.ok(lite.triangles < full.triangles && lite.bytes < full.bytes, dish)
    assert.ok(
      full.nodes.some((node) => node.startsWith('vessel')),
      dish,
    )
  }
  // Nothing lies in the folder that is not recorded, and nothing recorded is missing.
  const files = Object.keys(kept).flatMap((dish) => Object.values(filesOf(dish)))
  assert.deepEqual((await readdir(PLATED)).sort(), [...files, RECORD].sort())
})
test('a dish goes into the app with its models, and goes back to pictures when its photo changes', async () => {
  const [entry] = Object.entries(kept)
  assert.ok(entry)
  const [dish, { photo, full }] = entry
  const raised = await plateLibrary(PLATED, emit)
  const plated = await raised(dish, photo)
  assert.equal(plated?.full.url, `/${dish}-3d-${full.sha256.slice(0, 16)}.glb`)
  assert.match(plated?.still ?? '', /-3d-[0-9a-f]{16}\.webp$/)
  assert.match(plated?.tone ?? '', /^#[0-9a-f]{6}$/)
  assert.equal(await raised(dish, digest(Buffer.from('another photo'))), undefined)
  assert.equal(await raised('nothing', photo), undefined)
})
test('a model that is not the one recorded stops the build', async () => {
  const [entry] = Object.entries(kept)
  assert.ok(entry)
  const [dish, plate] = entry
  await writeFile(join(root, RECORD), JSON.stringify({ [dish]: plate }))
  for (const file of Object.values(filesOf(dish)))
    await writeFile(join(root, file), await readFile(join(PLATED, file)))
  await writeFile(join(root, filesOf(dish).lite), 'something else')
  const raised = await plateLibrary(root, emit)
  await assert.rejects(raised(dish, plate.photo), /digest/)
  await writeFile(join(root, RECORD), JSON.stringify({ [dish]: { ...plate, air: 'smoke' } }))
  await assert.rejects(plateLibrary(root, emit))
})
test('a dish without ingredients to lay out still has one page to stand on', () => {
  for (const [width, height] of [
    [320, 371],
    [390, 490],
    [844, 390],
  ] as const) {
    const grid = plan(width, height, 0, () => 0)
    assert.equal(grid.pages, 1)
    assert.deepEqual(layout(grid, 0).slots, [])
  }
})
