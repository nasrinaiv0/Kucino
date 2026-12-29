import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { readCandidates } from '../../apps/api/catalog.ts'
import { readDrafts } from '../../apps/api/drafts.ts'
import { Facts } from '../../apps/api/facts.ts'
import { Planner, proposable } from '../../apps/api/plans.ts'
import { readerFor } from '../../apps/api/reader.ts'
import { DAILY, type DayMenu, type PlanRequest, WEEK } from '../../packages/contracts/plan.ts'
import type { Dangers } from '../../packages/domain/danger.ts'
import { dangers, diets, dishes, menus } from '../../tools/menu.ts'
import { shelfLibrary } from '../../tools/shelves.ts'

const json = (file: string): unknown => JSON.parse(readFileSync(`content/${file}.json`, 'utf8'))
const danger = dangers.parse(json('danger'))
const known = dishes.parse(json('menu/dishes'))
const eaten = diets.parse(json('menu/diet'))

test('the dishes whose recipes wait for an expert are the dangerous ones', () => {
  const waiting = readdirSync('content/menu/held')
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.replace('.json', ''))
  assert.deepEqual(Object.keys(danger).sort(), waiting.sort())
  for (const id of waiting) assert(known[id], id)
})
test('no other recipe has one of these foods, but for what is sold safe', () => {
  // Peeled and boiled soft, sweet cassava is eaten every day, and that recipe says so. A person reads
  // each new one, and a food expert has this one on the list (docs/engineering/review-request.md, 64).
  const lines = readDrafts()
    .filter(({ id }) => !danger[id])
    .flatMap(({ id, parts }) =>
      parts.flatMap(({ lines }) => lines.map(({ food }) => ({ id, food: food.en.toLowerCase() }))),
    )
  assert.deepEqual(
    lines.filter(({ food }) => /ackee|fiddlehead/.test(food)),
    [],
  )
  const cassava = lines.filter(({ food }) => /cassava|yuca\b/.test(food)).map(({ id }) => id)
  assert.deepEqual([...new Set(cassava)], ['yuca_con_mojo'])
})
test('no menu and no region opens with a dangerous dish or a drink with alcohol', () => {
  const { vegetarian, europe } = menus.parse(json('menu/menus'))
  for (const book of [vegetarian, europe])
    for (const id of [...book.cover, ...book.regions.map(({ cover }) => cover)])
      assert(!danger[id] && eaten[id]?.alcohol !== 'drink', id)
})

const base: PlanRequest = {
  ...{ budget: { amount_minor: 90_000, currency: 'PHP' }, adults: 2, kids: 0, meal: 'dinner' },
  ...{ origin: 'any', place: 'PH', hour: 18, locale: 'en', avoid: [], allergies: [], like: [] },
  ...{ balance: false, prices: {}, meat: null, menu: {}, sort: 'value' },
}
const plannerWith = (poisons: Dangers) => new Planner(readCandidates, readerFor({}), new Facts(), poisons)

test('the planner and its chat never propose a dangerous dish, although its recipe is open', async () => {
  const [open, shut] = [plannerWith({}), plannerWith({ adobo: 'cassava' })]
  const asks: Partial<PlanRequest>[] = [
    {},
    { sort: 'cheapest' },
    { like: ['dish_adobo', 'chicken'], meat: 'chicken' },
    { text: 'I want chicken adobo' },
    { text: 'plan my whole day' },
    { menu: { dinner: 'adobo' } },
  ]
  const names = async (planner: Planner, ask: Partial<PlanRequest>) =>
    JSON.stringify(await planner.plan({ ...base, ...ask }))
  // The same questions do bring it while it is not dangerous, so the silence means something.
  assert.match(await names(open, { like: ['dish_adobo'] }), /"recipeId":"adobo"/)
  assert.match(await names(open, { menu: { dinner: 'adobo' } }), /"recipeId":"adobo"/)
  for (const ask of asks)
    assert.doesNotMatch(await names(shut, ask), /"recipeId":"adobo"/, JSON.stringify(ask))
})
test('a week never has one either', () => {
  const days: DayMenu[] = Array.from({ length: WEEK }, () => ({}))
  const { budget: _, meal, menu, place, hour, sort, ...people } = base
  const week = (planner: Planner) =>
    planner
      .week({ ...people, budget: null, days, fill: [...DAILY] })
      .days.flatMap((day) => Object.values(day))
      .map(({ recipeId }) => recipeId)
  const [first] = week(plannerWith({}))
  assert(first)
  const without = week(plannerWith({ [first]: 'ackee' }))
  assert(without.length > 0)
  assert(!without.includes(first))
})
test('none of the dishes that are dangerous today can be proposed, nor a drink with alcohol', () => {
  const [recipe] = readCandidates()
  const [line] = recipe?.ingredients ?? []
  assert(recipe && line)
  for (const id of Object.keys(danger)) assert(!proposable({ ...recipe, id }, danger, 'soup'), id)
  const rum = { ...recipe, id: 'punch', ingredients: [{ ...line, name: { ...line.name, en: 'Dark rum' } }] }
  assert(!proposable(rum, danger, 'drink'))
  assert(proposable(rum, danger, 'dessert'))
  assert(proposable({ ...rum, ingredients: [line] }, danger, 'drink'))
})
test('a kitchen recipe takes its danger from the same list', async () => {
  const ids = readCandidates().map(({ id }) => id)
  const file = join(await mkdtemp(join(tmpdir(), 'kucino-danger-')), 'danger.json')
  await writeFile(file, '{ "adobo": "cassava" }')
  const more = ['content/meals.json', 'content/halal.json', 'content/allergens.json'] as const
  const shelves = await shelfLibrary('content/shelves.json', 'content/recipes', ids, ...more, file)
  assert.deepEqual(
    Object.keys(shelves).filter((id) => shelves[id]?.danger),
    ['adobo'],
  )
})
