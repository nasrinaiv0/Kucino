import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import sharp from 'sharp'
import { AI_IMAGE } from '../../apps/mobile/gallery/photos.ts'
import { unpack } from '../../apps/mobile/menu/dishes.ts'
import { soonValues } from '../../apps/mobile/menu/find.ts'
import { importLibrary } from '../../tools/library.ts'
import { menuLibrary, records } from '../../tools/menu.ts'

const root = await mkdtemp(join(tmpdir(), 'menu-'))
after(() => rm(root, { recursive: true, force: true }))
const picture = (background: string) =>
  sharp({ create: { width: 1600, height: 1200, channels: 3, background } })
    .jpeg()
    .toBuffer()
const [red, green] = [await picture('#a0452a'), await picture('#2a7a3a')]
const known = {
  laksa: { library: '001', name: 'Laksa', country: ['MY', 'SG'], type: 'noodles', main: ['seafood'] },
  duck: { library: '002', name: 'Duck', country: ['CN'], type: null, main: [] },
  halo: { library: '003', name: 'Halo', country: ['PH'], type: 'dessert', main: [], shots: [3], why: 'x' },
}
async function fresh(name: string) {
  const [library, menu] = [join(root, `${name}-library`), join(root, `${name}-menu`)]
  for (const [folder, shots] of [
    ['001_laksa', ['01_ingredients', '03_macro']],
    ['002_duck', ['01_ingredients']],
    ['003_halo', ['01_ingredients', '03_macro']],
    ['009_other', ['01_ingredients']],
  ] as const) {
    await mkdir(join(library, folder), { recursive: true })
    for (const shot of shots) await writeFile(join(library, folder, `${shot}.jpg`), red)
  }
  await mkdir(menu)
  await writeFile(join(menu, 'dishes.json'), JSON.stringify(known))
  await writeFile(join(menu, 'pictures.json'), '{}')
  return { library, menu }
}
const emit = async (file: string) => `/${file}`

test('a library is brought in once, and only what is new after that', async () => {
  const { library, menu } = await fresh('import')
  const first = await importLibrary(library, menu)
  // Halo's ingredients picture is left out on purpose.
  assert.deepEqual([first.pictures, first.added], [5, 4])
  assert.deepEqual(first.unknown, ['009_other'])
  assert.deepEqual(first.lacking.find(({ dish }) => dish === 'duck')?.missing, [2, 3, 4, 5])
  assert.equal(
    (await readdir(menu)).filter((file) => file.startsWith('halo')).join(),
    'halo-3-t.webp,halo-3.webp',
  )
  assert.equal((await importLibrary(library, menu)).added, 0)
  await writeFile(join(library, '002_duck', '02_overhead.jpg'), green)
  await writeFile(join(library, '001_laksa', '03_macro.jpg'), green)
  assert.equal((await importLibrary(library, menu)).added, 2)
  const { held } = await records(menu)
  assert.deepEqual(
    held.duck?.map(({ shot }) => shot),
    [1, 2],
  )
  const meta = await sharp(join(menu, 'duck-2.webp')).metadata()
  assert.deepEqual([meta.width, meta.height, meta.exif], [1280, 960, undefined])
})
test('recipes get their pictures and the other dishes wait their turn', async () => {
  const { library, menu } = await fresh('build')
  await importLibrary(library, menu)
  const { cooked, soon } = await menuLibrary(menu, ['halo'], emit)
  assert.deepEqual(Object.keys(cooked), ['halo'])
  assert.equal(cooked.halo?.length, 1)
  assert.equal(cooked.halo?.[0]?.license, AI_IMAGE)
  const [laksa, duck] = soon.map(unpack)
  // The food comes before its ingredients.
  assert.match(laksa?.photos[0]?.src ?? '', /^\/laksa-3-[0-9a-f]{16}\.webp$/)
  assert.deepEqual([laksa?.finished, duck?.finished], [true, false])
  assert.equal(laksa?.ingredients, laksa?.photos[1])
  assert.deepEqual(laksa && soonValues(laksa).country, ['MY', 'SG'])
  assert.deepEqual(duck && soonValues(duck).type, [])
})
test('a changed picture, a stray one, or one left out without a reason stops the build', async () => {
  const { library, menu } = await fresh('broken')
  await importLibrary(library, menu)
  const file = join(menu, 'duck-1.webp')
  const right = await readFile(file)
  await writeFile(file, await readFile(join(menu, 'duck-1-t.webp')))
  await assert.rejects(menuLibrary(menu, [], emit), /size recorded|digest/)
  await writeFile(file, right)
  await menuLibrary(menu, [], emit)
  const write = (dishes: object) => writeFile(join(menu, 'dishes.json'), JSON.stringify(dishes))
  const { duck, ...others } = known
  await write(others)
  await assert.rejects(menuLibrary(menu, [], emit), /unknown dish: duck/)
  await write({ ...known, duck: { ...duck, shots: [] } })
  await assert.rejects(menuLibrary(menu, [], emit))
  await write({ ...known, duck: { ...duck, type: 'noodle' } })
  await assert.rejects(menuLibrary(menu, [], emit))
})
test('no library picture sits on a recipe it does not match', async () => {
  const { known: real } = await records('content/menu')
  // These show pork or ingredients the recipe does not have, and two of the recipes are marked halal.
  for (const dish of ['adobo', 'kare', 'sinigang']) assert.deepEqual(real[dish]?.shots, [], dish)
  assert.deepEqual(real.halo?.shots, [2, 3, 4, 5])
  const numbers = Object.values(real).map(({ library }) => library)
  assert.equal(new Set(numbers).size, 112)
  assert.equal(numbers.length, 112)
})
