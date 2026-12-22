import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { button, checking, el, language, local, t } from '../ui.ts'

/** Checkboxes that hide dishes by ingredient. The choice lasts for this tab only. */
export function ingredientFilter(cards: RecipeCard[], excluded: Set<string>, changed: () => void) {
  const names = new Map(
    cards.flatMap((c) => c.ingredients.map((i) => [i.ingredientId, local(i.name)] as const)),
  )
  const choices = el('div', 'choices')
  for (const [id, name] of [...names].sort((a, b) => a[1].localeCompare(b[1], language))) {
    const row = checking(name, excluded.has(id), (on) => {
      if (on) excluded.add(id)
      else excluded.delete(id)
      changed()
    })
    row.append(name)
    choices.append(row)
  }
  const clear = t('Clear filters', 'Alisin ang mga salaan', 'Azzera filtri')
  const root = el(
    'section',
    'filter',
    el('h2', '', t('Hide dishes containing', 'Itago ang mga putaheng may', 'Nascondi piatti con')),
    el(
      'p',
      'quiet',
      t(
        'Only for this tab. Still check every label.',
        'Sa tab na ito lang. Suriin pa rin ang etiketa.',
        'Solo in questa scheda. Controlla le etichette.',
      ),
    ),
    button(
      'plain',
      clear,
      () => {
        excluded.clear()
        for (const input of choices.querySelectorAll('input')) input.checked = false
        changed()
      },
      clear,
    ),
    choices,
  )
  root.hidden = true
  return root
}
