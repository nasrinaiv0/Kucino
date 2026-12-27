import { ALLERGENS, type Allergen, type DishFacts } from '../contracts/nutrition.ts'

export type AllergenBook = {
  foods: Record<string, { contains?: readonly Allergen[] | undefined; may?: readonly Allergen[] | undefined }>
  /** Ingredients that were looked at and hold none of the foods on the list. */
  none: readonly string[]
}
/** What a dish contains, and what a bought ingredient in it may also contain. */
export function allergensOf(ingredients: readonly string[], book: AllergenBook): DishFacts['allergens'] {
  const named = (kind: 'contains' | 'may') =>
    new Set(ingredients.flatMap((id) => [...(book.foods[id]?.[kind] ?? [])]))
  const contains = named('contains')
  const may = named('may')
  return {
    contains: ALLERGENS.filter((name) => contains.has(name)),
    may: ALLERGENS.filter((name) => may.has(name) && !contains.has(name)),
  }
}
/**
 * Whether these ingredients hold, or may hold, any of these allergens. An ingredient that nobody
 * has looked at counts as a risk: what is not known is never taken to be free of anything.
 */
export function mayHold(ingredients: readonly string[], allergies: readonly Allergen[], book: AllergenBook) {
  if (!allergies.length) return false
  return ingredients.some((id) => {
    const food = book.foods[id]
    if (!food) return !book.none.includes(id)
    return allergies.some((name) => food.contains?.includes(name) || food.may?.includes(name))
  })
}
/**
 * What people call each allergen in English, Filipino and Italian. A food that is only near one
 * of these, such as kiwi or oats, is not here: Kucino has not looked for it, and says so.
 */
export const ALLERGEN_WORDS: Record<Allergen, readonly string[]> = {
  milk: [
    'milk',
    'dairy',
    'lactose',
    'cheese',
    'butter',
    'cream',
    'yogurt',
    'yoghurt',
    'gatas',
    'keso',
    'mantikilya',
    'latte',
    'latticini',
    'lattosio',
    'formaggio',
    'burro',
    'panna',
  ],
  egg: ['egg', 'itlog', 'uova', 'uovo'],
  fish: ['fish', 'fish sauce', 'seafood', 'isda', 'patis', 'pesce', 'frutti di mare', 'pagkaing dagat'],
  shrimp: [
    'shrimp',
    'shrimp paste',
    'prawn',
    'shellfish',
    'crustacean',
    'crab',
    'lobster',
    'crayfish',
    'mussel',
    'clam',
    'oyster',
    'scallop',
    'squid',
    'octopus',
    'mollusc',
    'mollusk',
    'alimango',
    'pusit',
    'tahong',
    'talaba',
    'granchio',
    'cozze',
    'vongole',
    'calamari',
    'polpo',
    'molluschi',
    'seafood',
    'hipon',
    'bagoong',
    'gamberi',
    'gamberetti',
    'crostacei',
    'frutti di mare',
    'pagkaing dagat',
  ],
  peanut: ['peanut', 'peanut butter', 'groundnut', 'nut', 'mani', 'arachidi', 'arachide', 'noccioline'],
  // "Nuts" alone stands for both: people say it of peanuts too, and leaving one out would be a risk.
  nut: [
    'nut',
    'tree nut',
    'almond milk',
    'nut milk',
    'almond',
    'walnut',
    'cashew',
    'pistachio',
    'hazelnut',
    'pecan',
    'macadamia',
    'kasoy',
    'mandorla',
    'mandorle',
    'noce',
    'noci',
    'nocciola',
    'nocciole',
    'pistacchio',
    'pistacchi',
    'anacardo',
    'anacardi',
    'frutta a guscio',
    'frutta secca',
  ],
  soy: [
    'soy',
    'soya',
    'soy sauce',
    'soya sauce',
    'soybean',
    'soy bean',
    'tofu',
    'tokwa',
    'toyo',
    'soia',
    'salsa di soia',
  ],
  // Every cereal with gluten. Oats have none of their own, so they are not here.
  wheat: [
    'wheat',
    'gluten',
    'flour',
    'barley',
    'rye',
    'malt',
    'spelt',
    'semolina',
    'trigo',
    'harina',
    'sebada',
    'glutine',
    'frumento',
    'grano',
    'farina',
    'orzo',
    'segale',
    'farro',
    'malto',
    'semola',
  ],
  sesame: [
    'sesame',
    'sesame seed',
    'sesame oil',
    'tahini',
    'tahina',
    'linga',
    'sesamo',
    'semi di sesamo',
    'olio di sesamo',
  ],
  coconut: ['coconut', 'coconut milk', 'niyog', 'gata', 'cocco', 'latte di cocco'],
  celery: ['celery', 'celeriac', 'celery salt', 'kintsay', 'kinchay', 'sedano', 'sedano rapa'],
  mustard: ['mustard', 'mustard seed', 'mustard oil', 'mustard greens', 'mustasa', 'senape'],
  lupin: ['lupin', 'lupine', 'lupini', 'lupin bean', 'lupini bean', 'lupin flour', 'lupino'],
  sulphites: [
    'sulphite',
    'sulphites',
    'sulfite',
    'sulfites',
    'sulphur dioxide',
    'sulfur dioxide',
    'solfito',
    'solfiti',
    'anidride solforosa',
  ],
}
