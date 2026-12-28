import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { z } from 'zod'
import { serveDraft } from '../../packages/calculation/draft.ts'
import { draftHealth, type MenuBook, type Worked } from '../../packages/calculation/health.ts'
import { validPortions } from '../../packages/calculation/scale.ts'
import type { Locale } from '../../packages/contracts/cooking.ts'
import type { Draft } from '../../packages/contracts/draft.ts'
import { slug } from '../../packages/domain/catalog.ts'
import { parseDraft } from '../../packages/domain/draft.ts'
import { food } from './facts.ts'
import { StoreError } from './store.ts'

const DIRECTORY = 'content/menu/recipes'
export function readDrafts(directory = DIRECTORY): Draft[] {
  if (!existsSync(directory)) return []
  const files = readdirSync(directory).filter((file) => file.endsWith('.json'))
  return files.map((file) => {
    const draft = parseDraft(JSON.parse(readFileSync(`${directory}/${file}`, 'utf8')))
    if (file !== `${draft.id}.json`) throw new Error(`Incorrect recipe file ${file}`)
    return draft
  })
}
const FOODS = 'content/menu/foods.json'
const named = z.strictObject({ title: z.string(), url: z.url({ protocol: /^https$/ }) })
const share = z.number().min(0).max(1)
/** What the menu's recipes are counted with (packages/calculation/health.ts says what each part means). */
export const menuBook = z.strictObject({
  source: named,
  rule: named,
  rules: z.record(z.string(), z.number().nonnegative()),
  foods: z.record(slug, food),
  names: z.record(z.string(), z.record(slug, share.positive())),
  lines: z.record(
    slug,
    z.record(
      z.string().regex(/^(\*|\d+\.\d+)$/),
      z.strictObject({
        food: z.string().optional(),
        keep: z.union([share, z.string()]).optional(),
        boiled: z.literal(true).optional(),
        grams: z.number().positive().optional(),
        shrinks: share.positive().optional(),
        as: slug.optional(),
        unknown: z.literal(true).optional(),
        why: z.string().optional(),
      }),
    ),
  ),
})
export function readMenuBook(file = FOODS): MenuBook | null {
  return existsSync(file) ? menuBook.parse(JSON.parse(readFileSync(file, 'utf8'))) : null
}
/** The recipes of the dishes on a menu. They are the same for everyone. */
export class Drafts {
  #held: ReadonlyMap<string, Draft>
  #book: MenuBook | null
  #worked = new Map<string, Worked>()
  constructor(drafts = readDrafts(), book = readMenuBook()) {
    this.#held = new Map(drafts.map((draft) => [draft.id, draft]))
    this.#book = book
  }
  /** How healthy a dish is and what a serving holds. It follows the recipe, never the people cooked for. */
  worked(id: string) {
    const draft = this.#held.get(id)
    if (!draft || !this.#book) return null
    const known = this.#worked.get(id) ?? draftHealth(draft, this.#book)
    this.#worked.set(id, known)
    return { ...known, source: this.#book.source }
  }
  serve(id: string, locale: Locale, portions?: string) {
    const draft = this.#held.get(id)
    if (!draft) throw new StoreError(404, 'unavailable')
    const people = portions ?? String(draft.serves)
    if (!validPortions({ servings: draft.serves }, people)) throw new StoreError(422, 'invalid_portions')
    return serveDraft(draft, people, locale, this.worked(id) ?? undefined)
  }
}
