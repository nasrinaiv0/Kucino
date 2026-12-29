import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import sharp from 'sharp'
import { AI_IMAGE } from '../../apps/mobile/gallery/photos.ts'
import { unpack, varied } from '../../apps/mobile/menu/dishes.ts'
import { soonValues } from '../../apps/mobile/menu/find.ts'
import { region, TILE } from '../../tools/crop.ts'
import { importLibrary } from '../../tools/library.ts'
import { kept, menuLibrary, records } from '../../tools/menu.ts'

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
  await writeFile(join(menu, 'diet.json'), '{}')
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
  assert.equal((await readdir(menu)).filter((file) => file.startsWith('halo')).join(), 'halo-3.webp')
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
  assert.deepEqual([meta.width, meta.height, meta.exif], [1600, 1200, undefined])
})
test('a picture once kept smaller than it could be is brought in again, and keeps its best part', async () => {
  const { library, menu } = await fresh('sharper')
  await importLibrary(library, menu)
  const file = join(menu, 'pictures.json')
  const held = JSON.parse(await readFile(file, 'utf8'))
  Object.assign(held.duck[0], { width: 1280, height: 960, focus: [0.3, 0.6, 1.2] })
  await writeFile(file, JSON.stringify(held))
  assert.equal((await importLibrary(library, menu)).added, 1)
  const [duck] = (await records(menu)).held.duck ?? []
  assert.deepEqual([duck?.width, duck?.height, duck?.focus], [1600, 1200, [0.3, 0.6, 1.2]])
})
test('a clean AVIF is kept as it came, and one that says where it was made is packed again', async () => {
  const { library, menu } = await fresh('avif')
  const plain = await sharp(red).avif({ effort: 0 }).toBuffer()
  const marked = await sharp(green)
    .withExif({ IFD0: { Copyright: 'someone' } })
    .avif({ effort: 0 })
    .toBuffer()
  await writeFile(join(library, '002_duck', '02_overhead.avif'), plain)
  await writeFile(join(library, '002_duck', '03_macro.avif'), marked)
  await importLibrary(library, menu)
  const duck = (await records(menu)).held.duck ?? []
  assert.deepEqual(
    duck.map(({ kind }) => kind),
    [undefined, 'avif', undefined],
  )
  assert.deepEqual(await readFile(join(menu, 'duck-2.avif')), plain)
  assert.equal((await sharp(join(menu, 'duck-3.webp')).metadata()).exif, undefined)
  const { soon } = await menuLibrary(menu, [], emit)
  const shown = soon
    .map(unpack)
    .find(({ id }) => id === 'duck')
    ?.photos.find(({ src }) => src.startsWith('/duck-2-'))
  // The large picture stays AVIF. The small one is cut from it as WebP.
  assert.match(shown?.src ?? '', /^\/duck-2-[0-9a-f]{16}\.avif$/)
  assert.match(shown?.thumb ?? '', /^\/duck-2-tile-[0-9a-f]{16}\.webp$/)
})
test('one picture cut for several dishes at the same moment is kept once', async () => {
  const name = `test-${process.pid}-${Date.now()}`
  const cut = () => kept(name, () => sharp(red).webp().toBuffer())
  const [first, ...others] = await Promise.all(Array.from({ length: 12 }, cut))
  for (const other of others) assert.deepEqual(other, first)
  const left = (await readdir('.cache/tiles')).filter((file) => file.includes(name))
  await Promise.all(left.map((file) => rm(join('.cache/tiles', file))))
  assert.equal(left.length, 1)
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
test('dishes to come take turns by country, and keep their order within one', () => {
  const dishes = ['CN1', 'CN2', 'CN3', 'JP1', 'JP2', 'IN1'].map((id) => ({ id, country: [id.slice(0, 2)] }))
  assert.deepEqual(
    varied(dishes).map(({ id }) => id),
    ['CN1', 'JP1', 'IN1', 'CN2', 'JP2', 'CN3'],
  )
  assert.deepEqual(varied([]), [])
})
test('a changed picture, a stray one, or one left out without a reason stops the build', async () => {
  const { library, menu } = await fresh('broken')
  await importLibrary(library, menu)
  const file = join(menu, 'duck-1.webp')
  const right = await readFile(file)
  await writeFile(file, await readFile(join(menu, 'laksa-3.webp')).then((other) => other.subarray(1)))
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
test('a small picture is cut round the best part, and never past an edge', async () => {
  // Four to five, from as much of the picture as fits.
  assert.deepEqual(region(1280, 960), { left: 256, top: 0, width: 768, height: 960 })
  assert.equal(region(1280, 960, [0, 0.5, 1]).left, 0)
  assert.equal(region(1280, 960, [1, 0.5, 1]).left, 1280 - 768)
  // Closer means less of it, with the best part a little above the middle.
  const near = region(1280, 960, [0.5, 0.5, 2])
  assert.deepEqual([near.width, near.height], [384, 480])
  assert.ok(near.top > 960 / 2 - 480 / 2 && near.top < 960 / 2)
  for (const x of [0, 0.3, 0.9, 1])
    for (const y of [0, 0.4, 1])
      for (const zoom of [1, 1.3, 2]) {
        const cut = region(1280, 853, [x, y, zoom])
        assert.ok(cut.left >= 0 && cut.top >= 0, `${x} ${y} ${zoom}`)
        assert.ok(cut.left + cut.width <= 1280 && cut.top + cut.height <= 853, `${x} ${y} ${zoom}`)
        assert.ok(Math.abs(cut.width / cut.height - 0.8) < 0.01)
      }
})
test('the chosen part of a picture follows it into the app', async () => {
  const { library, menu } = await fresh('focus')
  await importLibrary(library, menu)
  const file = join(menu, 'pictures.json')
  const held = JSON.parse(await readFile(file, 'utf8'))
  held.duck[0].focus = [0.3, 0.6, 1.2]
  await writeFile(file, JSON.stringify(held))
  const small = new Map<string, Buffer>()
  const { soon } = await menuLibrary(menu, [], async (name, data) => {
    small.set(name, data)
    return `/${name}`
  })
  const duck = soon.map(unpack).find(({ name }) => name === 'Duck')?.photos[0]
  assert.deepEqual(duck?.focus, [0.3, 0.6, 1.2])
  const { width, height } = await sharp(small.get(duck?.thumb.slice(1) ?? '')).metadata()
  assert.deepEqual([width, height], [TILE.width, TILE.height])
  // A new picture in its place has another best part, which nobody has chosen yet.
  await writeFile(join(library, '002_duck', '01_ingredients.jpg'), green)
  await importLibrary(library, menu)
  assert.equal((await records(menu)).held.duck?.[0]?.focus, undefined)
  held.duck[0].focus = [0.3, 1.6, 1.2]
  await writeFile(file, JSON.stringify(held))
  await assert.rejects(menuLibrary(menu, [], emit))
})
test('every picture in the library has its best part chosen', async () => {
  const { held } = await records('content/menu')
  for (const [dish, pictures] of Object.entries(held))
    for (const { shot, focus } of pictures ?? []) assert.ok(focus, `${dish} ${shot} has no focus`)
})
test('the dishes of the kitchen have their own pictures, and every number is used once', async () => {
  const { known: real, held } = await records('content/menu')
  // Their first pictures showed pork or foods the recipe does not have. These were made for the recipes.
  const files = (await readdir('content/recipes')).filter((file) => file.endsWith('.json'))
  for (const dish of files.map((file) => file.slice(0, -5)))
    assert.deepEqual(
      held[dish]?.map(({ shot }) => shot),
      [1, 2, 3, 4, 5],
      dish,
    )
  const numbers = Object.values(real).map(({ library }) => library)
  assert.equal(new Set(numbers).size, 500)
  assert.equal(numbers.length, 500)
})
