/**
 * Reads every written recipe of the menu, line by line, and adds what its foods hold to
 * content/menu/diet.json. It only ever adds: a fact somebody put there is never taken away.
 *
 *   node tools/allergy-facts.ts
 *
 * Run it after anything that writes diet.json or a recipe anew. A test fails until it has been.
 * "Contains" is for what the food is or is made with. "May" is for what some shops sell with it
 * and others without: a cook has to read that label. These are rules made by reading, to be
 * checked by someone who knows food (docs/engineering/review-request.md).
 */
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { readDrafts } from '../apps/api/drafts.ts'
import type { Draft } from '../packages/contracts/draft.ts'
import { ALLERGENS, type Allergen } from '../packages/contracts/nutrition.ts'
import { diets } from './menu.ts'

type Held = { contains: Allergen[]; may: Allergen[] }
type Rule = { food: RegExp; contains?: readonly Allergen[]; may?: readonly Allergen[] }

const RULES: readonly Rule[] = [
  { food: /sesame|tahini|za.?atar|hummus/, contains: ['sesame'] },
  { food: /celery|celeriac/, contains: ['celery'] },
  { food: /mustard/, contains: ['mustard'] },
  { food: /lupin/, contains: ['lupin'] },

  // Cereals with gluten. Oats have none of their own and are nearly always milled beside wheat.
  { food: /barley|\brye\b|\bmalt|\bspelt\b|semolina|wheat(?! starch)(?<!buckwheat)/, contains: ['wheat'] },
  { food: /\b(?:ale|lager|beer|stout)\b/, contains: ['wheat'], may: ['sulphites'] },
  { food: /\boats?\b|buckwheat/, may: ['wheat'] },
  { food: /soy sauce|kecap manis/, contains: ['soy', 'wheat'] },
  // The usual one is made with anchovies. One sold as vegetarian has none: its vinegar and soy differ by maker.
  {
    food: /(?<!vegetarian )worcestershire/,
    contains: ['fish', 'wheat', 'sulphites'],
    may: ['celery', 'soy'],
  },
  { food: /vegetarian worcestershire/, contains: ['sulphites'], may: ['wheat', 'celery', 'soy'] },

  // Wine keeps with sulphites, and so does what is made of it. Dried and candied fruit too.
  {
    food: /\bwine\b|marsala|riesling|burgundy|pinot|\bsherry\b|\bport\b|\bcider\b|balsamic/,
    contains: ['sulphites'],
  },
  {
    food: /raisin|sultana|\bprunes?\b|\bdates\b|dried (?:apricot|fruit|fig)|candied/,
    contains: ['sulphites'],
  },
  { food: /(?:white|rice) vinegar/, may: ['sulphites'] },
  { food: /(?<!white |rice )vinegar/, contains: ['sulphites'] },
  { food: /shrimp|prawn|coconut|tamarind|treacle|cane syrup/, may: ['sulphites'] },
  { food: /pickle|cornichon|sauerkraut|caper|preserved lemon|pepper (?:paste|relish)/, may: ['sulphites'] },
  { food: /\bjam\b|preserves?$|dried porcini|^lemon juice$/, may: ['sulphites'] },
  // Bought dumplings and rösti are made of dried or peeled potato, which is often kept pale with it.
  { food: /prepared potato/, may: ['sulphites'] },
  { food: /cucumber.*pickle|pickled cucumber|cornichon|gherkin/, may: ['mustard'] },

  // Bought and mixed foods.
  { food: /\bstock\b|\bbroth\b|gravy/, may: ['celery'] },
  {
    food: /sausage|frankfurter|wurst|kie.basa|klobasa|rookworst|chouri|chorizo|lingui|morcilla/,
    may: ['celery', 'mustard', 'sulphites'],
  },
  // Some are cured with celery powder.
  { food: /bacon|lardon|pancetta|\bham\b|smoked (?:pork|slab)|jam.n serrano/, may: ['celery'] },
  { food: /mayonnaise|tartar sauce/, contains: ['egg'], may: ['mustard', 'celery', 'sulphites'] },
  { food: /remoulade/, contains: ['egg', 'mustard'], may: ['celery', 'sulphites'] },
  { food: /ketchup/, may: ['celery'] },
  { food: /curry powder|garam masala|berbere|chili powder/, may: ['celery', 'mustard'] },
  { food: /bean paste/, may: ['sesame'] },

  // From a bakery or a packet. Lupin flour goes into some breads, pastries and pasta.
  {
    food: /(?<!short)\bbreads?\b(?! dumpling)|\brolls?\b|\bbuns?\b|baguette|\bpitas?\b|naan|flatbread|breadcrumb|rusk|cracker/,
    may: ['sesame', 'lupin'],
  },
  { food: /pastry|phyllo|filo|wafer|ladyfinger|gingerbread|bread dumpling/, may: ['lupin'] },
  { food: /spaghetti|macaroni|rigatoni|trofie|\bpasta\b|lasagne/, may: ['lupin'] },
]
/**
 * What these foods hold. Only the food itself is read: what is said about it can name others, as
 * in butter "for the bread" and bean paste "without shrimp".
 */
export function heldBy(lines: readonly string[]): Held {
  const found = { contains: new Set<Allergen>(), may: new Set<Allergen>() }
  for (const line of lines)
    for (const { food, contains = [], may = [] } of RULES)
      if (food.test(line.toLowerCase())) {
        for (const name of contains) found.contains.add(name)
        for (const name of may) found.may.add(name)
      }
  return sorted(found.contains, found.may)
}
/** In the order of the list everywhere, and never the same thing twice. */
const sorted = (contains: ReadonlySet<Allergen>, may: ReadonlySet<Allergen>): Held => ({
  contains: ALLERGENS.filter((name) => contains.has(name)),
  may: ALLERGENS.filter((name) => may.has(name) && !contains.has(name)),
})
/** The facts of a dish with what its recipe adds to them. */
export function factsFrom<Facts extends Held>({ parts }: Draft, facts: Facts): Facts {
  const { contains, may } = heldBy(
    parts.flatMap(({ lines }) => lines.map(({ food }) => food.en.split(', for ')[0] ?? '')),
  )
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
