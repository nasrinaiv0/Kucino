import type { MAINS, TYPES } from '../explore/facets.ts'
import { AI_IMAGE, type Focus, type Photo, photosFor } from '../gallery/photos.ts'

/** A dish on the menu whose recipe is still to come: its name, where it is from and its pictures. */
export type Soon = {
  id: string
  name: string
  country: string[]
  type: (typeof TYPES)[number] | null
  main: (typeof MAINS)[number][]
  photos: Photo[]
  /** The picture of its raw ingredients. */
  ingredients: Photo | null
  /** Whether any picture shows the finished dish. */
  finished: boolean
}
type Shot = [
  shot: number,
  src: string,
  thumb: string,
  width: number,
  height: number,
  tone: string,
  /** Written as null where nobody has chosen one. */
  focus?: Focus | null,
]
/** How tools/menu.ts writes a dish into the build. What every picture shares is added here. */
export type Packed = Pick<Soon, 'id' | 'name' | 'country' | 'type' | 'main'> & { shots: Shot[] }
const INGREDIENTS = 1

declare const __MENU__: Packed[]
const packed: Packed[] = typeof __MENU__ === 'undefined' ? [] : __MENU__

export function unpack({ shots, ...dish }: Packed): Soon {
  const all = shots.map(([shot, src, thumb, width, height, tone, focus]) => ({
    shot,
    photo: {
      ...{ src, thumb, width, height, tone, title: dish.name, ...(focus && { focus }) },
      ...{ author: 'Kucino', license: AI_IMAGE, licenseURL: null, source: null },
    },
  }))
  const photos = photosFor('dish', { dish: all.map(({ photo }) => photo) })
  return {
    ...dish,
    photos,
    ingredients: all.find(({ shot }) => shot === INGREDIENTS)?.photo ?? null,
    finished: all.some(({ shot }) => shot !== INGREDIENTS),
  }
}
/** Dishes you can already see on a plate come before those with only their ingredients pictured. */
export const menu: readonly Soon[] = packed
  .map(unpack)
  .filter((dish) => dish.photos.length > 0)
  .sort((a, b) => Number(b.finished) - Number(a.finished))
