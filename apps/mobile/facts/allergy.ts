import type { Allergen, DishFacts } from '../../../packages/contracts/nutrition.ts'
import { WarningCircle } from '../icons.ts'
import { type Child, el, icon, t, writing } from '../ui.ts'

/** The name of an allergen, wherever one is shown. Shrimp, crab, mussels and squid share one. */
export function allergenName(allergen: Allergen) {
  switch (allergen) {
    case 'milk':
      return t('Milk', 'Gatas', 'Latte')
    case 'egg':
      return t('Egg', 'Itlog', 'Uovo')
    case 'fish':
      return t('Fish', 'Isda', 'Pesce')
    case 'shrimp':
      return t('Shellfish', 'Hipon at kabibe', 'Crostacei e molluschi')
    case 'peanut':
      return t('Peanuts', 'Mani', 'Arachidi')
    case 'nut':
      return t('Nuts', 'Nuts', 'Frutta a guscio')
    case 'soy':
      return t('Soy', 'Toyo', 'Soia')
    case 'wheat':
      return t('Wheat', 'Trigo', 'Frumento')
    case 'coconut':
      return t('Coconut', 'Niyog', 'Cocco')
  }
}
const row = (label: string, allergens: Allergen[]) =>
  allergens.length > 0 &&
  el(
    'div',
    '',
    el('dt', '', label),
    el('dd', '', new Intl.ListFormat(writing, { type: 'unit' }).format(allergens.map(allergenName))),
  )

/** What a list of allergens can never promise. It is said wherever one is shown or chosen. */
export const labelNote = () =>
  t(
    'Always check the label. This list may miss some.',
    'Suriin lagi ang label. Maaaring may kulang dito.',
    'Controlla sempre l’etichetta. Qui può mancare qualcosa.',
  )
/** What the dish can set off, before anything else about it. */
export function allergyNotice({ contains, may }: DishFacts['allergens'], sign: Child = null) {
  const title = el('h2', '', icon(WarningCircle, 18), t('Allergy notice', 'Paalala sa allergy', 'Allergie'))
  title.id = 'allergy'
  const known = contains.length + may.length > 0
  const note = el(
    'section',
    'allergy',
    title,
    sign,
    known &&
      el(
        'dl',
        '',
        row(t('Contains', 'Mayroong', 'Contiene'), contains),
        row(t('May contain', 'Maaaring may', 'Può contenere'), may),
      ),
    el('p', 'quiet', labelNote()),
  )
  note.setAttribute('aria-labelledby', title.id)
  return note
}
