import { el, t } from '../ui.ts'

/** Said wherever chefs or picks appear, so nobody takes the recipes for theirs or for ours. */
export const recipeNotice = () =>
  el(
    'p',
    '',
    t(
      'Recipes here are not original. Each is recreated from the published recipe credited on its page.',
      'Hindi orihinal ang mga resipe rito. Ginaya ang bawat isa sa nailathalang resipe na nakasulat sa pahina nito.',
      'Le ricette qui non sono originali. Ognuna è ricreata da quella pubblicata e indicata nella sua pagina.',
    ),
  )
