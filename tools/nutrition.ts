/**
 * Copies the food values Kucino counts with from the USDA's own table into content/nutrition.json,
 * or into the file named last, for every food that file names by its USDA number. Nothing is typed
 * by hand:
 *
 *   node tools/nutrition.ts ABBREV.txt
 *   node tools/nutrition.ts ABBREV.txt content/menu/foods.json
 *
 * ABBREV.txt is the abbreviated file of the USDA National Nutrient Database, Release 28. It is in
 * the public domain. Values are for 100 g of the part that is eaten. A blank there stays null here.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { NUTRIENTS, type Nutrient } from '../packages/contracts/nutrition.ts'

const FILE = process.argv[3] ?? 'content/nutrition.json'
/** The menu's file is long: it keeps one food, one name and one recipe on a line. */
const LONG = ['foods', 'names', 'lines', 'priced']
const FIELDS = 53
/** Where each value stands in a line of the table. */
const COLUMN: Record<Nutrient, number> = {
  energy: 3,
  protein: 4,
  fat: 5,
  carbs: 7,
  fibre: 8,
  sugar: 9,
  sodium: 15,
  saturated: 44,
}
const table = process.argv[2]
if (!table) throw new Error('Name the USDA table: node tools/nutrition.ts ABBREV.txt')

const rows = new Map<string, string[]>()
for (const line of readFileSync(table, 'latin1').split(/\r?\n/)) {
  if (!line) continue
  const cells = line.split('^').map((cell) => cell.replace(/^~|~$/g, ''))
  if (cells.length !== FIELDS) throw new Error(`Expected ${FIELDS} values: ${line.slice(0, 60)}`)
  rows.set(cells[0] ?? '', cells)
}
const book: { foods: Record<string, { usda: string }>; names?: unknown } = JSON.parse(
  readFileSync(FILE, 'utf8'),
)
for (const [id, food] of Object.entries(book.foods)) {
  const row = rows.get(food.usda)
  if (!row) throw new Error(`The table has no food ${food.usda}, wanted for ${id}`)
  const values = NUTRIENTS.map((name) => {
    const cell = row[COLUMN[name]] ?? ''
    if (cell !== '' && !/^\d+(?:\.\d+)?$/.test(cell)) throw new Error(`Not a number for ${id}: ${cell}`)
    return [name, cell === '' ? null : Number(cell)]
  })
  Object.assign(food, { listed: row[1], per100: Object.fromEntries(values) })
}
const rows1 = (value: object) =>
  `{\n${Object.entries(value)
    .map(([key, entry]) => `  ${JSON.stringify(key)}: ${JSON.stringify(entry)}`)
    .join(',\n')}\n }`
const long = () =>
  `{\n${Object.entries(book)
    .map(
      ([key, value]) =>
        ` ${JSON.stringify(key)}: ${LONG.includes(key) ? rows1(value as object) : JSON.stringify(value)}`,
    )
    .join(',\n')}\n}\n`
writeFileSync(FILE, book.names ? long() : `${JSON.stringify(book, null, 2)}\n`)
console.log(`${Object.keys(book.foods).length} foods`)
