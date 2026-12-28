import { z } from 'zod'
import { rational } from '../calculation/scale.ts'
import type { Recipe } from '../contracts/recipe.ts'

export const slug = z.string().regex(/^[a-z][a-z0-9_]{0,47}$/)
export const version = z.string().regex(/^(?:wikibooks|gutenberg)\.[1-9]\d{0,10}\.[1-9]\d{0,4}$/)
const text = z
  .string()
  .trim()
  .min(1)
  .max(1200)
  .refine((s) => !/[\p{Cc}\p{Cf}<>]/u.test(s))
export const local = z.strictObject({ en: text, fil: text, it: text.optional() })
const qty = z.string().refine((s) => {
  try {
    const [n, d] = rational(s)
    return n > 0n && n <= 100000n && d <= 100000n
  } catch {
    return false
  }
})
export const amount = z
  .strictObject({
    min: qty,
    max: qty.optional(),
    unit: z.enum([
      'piece',
      'clove',
      'ml',
      'leaf',
      'tsp',
      'tbsp',
      'cup',
      'kg',
      'g',
      'lb',
      'head',
      'pack',
      'scoop',
      'cube',
      '',
    ]),
  })
  .refine((a) => {
    if (a.max === undefined) return true
    try {
      const [n, d] = rational(a.min),
        [p, q] = rational(a.max)
      return n * q < p * d
    } catch {
      return false
    }
  })
const duration = z
  .int()
  .min(0)
  .max(7 * 24 * 60)
  .nullable()
const community = z.strictObject({
  url: z
    .string()
    .max(300)
    .regex(
      /^https:\/\/(?:en|tl)\.wikibooks\.org\/w\/index\.php\?title=(?:Pagluluto|Cookbook):[a-zA-Z0-9_(),-]+&oldid=\d+$/,
    )
    .or(
      z
        .string()
        .regex(
          /^https:\/\/it\.wikibooks\.org\/w\/index\.php\?title=Libro_di_cucina\/Ricette\/[a-zA-Z0-9_(),-]+&oldid=\d{1,11}$/,
        )
        .max(300),
    ),
  title: text,
  author: z.literal('Wikibooks contributors'),
  license: z.literal('CC BY-SA 4.0'),
  licenseURL: z.literal('https://creativecommons.org/licenses/by-sa/4.0/'),
  changes: local,
})
const editions = {
  gelato: {
    id: '59047',
    author: 'Pellegrino Artusi',
    title:
      'La scienza in cucina e l’arte di mangiar bene · 25ª edizione, 1922 · 754. Gelato di limone, pp. 533–534',
  },
  pears: {
    id: '41899',
    author: 'Alexis Soyer',
    title: 'The Modern Housewife or, Ménagère · American edition, 1850 · 816. Pears, p. 310',
  },
} as const
const source = z.union([
  community,
  z.strictObject({
    url: text,
    title: text,
    author: text,
    license: z.literal('Public domain (US)'),
    licenseURL: z.literal('https://www.gutenberg.org/policy/permission.html'),
    changes: local,
  }),
])
const schema = z.strictObject({
  id: slug,
  version,
  title: local,
  description: local,
  cuisine: text,
  country: z.string().regex(/^[A-Z]{2}$/),
  difficulty: z.enum(['easy', 'medium', 'hard']).nullable(),
  servings: z.int().min(1).max(24).nullable(),
  prepMinutes: duration,
  cookMinutes: duration,
  source,
  allergens: z.array(local).max(32),
  safety: local,
  safetyURL: z.enum([
    'https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures',
    'https://www.foodsafety.gov/keep-food-safe/4-steps-to-food-safety',
  ]),
  equipment: z.array(local).min(1).max(64),
  preparation: z.array(local).min(1).max(64),
  ingredients: z
    .array(
      z.strictObject({
        id: slug,
        ingredientId: slug,
        name: local,
        amount: amount.nullable(),
        prep: local,
        optional: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(96),
  steps: z
    .array(
      z.strictObject({
        id: slug,
        title: local,
        instruction: local,
        lines: z.array(slug).max(96),
        critical: z.boolean(),
        seconds: z.int().min(1).max(86400).optional(),
      }),
    )
    .min(1)
    .max(96),
})
export function freeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child)
    Object.freeze(value)
  }
  return value
}
export function parseRecipe(value: unknown): Recipe {
  const recipe = schema.parse(value)
  const ref = new URL(recipe.source.url)
  if (recipe.source.license === 'Public domain (US)') {
    const edition = recipe.id === 'gelato' || recipe.id === 'pears' ? editions[recipe.id] : null
    if (
      !edition ||
      recipe.version !== `gutenberg.${edition.id}.1` ||
      recipe.source.author !== edition.author ||
      recipe.source.title !== edition.title ||
      recipe.source.url !== `https://www.gutenberg.org/ebooks/${edition.id}`
    )
      throw new Error('Unverified edition')
  } else if (
    !recipe.version.startsWith('wikibooks.') ||
    ref.searchParams.get('oldid') !== recipe.version.split('.')[1] ||
    ref.searchParams.get('title')?.replaceAll('_', ' ') !== recipe.source.title
  )
    throw new Error('Mismatched attribution')
  const lines = new Set(recipe.ingredients.map((x) => x.id)),
    steps = new Set(recipe.steps.map((x) => x.id))
  const used = new Set(recipe.steps.flatMap((s) => s.lines))
  if (
    lines.size !== recipe.ingredients.length ||
    steps.size !== recipe.steps.length ||
    used.size !== lines.size ||
    [...used].some((id) => !lines.has(id))
  )
    throw new Error('Missing or duplicate recipe references')
  return freeze(recipe)
}
