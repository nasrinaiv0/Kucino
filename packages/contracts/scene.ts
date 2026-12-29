import type { DishFacts, Held } from './nutrition.ts'
import type { Local } from './recipe.ts'

export type Tier = 'lite' | 'full'
export type Metric = {
  sha256: string
  bytes: number
  triangles: number
  draws: number
  texels: number
  nodes: string[]
  materials: string[]
}
export type Packed = { source: string; full: Metric; lite: Metric }
export type FileRef = { sha256: string; bytes: number; url: string }
export type ModelRef = Metric & { url: string }
export type Vec3 = [number, number, number]
export type Binding = {
  lineId: string
  ingredientId: string
  cookedNodes: string[]
  thumb: FileRef | null
  raw: ModelRef | null // null explicitly retains a text-only entry
  assembled: { translation: Vec3; rotation: Vec3; scale: number }
  deconstructed: { slot: number; rotation: Vec3; scale: number }
}
export type Scene = {
  schema: 1
  id: string
  recipeId: string
  recipeVersion: string
  assetVersion: string
  quality: Tier
  available: Tier[]
  finished: ModelRef
  preview: FileRef | null
  vessel: string[]
  ingredients: Binding[]
  camera: { elevation: number; yaw: number; minZoom: number; maxZoom: number }
  description: Local
  rights: { credit: string; license: string; scope: 'public' | 'restricted'; expiresAt: number | null }
}
export type RecipeCard = {
  id: string
  version: string
  title: Local
  preview: FileRef | null
  /** Allergens and estimated nutrition. A card kept on a phone from an older version has none. */
  facts?: DishFacts
  country: string
  cuisine: string
  author: string
  servings: number | null
  thumbnails: (FileRef | null)[]
  /** What each holds of the foods that cause allergies. A card kept from an older version does not say. */
  ingredients: { ingredientId: string; name: Local; held?: Held }[]
}
export type SnapshotMeta = { account: string; cards: RecipeCard[]; serverNow: number; until: number }
