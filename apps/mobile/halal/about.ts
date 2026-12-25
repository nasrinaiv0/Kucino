import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { button, el, local, sheet, t } from '../ui.ts'
import { buying, halalName, halalWords } from './mark.ts'

/** The mark beside the dish itself. It opens what the mark means and what is left to the cook. */
export function halalMark(card: RecipeCard) {
  const care = buying(card.id)
  if (!care) return null
  const name = halalName()
  const named = (ids: string[]) => {
    const found = card.ingredients.filter(({ ingredientId }) => ids.includes(ingredientId))
    return [...new Set(found.map((one) => local(one.name)))]
  }
  const rows = [
    [t('Buy halal-certified', 'Bilhin nang may tatak halal', 'Compra certificato halal'), care.certified],
    [t('Check the label', 'Tingnan ang etiketa', 'Controlla l’etichetta'), care.label],
    [t('Opinions differ', 'Magkakaiba ang pananaw', 'I pareri sono diversi'), care.differs],
  ] as const
  const open = () => {
    const { body } = sheet(name, 'halal-about')
    body.append(
      el(
        'p',
        '',
        t(
          'The recipe lists no pork and no alcohol.',
          'Walang nakalistang baboy o alak sa recipe.',
          'La ricetta non elenca maiale né alcol.',
        ),
      ),
      el(
        'dl',
        '',
        ...rows.flatMap(([label, ids]) =>
          ids.length ? [el('div', '', el('dt', '', label), el('dd', '', named(ids).join(', ')))] : [],
        ),
      ),
      el(
        'p',
        'quiet',
        t(
          'Kucino read the ingredient list. This is not a halal certificate. Photos and videos come from other cooks and may show other ingredients.',
          'Binasa ng Kucino ang listahan ng sangkap. Hindi ito sertipiko ng halal. Galing sa ibang kusinero ang mga larawan at video at maaaring iba ang sangkap.',
          'Kucino ha letto la lista degli ingredienti. Non è un certificato halal. Foto e video sono di altri cuochi e possono mostrare altri ingredienti.',
        ),
      ),
    )
  }
  return button('halal-mark', name, open, halalWords())
}
