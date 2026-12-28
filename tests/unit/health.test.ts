import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readCandidates } from '../../apps/api/catalog.ts'
import { Drafts, readDrafts, readMenuBook } from '../../apps/api/drafts.ts'
import { Facts } from '../../apps/api/facts.ts'
import { serveDraft } from '../../packages/calculation/draft.ts'
import {
  draftHealth,
  draftPile,
  healthOf,
  type MenuBook,
  type Per100,
  pointsOf,
  produceOf,
} from '../../packages/calculation/health.ts'
import { type Food, pile } from '../../packages/calculation/nutrition.ts'
import type { Draft } from '../../packages/contracts/draft.ts'

const none: Per100 = { energy: 0, saturated: 0, sugar: 0, sodium: 0, fibre: 0, protein: 0 }
const KJ = 4.184
const BOUNDS = {
  energy: [335, 670, 1005, 1340, 1675, 2010, 2345, 2680, 3015, 3350].map((kj) => kj / KJ),
  saturated: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  sugar: [4.5, 9, 13.5, 18, 22.5, 27, 31, 36, 40, 45],
  sodium: [90, 180, 270, 360, 450, 540, 630, 720, 810, 900],
} as const
const GAINS = { fibre: [0.9, 1.9, 2.8, 3.7, 4.7], protein: [1.6, 3.2, 4.8, 6.4, 8] } as const

test('a food gets one bad point for every bound it is over, and none for standing on one', () => {
  for (const name of ['saturated', 'sugar', 'sodium'] as const)
    BOUNDS[name].forEach((bound, at) => {
      assert.equal(pointsOf({ ...none, [name]: bound }, 0), at, `${name} at ${bound}`)
      assert.equal(pointsOf({ ...none, [name]: bound + 0.001 }, 0), at + 1, `${name} over ${bound}`)
    })
  // Energy is given in kcal and compared in kJ.
  BOUNDS.energy.forEach((bound, at) => {
    assert.equal(pointsOf({ ...none, energy: bound - 0.01 }, 0), at)
    assert.equal(pointsOf({ ...none, energy: bound + 0.01 }, 0), at + 1)
  })
  assert.equal(
    pointsOf({ energy: 900, saturated: 50, sugar: 100, sodium: 5000, fibre: 0, protein: 0 }, 0),
    40,
  )
})
test('fibre and protein take a point off for every bound they are over', () => {
  for (const name of ['fibre', 'protein'] as const)
    GAINS[name].forEach((bound, at) => {
      assert.equal(pointsOf({ ...none, [name]: bound }, 0), 0 - at, `${name} at ${bound}`)
      assert.equal(pointsOf({ ...none, [name]: bound + 0.001 }, 0), -at - 1, `${name} over ${bound}`)
    })
})
test('fruit, vegetables and nuts count over 40, 60 and 80 percent of the weight', () => {
  const points = (share: number) => pointsOf(none, share)
  assert.deepEqual([0.4, 0.401, 0.6, 0.601, 0.8, 0.801, 1].map(points), [0, -1, -1, -2, -2, -5, -5])
})
test('with eleven bad points protein counts only for a food that is nearly all produce', () => {
  const eleven: Per100 = { energy: 0, saturated: 10.5, sugar: 0, sodium: 95, fibre: 0, protein: 9 }
  const ten: Per100 = { ...eleven, sodium: 0 }
  assert.equal(pointsOf(ten, 0), 10 - 5)
  assert.equal(pointsOf(eleven, 0), 11)
  assert.equal(pointsOf(eleven, 0.7), 11 - 2)
  assert.equal(pointsOf(eleven, 0.9), 11 - 5 - 5)
  assert.equal(pointsOf({ ...eleven, fibre: 5 }, 0), 11 - 5, 'fibre always counts')
})
test('the percentage is 70 less two a point, between 1 and 100, and the level follows it', () => {
  assert.deepEqual(healthOf(none, 0), { score: 70, level: 'good' })
  assert.deepEqual(healthOf({ ...none, sugar: 18.1 }, 0), { score: 62, level: 'middling' })
  assert.deepEqual(healthOf({ ...none, sugar: 22.6 }, 0), { score: 60, level: 'middling' })
  assert.deepEqual(healthOf({ ...none, sugar: 46 }, 0), { score: 50, level: 'middling' })
  assert.deepEqual(healthOf({ ...none, sugar: 46, sodium: 91 }, 0), { score: 48, level: 'poor' })
  assert.deepEqual(
    healthOf({ energy: 900, saturated: 50, sugar: 100, sodium: 5000, fibre: 0, protein: 0 }, 0),
    {
      score: 1,
      level: 'poor',
    },
  )
  assert.deepEqual(healthOf({ ...none, fibre: 5, protein: 9 }, 1), { score: 100, level: 'good' })
})
test('dried fruit, vegetables and pulses count double', () => {
  const onto = pile()
  onto.grams = 100
  onto.produce = { fresh: 20, dried: 20 }
  assert.equal(produceOf(onto), 60 / 120)
  onto.produce = { fresh: 0, dried: 0 }
  assert.equal(produceOf(onto), 0)
})

const values = (sodium: number, energy = 100): Food['per100'] => ({
  ...{ energy, protein: 0, carbs: 0, fat: 0, saturated: 0, fibre: 0, sugar: 0, sodium },
})
const small: MenuBook = {
  source: { title: 'Table', url: 'https://example.org/' },
  rules: { tasteSalt: 1.5, fryingOil: 0.05 },
  foods: {
    water: { per100: values(0, 0), density: 1 },
    salt: { per100: values(38758, 0), density: 1.2 },
    oil: { per100: values(0, 884), density: 0.92 },
    beans: { per100: values(10, 330), produce: 'dried', swells: 2.5 },
    carrot: { per100: values(60, 40), produce: 'fresh', edible: 0.9, measures: { piece: 60 } },
    soy: { per100: values(5000, 50), density: 1.2 },
  },
  names: {
    Water: { water: 1 },
    Salt: { salt: 1 },
    Oil: { oil: 1 },
    Beans: { beans: 1 },
    Carrot: { carrot: 1 },
  },
  lines: {},
}
const say = (en: string) => ({ en, fil: en })
const dish = (lines: Draft['parts'][number]['lines'], serves = 4): Draft => ({
  ...{ id: 'dish', about: say(''), drink: null, serves, minutes: { total: 10, wait: 0 } },
  ...{ parts: [{ name: null, lines }], steps: [], safety: say(''), checked: [], unsure: '' },
})
const g = (food: string, grams: string) => ({ food: say(food), amount: { min: grams, unit: 'g' as const } })
const decided = (lines: MenuBook['lines'][string]): MenuBook => ({ ...small, lines: { dish: lines } })

test('what is poured away does not count, and what is boiled weighs what it takes up', () => {
  const draft = dish([g('Beans', '100'), g('Water', '1000'), g('Salt', '10')])
  const all = draftPile(draft, small).pile
  assert.equal(all.grams, 1110)
  assert.equal(all.totals.sodium, 10 + 3875.8)
  const drained = draftPile(
    draft,
    decided({ '0.0': { boiled: true }, '0.1': { keep: 0 }, '0.2': { keep: 0.1, food: 'Salt' } }),
  ).pile
  assert.equal(drained.grams, 250 + 1)
  assert.ok(Math.abs(drained.totals.sodium - (10 + 387.58)) < 1e-9)
  // Boiled beans are produce at the weight they are eaten at.
  assert.deepEqual(drained.produce, { fresh: 250, dried: 0 })
  assert.equal(draftPile(draft, small).pile.produce.dried, 100)
})
test('frying oil counts by its rule, salt to taste by the person, a peeled piece by what is eaten', () => {
  const draft = dish([
    { food: say('Oil'), amount: { min: '1000', unit: 'ml' } },
    { food: say('Salt'), amount: null },
    { food: say('Carrot'), amount: { min: '2', unit: 'piece' }, also: { min: '200', unit: 'g' } },
    { food: say('Carrot'), amount: { min: '2', unit: 'piece' } },
  ])
  const { pile: onto, missing } = draftPile(
    draft,
    decided({ '0.0': { keep: 'fryingOil' }, '0.1': { keep: 'tasteSalt' } }),
  )
  assert.deepEqual(missing, [])
  assert.ok(Math.abs(onto.grams - (46 + 6 + 180 + 108)) < 1e-9)
  assert.deepEqual(draftPile(draft, small).missing, ['Salt: no amount'])
  assert.deepEqual(draftPile(draft, decided({ '0.1': { keep: 'noSuchRule' } })).missing, [
    'Salt: no rule noSuchRule',
  ])
})
test('a dish gets no percentage when a food is unknown, undecided or changed', () => {
  const unknown = draftHealth(dish([g('Beans', '100'), g('Truffle', '5')]), small)
  assert.equal(unknown.health, null)
  assert.equal(unknown.serving, null)
  assert.deepEqual(unknown.missing, ['Truffle: not in the list of foods'])
  const doubt = decided({ '0.0': { unknown: true, why: 'nobody knows' } })
  assert.deepEqual(draftHealth(dish([g('Oil', '100')]), doubt).missing, ['Oil: nobody knows'])
  const whole = decided({ '*': { unknown: true, why: 'syrup' } })
  assert.equal(draftHealth(dish([g('Oil', '100')]), whole).health, null)
  const moved = decided({ '0.0': { keep: 0, food: 'Water' } })
  assert.equal(draftHealth(dish([g('Oil', '100')]), moved).health, null)
  assert.equal(draftHealth(dish([]), small).health, null, 'nothing to weigh')
})
test('cooking dry takes weight off and leaves what the food holds', () => {
  const draft = dish([g('Carrot', '100'), g('Oil', '10')])
  const raw = draftPile(draft, small).pile
  const fried = draftPile(draft, decided({ '0.0': { shrinks: 0.5 } })).pile
  const baked = draftPile(draft, decided({ '*': { shrinks: 0.9 } })).pile
  assert.equal(raw.grams, 100)
  assert.equal(fried.grams, 55)
  assert.equal(fried.produce.fresh, 45)
  assert.equal(baked.grams, 90)
  assert.equal(fried.totals.energy, raw.totals.energy)
})
test('cooking for more people changes neither the percentage nor the serving', () => {
  const lines = [g('Beans', '200'), g('Water', '500'), { food: say('Salt'), amount: null }]
  const book = decided({ '0.2': { keep: 'tasteSalt' } })
  const [four, eight] = [draftHealth(dish(lines, 4), book), draftHealth(dish(lines, 8), book)]
  assert.equal(four.serving?.energy, 165)
  assert.equal(eight.serving?.energy, 82.5)
  const twice = dish([g('Beans', '400'), g('Water', '1000'), { food: say('Salt'), amount: null }], 8)
  assert.deepEqual(draftHealth(twice, book).health, four.health)
  assert.deepEqual(draftHealth(twice, book).serving, four.serving)
  const worked = { ...four, source: book.source }
  const served = (portions: string) => serveDraft(dish(lines, 4), portions, 'en', worked)
  assert.deepEqual(served('2').health, served('12').health)
  assert.deepEqual(served('2').nutrition, served('12').nutrition)
  assert.deepEqual(served('4').nutrition?.source, book.source)
  assert.equal(served('4').nutrition?.amounts.sodium, 590)
})

const drafts = readDrafts()
const book = readMenuBook()
assert.ok(book)
/** Dishes whose recipe cannot be worked out, and why. Adding one here is a decision, not a fix. */
const WITHOUT = [
  ...[
    'agedashi_tofu',
    'akara',
    'alloco',
    'hummus_falafel',
    'luqaimat',
    'peixinhos_da_horta',
    'smazeny_syr',
    'taameya',
  ],
  ...['gulab_jamun', 'poached_pears', 'rasmalai', 'roujiamo', 'tonkotsu_ramen'],
]
test('every food a menu recipe names is in the list, and every line without an amount is decided', () => {
  for (const draft of drafts)
    for (const [p, part] of draft.parts.entries())
      for (const [l, line] of part.lines.entries()) {
        const made = book.names[line.food.en]
        assert.ok(made, `${draft.id}: ${line.food.en}`)
        for (const id of Object.keys(made)) assert.ok(book.foods[id], `${line.food.en}: ${id}`)
        const said = book.lines[draft.id]?.[`${p}.${l}`]
        if (!line.amount && Object.keys(made).length)
          assert.ok(said, `${draft.id}: ${line.food.en} has no amount`)
      }
})
test('every decision is about a line that is still there, under the name it was decided for', () => {
  const held = new Map(drafts.map((draft) => [draft.id, draft]))
  for (const [id, lines] of Object.entries(book.lines)) {
    const draft = held.get(id)
    assert.ok(draft, id)
    for (const [at, said] of Object.entries(lines)) {
      if (at === '*') continue
      const [p, l] = at.split('.').map(Number)
      assert.equal(draft.parts[p ?? -1]?.lines[l ?? -1]?.food.en, said.food, `${id} ${at}`)
      if (typeof said.keep === 'string') assert.ok(said.keep in book.rules, `${id} ${at}: ${said.keep}`)
      assert.ok(said.why, `${id} ${at} does not say why`)
    }
  }
})
test('every menu recipe has a percentage, or a reason for having none', () => {
  const without: string[] = []
  for (const draft of drafts) {
    const { health, missing, serving, grams } = draftHealth(draft, book)
    if (health) {
      assert.ok(Number.isInteger(health.score) && health.score >= 1 && health.score <= 100, draft.id)
      assert.ok(serving && grams > 0, draft.id)
      assert.deepEqual(missing, [], draft.id)
    } else {
      assert.ok(missing.length, draft.id)
      without.push(draft.id)
    }
  }
  assert.deepEqual(without.sort(), [...WITHOUT].sort())
})
test('the energy of a serving agrees with the owner’s book', () => {
  const ratios = drafts.flatMap((draft) => {
    const serving = draftHealth(draft, book).serving
    return draft.nutrition && serving ? [serving.energy / draft.nutrition.energy] : []
  })
  ratios.sort((a, b) => a - b)
  const within = (share: number) =>
    ratios.filter((ratio) => Math.abs(ratio - 1) <= share).length / ratios.length
  assert.equal(ratios.length, 200)
  assert.ok(Math.abs((ratios[100] ?? 0) - 1) < 0.05, `the middle one is ${ratios[100]}`)
  assert.ok(within(0.2) >= 0.9, `${within(0.2)} within a fifth`)
  assert.ok(within(0.1) >= 0.7, `${within(0.1)} within a tenth`)
})
test('the server sends the percentage, and the food tables where the book gives no numbers', () => {
  const menu = new Drafts()
  for (const draft of drafts) {
    const served = menu.serve(draft.id, 'en')
    const worked = draftHealth(draft, book)
    assert.deepEqual(served.health, worked.health, draft.id)
    if (draft.nutrition) {
      assert.deepEqual(served.nutrition?.amounts, draft.nutrition, draft.id)
      assert.equal(served.nutrition?.source, null)
    } else if (worked.health) {
      assert.deepEqual(served.nutrition?.source, book.source, draft.id)
      assert.ok(
        served.nutrition?.amounts.sodium !== undefined && served.nutrition.amounts.sugar !== undefined,
      )
    } else assert.equal(served.nutrition, null, draft.id)
    assert.deepEqual(menu.serve(draft.id, 'en', '2').health, served.health, draft.id)
  }
  assert.equal(new Drafts(drafts, null).serve('adas_polo', 'en').health, null, 'without the food list')
})
test('a priced recipe gets a percentage only when every line that is eaten is counted and weighed', () => {
  const facts = new Facts()
  const health = Object.fromEntries(readCandidates().map((recipe) => [recipe.id, facts.of(recipe).health]))
  // Spaghetti boiled in water that is poured away; a sorbet of sugar, water and lemon.
  assert.deepEqual(health.aglio, { score: 74, level: 'good' })
  assert.deepEqual(health.gelato, { score: 54, level: 'middling' })
  // Broth without an amount, oil without an amount, foods the table does not list.
  for (const id of ['sinigang', 'adobo', 'halo', 'kare', 'tinola', 'pears', 'pancit'])
    assert.equal(health[id], null, id)
})
