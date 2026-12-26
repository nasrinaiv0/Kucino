/**
 * Foods a person may call a favourite, by the names people use, and the ingredients that count
 * as each. A recipe says "Cooked chicken" or "Oxtail"; a cook says chicken or beef.
 */
export type Food = {
  id: string
  /** Ingredients that are this food. The first is the one whose picture and name stand for it. */
  ids: readonly string[]
  /** What it is called in English, Filipino and Italian. */
  words: readonly string[]
}
/** In the order they are offered, the ones people most often plan a meal around first. */
export const FOODS: readonly Food[] = [
  { id: 'chicken', ids: ['chicken', 'poached_chicken'], words: ['chicken', 'manok', 'pollo'] },
  { id: 'beef', ids: ['beef', 'oxtail'], words: ['beef', 'oxtail', 'baka', 'manzo'] },
  { id: 'shrimp', ids: ['shrimp'], words: ['shrimp', 'prawns', 'seafood', 'hipon', 'gamberi', 'gamberetti'] },
  { id: 'pork', ids: ['pork'], words: ['pork', 'baboy', 'maiale'] },
  { id: 'lamb', ids: ['lamb'], words: ['lamb', 'mutton', 'tupa', 'agnello'] },
  {
    id: 'noodles',
    ids: ['bihon'],
    words: ['noodles', 'rice noodles', 'pansit', 'pancit', 'bihon', 'noodle'],
  },
  { id: 'pasta', ids: ['spaghetti'], words: ['pasta', 'spaghetti'] },
  { id: 'rice', ids: ['rice'], words: ['rice', 'steamed rice', 'kanin', 'bigas', 'riso'] },
  {
    id: 'eggplant',
    ids: ['eggplant'],
    words: ['eggplant', 'aubergine', 'vegetables', 'veggies', 'gulay', 'verdure', 'talong', 'melanzane'],
  },
  {
    id: 'beans',
    ids: ['beans'],
    words: [
      'beans',
      'green beans',
      'vegetables',
      'veggies',
      'gulay',
      'verdure',
      'sitaw',
      'bitsuelas',
      'fagiolini',
    ],
  },
  {
    id: 'cabbage',
    ids: ['cabbage'],
    words: ['cabbage', 'vegetables', 'veggies', 'gulay', 'verdure', 'repolyo', 'cavolo'],
  },
  {
    id: 'carrot',
    ids: ['carrot'],
    words: ['carrot', 'vegetables', 'veggies', 'gulay', 'verdure', 'karot', 'carote', 'carota'],
  },
  {
    id: 'kangkong',
    ids: ['kangkong'],
    words: ['water spinach', 'vegetables', 'veggies', 'gulay', 'verdure', 'kangkong'],
  },
  { id: 'papaya', ids: ['papaya'], words: ['green papaya', 'papaya'] },
  { id: 'tomato', ids: ['tomato'], words: ['tomato', 'tomatoes', 'kamatis', 'pomodoro', 'pomodori'] },
  { id: 'taro', ids: ['taro'], words: ['taro', 'gabi'] },
  { id: 'garlic', ids: ['garlic'], words: ['garlic', 'bawang', 'aglio'] },
  { id: 'onion', ids: ['onion'], words: ['onion', 'sibuyas', 'cipolla', 'cipolle'] },
  { id: 'ginger', ids: ['ginger'], words: ['ginger', 'luya', 'zenzero'] },
  { id: 'peanuts', ids: ['peanuts'], words: ['peanuts', 'mani', 'arachidi'] },
  {
    id: 'chili',
    ids: ['chili', 'peperoncino'],
    words: ['chili', 'chilli', 'chile', 'spicy', 'sili', 'maanghang', 'peperoncino', 'piccante'],
  },
  { id: 'tamarind', ids: ['tamarind'], words: ['tamarind', 'sour', 'sampalok', 'maasim', 'tamarindo'] },
  { id: 'calamansi', ids: ['calamansi'], words: ['calamansi', 'kalamansi'] },
]
/** Every other ingredient of the dishes that can be planned: nobody plans a meal around these. */
export const PLAIN: readonly string[] = [
  'annatto',
  'bagoong',
  'bay',
  'blossom',
  'chickpeas',
  'chili_leaves',
  'fish_sauce',
  'flan',
  'ground_rice',
  'horseradish',
  'ice',
  'kaong',
  'lemon',
  'milk',
  'msg',
  'mung',
  'nata',
  'oil',
  'olive_oil',
  'pear',
  'pepper',
  'pinipig',
  'powdered_sugar',
  'rice_wash',
  'salt',
  'soy',
  'stock',
  'sugar',
  'ube_ice',
  'ube_jam',
  'vinegar',
  'water',
]
const known = new Map(FOODS.map((food) => [food.id, food]))
export const foodOf = (id: string) => known.get(id)
/** The favourites, among these, that a dish made of these ingredients has. */
export const likedIn = (ingredients: readonly string[], like: readonly string[]) =>
  like.filter((id) => known.get(id)?.ids.some((one) => ingredients.includes(one)))
