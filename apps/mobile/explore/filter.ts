import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { choices, filterButton, type Group } from '../shell/filter.ts'
import { local, t } from '../ui.ts'
import { type Choice, FACETS, valuesOf } from './facets.ts'
import { facetName, valueName } from './labels.ts'

type Options = {
  cards: RecipeCard[]
  choice: Choice
  excluded: Set<string>
  origin: (country: string) => string
  changed: () => void
  closed: () => void
}
function facetGroups({ cards, choice, origin }: Options): Group[] {
  const found = cards.map((card) => valuesOf(card))
  // Kinds of dish have their own photo row on the page, so they are not repeated here.
  return FACETS.filter((facet) => facet !== 'type').flatMap((facet) => {
    const label = facet === 'country' ? origin : valueName
    const options = choices(
      found.flatMap((value) => value[facet]),
      label,
    )
    return options.length > 1 ? [{ name: facetName(facet), options, chosen: choice[facet] }] : []
  })
}
/** Hides dishes by ingredient. This choice stays out of the shareable address. */
function avoiding({ cards, excluded }: Options): Group {
  const names = new Map(
    cards.flatMap((card) => card.ingredients.map((i) => [i.ingredientId, local(i.name)] as const)),
  )
  return {
    name: t('Hide ingredients', 'Itago ang sangkap', 'Nascondi ingredienti'),
    options: choices([...names.keys()], (id) => names.get(id) ?? id),
    chosen: excluded,
    none: t('None', 'Wala', 'Nessuno'),
    note: t(
      'Only for this tab. Still check every label.',
      'Sa tab na ito lang. Suriin pa rin ang etiketa.',
      'Solo in questa scheda. Controlla le etichette.',
    ),
  }
}
export function dishFilter(options: Options) {
  return filterButton({
    groups: [...facetGroups(options), avoiding(options)],
    changed: options.changed,
    closed: options.closed,
    results: (found) =>
      found === 1
        ? t('Show 1 dish', 'Ipakita ang 1 putahe', 'Mostra 1 piatto')
        : t(`Show ${found} dishes`, `Ipakita ang ${found} putahe`, `Mostra ${found} piatti`),
  })
}
