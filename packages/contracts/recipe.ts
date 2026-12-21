export type Local = { en: string; fil: string; it?: string }
export type Unit =
  | 'piece'
  | 'clove'
  | 'ml'
  | 'leaf'
  | 'tsp'
  | 'tbsp'
  | 'cup'
  | 'kg'
  | 'g'
  | 'lb'
  | 'head'
  | 'pack'
  | 'scoop'
  | 'cube'
  | ''
export type Amount = { min: string; max?: string; unit: Unit } // exact integer/decimal or "1/3" in source. Ranges via max.
export type Line = {
  id: string // stable per-version line slug, eg onion_chopped. Prefer equals ingredientId unless duplicate
  ingredientId: string // canonical from assets.md
  name: Local // short, for labels, specify unique treatment on duplicates
  amount: Amount | null // null if unspecified in source
  prep: Local // include source alternatives only if used and clearly marked
  optional?: boolean
}
export type Recipe = {
  id: string // slug from assets.md, canonical demo recipe
  version: string // wikibooks.<oldid>.1
  title: Local // Chicken Adobo, Sinigang, Pancit Bihon, Chicken Tinola, Kare-Kare, Halo-Halo
  description: Local // one inviting, specific, short sentence describing finished dish
  cuisine: string // Filipino
  country: string // PH
  difficulty: 'easy' | 'medium' | 'hard' | null
  servings: number | null // known only
  prepMinutes: number | null
  cookMinutes: number | null
  source: {
    url: string
    title: string
    author: string
    license: 'CC BY-SA 4.0' | 'Public domain (US)'
    licenseURL: string
    changes: Local
  }
  allergens: Local[] // list short caution tags, no generically safe claims
  safety: Local // short, specific
  safetyURL: string
  equipment: Local[]
  ingredients: Line[]
  preparation: Local[] // checklist
  steps: {
    id: string
    title: Local
    instruction: Local
    lines: string[]
    critical: boolean
    seconds?: number
  }[] // lines reference line ids. no fabricated time estimates, seconds optional
}
