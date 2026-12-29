import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { readCandidates } from '../../apps/api/catalog.ts'
import { readDrafts } from '../../apps/api/drafts.ts'
import { alcoholic, alcoholOf, namesAlcohol } from '../../packages/domain/alcohol.ts'
import { alcoholIn } from '../../tools/allergy-facts.ts'
import { diets, dishes } from '../../tools/menu.ts'
import { shelfLibrary } from '../../tools/shelves.ts'

const json = (name: string): unknown => JSON.parse(readFileSync(`content/menu/${name}.json`, 'utf8'))
const [known, eaten] = [dishes.parse(json('dishes')), diets.parse(json('diet'))]
const drafts = readDrafts()
const kitchen = readCandidates()
const drinkable = (id: string) => known[id]?.type === 'drink'

/** Every dish with alcohol, read one by one. A new recipe that has any is added here by hand. */
const COOKED = [
  // Wine.
  ...['boeuf_bourguignon', 'buzara_od_musulja', 'cannoli_siciliani', 'carne_de_porco_a_alentejana'],
  ...['choucroute_garnie', 'crni_rizot', 'dalmatinska_pasticada'],
  ...['moules_frites', 'ossobuco_alla_milanese', 'rheinischer_sauerbraten'],
  ...['risotto_alla_milanese', 'saltimbocca_alla_romana', 'soupe_a_l_oignon_gratinee', 'stuffat_tal_fenek'],
  ...['tartiflette', 'zurcher_geschnetzeltes'],
  // Rice wine, mirin and sake.
  ...['char_siu', 'dongpo_pork', 'lu_rou_fan', 'roujiamo', 'three_cup_mushrooms', 'tonkotsu_ramen'],
  // Beer.
  ...['carbonnade_flamande', 'fish_and_chips', 'francesinha', 'schweinshaxe', 'steak_and_ale_pie'],
  ...['welsh_rarebit'],
  // Spirits.
  ...['caneles_de_bordeaux', 'cranachan', 'fondue_moitie_moitie', 'schwarzwalder_kirschtorte'],
]
const DRINKS: readonly string[] = []

test('a line with alcohol is known, cooked or not, and also as one of two choices', () => {
  for (const food of [
    ...['Dry white wine', 'Shaoxing rice wine', 'Cooking wine', 'Mirin', 'Sake', 'Dry sherry', 'Port'],
    ...['Pale ale', 'Stout', 'Beer', 'Dry cider', 'Dark rum', 'Kirsch', 'Scotch whisky', 'Orange liqueur'],
    ...['Vodka', 'Aromatic bitters', 'Red Burgundy or Pinot Noir', 'Stock or white wine', 'Marsala'],
    ...['White wine or vinegar', 'Beer or ginger ale', 'Rum-soaked raisins'],
    ...['Sweet sherry', 'Sweet white wine', 'Sweet vermouth', 'Sweet Marsala wine'],
  ])
    assert(alcoholic({ food }), food)
  assert(alcoholic({ food: 'Beef stock', how: 'or red wine' }))
  assert(alcoholic({ food: 'Raisins', how: 'no stones; soaked in rum' }))
})
test('a word that only sounds like it is not alcohol', () => {
  for (const food of [
    ...['Red wine vinegar', 'White wine vinegar', 'Rice wine vinegar', 'Cider vinegar', 'Sherry vinegar'],
    ...['Vinegar (coconut or cider)', 'Ginger ale', 'Ginger beer', 'Root beer', 'Beer-can chicken'],
    ...['Vanilla extract', 'Bourbon vanilla pod', 'Rum extract', 'Soy sauce', 'Miso', 'Dijon mustard'],
    ...['Scotch bonnet chilli', 'Fresh ginger', 'Port Salut', 'Alcohol-free beer', 'Non-alcoholic red wine'],
    ...['Portobello mushrooms', 'Sakekasu-free pickles', 'Sweet apple cider', 'Drumsticks', 'Crumbs'],
  ])
    assert(!alcoholic({ food }), food)
  assert(!alcoholic({ food: 'Tofu pockets', how: 'check the label: no fish, bonito or mirin' }))
  assert(!alcoholic({ food: 'Soy sauce', how: 'with no added alcohol' }))
})
test('a drink that is only mixed is for adults, and a cooked dish is a dish', () => {
  const wine = [{ food: 'Red wine' }]
  assert.equal(alcoholOf(wine, true), 'drink')
  assert.equal(alcoholOf(wine, false), 'food')
  assert.equal(alcoholOf([{ food: 'Water' }], true), null)
})
test('the menu marks these dishes and no others', () => {
  const marked = (kind: string) => Object.keys(eaten).filter((id) => eaten[id]?.alcohol === kind)
  assert.deepEqual(marked('food').sort(), [...COOKED].sort())
  assert.deepEqual(marked('drink').sort(), [...DRINKS].sort())
  for (const draft of drafts)
    assert.equal(eaten[draft.id]?.alcohol, alcoholIn(draft, drinkable(draft.id)) ?? undefined, draft.id)
})
test('no other recipe names alcohol anywhere, but for these, read by a person', () => {
  const said = drafts
    .filter(({ id }) => !eaten[id]?.alcohol)
    .flatMap(({ id, about, drink, safety, parts, steps }) =>
      [
        ...[about.en, drink?.en ?? '', safety.en, ...steps.map(({ text }) => text.en)],
        ...parts.flatMap(({ name, lines }) => [
          name?.en ?? '',
          ...lines.flatMap(({ food, how }) => [food.en, how?.en ?? '']),
        ]),
      ]
        .filter(namesAlcohol)
        .map(() => id),
    )
  // Cider without alcohol beside it, the "liquor" that meat was cooked in, and "no mirin".
  assert.deepEqual(said.sort(), [
    ...['apple_crisp', 'judd_mat_gaardebounen', 'kitsune_udon', 'maple_taffy', 'poutine_mushroom_gravy'],
  ])
  for (const { id, ingredients, steps } of kitchen)
    for (const text of [
      ...ingredients.flatMap(({ name, prep }) => [name.en, prep.en]),
      ...steps.map(({ instruction }) => instruction.en),
    ])
      assert(!namesAlcohol(text), `${id}: ${text}`)
})
test('a dish with alcohol never carries the halal-friendly mark', async () => {
  for (const [id, { halal, alcohol }] of Object.entries(eaten)) if (alcohol) assert.equal(halal, false, id)
  const shelves = await shelfLibrary(
    'content/shelves.json',
    'content/recipes',
    kitchen.map(({ id }) => id),
  )
  // None of the twelve has any today. One that gets some loses the mark with it (tools/shelves.ts).
  for (const [id, { halal, suits, alcohol }] of Object.entries(shelves)) {
    assert.equal(alcohol, undefined, id)
    assert.equal(!!halal, suits?.includes('halal'), id)
  }
})
