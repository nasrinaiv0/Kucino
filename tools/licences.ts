/**
 * Gathers the licence of everything that ships with Kucino and is not Kucino's own: the code
 * packages the browser really gets, the two fonts, the icon set, and the outside work named in
 * docs/engineering/credits.md that is in the app. Tools used only to build, and packages that
 * run only on the server, are left out: neither reaches a phone. The phone apps add no package
 * of their own. tools/build.ts writes the list into the web build for the licences page.
 */
import { readdir, readFile } from 'node:fs/promises'
import { z } from 'zod'
import { type Licence, Licences } from '../packages/contracts/legal.ts'

/** What each code package does in the app, in words a cook can read. A new package needs its line here. */
const USES: Readonly<Record<string, string>> = {
  three: 'Draws the dishes in 3D',
  motion: 'Moves things on the screen',
  'motion-dom': 'Moves things on the screen',
  'motion-utils': 'Moves things on the screen',
  'framer-motion': 'Moves things on the screen',
  '@moerat/liquid-glass': 'The glass under sheets, fields and buttons',
}
type Part = { name: string; folder: string; use: string; licence?: string; text?: string }
/** In every build, though no script imports them. */
const ALWAYS: readonly Part[] = [
  {
    name: 'Google Sans Flex',
    folder: '@fontsource-variable/google-sans-flex',
    use: 'The letters of every word',
  },
  { name: 'Nunito', folder: '@fontsource-variable/nunito', use: 'Cyrillic letters and a few signs' },
  {
    name: 'MingCute Icon',
    folder: '@iconify-json/mingcute',
    use: 'Most icons, copied unchanged',
    licence: 'Apache-2.0',
    // The package carries no licence file, so the text comes from the copy kept beside the documents.
    text: 'content/legal/apache-2.0.txt',
  },
]
/** The decoder for the 3D files comes inside three, under its own author's licence. */
const INSIDE = [
  {
    seen: 'three/examples/jsm/libs/meshopt_decoder.module.js',
    part: { name: 'meshoptimizer decoder', folder: 'meshoptimizer', use: 'Unpacks the 3D files' },
  },
] as const
const Package = z.object({ name: z.string(), version: z.string(), license: z.string() })
const Inputs = z.object({ inputs: z.record(z.string(), z.unknown()) })
const NOTICES = 'content/legal/notices.json'
const from = (input: string) => /node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(input)?.[1]

/** The packages in what esbuild wrote for the browser, read from its own account of the build. */
export function shipped(metafile: unknown) {
  const inputs = Object.keys(Inputs.parse(metafile).inputs)
  const packages = [...new Set(inputs.flatMap((input) => from(input) ?? []))].sort()
  const inside = INSIDE.filter(({ seen }) => inputs.some((input) => input.endsWith(seen))).map(
    ({ part }) => part,
  )
  return { packages, inside }
}
async function entry({ name, folder, use, licence, text }: Part): Promise<Licence> {
  const home = `node_modules/${folder}`
  const about = Package.parse(JSON.parse(await readFile(`${home}/package.json`, 'utf8')))
  const file = text ?? `${home}/${(await readdir(home)).find((one) => /^licen[cs]e(\.\w+)?$/i.test(one))}`
  const words = (await readFile(file, 'utf8')).replaceAll('\r\n', '\n').trim()
  return { name, version: about.version, licence: licence ?? about.license, use, text: words }
}
/** Every licence to show, code first. It stops at a package nobody has said the use of. */
export async function licences({ packages, inside }: ReturnType<typeof shipped>) {
  const code = packages.map((name) => {
    const use = USES[name]
    if (!use) throw new Error(`${name} is in the app. Say in tools/licences.ts what it is for.`)
    return { name, folder: name, use }
  })
  const own = await Promise.all([...code, ...inside, ...ALWAYS].map(entry))
  const notices = Licences.parse(JSON.parse(await readFile(NOTICES, 'utf8')))
  return Licences.parse([...own, ...notices])
}
