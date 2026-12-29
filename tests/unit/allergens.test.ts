import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { readCandidates } from '../../apps/api/catalog.ts'
import { readDrafts } from '../../apps/api/drafts.ts'
import { Facts } from '../../apps/api/facts.ts'
import { serveDraft } from '../../packages/calculation/draft.ts'
import { ALLERGENS, type Allergen } from '../../packages/contracts/nutrition.ts'
import { ALLERGEN_WORDS } from '../../packages/domain/allergens.ts'
import { readRequest } from '../../packages/domain/ask.ts'
import { factsFrom, heldBy } from '../../tools/allergy-facts.ts'
import { diets, dishes } from '../../tools/menu.ts'

const eaten = diets.parse(JSON.parse(readFileSync('content/menu/diet.json', 'utf8')))
const known = dishes.parse(JSON.parse(readFileSync('content/menu/dishes.json', 'utf8')))
const drafts = readDrafts()
const factsOf = (id: string) => {
  const found = eaten[id]
  assert.ok(found, id)
  return found
}
/** What a food in a recipe certainly holds. Kept apart from the rules in tools/, so each checks the other. */
const HOLDS: readonly (readonly [RegExp, Allergen])[] = [
  [/sesame|tahini/i, 'sesame'],
  [/celer(?:y|iac)/i, 'celery'],
  [/mustard|remoulade/i, 'mustard'],
  [/lupin/i, 'lupin'],
  [/\bwine|marsala|riesling|burgundy|sherry|raisin|prunes|\bdates\b|sulphite|cider/i, 'sulphites'],
  [/barley|\brye\b|\bmalt|\bale\b|lager|\bbeer|soy sauce/i, 'wheat'],
  [/\b(?:wheat|white|plain|rising) flour|semolina|\bbread\b|breadcrumb/i, 'wheat'],
]
/** What it holds in some shops and not in others. */
const MAY: readonly (readonly [RegExp, Allergen])[] = [
  [/\boats\b/i, 'wheat'],
  [/\bstock\b|\bbroth\b/i, 'celery'],
  [/sausage|frankfurter|bratwurst|kiełbasa|klobasa|rookworst|chouriço|chorizo/i, 'mustard'],
  [/mayonnaise|curry powder/i, 'mustard'],
  [/shrimp|prawn|vinegar|dried fruit/i, 'sulphites'],
  [/\bbread\b|\bbuns?\b|pita|baguette/i, 'sesame'],
]
const lines = drafts.flatMap(({ id, parts }) =>
  // "Salt, for the bread" is salt.
  parts.flatMap((part) => part.lines.map(({ food }) => ({ id, food: food.en.split(', for ')[0] ?? '' }))),
)

test('every recipe line that names one of these foods has its allergen on the dish', () => {
  for (const { id, food } of lines) {
    const { contains, may } = factsOf(id)
    for (const [word, name] of HOLDS)
      if (word.test(food)) assert.ok(contains.includes(name), `${id}: ${food} holds ${name}`)
    for (const [word, name] of MAY)
      if (word.test(food) && !/dumpling/i.test(food))
        assert.ok(contains.includes(name) || may.includes(name), `${id}: ${food} may hold ${name}`)
  }
})
test('nothing the rules find in a recipe is missing from the kept facts', () => {
  // Whoever writes diet.json again runs `node tools/allergy-facts.ts` after it.
  for (const draft of drafts) {
    const drink = known[draft.id]?.type === 'drink'
    assert.deepEqual(factsFrom(draft, factsOf(draft.id), drink), factsOf(draft.id), draft.id)
  }
})
test('the rules read a line as a cook would', () => {
  const of = (line: string) => {
    const { contains, may } = heldBy([line])
    return [contains.join(' '), may.join(' ')]
  }
  assert.deepEqual(of('Tahini'), ['sesame', ''])
  assert.deepEqual(of('Pearl barley'), ['wheat', ''])
  assert.deepEqual(of('Pinhead oats'), ['', 'wheat'])
  assert.deepEqual(of('Celeriac'), ['celery', ''])
  assert.deepEqual(of('White wine vinegar'), ['sulphites', ''])
  assert.deepEqual(of('White vinegar'), ['', 'sulphites'])
  assert.deepEqual(of('Soy sauce')[0], 'soy wheat')
  assert.deepEqual(of('Worcestershire sauce')[0], 'fish wheat sulphites')
  assert.deepEqual(of('Vegetarian Worcestershire sauce'), ['sulphites', 'soy wheat celery'])
  // Near one of the words, and none of them.
  for (const line of ['Shortbread', 'Buckwheat flour', 'Strong white flour', 'Fresh horseradish root'])
    assert.ok(!heldBy([line]).contains.includes('sesame') && !heldBy([line]).may.includes('sesame'), line)
  assert.deepEqual(of('Prunella leaves'), ['', ''])
  assert.deepEqual(of('Fresh ginger'), ['', ''])
  assert.deepEqual(of('Ground coriander'), ['', ''])
})
test('crab, squid and octopus are shellfish too, and an oyster sauce may bring them', () => {
  for (const id of ['chilli_crab', 'jaffna_crab_curry', 'takoyaki', 'polbo_a_feira', 'crni_rizot'])
    assert.ok(factsOf(id).contains.includes('shrimp'), id)
})
test('dishes known for one of the new allergens carry it, with or without a recipe', () => {
  const known: Partial<Record<Allergen, string[]>> = {
    sesame: ['falafel', 'hummus_falafel', 'bibimbap', 'japchae', 'galbi', 'dan_dan_noodles', 'lamb_shawarma'],
    mustard: ['shorshe_ilish', 'masala_dosa', 'kosha_mangsho', 'khao_soi', 'welsh_rarebit'],
    celery: ['soto_ayam', 'fasolada', 'tafelspitz', 'ribollita'],
    sulphites: ['boeuf_bourguignon', 'kabuli_pulao', 'shah_plov', 'risotto_alla_milanese'],
  }
  for (const [name, ids] of Object.entries(known))
    for (const id of ids)
      assert.ok(
        factsOf(id).contains.some((one) => one === name),
        `${id}: ${name}`,
      )
})
test('a recipe leaves to the notice what the notice says', () => {
  for (const { id, safety } of drafts) {
    assert.doesNotMatch(safety.en, /\bContains\b|holds gluten|common allergy/, id)
    assert.doesNotMatch(safety.it ?? '', /\bContiene\b|contiene glutine/, id)
    assert.doesNotMatch(safety.fil ?? '', /May (?:gluten|mustasa|celery|sulphites)/, id)
  }
})
test('what the dishes in 3D are made of has been looked at for all of them', () => {
  const facts = new Facts()
  const may = (id: string) => {
    const dish = readCandidates().find((one) => one.id === id)
    assert.ok(dish, id)
    return facts.of(dish).allergens
  }
  assert.ok(may('adobo').contains.includes('wheat'), 'soy sauce is brewed with wheat')
  assert.ok(may('adobo').may.includes('sulphites'), 'vinegar')
  assert.ok(may('pancit').may.includes('celery'), 'stock')
  assert.ok(may('pancit').may.includes('sulphites'), 'shrimp')
  assert.ok(may('aglio').may.includes('lupin'), 'pasta')
})

test('each allergen can be typed in English, Filipino and Italian', () => {
  const said = (text: string) => readRequest(text, []).allergens
  const ways: Partial<Record<Allergen, string[]>> = {
    sesame: ['sesame', 'sesame seeds', 'tahini', 'sesame oil', 'linga', 'sesamo', 'semi di sesamo'],
    celery: ['celery', 'celeriac', 'kintsay', 'kinchay', 'sedano', 'sedano rapa'],
    mustard: ['mustard', 'mustard seeds', 'mustasa', 'senape'],
    lupin: ['lupin', 'lupine', 'lupini', 'lupini beans', 'lupino'],
    sulphites: ['sulphites', 'sulfites', 'sulfite', 'sulphur dioxide', 'sulfur dioxide', 'solfiti'],
    wheat: ['gluten', 'wheat', 'barley', 'rye', 'sebada', 'orzo', 'segale', 'glutine'],
  }
  for (const [name, words] of Object.entries(ways))
    for (const word of words) {
      assert.deepEqual(said(`allergic to ${word}`), [name], word)
      assert.deepEqual(said(`may allergy ako sa ${word}`), [name], word)
    }
  assert.deepEqual(said('allergico al sedano e alla senape'), ['celery', 'mustard'])
  assert.deepEqual(said('sesame-free dinner'), ['sesame'])
  assert.deepEqual(said('allergic to milk, sesame and mustard'), ['milk', 'sesame', 'mustard'])
  // Kucino keeps no fact about oats of their own, so it says that it cannot check them.
  assert.deepEqual(readRequest('allergic to oats', []).unknown, ['oats'])
  assert.deepEqual(Object.keys(ALLERGEN_WORDS).sort(), [...ALLERGENS].sort())
})
test('each ingredient says what it holds itself, and near words are not taken for the thing', () => {
  const of = (line: string) => heldBy([line]).contains.join(' ')
  const holds: Record<string, string> = {
    Butter: 'milk',
    'Coconut milk': 'coconut',
    'Vegetarian feta': 'milk',
    'Large egg yolks': 'egg',
    Eggplant: '',
    'Fish sauce': 'fish',
    'Dried shrimp': 'shrimp',
    'Peanut butter': 'peanut',
    'Flaked almonds': 'nut',
    'Silken tofu': 'soy',
    Flour: 'wheat',
    'Rice flour': '',
    'Buckwheat flour': '',
    'Corn tortillas': '',
    'Injera flatbread': '',
    'Fresh ramen noodles': 'wheat',
    'Rice vermicelli': '',
    'Cooked chickpeas': '',
    'Cleaned cuttlefish': 'shrimp',
    'Black pepper': '',
  }
  for (const [line, expected] of Object.entries(holds)) assert.equal(of(line), expected, line)
})
test('what a dish contains is found on one of its ingredients, but for what is only served with it', () => {
  // From the pictures, not from the recipe: bread on the side, a sauce, a filling some cooks use.
  const beside = [
    'bouillabaisse_marseillaise',
    'cassoulet_de_castelnaudary',
    'chapli_kebab',
    'dublin_coddle',
    'erwtensoep',
    'gazpacho_andaluz',
    'kapustnica',
    'kleicha',
    'pozharsky_cutlets',
    'ratatouille_nicoise',
    'spanakopita',
    'zeama_de_pui',
  ]
  const unexplained = drafts
    .filter(({ id }) => {
      const found = heldBy(lines.filter((line) => line.id === id).map(({ food }) => food)).contains
      return factsOf(id).contains.some((name) => !found.includes(name))
    })
    .map(({ id }) => id)
  assert.deepEqual(unexplained.sort(), beside)
})
test('the recipe the page gets says it line by line', () => {
  const [dosa] = drafts.filter(({ id }) => id === 'masala_dosa')
  assert.ok(dosa)
  const served = serveDraft(dosa, '4', 'en').parts.flatMap((part) => part.lines)
  const ghee = served.find(({ food }) => food.startsWith('Ghee'))
  assert.deepEqual(ghee?.held, { contains: ['milk'], may: [] })
  assert.deepEqual(served.find(({ food }) => food === 'Rice')?.held, { contains: [], may: [] })
})
