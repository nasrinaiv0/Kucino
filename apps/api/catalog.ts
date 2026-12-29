import { existsSync, readFileSync } from 'node:fs'
import { z } from 'zod'
import type { Recipe } from '../../packages/contracts/recipe.ts'
import type { FileRef, RecipeCard, Scene, Tier } from '../../packages/contracts/scene.ts'
import { parseRecipe } from '../../packages/domain/catalog.ts'
import { approvedSources, type SceneLock, textMatches } from './bindings.ts'
import { Facts } from './facts.ts'
import { digest, librarySchema, Media } from './media.ts'
import { StoreError } from './store.ts'

const ids = [
  'adobo',
  'sinigang',
  'sinigang_beef',
  'sinigang_chicken',
  'sinigang_lamb',
  'pancit',
  'tinola',
  'kare',
  'halo',
  'aglio',
  'pears',
  'gelato',
]
const versions = z.record(z.string(), z.looseObject({ of: z.string().optional() }))

export function readCandidates() {
  const italian: Record<string, string> = JSON.parse(readFileSync('content/locales/it.json', 'utf8'))
  return ids.map((id) => {
    const recipe = parseRecipe(
      JSON.parse(readFileSync(`content/recipes/${id}.json`, 'utf8'), (_, value) => {
        if (value?.en && value.fil) {
          if (!Object.hasOwn(italian, value.en)) throw new Error(`Untranslated recipe text for ${id}`)
          return { ...value, it: italian[value.en] }
        }
        return value
      }),
    )
    if (id !== recipe.id) throw new Error('Incorrect recipe file')
    return recipe
  })
}
export class Catalog {
  #recipes = new Map<string, Recipe>()
  #media: Media
  #retired = new Set<string>()
  #images = new Map<string, Buffer>()
  #facts = new Facts()
  #versions = versions.parse(JSON.parse(readFileSync('content/shelves.json', 'utf8')))
  constructor(candidates: Recipe[] = readCandidates(), indexPath = 'build/library/index.json') {
    const assets = existsSync(indexPath)
      ? librarySchema.parse(JSON.parse(readFileSync(indexPath, 'utf8')))
      : {}
    const images: Record<string, Omit<FileRef, 'url'>> = {}
    const locks: Record<string, SceneLock> = JSON.parse(readFileSync('content/bindings.json', 'utf8'))
    for (const candidate of candidates) {
      const recipe = parseRecipe(candidate)
      if (textMatches(locks[recipe.id], recipe)) this.#recipes.set(recipe.id, recipe)
    }
    for (const id of [...ids, ...Object.keys(assets).filter((key) => key.startsWith('raw/'))]) {
      const preview = `content/previews/${id.replace('/', '_')}.webp`
      if (existsSync(preview)) {
        const bytes = readFileSync(preview)
        if (bytes.length > 1024 * 1024 || bytes.toString('ascii', 8, 12) !== 'WEBP') continue
        const sha256 = digest(bytes)
        images[id] = { bytes: bytes.length, sha256 }
        this.#images.set(sha256, bytes)
      }
    }
    const { verified, previews } = approvedSources(locks, this.#recipes.values(), assets, images)
    this.#media = new Media(
      verified,
      (_, id, version) => ({ allowed: this.allowed(id, version), restricted: false, expiresAt: null }),
      Date.now,
      previews,
    )
  }
  allowed(id: string, version: string) {
    return this.#recipes.get(id)?.version === version && !this.#retired.has(id)
  }
  retire(id: string) {
    const recipe = this.#recipes.get(id)
    if (recipe) {
      this.#retired.add(id)
      this.#media.revoke(id, recipe.version)
    }
  }
  recipe(id: string, version?: string) {
    const recipe = this.#recipes.get(id)
    if (!recipe || !this.allowed(id, version ?? recipe.version)) throw new StoreError(404, 'unavailable')
    return recipe
  }
  recipes() {
    return [...this.#recipes.values()].filter(({ id, version }) => this.allowed(id, version))
  }
  /** The dish each recipe is a version of. Most are their own. */
  kin(): Record<string, string> {
    return Object.fromEntries(this.recipes().map(({ id }) => [id, this.#versions[id]?.of ?? id]))
  }
  scene(id: string, version: string, tier: Tier, actor: string): Scene | null {
    const recipe = this.recipe(id, version)
    return this.#media.scene(recipe, tier, actor)
  }
  cards(actor: string): RecipeCard[] {
    return [...this.#recipes.values()]
      .filter((r) => this.allowed(r.id, r.version))
      .map((recipe) => {
        const { id, version, title, country, cuisine, ingredients, source, servings } = recipe
        const scene = this.scene(id, version, 'lite', actor)
        return {
          id,
          version,
          title,
          country,
          cuisine,
          author: source.author,
          servings,
          thumbnails: scene?.ingredients.map((b) => b.thumb) ?? [],
          ingredients: ingredients.map(({ name, ingredientId }) => ({
            ...{ name, ingredientId },
            held: this.#facts.held(ingredientId),
          })),
          preview: scene?.preview ?? this.#media.preview(recipe, actor),
          facts: this.#facts.of(recipe),
        }
      })
  }
  asset(url: string, actor: string) {
    const record = this.#media.resolve(url, actor)
    if (!record) throw new StoreError(404, 'unavailable')
    return { ...record, preview: this.#images.get(record.file.sha256) }
  }
}
