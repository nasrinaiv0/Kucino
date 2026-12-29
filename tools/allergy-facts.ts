/**
 * Reads every written recipe of the menu, line by line, and adds what its foods hold to
 * content/menu/diet.json. It only ever adds: a fact somebody put there is never taken away.
 * Whether there is alcohol in it is worked out anew each time, and a dish with any is not halal.
 *
 *   node tools/allergy-facts.ts
 *
 * Run it after anything that writes diet.json or a recipe anew. A test fails until it has been.
 * The rules themselves are in packages/domain: allergen-lines.ts, where the recipe page has them
 * from too, to mark each ingredient, and alcohol.ts.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { readDrafts } from '../apps/api/drafts.ts'
import type { Draft } from '../packages/contracts/draft.ts'
import type { Allergen } from '../packages/contracts/nutrition.ts'
import { alcoholOf } from '../packages/domain/alcohol.ts'
import { heldBy, named, sorted } from '../packages/domain/allergen-lines.ts'
import { type Diets, diets, records } from './menu.ts'

export { heldBy }

type Known = Diets[string]
/** Whether a recipe has alcohol in it. A drink that is never heated is one for adults only. */
export const alcoholIn = ({ parts, minutes }: Draft, drink: boolean) =>
  alcoholOf(
    parts.flatMap(({ lines }) => lines.map(({ food, how }) => ({ food: food.en, how: how?.en }))),
    drink && 'cook' in minutes && minutes.cook === 0,
  )
/** The facts of a dish with what its recipe adds to them. */
export function factsFrom(draft: Draft, facts: Known, drink: boolean): Known {
  const lines = draft.parts.flatMap(({ lines }) => lines.map(({ food }) => named(food.en)))
  const { contains, may } = heldBy(lines)
  const alcohol = alcoholIn(draft, drink)
  return {
    vegetarian: facts.vegetarian,
    halal: alcohol ? false : facts.halal,
    ...(alcohol && { alcohol }),
    ...sorted(new Set([...facts.contains, ...contains]), new Set([...facts.may, ...may])),
  }
}
async function main() {
  const file = 'content/menu/diet.json'
  const facts = diets.parse(JSON.parse(await readFile(file, 'utf8')))
  const { known } = await records('content/menu')
  const written = new Map(readDrafts().map((draft) => [draft.id, draft]))
  let changed = 0
  const rows = Object.entries(facts).map(([id, before]) => {
    const draft = written.get(id)
    const after = draft
      ? factsFrom(draft, before, known[id]?.type === 'drink')
      : { ...before, ...sorted(new Set(before.contains), new Set(before.may)) }
    if (JSON.stringify(after) !== JSON.stringify(before)) changed++
    const { vegetarian, halal, alcohol, contains, may } = after
    const list = (names: Allergen[]) => `[${names.map((name) => `"${name}"`).join(', ')}]`
    const drinks = alcohol ? `"alcohol": "${alcohol}", ` : ''
    return `  "${id}": { "vegetarian": ${vegetarian}, "halal": ${halal}, ${drinks}"contains": ${list(contains)}, "may": ${list(may)} }`
  })
  await writeFile(file, `{\n${rows.join(',\n')}\n}\n`)
  console.log(`${changed} of ${rows.length} dishes changed`)
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
