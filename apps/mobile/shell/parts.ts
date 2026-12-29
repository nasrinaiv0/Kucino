/**
 * The owner's settings as the page shows them: which parts of the app are there, the look for
 * somebody who has not chosen one, and the line on Home. What is off is not drawn: no tab, no
 * row, no button. The server holds to the same settings by itself (apps/api/settings/apply.ts).
 */
import { PARTS } from '../../../packages/contracts/settings-plain.ts'
import { picks } from '../explore/picks.ts'
import { partOn, theSettings } from '../plans/state.ts'
import { allowSteam, applyTheme, ownerLook } from '../ui.ts'
import { applyPalette } from './palette.ts'

/** Marks the page, for the style sheet and for the parts that ask (`partOn`). */
export function markParts() {
  document.documentElement.dataset.off = PARTS.filter((part) => !partOn(part)).join(' ')
  allowSteam(partOn('steam'))
  picks.ids = theSettings().dishes.picks
  const { palette, theme } = theSettings().look
  if (ownerLook.palette === palette && ownerLook.theme === theme) return
  Object.assign(ownerLook, { palette, theme })
  // Whoever chose a look keeps it: these only stand in where nothing was chosen.
  applyPalette()
  applyTheme()
}
/** The address a part lives at, where it has one: with the part off, it leads Home. */
export function partGone(kind: string | undefined) {
  return (kind === 'plan' && !partOn('chat')) || (kind === 'planner' && !partOn('planner'))
}
