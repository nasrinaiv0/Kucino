import { createHash } from 'node:crypto'
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { build, type Plugin } from 'esbuild'
import { z } from 'zod'
import { prepareAssets } from './assets.ts'
import { backdropLibrary, cardStills } from './backdrops.ts'
import { chefLibrary } from './chefs.ts'
import { introLibrary } from './intro.ts'
import { legalPages } from './legal.ts'
import { licences, shipped } from './licences.ts'
import { menuLibrary, records } from './menu.ts'
import { photoLibrary } from './photos.ts'
import { plateLibrary } from './plates.ts'
import { release } from './release.ts'
import { shelfLibrary } from './shelves.ts'
import { toneOfModel } from './tone.ts'
import { videoLibrary } from './videos.ts'
import { soundLibrary } from './voice.ts'

const dest = 'build/web'
/** The page's own first colour, as in apps/mobile/index.html. */
const LAUNCH = '#231610'
const stamp = (data: Buffer | string) => createHash('sha256').update(data).digest('hex').slice(0, 16)
const cache: string[] = []
const made = new Set<string>()
async function emit(file: string, data: Buffer | string) {
  made.add(file)
  await writeFile(`${dest}/${file}`, data)
  return `/${file}`
}
async function resource(path: string) {
  const data = await readFile(path)
  const name = basename(path).replace('.', `-${stamp(data)}.`)
  const url = await emit(name, data)
  cache.push(url)
  return url
}

if (!process.argv.includes('--web')) await prepareAssets()
await mkdir(dest, { recursive: true })
// Photos load on demand, so they stay out of the offline shell.
const photos = await photoLibrary(process.env.KUCINO_PHOTOS ?? 'content/photos', emit)
const recipeIds = (await readdir('content/recipes'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.slice(0, -5))
const { known } = await records('content/menu')
const chefs = await chefLibrary('content/chefs/chefs.json', await photoLibrary('content/chefs', emit), [
  ...recipeIds,
  ...Object.keys(known),
])
// The owner's own pictures of a dish come before photos from elsewhere.
const { cooked, soon, all, books } = await menuLibrary(
  'content/menu',
  recipeIds,
  emit,
  await plateLibrary('content/plated', emit),
)
for (const [dish, own] of Object.entries(cooked)) photos[dish] = [...own, ...(photos[dish] ?? [])]
const shelves = await shelfLibrary('content/shelves.json', 'content/recipes', recipeIds)
const shapes = z
  .record(z.string(), z.number().min(0.3).max(3))
  .parse(JSON.parse(await readFile('content/stills.json', 'utf8')))
const behind = await backdropLibrary('content/backdrops', emit, stamp)
const stills = Object.fromEntries(
  await Promise.all(
    Object.entries(shapes).map(async ([dish, shape]) => {
      const still = await readFile(`content/previews/${dish}.webp`)
      const [tone, ...scenes] = behind(dish) ?? [await toneOfModel(still)]
      return [
        dish,
        { shape, tone, still: await cardStills(dish, still, emit, stamp), behind: scenes },
      ] as const
    }),
  ),
)
const videos = await videoLibrary('content/videos.json')
// Fetched while the door of the introduction is shown, so they stay out of the offline shell too.
const sounds = await soundLibrary('content/voice', emit)
// A language is offered only when its words are there to fetch.
const catalogues = (await readdir('apps/mobile/locales'))
  .filter((file) => file.endsWith('.json'))
  .map((file) => file.slice(0, -5))
/** The most code a phone may have to read before the first page shows, in bytes. */
const OPENING = 420 * 1024
/** esbuild keeps everything in `define` in one file that the app waits for before it opens. The list
 * of the menu is far larger than the app itself, so it is written into the one module that is
 * fetched later. */
const MENU = 'declare const __MENU__: Packed[]'
const menuApart: Plugin = {
  name: 'menu-apart',
  setup: ({ onLoad }) =>
    onLoad({ filter: /mobile\/menu\/dishes\.ts$/ }, async ({ path }) => {
      const source = await readFile(path, 'utf8')
      if (!source.includes(MENU)) throw new Error('No place for the menu')
      const list = () => `const __MENU__: Packed[] = ${JSON.stringify(soon)}`
      return { contents: source.replace(MENU, list), loader: 'ts' }
    }),
}
const js = await build({
  plugins: [menuApart],
  entryPoints: ['apps/mobile/main.ts'],
  bundle: true,
  outdir: dest,
  format: 'esm',
  platform: 'browser',
  target: ['ios17', 'chrome120', 'safari17'],
  splitting: true,
  chunkNames: 'part-[hash]',
  entryNames: '[name]-[hash]',
  minify: true,
  write: false,
  legalComments: 'inline',
  metafile: true,
  define: {
    __PHOTOS__: JSON.stringify(photos),
    __BOOKS__: JSON.stringify(books),
    __VIDEOS__: JSON.stringify(videos),
    __CHEFS__: JSON.stringify(chefs),
    __SHELVES__: JSON.stringify(shelves),
    __STILLS__: JSON.stringify(stills),
    __SOUNDS__: JSON.stringify(sounds),
    __INTRO__: JSON.stringify(introLibrary(all)),
    __TONGUES__: JSON.stringify(catalogues),
    __RELEASE__: JSON.stringify(await release()),
  },
})
let main = ''
for (const item of js.outputFiles) {
  const name = basename(item.path)
  if (name.startsWith('main-')) main = `/${name}`
  await emit(name, Buffer.from(item.contents))
  console.log(name, `${Math.ceil(item.contents.length / 1024)} KiB`)
}
if (!main) throw new Error('Missing entry module')
await writeFile('build/esbuild.json', JSON.stringify(js.metafile))
// Whose work is in what was just written, for the licences page. It is read when that page opens.
const owed = JSON.stringify(await licences(shipped(js.metafile)))
cache.push(await emit('licences.json', owed))
/** Each font's axes, and which of its files to take. The first is asked first, so the second
 * only ever supplies what the first has no letters for: Cyrillic, and signs such as the peso. */
const fonts = {
  'google-sans-flex': { axes: 'rond', scripts: ['latin', 'latin-ext', 'vietnamese'] },
  nunito: { axes: 'wght', scripts: ['latin-ext', 'cyrillic', 'cyrillic-ext'] },
}
const sheets = [
  'style',
  'styles/pages',
  'styles/bars',
  'styles/chefs',
  'styles/plan',
  'styles/steam',
  'styles/material',
  'styles/intro',
  'styles/frames',
  'styles/facts',
  'styles/week',
  'styles/hearts',
  'styles/me',
  'styles/settings',
  'styles/health',
  'styles/account',
  'styles/plans',
  'styles/shapes',
  'styles/air',
  'styles/ask',
  'styles/legal',
]
let style = (await Promise.all(sheets.map((name) => readFile(`apps/mobile/${name}.css`, 'utf8')))).join('\n')
// Fetched when first needed and kept from then on: the sound of the introduction, the letters
// of other alphabets, and further down the words of each language.
const onUse = [sounds.kitchen, sounds.music, ...Object.values(sounds.voices)].map(({ src }) => src)
for (const [font, { axes, scripts }] of Object.entries(fonts)) {
  const packageDir = `node_modules/@fontsource-variable/${font}/`
  await emit(`${font}-license.txt`, await readFile(`${packageDir}LICENSE`))
  // The package says which letters each of its files holds. Latin is in the offline shell;
  // a browser fetches another file only when a page shows a letter from it.
  const faces = (await readFile(`${packageDir}${axes}.css`, 'utf8')).matchAll(
    /url\(\.\/files\/([\w-]+-normal\.woff2)\)[^;]*;\s*unicode-range:\s*([^;]+);/g,
  )
  const own = new RegExp(`@font-face \\{[^}]*url\\(@${font}@\\)[^}]*\\}`)
  const written = own.exec(style)?.[0]
  if (!written) throw new Error(`Missing @font-face for ${font}`)
  let rules = ''
  for (const [, file = '', letters = ''] of faces) {
    if (!scripts.some((script) => file === `${font}-${script}-${axes}-normal.woff2`)) continue
    const data = await readFile(`${packageDir}files/${file}`)
    const url = await emit(file.replace('.woff2', `-${stamp(data)}.woff2`), data)
    ;(file.includes('-latin-') && !file.includes('-ext-') ? cache : onUse).push(url)
    rules += `${written.replace(`@${font}@`, url).replace(/\}$/, `unicode-range: ${letters}; }`)}\n`
  }
  if (!rules) throw new Error(`No letters listed for ${font}`)
  style = style.replace(written, rules)
}
for (const shape of ['wide', 'phone', 'mid', 'wide-light', 'phone-light', 'mid-light']) {
  const path = await resource(`content/studio/${shape}.webp`)
  style = style.replaceAll(`@${shape}@`, path)
}
// The vapour over the 3D dishes on their cards (tools/air).
for (const name of ['steam', 'mist']) {
  const data = await readFile(`content/air/${name}.avif`)
  const url = await emit(`${name}-${stamp(data)}.avif`, data)
  onUse.push(url)
  style = style.replaceAll(`@${name}@`, url)
}
const css = await build({
  stdin: { contents: style, loader: 'css' },
  write: false,
  minify: true,
  target: ['ios17', 'chrome120'],
})
const bytes = css.outputFiles[0]?.text
if (!bytes) throw new Error('Missing styles')
const stylesheet = await emit(`style-${stamp(bytes)}.css`, bytes)
// Keep all API, profile and GLB traffic outside Cache Storage. Only the
// public offline shell and its static resources get a build-specific cache.
const entries = Object.entries(js.metafile.outputs)
const needed = new Set<string>()
function include(name: string) {
  if (needed.has(name)) return
  needed.add(name)
  const entry = entries.find((e) => e[0] === name)?.[1]
  if (!entry) throw new Error(`Missing entry ${name}`)
  for (const link of entry.imports) if (link.kind !== 'dynamic-import') include(link.path)
}
include(dest + main)
const opening = new Set(needed)
const waited = [...opening].reduce((sum, name) => sum + (js.metafile.outputs[name]?.bytes ?? 0), 0)
console.log(`${Math.ceil(waited / 1024)} KiB of code before the app opens`)
if (waited > OPENING) throw new Error('Too much code before the app opens. What pulled it in?')
// The legal texts are not part of the opening. They are fetched behind it and kept, so the
// privacy policy, the terms and the help open later without a connection as well.
// So are the making of a copy of one's data and the shopping list, which must work without a
// connection as well.
const APART = [
  'apps/mobile/settings/hand.ts',
  'apps/mobile/settings/index.ts',
  'apps/mobile/settings/erase.ts',
  'apps/mobile/week/shop.ts',
  'apps/mobile/account/page.ts',
  'apps/mobile/account/limit.ts',
  'apps/mobile/week/sync.ts',
  'apps/mobile/plans/open.ts',
  'apps/mobile/plans/unsure.ts',
]
const kept = (input: string) => input.startsWith('content/legal/') || APART.includes(input)
for (const [name, output] of entries) if (Object.keys(output.inputs).some(kept)) include(name)
for (const name of needed) cache.push(`/${basename(name)}`)
// A language's words are fetched when it is chosen and kept from then on, so that the app
// still opens in that language with no connection. The other languages are never fetched.
for (const [name, output] of entries) {
  const inputs = Object.keys(output.inputs)
  // The list of coming dishes and the parts of a large menu are kept in the same way. The pictures are not.
  if (inputs.some((input) => /^apps\/mobile\/menu\/(dishes|regions)\.ts$/.test(input)))
    onUse.push(`/${basename(name)}`)
  if (inputs.length > 0 && inputs.every((input) => input.startsWith('apps/mobile/locales/')))
    onUse.push(`/${basename(name)}`)
}
cache.push(stylesheet)
const shell = await readFile('apps/mobile/index.html', 'utf8')
// The owner's icon, for the browser's tab and for a phone's home screen.
const image = async (name: string) => {
  const data = await readFile(`content/icons/${name}.png`)
  return emit(`${name}-${stamp(data)}.png`, data)
}
const manifest = JSON.stringify({
  ...{ name: 'Kucino', short_name: 'Kucino', start_url: '/', display: 'standalone' },
  ...{ background_color: LAUNCH, theme_color: LAUNCH },
  icons: [
    { src: await image('app-192'), sizes: '192x192', type: 'image/png' },
    { src: await image('app-512'), sizes: '512x512', type: 'image/png' },
  ],
})
const favicon = await image('favicon')
const letters = cache.find((url) => url.startsWith('/google-sans-flex-latin-rond-normal-'))
if (!letters) throw new Error('No letters for the legal pages')
// Privacy, terms, erasing and help as plain pages of their own, without the app (tools/legal.ts).
await legalPages(emit, { favicon, letters, stamp })
// Asked for with the page itself. Otherwise the browser learns of the letters only when it has
// read the styles, and of the parts of the app only when it has read its first file: two more
// trips to the server before anything can be shown.
const early = [
  `<link rel="preload" as="font" type="font/woff2" href="${letters}" crossorigin>`,
  ...[...opening]
    .map((name) => `/${basename(name)}`)
    .filter((url) => url !== main)
    .map((url) => `<link rel="modulepreload" href="${url}">`),
]
const html = shell
  .replace('@early@', early.map((link) => ` ${link}`).join('\n'))
  .replace('@style@', stylesheet)
  .replace('@entry@', main)
  .replace('@favicon@', favicon)
  .replace('@touch@', await image('touch'))
  .replace('@manifest@', await emit(`app-${stamp(manifest)}.webmanifest`, manifest))
await emit('index.html', html)
const worker = await readFile('apps/mobile/worker.js', 'utf8')
const version = stamp(worker + html + cache.join(',') + owed)
await emit(
  'worker.js',
  worker
    .replace('CACHE_KEY', JSON.stringify(`kucino-shell-${version}`))
    .replace('PRECACHE', JSON.stringify([...cache, '/']))
    .replace('KEEP_ON_USE', JSON.stringify(onUse)),
)
// Older builds may still lie in the same folder, so what belongs to this one is written down.
await writeFile('build/files.json', JSON.stringify([...made].sort()))
// The owner console is a page of its own, in a folder of its own: not among the app's files
// above, so neither in its offline cache nor on the web host's shelves. Only the server hands it
// out, and only where a project is named (apps/api/owner).
await rm('build/owner', { recursive: true, force: true })
await cp('apps/owner', 'build/owner', { recursive: true })
console.log('Shell', version)
