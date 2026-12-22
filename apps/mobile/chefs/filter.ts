import { choices, filterButton } from '../shell/filter.ts'
import { t } from '../ui.ts'
import type { Chef, Cuisine } from './chefs.ts'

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
/** Narrows the chefs by country and by what they cook. A chef must match both. */
export function chefFilter(
  chefs: readonly Chef[],
  origin: (country: string) => string,
  show: (chefs: readonly Chef[]) => void,
) {
  const countries = new Set<string>()
  const cuisines = new Set<string>()
  const changed = () => {
    const found = chefs.filter(
      (chef) =>
        (!countries.size || countries.has(chef.country)) &&
        (!cuisines.size || chef.cuisines.some((cuisine) => cuisines.has(cuisine))),
    )
    show(found)
    filter.update(found.length)
  }
  const filter = filterButton({
    groups: [
      {
        name: t('Country', 'Bansa', 'Paese'),
        options: choices(
          chefs.map((chef) => chef.country),
          origin,
        ),
        chosen: countries,
      },
      {
        name: t('Cooking', 'Lutuin', 'Cucina'),
        options: choices(
          chefs.flatMap((chef) => chef.cuisines),
          cuisineName,
        ),
        chosen: cuisines,
      },
    ],
    changed,
    results: (found) =>
      found === 1
        ? t('Show 1 chef', 'Ipakita ang 1 chef', 'Mostra 1 chef')
        : t(`Show ${found} chefs`, `Ipakita ang ${found} chef`, `Mostra ${found} chef`),
  })
  changed()
  return filter.root
}
