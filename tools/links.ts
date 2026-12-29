/**
 * Lists every outside page that Kucino links to, for the phone apps, which open nothing else
 * (apps/native/assets/sources.txt). Run it after a change of recipes, photos, chefs, prices or food values:
 * node tools/links.ts
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { APPLE_TERMS } from '../packages/domain/legal.ts'

const CONTENT = new URL('../content/', import.meta.url)
const KEYS = new Set(['source', 'url', 'licenseURL', 'safetyURL'])
const read = (name: string): unknown => JSON.parse(readFileSync(new URL(name, CONTENT), 'utf8'))

function links(from: unknown, found: Set<string>) {
  if (typeof from !== 'object' || from === null) return found
  for (const [key, value] of Object.entries(from))
    if (typeof value !== 'string') links(value, found)
    // In the prices a source can also be the short name of one listed there.
    else if (KEYS.has(key) && value.includes('://')) {
      const { protocol, href } = new URL(value)
      // The apps compare whole addresses, so each must stand here as the page will ask for it.
      if (protocol !== 'https:' || href !== value) throw new Error(`Not a plain https address: ${value}`)
      found.add(value)
    }
  return found
}
const recipes = readdirSync(new URL('recipes/', CONTENT)).filter((name) => name.endsWith('.json'))
const files = [
  ...recipes.map((name) => `recipes/${name}`),
  'photos/manifest.json',
  'chefs/manifest.json',
  'chefs/chefs.json',
  'prices.json',
  'nutrition.json',
]
// The plan page of the iPhone app leads to Apple's own agreement (apps/mobile/plans/page.ts).
const found = new Set<string>([APPLE_TERMS])
for (const file of files) links(read(file), found)
writeFileSync(
  new URL('../apps/native/assets/sources.txt', import.meta.url),
  `${[...found].sort().join('\n')}\n`,
)
console.log(`${found.size} links`)
