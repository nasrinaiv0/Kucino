import type { Allergen } from '../../../packages/contracts/nutrition.ts'
import type { FileRef } from '../../../packages/contracts/scene.ts'
import type { Alcohol } from '../../../packages/domain/alcohol.ts'
import type { Poison } from '../../../packages/domain/danger.ts'
import type { Strict } from '../../../packages/domain/diet.ts'
import type { MAINS, TYPES } from '../explore/facets.ts'
import { AI_IMAGE, type Focus, type Photo, photosFor } from '../gallery/photos.ts'
import type { Air } from '../viewer/steam.ts'
import type { Places } from './books.ts'

/** A dish in 3D, raised from its photograph (tools/plated). */
export type Plated = {
  full: FileRef
  lite: FileRef
  /** Its parts by name, the vessel among them. */
  nodes: string[]
  still: string
  /** How much wider than tall it looks, and a colour of its food. */
  shape: number
  tone: string
  yaw: number
  air: Air | null
}
/** A dish on the menu without a recipe in 3D: its name, where it is from and its pictures. */
export type Soon = {
  id: string
  name: string
  country: string[]
  type: (typeof TYPES)[number] | null
  main: (typeof MAINS)[number][]
  /** The strict ways of eating it suits. */
  suits: Strict[]
  /** What it usually holds, and what it may hold. Nobody has checked this against a recipe. */
  contains: Allergen[]
  may: Allergen[]
  /** What in it is poisonous until an expert has prepared it. */
  danger?: Poison
  /** Whether its recipe has alcohol in it, and whether it is a drink that was never heated. */
  alcohol?: Alcohol
  photos: Photo[]
  /** The picture of its raw ingredients. */
  ingredients: Photo | null
  /** Whether any picture shows the finished dish. */
  finished: boolean
  plate?: Plated
  /** Whether it can be cooked already: its recipe comes from the server (recipe.ts). */
  recipe?: true
  /** Preparing, cooking and waiting together. */
  minutes?: number
  /** Where it stands in the owner's menus. */
  places?: Places
  /** How healthy its recipe is, 1 to 100 (packages/contracts/health.ts). None where nobody can say. */
  health?: number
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
export type Packed = Omit<Soon, 'photos' | 'ingredients' | 'finished'> & { shots: Shot[] }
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
/** Takes one dish from each country in turn, so the first ones on a page are never all from one place. */
export function varied<Dish extends { country: string[] }>(dishes: readonly Dish[]) {
  const places = new Map<string | undefined, Dish[]>()
  for (const dish of dishes) {
    const place = places.get(dish.country[0])
    if (place) place.push(dish)
    else places.set(dish.country[0], [dish])
  }
  const rounds = Math.max(0, ...[...places.values()].map((place) => place.length))
  return Array.from({ length: rounds }, (_, round) =>
    [...places.values()].flatMap((place) => place[round] ?? []),
  ).flat()
}
const pictured = packed.map(unpack).filter((dish) => dish.photos.length > 0)
/** Dishes in 3D come first, then those on a plate, then those with only their ingredients pictured. */
export const menu: readonly Soon[] = [
  ...varied(pictured.filter((dish) => dish.finished && dish.plate)),
  ...varied(pictured.filter((dish) => dish.finished && !dish.plate)),
  ...varied(pictured.filter((dish) => !dish.finished)),
]
