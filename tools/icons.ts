/**
 * Writes apps/mobile/icons.ts from Phosphor Icons (MIT, see docs/engineering/credits.md).
 * Only the shapes named here reach the app, as plain path data, so the icon package is needed
 * to run this tool and not to build or run Kucino. Run it after changing the list:
 *   node tools/icons.ts
 */
import { readFile, writeFile } from 'node:fs/promises'

type Weight = 'duotone' | 'bold' | 'fill'
/** Our name, Phosphor's name, and the weight: soft two-tone for things, bold for small marks. */
const ICONS: readonly (readonly [name: string, file: string, weight: Weight])[] = [
  ['ArrowLeft', 'arrow-left', 'bold'],
  ['ArrowLeftRight', 'arrows-left-right', 'bold'],
  ['ArrowRight', 'arrow-right', 'bold'],
  ['ArrowUp', 'arrow-up', 'bold'],
  ['Basket', 'basket', 'duotone'],
  ['Bone', 'bone', 'duotone'],
  ['BookOpen', 'book-open', 'duotone'],
  ['Bookmark', 'bookmark-simple', 'duotone'],
  ['Chat', 'chat-teardrop-dots', 'duotone'],
  ['ChatFill', 'chat-teardrop-dots', 'fill'],
  ['Check', 'check', 'bold'],
  ['ChefHat', 'chef-hat', 'duotone'],
  ['ChefHatFill', 'chef-hat', 'fill'],
  ['ChevronDown', 'caret-down', 'bold'],
  ['ChevronLeft', 'caret-left', 'bold'],
  ['ChevronRight', 'caret-right', 'bold'],
  ['Clock', 'clock', 'duotone'],
  ['Compass', 'compass', 'duotone'],
  ['CompassFill', 'compass', 'fill'],
  ['Contrast', 'circle-half', 'duotone'],
  ['CookingPot', 'cooking-pot', 'duotone'],
  ['Cube', 'cube', 'duotone'],
  ['Ellipsis', 'dots-three', 'bold'],
  ['Faders', 'faders-horizontal', 'duotone'],
  ['ForkKnife', 'fork-knife', 'duotone'],
  ['Grid', 'squares-four', 'duotone'],
  ['Help', 'question', 'duotone'],
  ['History', 'clock-counter-clockwise', 'duotone'],
  ['House', 'house', 'duotone'],
  ['HouseFill', 'house', 'fill'],
  ['Picture', 'image', 'duotone'],
  ['Languages', 'translate', 'duotone'],
  ['Minus', 'minus', 'bold'],
  ['Palette', 'palette', 'duotone'],
  ['Microphone', 'microphone', 'duotone'],
  ['Pause', 'pause', 'fill'],
  ['Play', 'play', 'fill'],
  ['Plus', 'plus', 'bold'],
  ['Refresh', 'arrows-clockwise', 'bold'],
  ['Search', 'magnifying-glass', 'duotone'],
  ['ShieldCheck', 'shield-check', 'duotone'],
  ['Speaker', 'speaker-high', 'duotone'],
  ['Stack', 'stack-simple', 'duotone'],
  ['Timer', 'timer', 'duotone'],
  ['Trash', 'trash', 'duotone'],
  ['Undo', 'arrow-counter-clockwise', 'bold'],
  ['Warning', 'warning', 'duotone'],
  ['WarningCircle', 'warning-circle', 'duotone'],
  ['WifiOff', 'wifi-slash', 'duotone'],
  ['Wind', 'wind', 'duotone'],
  ['X', 'x', 'bold'],
]
const SOURCE = 'node_modules/@phosphor-icons/core/assets'
const SHAPE = /<path d="([^"]+)"( opacity="0\.2")?\/>/g

async function shapes(file: string, weight: Weight) {
  const svg = await readFile(`${SOURCE}/${weight}/${file}-${weight}.svg`, 'utf8')
  const found = [...svg.matchAll(SHAPE)]
  // Anything that is not a plain path would be dropped silently, so it stops the tool instead.
  const rest = svg
    .replace(SHAPE, '')
    .replace(/<\/?svg[^>]*>/g, '')
    .trim()
  if (!found.length || rest) throw new Error(`${file} (${weight}) is not made of plain paths: ${rest}`)
  return found.map(([, d, soft]) => (soft ? `['${d}', true]` : `['${d}']`))
}
const lines = await Promise.all(
  ICONS.map(
    async ([name, file, weight]) =>
      `export const ${name}: Glyph = [${(await shapes(file, weight)).join(', ')}]`,
  ),
)
const text = `/**
 * Icons, written by tools/icons.ts from Phosphor Icons (MIT). Do not edit by hand.
 * A glyph is a list of shapes on a 256-unit square. A soft shape is drawn at a fifth of the
 * colour, which gives the two-tone look.
 */
export type Glyph = readonly (readonly [path: string, soft?: true])[]

${lines.join('\n')}
`
await writeFile('apps/mobile/icons.ts', text)
console.log(`${ICONS.length} icons`)
