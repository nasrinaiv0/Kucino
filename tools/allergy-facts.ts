/**
 * Reads every written recipe of the menu, line by line, and adds what its foods hold to
 * content/menu/diet.json. It only ever adds: a fact somebody put there is never taken away.
 *
 *   node tools/allergy-facts.ts
 *
 * Run it after anything that writes diet.json or a recipe anew. A test fails until it has been.
 * The rules themselves are in packages/domain/allergen-lines.ts, where the recipe page has them
 * from too, to mark each ingredient.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { readDrafts } from '../apps/api/drafts.ts'
import type { Draft } from '../packages/contracts/draft.ts'
import type { Allergen, Held } from '../packages/contracts/nutrition.ts'
import { heldBy, named, sorted } from '../packages/domain/allergen-lines.ts'
import { diets } from './menu.ts'

export { heldBy }

/** The facts of a dish with what its recipe adds to them. */
export function factsFrom<Facts extends Held>({ parts }: Draft, facts: Facts): Facts {
  const { contains, may } = heldBy(parts.flatMap(({ lines }) => lines.map(({ food }) => named(food.en))))
  return {
    ...facts,
    ...sorted(new Set([...facts.contains, ...contains]), new Set([...facts.may, ...may])),
  }
}
async function main() {
  const file = 'content/menu/diet.json'
  const facts = diets.parse(JSON.parse(await readFile(file, 'utf8')))
  const written = new Map(readDrafts().map((draft) => [draft.id, draft]))
  let changed = 0
  const rows = Object.entries(facts).map(([id, before]) => {
    const draft = written.get(id)
    const after = draft
      ? factsFrom(draft, before)
      : { ...before, ...sorted(new Set(before.contains), new Set(before.may)) }
    if (JSON.stringify(after) !== JSON.stringify(before)) changed++
    const { vegetarian, halal, contains, may } = after
    const list = (names: Allergen[]) => `[${names.map((name) => `"${name}"`).join(', ')}]`
    return `  "${id}": { "vegetarian": ${vegetarian}, "halal": ${halal}, "contains": ${list(contains)}, "may": ${list(may)} }`
  })
  await writeFile(file, `{\n${rows.join(',\n')}\n}\n`)
  console.log(`${changed} of ${rows.length} dishes changed`)
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
