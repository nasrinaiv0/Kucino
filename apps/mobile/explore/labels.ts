import { language, t } from '../ui.ts'
import type { Facet } from './facets.ts'

export function facetName(facet: Facet) {
  switch (facet) {
    case 'type':
      return t('Kind of dish', 'Uri ng putahe', 'Tipo di piatto')
    case 'country':
      return t('Country', 'Bansa', 'Paese')
    case 'meal':
      return t('Meal', 'Kainan', 'Pasto')
    case 'main':
      return t('Main ingredient', 'Pangunahing sangkap', 'Ingrediente principale')
    case 'time':
      return t('Time', 'Oras', 'Tempo')
    case 'level':
      return t('Difficulty', 'Hirap', 'Difficoltà')
    case 'served':
      return t('Served', 'Inihahain', 'Servito')
  }
}
export function valueName(value: string): string {
  const names: Record<string, string> = {
    special: t('Chef’s specials', 'Espesyal ng chef', 'Specialità dello chef'),
    soup: t('Soups', 'Sabaw', 'Zuppe'),
    rice: t('With rice', 'May kanin', 'Con riso'),
    noodles: t('Noodles and pasta', 'Pansit at pasta', 'Pasta e noodles'),
    salad: t('Salads', 'Ensalada', 'Insalate'),
    snack: t('Snacks', 'Meryenda', 'Spuntini'),
    bread: t('Bread', 'Tinapay', 'Pane'),
    pastry: t('Pastries', 'Pastry', 'Pasticceria'),
    dessert: t('Desserts', 'Panghimagas', 'Dolci'),
    drink: t('Drinks', 'Inumin', 'Bevande'),
    breakfast: t('Breakfast', 'Almusal', 'Colazione'),
    lunch: t('Lunch', 'Tanghalian', 'Pranzo'),
    dinner: t('Dinner', 'Hapunan', 'Cena'),
    chicken: t('Chicken', 'Manok', 'Pollo'),
    pork: t('Pork', 'Baboy', 'Maiale'),
    beef: t('Beef', 'Baka', 'Manzo'),
    lamb: t('Lamb', 'Tupa', 'Agnello'),
    seafood: t('Seafood', 'Pagkaing-dagat', 'Pesce'),
    pasta: t('Pasta', 'Pasta', 'Pasta'),
    fruit: t('Fruit', 'Prutas', 'Frutta'),
    15: t('15 minutes or less', '15 minuto o mas maikli', '15 minuti o meno'),
    30: t('30 minutes or less', '30 minuto o mas maikli', '30 minuti o meno'),
    60: t('1 hour or less', '1 oras o mas maikli', '1 ora o meno'),
    easy: t('Easy', 'Madali', 'Facile'),
    medium: t('Intermediate', 'Katamtaman', 'Media'),
    hard: t('Advanced', 'Mahirap', 'Difficile'),
    hot: t('Hot', 'Mainit', 'Caldo'),
    cold: t('Cold', 'Malamig', 'Freddo'),
  }
  return names[value] ?? value
}
/** "3 dishes", for a count that stands on its own. */
export const dishCount = (found: number) =>
  found === 1
    ? t('1 dish', '1 putahe', '1 piatto')
    : t(`${found} dishes`, `${found} putahe`, `${found} piatti`)
/** Names set inside a sentence: "salads, bread and drinks". */
export function listed(names: string[]) {
  const lower = names.map((name) => name.toLocaleLowerCase(language))
  return new Intl.ListFormat(language, { type: 'conjunction' }).format(lower)
}
/** Kinds of dish Kucino sorts by but has no recipe for. Words only: there is nothing to open. */
export const notYet = (kinds: readonly string[]) =>
  t(
    `Not in the collection yet: ${listed(kinds.map(valueName))}.`,
    `Wala pa sa koleksiyon: ${listed(kinds.map(valueName))}.`,
    `Non ancora nella raccolta: ${listed(kinds.map(valueName))}.`,
  )
