import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { build } from 'esbuild'
import { z } from 'zod'
import { prepareAssets } from './assets.ts'
import { chefLibrary } from './chefs.ts'
import { photoLibrary } from './photos.ts'
import { shelfLibrary } from './shelves.ts'
import { videoLibrary } from './videos.ts'

const dest = 'build/web'
const stamp = (data: Buffer | string) => createHash('sha256').update(data).digest('hex').slice(0, 16)
const cache: string[] = []
async function emit(file: string, data: Buffer | string) {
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
const chefs = await chefLibrary('content/chefs/chefs.json', await photoLibrary('content/chefs', emit))
const recipeIds = (await readdir('content/recipes'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.slice(0, -5))
const shelves = await shelfLibrary('content/shelves.json', 'content/recipes', recipeIds)
const stills = z
  .record(z.string(), z.number().min(0.3).max(3))
  .parse(JSON.parse(await readFile('content/stills.json', 'utf8')))
const videos = await videoLibrary('content/videos.json')
// A language is offered only when its words are there to fetch.
const catalogues = (await readdir('apps/mobile/locales'))
  .filter((file) => file.endsWith('.json'))
  .map((file) => file.slice(0, -5))
const js = await build({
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
    __VIDEOS__: JSON.stringify(videos),
    __CHEFS__: JSON.stringify(chefs),
    __SHELVES__: JSON.stringify(shelves),
    __STILLS__: JSON.stringify(stills),
    __TONGUES__: JSON.stringify(catalogues),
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
const fonts = { fraunces: 'soft', nunito: 'wght' }
const sheets = ['style', 'styles/pages', 'styles/chefs', 'styles/plan', 'styles/steam', 'styles/material']
let style = (await Promise.all(sheets.map((name) => readFile(`apps/mobile/${name}.css`, 'utf8')))).join('\n')
for (const [font, axes] of Object.entries(fonts)) {
  const packageDir = `node_modules/@fontsource-variable/${font}/`
  const url = await resource(`${packageDir}files/${font}-latin-${axes}-normal.woff2`)
  await emit(`${font}-license.txt`, await readFile(`${packageDir}LICENSE`))
  style = style.replaceAll(`@${font}@`, url)
}
for (const shape of ['wide', 'phone', 'mid', 'wide-light', 'phone-light', 'mid-light']) {
  const path = await resource(`content/studio/${shape}.webp`)
  style = style.replaceAll(`@${shape}@`, path)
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
for (const name of needed) cache.push(`/${basename(name)}`)
// A language's words are fetched when it is chosen and kept from then on, so that the app
// still opens in that language with no connection. The other languages are never fetched.
const languages = entries
  .filter(([, output]) => {
    const inputs = Object.keys(output.inputs)
    return inputs.length > 0 && inputs.every((input) => input.startsWith('apps/mobile/locales/'))
  })
  .map(([name]) => `/${basename(name)}`)
cache.push(stylesheet)
const shell = await readFile('apps/mobile/index.html', 'utf8')
const html = shell.replace('@style@', stylesheet).replace('@entry@', main)
await emit('index.html', html)
const worker = await readFile('apps/mobile/worker.js', 'utf8')
const version = stamp(worker + html + cache.join(','))
await emit(
  'worker.js',
  worker
    .replace('CACHE_KEY', JSON.stringify(`kucino-shell-${version}`))
    .replace('PRECACHE', JSON.stringify([...cache, '/']))
    .replace('KEEP_ON_USE', JSON.stringify(languages)),
)
console.log('Shell', version)
