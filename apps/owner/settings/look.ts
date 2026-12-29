import { el, group, line } from '../dom.ts'
import { choice } from '../fields.ts'
import { PALETTES, SECTION_NAMES, THEMES } from '../words.ts'
import { Instant } from './instant.ts'
import type { Keeper } from './keep.ts'
import type { Group } from './page.ts'

const PALETTE_KEYS = ['cozy', 'mono', 'olive'] as const
const THEME_KEYS = ['system', 'light', 'dark'] as const

export function lookGroup(keeper: Keeper<'look'>): Group {
  const said = line('said wrong')
  const palette = choice(
    'Colours',
    PALETTE_KEYS.map((key) => {
      const mark = el('i', 'drop')
      mark.dataset.palette = key
      return { key, name: PALETTES[key], mark }
    }),
    (key) => instant.change({ ...instant.value, palette: key }),
  )
  const theme = choice(
    'Light or dark',
    THEME_KEYS.map((key) => ({ key, name: THEMES[key] })),
    (key) => instant.change({ ...instant.value, theme: key }),
  )
  const show = () => {
    palette.show(instant.value.palette)
    theme.show(instant.value.theme)
  }
  const instant = new Instant(keeper, { show, say: (text) => (said.textContent = text) })
  show()
  return {
    node: group(
      SECTION_NAMES.look,
      el('p', 'quiet about', 'Until they choose their own.'),
      el('div', 'rows-of pad', palette.node, theme.node),
      said,
    ),
  }
}
