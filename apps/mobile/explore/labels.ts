import { t } from '../ui.ts'
import type { Facet } from './facets.ts'

export function facetName(facet: Facet) {
  switch (facet) {
    case 'type':
      return t('Kind of dish', 'Uri ng putahe', 'Tipo di piatto')
    case 'country':
      return t('Country', 'Bansa', 'Paese')
    case 'main':
      return t('Main ingredient', 'Pangunahing sangkap', 'Ingrediente principale')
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
    dessert: t('Desserts', 'Panghimagas', 'Dolci'),
    chicken: t('Chicken', 'Manok', 'Pollo'),
    pork: t('Pork', 'Baboy', 'Maiale'),
    beef: t('Beef', 'Baka', 'Manzo'),
    lamb: t('Lamb', 'Tupa', 'Agnello'),
    seafood: t('Seafood', 'Pagkaing-dagat', 'Pesce'),
    pasta: t('Pasta', 'Pasta', 'Pasta'),
    fruit: t('Fruit', 'Prutas', 'Frutta'),
    easy: t('Easy', 'Madali', 'Facile'),
    medium: t('Intermediate', 'Katamtaman', 'Media'),
    hard: t('Advanced', 'Mahirap', 'Difficile'),
    hot: t('Hot', 'Mainit', 'Caldo'),
    cold: t('Cold', 'Malamig', 'Freddo'),
  }
  return names[value] ?? value
}
