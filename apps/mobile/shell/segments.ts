/**
 * A row of choices is pressed as the segmented control of iOS is: the light piece under the
 * chosen one lifts into a lens, magnifies the words it passes and follows the finger. Only the
 * lens is drawn by the kit, and only while it is up. At rest, in rows that break into two lines,
 * and wherever the kit cannot draw, the row is the page's own and is tapped as before.
 */
import type { GlassSurfaceHandle } from '@moerat/liquid-glass'
import { el } from '../ui.ts'
import { load, wanted } from './engine.ts'
import { lens } from './lens.ts'
import { presence } from './presence.ts'

const isChosen = (part: HTMLElement) =>
  part.getAttribute('aria-pressed') === 'true' || part.hasAttribute('aria-current')

export function segmented<Row extends HTMLElement>(row: Row): Row {
  // In the iPhone app the page's glass is Apple's, and the kit is never fetched.
  if (!wanted() || window.webkit?.messageHandlers?.glass) return row
  const parts = [...row.querySelectorAll('button')]
  const { part } = lens({
    bar: row,
    parts,
    chosen: () => Math.max(0, parts.findIndex(isChosen)),
    choose: (index) => parts[index]?.click(),
  })
  // Clear, and above the row, so the lens bends the row itself and the words outside it stay put.
  const above = el('span', 'lens-pane')
  above.setAttribute('aria-hidden', 'true')
  row.append(above)
  let handle: GlassSurfaceHandle | undefined
  let still: (() => void) | undefined
  const place = async () => {
    const engine = await load()
    if (!engine || engine.scene.error || !above.isConnected || handle) return
    handle = engine.scene.addSurface(above, { body: false, adaptive: false })
    still = part({ ...engine, handle })
  }
  presence(above, {
    here: () => void place(),
    resized: () => {},
    gone() {
      still?.()
      still = undefined
      handle?.remove()
      handle = undefined
    },
  })
  return row
}
