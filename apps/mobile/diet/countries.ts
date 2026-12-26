/** The countries that have a dish for this person, each with a picture of one. */
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { type Diet, suits } from '../../../packages/domain/diet.ts'
import { shelves } from '../explore/facets.ts'
import { dishFace } from '../home/face.ts'
import { familyOf } from '../meats/family.ts'
import type { Soon } from '../menu/dishes.ts'
import { picture } from '../ui.ts'

export type Land = { country: string; image: HTMLImageElement | undefined; tone: string | undefined }
/** How well a dish stands for its country: a photograph of it, its 3D picture, what goes in it. */
type Rank = 0 | 1 | 2
type Found = { id: string; ready: boolean; rank: Rank; look: () => Omit<Land, 'country'> | null }

export function landsFor(eat: Diet, cards: readonly RecipeCard[], soon: readonly Soon[]): Land[] {
  const found = new Map<string, Found[]>()
  const add = (country: string, dish: Found) => {
    const dishes = found.get(country) ?? []
    if (!dishes.some(({ id }) => id === dish.id)) found.set(country, [...dishes, dish])
  }
  for (const card of cards)
    if (suits(shelves[card.id]?.suits, eat))
      add(card.country, { id: familyOf(card.id), ready: true, rank: 1, look: () => dishFace(card) })
  for (const { id, suits: marked, country: from, photos, finished } of soon) {
    const [photo] = photos
    if (!suits(marked, eat)) continue
    const look = () => (photo ? { image: picture(photo.thumb), tone: photo.tone } : null)
    for (const country of from) add(country, { id, ready: false, rank: finished ? 0 : 2, look })
  }
  const weight = (dishes: Found[]) => dishes.length + (dishes.some(({ ready }) => ready) ? 1000 : 0)
  const taken = new Set<string>()
  // What can be cooked today comes first, then the countries with the most to look forward to.
  return [...found]
    .sort(([, one], [, other]) => weight(other) - weight(one))
    .map(([country, dishes]) => {
      // A dish that two countries share is pictured once while there are others to show.
      const best = [...dishes].sort((one, other) => one.rank - other.rank)
      for (const dish of [...best.filter(({ id }) => !taken.has(id)), ...best]) {
        const look = dish.look()
        if (!look) continue
        taken.add(dish.id)
        look.image?.setAttribute('loading', 'lazy')
        return { country, ...look }
      }
      return { country, image: undefined, tone: undefined }
    })
}
