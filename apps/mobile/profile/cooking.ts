/** A dish that is being cooked: one row at the top of "Me" that leads straight back into it. */
import type { Session } from '../../../packages/contracts/cooking.ts'
import type { Kitchen } from '../data.ts'
import { dishRow } from '../shell/row.ts'
import { el, fill, t } from '../ui.ts'
import { rows } from './part.ts'

/** What decides how the part looks: which dishes are on the stove, and how far each is. */
export const cookingNow = (kitchen: Kitchen) => kitchen.active.map(({ id, currentStep }) => [id, currentStep])

export function cookingPart(kitchen: Kitchen, cook: (session: Session) => void) {
  const going = kitchen.active.flatMap((session) => {
    const { recipe } = session.snapshot
    // One that is on the stove is shown however this person has chosen to eat since.
    const card = kitchen.every.find((one) => one.id === recipe.id && one.version === recipe.version)
    if (!card) return []
    const at = recipe.steps.findIndex(({ id }) => id === session.currentStep)
    const note = fill(t('Step {n} of {total}', 'Hakbang {n} sa {total}', 'Passaggio {n} di {total}'), {
      n: Math.max(at, 0) + 1,
      total: recipe.steps.length,
    })
    const does = t('Continue cooking', 'Ituloy ang pagluto', 'Riprendi la ricetta')
    return [dishRow({ card, note, open: () => cook(session), does })]
  })
  const root = el('section', 'mine-part me-cooking', going.length > 0 && rows(going))
  root.hidden = going.length === 0
  root.setAttribute('aria-label', t('Continue cooking', 'Ituloy ang pagluto', 'Riprendi la ricetta'))
  return root
}
