import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { gather } from '../meats/family.ts'
import { choices, filterButton, type Group } from '../shell/filter.ts'
import { fill, inSentence, local, t, tn } from '../ui.ts'
import { type Choice, FACETS, type Facet, limits, missingKinds, TYPES, unsaid, valuesOf } from './facets.ts'
import { dishCount, facetName, notYet, valueName } from './labels.ts'

type Options = {
  cards: RecipeCard[]
  choice: Choice
  excluded: Set<string>
  origin: (country: string) => string
  /** How many dishes one choice would show, with the other groups as they are. */
  count: (facet: Facet, value: string) => number
  changed: () => void
  settled: () => void
}
/** Groups whose choices have an order of their own. The rest read alphabetically. */
const ORDER: Partial<Record<Facet, readonly string[]>> = {
  type: ['special', ...TYPES],
  meal: ['breakfast', 'lunch', 'dinner'],
  level: ['easy', 'medium', 'hard'],
}
function aside(facet: Facet, silent: number) {
  const parts = [
    facet === 'type' &&
      t(
        'Chef’s specials are Kucino’s own picks. No chef made or approved them.',
        'Mga pili ng Kucino ang espesyal ng chef. Walang chef na gumawa o nag-apruba.',
        'Le specialità dello chef sono scelte di Kucino. Nessuno chef le ha create o approvate.',
      ),
    facet === 'diet' &&
      t(
        'The recipe lists no pork and no alcohol. This is not a halal certificate.',
        'Walang nakalistang baboy o alak sa recipe. Hindi ito sertipiko ng halal.',
        'La ricetta non elenca maiale né alcol. Non è un certificato halal.',
      ),
    facet === 'time' &&
      t('Preparing and cooking together.', 'Paghahanda at pagluluto.', 'Preparazione e cottura insieme.'),
    // Dishes that say nothing can never be found here, and people should know how many. For a
    // diet that silence is the answer.
    silent > 0 &&
      facet !== 'diet' &&
      tn(
        silent,
        [
          '{n} dish does not say, so a choice here leaves it out.',
          'Hindi sinasabi ng {n} putahe, kaya hindi ito lalabas kapag pumili rito.',
          '{n} piatto non lo indica: scegliendo qui resta fuori.',
        ],
        [
          '{n} dishes do not say, so a choice here leaves them out.',
          'Hindi sinasabi ng {n} putahe, kaya hindi sila lalabas kapag pumili rito.',
          '{n} piatti non lo indicano: scegliendo qui restano fuori.',
        ],
      ),
  ]
  return parts.filter((part) => part !== false).join(' ') || undefined
}
function facetGroups({ cards, choice, origin, count }: Options): Group[] {
  const found = cards.map((card) => valuesOf(card))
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
      none: t('None', 'Wala', 'Nessuno'),
      note: t(
        'Hides dishes that list these, for this visit only. This is not an allergy check and not a guarantee: read every label.',
        'Itinatago ang mga putaheng may ganito, sa pagbisitang ito lang. Hindi ito pagsusuri sa allergy at hindi garantiya: basahin ang bawat etiketa.',
        'Nasconde i piatti che li elencano, solo per questa visita. Non è un controllo per le allergie né una garanzia: leggi ogni etichetta.',
      ),
      word: (label) => {
        return fill(t('No {name}', 'Walang {name}', 'Senza {name}'), { name: inSentence(label) })
      },
    },
  ]
}
export function dishFilter(options: Options) {
  return filterButton({
    groups: [...facetGroups(options), ...avoiding(options)],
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
