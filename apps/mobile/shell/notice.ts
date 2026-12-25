import { el, t } from '../ui.ts'

/** Said wherever chefs or picks appear, so nobody takes the recipes for theirs or for ours. */
export const recipeNotice = () =>
  el(
    'p',
    '',
    t(
      'Recipes are recreated, not original. Each page credits its source.',
      'Ginaya ang mga resipe, hindi orihinal. Nasa bawat pahina ang pinagkunan.',
      'Le ricette sono ricreate, non originali. Ogni pagina cita la fonte.',
    ),
  )
