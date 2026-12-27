import { el, t } from '../ui.ts'

/** Said wherever chefs or picks appear, so nobody takes the recipes for theirs or for ours. */
export const recipeNotice = () =>
  el(
    'p',
    '',
    t(
      'Recipes are recreated or written for Kucino. No chef made them.',
      'Ginaya o isinulat para sa Kucino ang mga resipe. Walang chef na gumawa nito.',
      'Ricette ricreate o scritte per Kucino. Nessuno chef le ha fatte.',
    ),
  )
