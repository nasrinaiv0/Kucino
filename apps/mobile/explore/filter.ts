import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { gather } from '../meats/family.ts'
import { choices, filterButton, type Group } from '../shell/filter.ts'
import { fill, inSentence, local, t, tn } from '../ui.ts'
import {
  type Choice,
  FACETS,
  type Facet,
  type Found,
  limits,
  missingKinds,
  TYPES,
  unsaid,
  valuesOf,
} from './facets.ts'
import { dishCount, facetName, notYet, valueName } from './labels.ts'

type Options = {
  cards: RecipeCard[]
  choice: Choice
  excluded: Set<string>
  /** What dishes without a recipe yet can be found under. */
  soon: readonly Found[]
  origin: (country: string) => string
  /** How many dishes one choice would show, with the other groups as they are. */
  count: (facet: Facet, value: string) => number
  changed: () => void
  settled: () => void
}
/** Groups whose choices have an order of their own. The rest read alphabetically. */
const ORDER: Partial<Record<Facet, readonly string[]>> = {
  type: ['special', ...TYPES],
  meal: ['breakfast', 'lunch', 'dinner', 'snack'],
  level: ['easy', 'medium', 'hard'],
}
/** What most people look for first. The other groups wait behind "More". */
const COMMON: readonly Facet[] = ['type', 'country', 'meal', 'diet']
function aside(facet: Facet, silent: number) {
  const parts = [
    facet === 'type' &&
      t(
        'Chef’s specials are Kucino’s picks, not a chef’s.',
        'Pili ng Kucino ang espesyal ng chef, hindi ng chef.',
        'Le specialità dello chef le sceglie Kucino, non uno chef.',
      ),
    facet === 'diet' &&
      t(
        'No pork, no alcohol. Not a halal certificate.',
        'Walang baboy, walang alak. Hindi ito sertipiko ng halal.',
        'Senza maiale né alcol. Non è un certificato halal.',
      ),
    facet === 'time' &&
      t('Preparing and cooking together.', 'Paghahanda at pagluluto.', 'Preparazione e cottura insieme.'),
    // Dishes that say nothing can never be found here, and people should know how many. For a
    // diet that silence is the answer.
    silent > 0 &&
      facet !== 'diet' &&
      tn(
        silent,
        ['{n} dish does not say.', 'Hindi ito sinasabi ng {n} putahe.', '{n} piatto non lo indica.'],
        ['{n} dishes do not say.', 'Hindi ito sinasabi ng {n} putahe.', '{n} piatti non lo indicano.'],
      ),
  ]
  return parts.filter((part) => part !== false).join(' ') || undefined
}
function facetGroups({ cards, choice, soon, origin, count }: Options): Group[] {
  const found = [...cards.map((card) => valuesOf(card)), ...soon]
  // A dish cooked with several meats is one dish when counting what goes unsaid.
  const dishes = gather(cards, null).map((card) => valuesOf(card))
  return FACETS.flatMap((facet) => {
    const said = facet === 'time' ? limits(found) : found.flatMap((values) => values[facet])
    const order = ORDER[facet]?.filter((value) => said.includes(value))
    const options = choices(
      order ?? said,
      facet === 'country' ? origin : valueName,
      !order && facet !== 'time',
    )
    // A group earns its row when some choice in it shows fewer dishes, and not none.
    const narrows = options.some(
      ({ value }) =>
        found.some((values) => values[facet].includes(value)) &&
        found.some((values) => !values[facet].includes(value)),
    )
    if (!narrows) {
      // A choice left in a group that is not shown could never be seen or cleared.
      choice[facet].clear()
      return []
    }
    const missing = facet === 'type' ? missingKinds(found) : []
    return [
      {
        name: facetName(facet),
        rare: !COMMON.includes(facet),
        options,
        chosen: choice[facet],
        note: aside(facet, unsaid(dishes, facet)),
        later: missing.length ? notYet(missing) : undefined,
        count: (value) => count(facet, value),
      },
    ]
  })
}
/** Hides dishes by ingredient. This choice stays out of the shareable address. */
function avoiding({ cards, excluded }: Options): Group[] {
  const names = new Map(
    cards.flatMap((card) => card.ingredients.map((i) => [i.ingredientId, local(i.name)] as const)),
  )
  if (!names.size) return []
  return [
    {
      name: t('Hide ingredients', 'Itago ang sangkap', 'Nascondi ingredienti'),
      options: choices([...names.keys()], (id) => names.get(id) ?? id),
      chosen: excluded,
      rare: true,
      none: t('None', 'Wala', 'Nessuno'),
      note: t(
        'Not an allergy check. Always read the label.',
        'Hindi ito pagsusuri sa allergy. Basahin lagi ang label.',
        'Non è un controllo per le allergie. Leggi sempre l’etichetta.',
      ),
      word: (label) => {
        return fill(t('No {name}', 'Walang {name}', 'Senza {name}'), { name: inSentence(label) })
      },
    },
  ]
}
export function dishFilter(options: Options) {
  return filterButton({
    groups: [...facetGroups(options), ...avoiding(options)].sort(
      (a, b) => Number(!!a.rare) - Number(!!b.rare),
    ),
    changed: options.changed,
    settled: options.settled,
    counted: dishCount,
    results: (found) =>
      tn(
        found,
        ['Show {n} dish', 'Ipakita ang {n} putahe', 'Mostra {n} piatto'],
        ['Show {n} dishes', 'Ipakita ang {n} putahe', 'Mostra {n} piatti'],
      ),
  })
}
