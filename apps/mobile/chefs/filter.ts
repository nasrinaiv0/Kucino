import { choices, filterButton } from '../shell/filter.ts'
import { t, tn } from '../ui.ts'
import { type Chef, type ChefChoice, type Cuisine, chefAddress, readChefChoice, suits } from './chefs.ts'

function cuisineName(cuisine: Cuisine) {
  const names: Record<Cuisine, string> = {
    american: t('American', 'Amerikano', 'Americana'),
    brazilian: t('Brazilian', 'Brazilian', 'Brasiliana'),
    british: t('British', 'British', 'Britannica'),
    filipino: t('Filipino', 'Pilipino', 'Filippina'),
    french: t('French', 'Pranses', 'Francese'),
    indian: t('Indian', 'Indian', 'Indiana'),
    italian: t('Italian', 'Italyano', 'Italiana'),
    japanese: t('Japanese', 'Hapon', 'Giapponese'),
    mediterranean: t('Mediterranean', 'Mediterranean', 'Mediterranea'),
    modern: t('Experimental', 'Makabago', 'Sperimentale'),
    peruvian: t('Peruvian', 'Peruvian', 'Peruviana'),
    spanish: t('Spanish', 'Espanyol', 'Spagnola'),
  }
  return names[cuisine]
}
const chefCount = (found: number) =>
  tn(found, ['{n} chef', '{n} chef', '{n} chef'], ['{n} chefs', '{n} chef', '{n} chef'])

/**
 * Narrows the chefs by country and by what they cook, from the facts in their profiles.
 * A chef must match both. The choice lives in the address, so it can be shared and survives a reload.
 */
export function chefFilter(
  chefs: readonly Chef[],
  origin: (country: string) => string,
  show: (chefs: readonly Chef[]) => void,
) {
  const choice = readChefChoice(location.hash)
  const changed = () => {
    const found = chefs.filter((chef) => suits(chef, choice))
    show(found)
    filter.update(found.length)
  }
  /** How many chefs one choice would show, with the other group as it is. */
  const count = (group: keyof ChefChoice) => (value: string) =>
    chefs.filter((chef) => suits(chef, { ...choice, [group]: new Set([value]) })).length
  const filter = filterButton({
    groups: [
      {
        name: t('Country', 'Bansa', 'Paese'),
        options: choices(
          chefs.map((chef) => chef.country),
          origin,
        ),
        chosen: choice.country,
        count: count('country'),
      },
      {
        name: t('Cooking', 'Lutuin', 'Cucina'),
        options: choices(
          chefs.flatMap((chef) => chef.cuisines),
          cuisineName,
        ),
        chosen: choice.cooking,
        count: count('cooking'),
      },
    ],
    changed,
    // Rewriting the address keeps the view shareable without adding Back steps.
    settled: () => history.replaceState(history.state, '', chefAddress(choice)),
    counted: chefCount,
    results: (found) =>
      tn(
        found,
        ['Show {n} chef', 'Ipakita ang {n} chef', 'Mostra {n} chef'],
        ['Show {n} chefs', 'Ipakita ang {n} chef', 'Mostra {n} chef'],
      ),
  })
  changed()
  return filter
}
