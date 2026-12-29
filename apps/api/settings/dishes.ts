import { existsSync, readFileSync } from 'node:fs'
import { z } from 'zod'
import type { Catalog } from '../catalog.ts'

const listed = z.record(z.string().regex(/^[a-z0-9_]{1,64}$/), z.looseObject({ name: z.string().max(120) }))
export type Named = { id: string; name: string; cooked: boolean }

/**
 * Every dish there is, by id and name, for the owner to pick from: the dishes of the menu
 * (content/menu/dishes.json) and the recipes that can be cooked step by step. Read once.
 */
export function everyDish(catalog: Catalog, path = 'content/menu/dishes.json'): Named[] {
  const menu = existsSync(path) ? listed.parse(JSON.parse(readFileSync(path, 'utf8'))) : {}
  const cooked = new Map(catalog.recipes().map(({ id, title }) => [id, title.en]))
  const all = new Map<string, Named>()
  for (const [id, { name }] of Object.entries(menu)) all.set(id, { id, name, cooked: cooked.has(id) })
  for (const [id, name] of cooked) if (!all.has(id)) all.set(id, { id, name, cooked: true })
  return [...all.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}
