/**
 * Lays the built app out the way Vercel wants it (Build Output API, version 3): pages, pictures
 * and 3D models as plain files, and the API as one function. Run after tools/build.ts.
 */
import { copyFile, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { z } from 'zod'
import { Catalog } from '../apps/api/catalog.ts'
import { SECURITY_HEADERS } from '../apps/api/http.ts'
import { LEGAL_PAGES } from '../packages/domain/legal.ts'

const OUT = '.vercel/output'
const API = `${OUT}/functions/api.func`
// Three folders deep, as in the source, because the database looks for its tables from there.
const ENTRY = 'apps/api/hosted/index.mjs'
const RUNS_ON = 'nodejs24.x'
const NEAR = 'sin1'
const YEAR = 'public, max-age=31536000, immutable'

await rm(OUT, { recursive: true, force: true })
await mkdir(`${OUT}/static/library`, { recursive: true })
await mkdir(`${API}/build/library`, { recursive: true })

const pages = z.array(z.string()).parse(JSON.parse(await readFile('build/files.json', 'utf8')))
await Promise.all(pages.map((file) => copyFile(`build/web/${file}`, `${OUT}/static/${file}`)))

/** Only what a published recipe links to, taken from the same catalogue that hands the links out. */
const catalog = new Catalog()
const linked = new Map<string, string>()
for (const { id, version } of catalog.recipes())
  for (const tier of ['lite', 'full'] as const) {
    const scene = catalog.scene(id, version, tier, 'guest')
    const parts = scene?.ingredients.flatMap(({ raw, thumb }) => [raw, thumb]) ?? []
    for (const ref of [scene?.finished, scene?.preview, ...parts]) if (ref) linked.set(ref.url, ref.sha256)
  }
const overrides: Record<string, { contentType: string }> = Object.fromEntries(
  pages.filter((file) => file.endsWith('.glb')).map((file) => [file, { contentType: 'model/gltf-binary' }]),
)
for (const [url, sha256] of linked) {
  const file = `library/${sha256}`
  if (overrides[file]) continue
  const { image, preview } = catalog.asset(url, 'guest')
  if (preview) await writeFile(`${OUT}/static/${file}`, preview)
  else await copyFile(`build/library/${sha256}`, `${OUT}/static/${file}`)
  overrides[file] = { contentType: image ? 'image/webp' : 'model/gltf-binary' }
}

await build({
  entryPoints: ['apps/api/hosted/index.ts'],
  outfile: `${API}/${ENTRY}`,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  legalComments: 'inline',
})
const CONTENT = [
  'recipes',
  'menu/recipes',
  'menu/foods.json',
  'locales',
  'previews',
  'bindings.json',
  'prices.json',
  'meals.json',
  'shelves.json',
  'halal.json',
  'nutrition.json',
  'allergens.json',
  'danger.json',
]
for (const path of CONTENT) await cp(`content/${path}`, `${API}/content/${path}`, { recursive: true })
await cp('db/migrations', `${API}/db/migrations`, { recursive: true })
// The owner console's page goes with the function, which serves it itself, with its own rules.
await cp('build/owner', `${API}/build/owner`, { recursive: true })
await copyFile('build/library/index.json', `${API}/build/library/index.json`)
await writeFile(
  `${API}/.vc-config.json`,
  JSON.stringify({
    runtime: RUNS_ON,
    handler: ENTRY,
    launcherType: 'Nodejs',
    shouldAddHelpers: false,
    regions: [NEAR],
    maxDuration: 30,
  }),
)

const MODEL = '^/media/[a-z_]+/[^/]+/[0-9a-f]{64}/([0-9a-f]{64})$'
await writeFile(
  `${OUT}/config.json`,
  JSON.stringify(
    {
      version: 3,
      routes: [
        // A preview for the owner. Search engines should wait for the real opening.
        // The owner console answers with stricter headers of its own (apps/api/owner/page.ts).
        { src: '^/owner(?:/.*)?$', dest: '/api' },
        { src: '/.*', headers: { ...SECURITY_HEADERS, 'X-Robots-Tag': 'noindex, nofollow' }, continue: true },
        { src: '^/(?:|index\\.html|worker\\.js)$', headers: { 'Cache-Control': 'no-cache' }, continue: true },
        // The privacy policy, the terms, erasing and help, at the short addresses the stores are given.
        ...LEGAL_PAGES.map(({ address, file }) => ({
          src: `^${address}/?$`,
          dest: `/${file}`,
          headers: { 'Cache-Control': 'no-cache' },
        })),
        // These names change whenever their contents do.
        {
          src: '^/(?:part-[A-Z0-9]{8}|main-[A-Z0-9]{8}|.+-[0-9a-f]{16})\\.[a-z0-9]+$',
          headers: { 'Cache-Control': YEAR },
          continue: true,
        },
        { src: MODEL, dest: '/library/$1', headers: { 'Cache-Control': YEAR } },
        { src: '^/v1/.*$', dest: '/api' },
        { handle: 'filesystem' },
      ],
      overrides,
    },
    null,
    1,
  ),
)
console.log(`${pages.length} files, ${linked.size} models and stills of recipes, 1 function`)
