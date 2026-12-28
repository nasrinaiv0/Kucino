import { ChefHat } from '../icons.ts'
import { el, icon, pieces, t, writing } from '../ui.ts'
import { chefPath } from './chefs.ts'
import { chefsOf } from './dishes.ts'

const hat = () => icon(ChefHat, 24)

/**
 * The hat on a dish's card: a famous chef cooks this dish too. It is about the dish and never about
 * Kucino's recipe, which no chef made. Other languages say "a famous chef", since theirs is
 * otherwise the name of the filter with Kucino's own picks.
 */
export function chefBadge(dish: string) {
  if (!chefsOf(dish).length) return null
  const name = t('Chef’s specialty', 'Espesyalidad ng sikat na chef', 'Specialità di uno chef famoso')
  return el('span', 'chef-hat', hat(), el('span', 'sr', name))
}
/** On the dish's own page the hat is said in words, and each name leads to its chef. */
export function alsoCookedBy(dish: string) {
  const cooks = chefsOf(dish)
  if (!cooks.length) return null
  const list = new Intl.ListFormat(writing).formatToParts(cooks.map(({ name }) => name))
  const names = list.map(({ type, value }) => {
    const cook = type === 'element' && cooks.find(({ name }) => name === value)
    if (!cook) return value
    const link = el('a', '', value)
    link.href = chefPath(cook.id)
    return link
  })
  const line = t('Also cooked by {name}', 'Nagluto rin nito: {name}', 'Cucinato anche da {name}')
  return el(
    'p',
    'also-cooked',
    hat(),
    el(
      'span',
      '',
      ...pieces<string | Node>(line, { name: el('span', '', ...names) }),
      el(
        'small',
        'quiet',
        t('Not affiliated with Kucino.', 'Walang kaugnayan sa Kucino.', 'Nessun legame con Kucino.'),
      ),
    ),
  )
}
