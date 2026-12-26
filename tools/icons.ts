/**
 * Writes apps/mobile/icons.ts. The four marks of the bottom bar and the
 * filter's spoons are Kucino's own drawings.
 * Everything else is the solid style of MingCute Icon (Apache 2.0, see
 * docs/engineering/credits.md), which has the same heavy shapes and round corners. Only the
 * shapes named here reach the app, as plain path data, so the icon package is needed to run
 * this tool and not to build or run Kucino. Run it after changing the list:
 *   node tools/icons.ts
 */
import { readFile, writeFile } from 'node:fs/promises'
import { z } from 'zod'

/**
 * The first four are traced from the pictures the owner sent; in Tiles the first quadrant is a
 * pot. Spoons was drawn for Kucino: the usual filter sliders, laid out as two spoons.
 */
const OWN: readonly (readonly [name: string, path: string])[] = [
  [
    'House',
    'M10.93 3.22A1.66 1.66 0 0 1 13.07 3.22L21.75 10.64A1.62 1.62 0 0 1 20.68 13.46H19.69V19.74A1.44 1.44 0 0 1 18.25 21.18H15.19A1.44 1.44 0 0 1 13.75 19.74V15.51A0.55 0.55 0 0 0 13.2 14.96H10.74A0.55 0.55 0 0 0 10.19 15.51V19.74A1.44 1.44 0 0 1 8.75 21.18H5.75A1.44 1.44 0 0 1 4.31 19.74V13.46H3.32A1.62 1.62 0 0 1 2.25 10.64Z',
  ],
  [
    'Tiles',
    'M4.83 2.3H8.92A2.53 2.53 0 0 1 11.45 4.83V8.92A2.53 2.53 0 0 1 8.92 11.45H4.83A2.53 2.53 0 0 1 2.3 8.92V4.83A2.53 2.53 0 0 1 4.83 2.3ZM16.23 2.9A0.6 0.6 0 0 1 16.84 2.3H17.41A0.6 0.6 0 0 1 18.02 2.9V3.23C19.39 3.4 20.44 4.11 20.79 5.05A0.47 0.47 0 0 1 20.35 5.68H13.9A0.47 0.47 0 0 1 13.46 5.05C13.81 4.11 14.86 3.4 16.23 3.23ZM13.95 6.45H20.3A0.47 0.47 0 0 1 20.77 6.92V7.03H21.07A0.63 0.63 0 0 1 21.07 8.29H20.77V9.2A2.25 2.25 0 0 1 18.51 11.45H15.74A2.25 2.25 0 0 1 13.48 9.2V8.29H13.18A0.63 0.63 0 0 1 13.18 7.03H13.48V6.92A0.47 0.47 0 0 1 13.95 6.45ZM4.83 12.55H8.92A2.53 2.53 0 0 1 11.45 15.08V19.17A2.53 2.53 0 0 1 8.92 21.7H4.83A2.53 2.53 0 0 1 2.3 19.17V15.08A2.53 2.53 0 0 1 4.83 12.55ZM15.08 12.55H19.17A2.53 2.53 0 0 1 21.7 15.08V19.17A2.53 2.53 0 0 1 19.17 21.7H15.08A2.53 2.53 0 0 1 12.55 19.17V15.08A2.53 2.53 0 0 1 15.08 12.55Z',
  ],
  [
    'Chats',
    'M3.87 15.19A8.02 8.02 0 1 1 7.69 17.4Q7.46 17.36 7.27 17.52C6.5 18.13 5.43 18.62 4.13 18.62C3.52 18.62 2.99 18.59 2.49 18.43C1.81 18.2 1.69 17.48 2.23 17.14C2.91 16.68 3.52 16.18 3.83 15.57Q3.91 15.38 3.87 15.19ZM5.43 7.55A0.5 0.5 0 0 0 4.94 8.05V8.05A0.5 0.5 0 0 0 5.43 8.54H13.64A0.5 0.5 0 0 0 14.14 8.05V8.05A0.5 0.5 0 0 0 13.64 7.55ZM5.43 10.64A0.5 0.5 0 0 0 4.94 11.14V11.14A0.5 0.5 0 0 0 5.43 11.64H11.39A0.5 0.5 0 0 0 11.89 11.14V11.14A0.5 0.5 0 0 0 11.39 10.64ZM18.11 6.75A7.79 7.79 0 0 1 20.36 19.16Q20.21 19.35 20.32 19.58C20.71 20.27 21.24 20.76 21.85 21.11C22.31 21.41 22.12 22.18 21.55 22.33C21.01 22.44 20.48 22.48 19.94 22.48C18.72 22.48 17.73 22.1 16.96 21.53Q16.73 21.37 16.47 21.41A7.79 7.79 0 0 1 8.6 18.62A9.05 9.05 0 0 0 18.11 6.75Z',
  ],
  [
    'ChefHat',
    'M5.56 18.13V15.54A4.83 4.83 0 1 1 7.21 5.93A4.83 4.83 0 0 1 16.79 5.93A4.83 4.83 0 0 1 18.47 15.54V18.13ZM3.01 9.96A0.54 0.54 0 0 0 4.08 9.96A1.51 1.51 0 0 1 5.59 8.45A0.54 0.54 0 0 0 5.59 7.38A2.58 2.58 0 0 0 3.01 9.96ZM5.56 19.36H18.47V20.4A1.56 1.56 0 0 1 16.91 21.96H7.12A1.56 1.56 0 0 1 5.56 20.4Z',
  ],
  [
    'Spoons',
    'M3.35 5.45L10.5 5.65C12.2 5.65 12.8 2.9 17 2.9C20.1 2.9 22.1 4.7 22.1 6.9C22.1 9.1 20.1 10.9 17 10.9C12.8 10.9 12.2 8.15 10.5 8.15L3.35 8.35A1.45 1.45 0 0 1 3.35 5.45ZM17.6 4.45A0.5 0.5 0 0 0 17.5 5.45C18.9 5.55 19.6 6.2 19.6 7A0.5 0.5 0 0 0 20.6 7C20.6 5.6 19.4 4.55 17.6 4.45ZM20.65 15.65A1.45 1.45 0 0 1 20.65 18.55L13.5 18.35C11.8 18.35 11.2 21.1 7 21.1C3.9 21.1 1.9 19.3 1.9 17.1C1.9 14.9 3.9 13.1 7 13.1C11.2 13.1 11.8 15.85 13.5 15.85ZM6.4 14.65C4.6 14.75 3.4 15.8 3.4 17.2A0.5 0.5 0 0 0 4.4 17.2C4.4 16.4 5.1 15.75 6.5 15.65A0.5 0.5 0 0 0 6.4 14.65Z',
  ],
]
/** Our name and MingCute's, whose solid shapes all end in "-fill". */
const ICONS: readonly (readonly [name: string, file: string])[] = [
  ['ArrowLeft', 'arrow-left'],
  ['ArrowLeftRight', 'transfer-3'],
  ['ArrowRight', 'arrow-right'],
  ['ArrowUp', 'arrow-up'],
  ['Basket', 'basket-2'],
  ['Bone', 'bone'],
  ['BookOpen', 'book-6'],
  ['Bookmark', 'bookmark'],
  ['Check', 'check'],
  ['Child', 'baby'],
  ['ChevronDown', 'down'],
  ['ChevronLeft', 'left'],
  ['ChevronRight', 'right'],
  ['Clock', 'time'],
  ['Contrast', 'contrast'],
  ['CookingPot', 'soup-pot-2'],
  ['Cube', 'cube'],
  ['Ellipsis', 'more-1'],
  ['ForkKnife', 'fork-knife'],
  ['Globe', 'earth-2'],
  ['Help', 'question'],
  ['History', 'history-anticlockwise'],
  ['Picture', 'pic'],
  ['Languages', 'translate-2'],
  ['Minus', 'minimize'],
  ['Palette', 'palette'],
  ['Microphone', 'mic'],
  ['Moon', 'moon'],
  ['Pause', 'pause'],
  ['Person', 'user-3'],
  ['Play', 'play'],
  ['Plus', 'add'],
  ['Refresh', 'refresh-2'],
  ['Search', 'search-3'],
  ['ShieldCheck', 'safety-certificate'],
  ['Speaker', 'volume'],
  ['Stack', 'layers'],
  ['Sun', 'sun'],
  ['Sunrise', 'sunrise'],
  ['Timer', 'stopwatch'],
  ['Trash', 'delete-2'],
  ['Undo', 'back-2'],
  ['Wallet', 'wallet-4'],
  ['Warning', 'alert'],
  ['WarningCircle', 'warning'],
  ['WifiOff', 'wifi-off'],
  ['Wind', 'wind'],
  ['X', 'close'],
]
const SOURCE = 'node_modules/@iconify-json/mingcute/icons.json'
const SHAPE = /<path fill="currentColor" d="([^"]+)"\/>/g

const { icons } = z
  .object({ icons: z.record(z.string(), z.object({ body: z.string() })) })
  .parse(JSON.parse(await readFile(SOURCE, 'utf8')))

function shape(file: string) {
  const body = icons[`${file}-fill`]?.body ?? ''
  const found = [...body.matchAll(SHAPE)].map(([, d = '']) => d)
  // Anything that is not a plain path would be dropped silently, so it stops the tool instead.
  const rest = body
    .replace(SHAPE, '')
    .replace(/<\/?g[^>]*>/g, '')
    .trim()
  if (!found.length || rest) throw new Error(`${file} is not made of plain paths: ${rest}`)
  return found.join('')
}
const all = [...OWN, ...ICONS.map(([name, file]) => [name, shape(file)] as const)]
const lines = all.map(([name, path]) => `export const ${name}: Glyph = '${path}'`)
const text = `/**
 * Icons, written by tools/icons.ts. Do not edit by hand. House, Tiles, Chats and ChefHat are
 * the owner's, and Spoons was drawn for Kucino. The others are from MingCute Icon (Apache 2.0). Each is one solid shape on a
 * 24-unit square.
 */
export type Glyph = string

${lines.join('\n')}
`
await writeFile('apps/mobile/icons.ts', text)
console.log(`${all.length} icons`)
