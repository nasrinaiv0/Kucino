import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { scaleRecipe } from '../../packages/calculation/scale.ts'
import type { Recipe } from '../../packages/contracts/recipe.ts'

function readRecipe(id: string): Recipe {
  const url = new URL(`../../content/recipes/${id}.json`, import.meta.url)
  return JSON.parse(readFileSync(url, 'utf8')) as Recipe
}

// Independent transcriptions of each source. Empty quantities must stay unmeasured.
function amounts(recipe: Recipe) {
  return recipe.ingredients.map(({ ingredientId, amount, optional }) =>
    [ingredientId, amount?.min, amount?.max, amount?.unit, optional && 'optional'].filter(Boolean).join(' '),
  )
}

test('adobo keeps both ranges, metric liquids, unmeasured frying oil and rice', () => {
  const recipe = readRecipe('adobo')
  assert.deepEqual(amounts(recipe), [
    'chicken 6 8 piece',
    'vinegar 80 ml',
    'soy 60 ml',
    'garlic 4 clove',
    'bay 1 2 leaf',
    'pepper 0.5 tsp',
    'oil',
    'rice',
  ])
  assert.match(recipe.ingredients.find((line) => line.id === 'pepper')?.prep.en ?? '', /cracked/i)
  const check = recipe.steps.findIndex((step) => step.critical && step.instruction.en.includes('74°C'))
  const fry = recipe.steps.findIndex((step) => step.lines.includes('oil'))
  assert.ok(check >= 0 && fry > check, 'Cook through before draining and frying')
  assert.match(recipe.steps[fry]?.instruction.en ?? '', /splat/i)
  assert.ok(recipe.steps.findIndex((step) => step.lines.includes('bay')) > fry)
})

const wikibooks = {
  adobo: ['Cookbook:Adobo Chicken (Philippine)', 4630209, 'medium'],
  sinigang: ['Cookbook:Sinigang (Philippine Sour Soup)', 4605288, 'medium'],
  sinigang_beef: ['Cookbook:Sinigang (Philippine Sour Soup)', 4605288, 'medium'],
  sinigang_chicken: ['Cookbook:Sinigang (Philippine Sour Soup)', 4605288, 'medium'],
  sinigang_lamb: ['Cookbook:Sinigang (Philippine Sour Soup)', 4605288, 'medium'],
  pancit: ['Pagluluto:Pansit Bihon', 27877, null],
  tinola: ['Pagluluto:Tinolang Manok', 28055, null],
  kare: ['Cookbook:Kare-Kare (Oxtail and Vegetables in Peanut Sauce)', 4629624, 'medium'],
  halo: ['Cookbook:Halo-Halo (Filipino Layered Dessert)', 4630693, 'easy'],
  aglio: ['Libro di cucina/Ricette/Spaghetti aglio, olio e peperoncino', 384730, null],
} as const

const historical = {
  gelato: {
    ebook: 59047,
    author: 'Pellegrino Artusi',
    title:
      'La scienza in cucina e l’arte di mangiar bene · 25ª edizione, 1922 · 754. Gelato di limone, pp. 533–534',
  },
  pears: {
    ebook: 41899,
    author: 'Alexis Soyer',
    title: 'The Modern Housewife or, Ménagère · American edition, 1850 · 816. Pears, p. 310',
  },
} as const

const recipeIds = [...Object.keys(wikibooks), ...Object.keys(historical)]

test('unmeasured lines stay explicit and only MSG and pinipig are optional', () => {
  const lines = recipeIds.flatMap((id) => readRecipe(id).ingredients)
  assert.equal(lines.length, 129)
  assert.equal(lines.filter((line) => line.amount === null).length, 30)
  assert.deepEqual(
    lines.filter((line) => line.optional).map((line) => line.id),
    ['msg', 'msg', 'msg', 'msg', 'pinipig'],
  )
  for (const { amount } of lines) {
    if (amount === null) continue
    assert.ok(amount.min && amount.unit)
    assert.notEqual(amount.min, '0')
  }
})

test('every batch size and serving count preserves line identity, labels, optional status and missing amounts', () => {
  for (const id of recipeIds) {
    const recipe = readRecipe(id)
    for (const locale of ['en', 'fil'] as const) {
      const batch = recipe.servings === null
      for (let count = 1; count <= (batch ? 16 : 24); count++) {
        const { lines } = scaleRecipe(recipe, String(batch ? count / 2 : count), locale)
        assert.equal(lines.length, recipe.ingredients.length)
        for (const [index, line] of lines.entries()) {
          const original = recipe.ingredients[index]
          assert.ok(original)
          assert.equal(line.id, original.id)
          assert.equal(line.label, original.name[locale])
          assert.equal(line.optional, original.optional)
          if (original.amount === null) {
            assert.equal(line.scaled, null)
            assert.equal(line.measurement, locale === 'en' ? 'As needed' : 'Ayon sa kailangan')
          } else {
            assert.equal(line.scaled?.unit, original.amount.unit)
            assert.equal(line.scaled?.max === undefined, original.amount.max === undefined)
          }
        }
      }
    }
  }
})

test('sourced ingredients have bilingual allergen cautions without dietary guarantees', () => {
  const warnings = {
    adobo: ['soy', 'wheat', 'coconut'],
    sinigang: ['fish'],
    sinigang_beef: ['fish'],
    sinigang_chicken: ['fish'],
    sinigang_lamb: ['fish'],
    pancit: ['shrimp', 'soy', 'fish', 'wheat'],
    tinola: ['fish'],
    kare: ['peanut', 'fish', 'shrimp'],
    halo: ['milk', 'egg', 'coconut'],
    aglio: ['wheat'],
    gelato: ['lemon'],
    pears: ['pear', 'lemon'],
  } as const
  const labels = {
    soy: /soya/i,
    wheat: /trigo/i,
    coconut: /niyog|nata de coco/i,
    fish: /isda/i,
    shrimp: /hipon/i,
    peanut: /mani/i,
    milk: /gatas/i,
    egg: /itlog/i,
    lemon: /limon/i,
    pear: /peras/i,
  }
  for (const [id, hazards] of Object.entries(warnings)) {
    const { allergens } = readRecipe(id)
    for (const hazard of hazards) {
      assert.ok(
        allergens.some(({ en, fil }) => en.toLowerCase().includes(hazard) && labels[hazard].test(fil)),
        `${id} needs a bilingual ${hazard} warning`,
      )
    }
    for (const { en, fil } of allergens) {
      assert.doesNotMatch(en, /free from|[- ]free\b|safe for|certified/i)
      assert.doesNotMatch(fil, /walang |ligtas sa|sertipikado/i)
    }
  }
})

const timedSteps: Record<string, number[]> = {
  sinigang: [120],
  sinigang_beef: [120],
  sinigang_chicken: [120],
  sinigang_lamb: [120],
  kare: [300],
  aglio: [30],
  gelato: [600],
}

for (const [id, [title, revision, difficulty]] of Object.entries(wikibooks)) {
  test(`${id} credits the pinned edition and preserves source times and yield`, () => {
    const recipe = readRecipe(id)
    const { source } = recipe
    assert.equal(recipe.id, id)
    assert.equal(recipe.version, `wikibooks.${revision}.1`)
    const lang = id === 'aglio' ? 'it' : title.startsWith('Pagluluto:') ? 'tl' : 'en'
    assert.equal(
      source.url,
      `https://${lang}.wikibooks.org/w/index.php?title=${title.replaceAll(' ', '_')}&oldid=${revision}`,
    )
    assert.equal(source.title, title)
    assert.equal(source.author, 'Wikibooks contributors')
    assert.equal(source.license, 'CC BY-SA 4.0')
    assert.equal(source.licenseURL, 'https://creativecommons.org/licenses/by-sa/4.0/')
    assert.equal(recipe.difficulty, difficulty)
    assert.equal(recipe.prepMinutes, id === 'aglio' ? 2 : null)
    assert.equal(recipe.cookMinutes, id === 'aglio' ? 10 : null)
    assert.equal(recipe.servings, id === 'aglio' ? 2 : null)
  })
}

for (const [id, { ebook, author, title }] of Object.entries(historical)) {
  test(`${id} identifies the historical edition and limits the public domain statement to the US`, () => {
    const recipe = readRecipe(id)
    const { source } = recipe
    assert.equal(recipe.id, id)
    assert.equal(recipe.version, `gutenberg.${ebook}.1`)
    assert.equal(source.url, `https://www.gutenberg.org/ebooks/${ebook}`)
    assert.equal(source.title, title)
    assert.equal(source.author, author)
    assert.equal(source.license, 'Public domain (US)')
    assert.equal(source.licenseURL, 'https://www.gutenberg.org/policy/permission.html')
    assert.equal(recipe.difficulty, null)
    assert.equal(recipe.prepMinutes, null)
    assert.equal(recipe.cookMinutes, null)
    assert.equal(recipe.safetyURL, 'https://www.foodsafety.gov/keep-food-safe/4-steps-to-food-safety')
    assert.match(recipe.safety.en, /running water/i)
    assert.match(recipe.safety.fil, /dumadaloy na tubig/i)
    assert.ok(recipe.steps.some((step) => step.critical && /refrigerate/i.test(step.instruction.en)))
  })
}

for (const id of recipeIds) {
  test(`${id} has bilingual instructions, explicit critical steps and complete line references`, () => {
    const recipe = readRecipe(id)
    const ids = recipe.ingredients.map((line) => line.id)
    assert.equal(new Set(ids).size, ids.length)
    assert.equal(new Set(recipe.steps.map((step) => step.id)).size, recipe.steps.length)
    assert.deepEqual(new Set(recipe.steps.flatMap((step) => step.lines)), new Set(ids))
    assert.ok(
      recipe.steps.every((step) => step.lines.length && step.lines.length === new Set(step.lines).size),
    )
    assert.ok(recipe.steps.some((step) => step.critical))
    assert.ok(recipe.equipment.length && recipe.preparation.length && recipe.allergens.length)
    assert.ok(
      [
        'https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures',
        'https://www.foodsafety.gov/keep-food-safe/4-steps-to-food-safety',
      ].includes(recipe.safetyURL),
    )
    const localized = [
      recipe.title,
      recipe.description,
      recipe.source.changes,
      recipe.safety,
      ...recipe.allergens,
      ...recipe.preparation,
      ...recipe.equipment,
      ...recipe.ingredients.flatMap((line) => [line.name, line.prep]),
      ...recipe.steps.flatMap((step) => [step.title, step.instruction]),
    ]
    for (const { en, fil } of localized) {
      assert.ok(en.trim().length && fil.trim().length)
      const numbers = /[0-9]+(?:[./][0-9]+)?|[¼½¾⅓]/gu
      assert.deepEqual(fil.match(numbers), en.match(numbers), `Check quantities and temperatures for ${en}`)
    }
    const timers = recipe.steps.flatMap((step) => (step.seconds === undefined ? [] : [step.seconds]))
    assert.deepEqual(timers, timedSteps[id] ?? [])
  })
}

const swaps = { beef: '63°C (145°F)', chicken: '74°C (165°F)', lamb: '63°C (145°F)' } as const
for (const [meat, temperature] of Object.entries(swaps)) {
  test(`sinigang with ${meat} changes the meat and nothing else in the pot`, () => {
    const original = readRecipe('sinigang')
    const version = readRecipe(`sinigang_${meat}`)
    assert.deepEqual(
      amounts(version),
      amounts(original).map((line) => line.replace(/^pork/, meat)),
    )
    // Only the credits may mention what was replaced.
    const { source, ...rest } = version
    assert.doesNotMatch(JSON.stringify(rest), /pork|baboy/i)
    assert.match(source.changes.en, /pork/i)
    assert.match(source.changes.fil, /baboy/i)
    assert.ok(version.steps.some((step) => step.critical && step.instruction.en.includes(temperature)))
    assert.match(version.safetyURL, /safe-minimum-internal-temperatures$/)
    assert.doesNotMatch(JSON.stringify(rest), /halal|kosher/i)
  })
}

test('sinigang keeps the onion cuts separate and times only the last vegetables', () => {
  const recipe = readRecipe('sinigang')
  assert.deepEqual(amounts(recipe), [
    'tamarind',
    'onion 1 piece',
    'tomato 4 6 piece',
    'pork 0.5 1 kg',
    'taro 250 g',
    'horseradish 3 4 piece',
    'beans 200 g',
    'onion 1 3 piece',
    'kangkong 250 g',
    'fish_sauce 5 tbsp',
    'salt',
    'pepper',
    'msg optional',
    'chili 3 piece',
    'water',
  ])
  const onions = recipe.ingredients.filter((line) => line.ingredientId === 'onion')
  assert.deepEqual(
    onions.map((line) => line.id),
    ['onion_chopped', 'onion_quartered'],
  )
  const finish = recipe.steps.find((step) => step.seconds === 120)
  assert.deepEqual(finish?.lines, ['beans', 'onion_quartered', 'kangkong'])
  assert.match(finish?.instruction.en ?? '', /2–3 minutes/)
  assert.ok(
    recipe.steps.some(
      (step) => step.critical && step.lines.includes('pork') && /thermometer/i.test(step.instruction.en),
    ),
  )
})

test('pancit distinguishes precooked chicken, shrimp, soaking water and condiments', () => {
  const recipe = readRecipe('pancit')
  assert.deepEqual(amounts(recipe), [
    'oil 3 tbsp',
    'garlic 1 tsp',
    'onion 1 piece',
    'poached_chicken 0.5 kg',
    'shrimp 0.25 kg',
    'soy 1 cup',
    'pepper 0.25 tsp',
    'carrot 1 piece',
    'cabbage 1 cup',
    'beans 0.5 cup',
    'stock 2 cup',
    'bihon 0.5 kg',
    'water',
    'fish_sauce',
    'calamansi',
  ])
  assert.match(
    recipe.ingredients.find((line) => line.id === 'poached_chicken')?.prep.en ?? '',
    /boiled and shredded/i,
  )
  assert.ok(recipe.steps.some((step) => step.critical && /opaque/i.test(step.instruction.en)))
  assert.ok(recipe.steps.at(-1)?.lines.includes('fish_sauce'))
  assert.ok(recipe.steps.at(-1)?.lines.includes('calamansi'))
})

test('tinola uses green papaya and includes the poultry check before serving', () => {
  const recipe = readRecipe('tinola')
  assert.deepEqual(amounts(recipe), [
    'chicken 1 kg',
    'oil 3 tbsp',
    'garlic 4 tsp',
    'ginger 2 tbsp',
    'onion 0.5 cup',
    'fish_sauce 2 tbsp',
    'rice_wash 4 cup',
    'papaya 2 cup',
    'chili_leaves 0.5 cup',
  ])
  const check = recipe.steps.find((step) => step.critical && step.lines.includes('chicken'))
  assert.match(check?.instruction.en ?? '', /74°C/)
  assert.match(check?.instruction.fil ?? '', /74°C/)
  assert.ok(recipe.steps.at(-1)?.lines.includes('chili_leaves'))
})

test('kare-kare retains the weight range, one water total and annatto extraction', () => {
  const recipe = readRecipe('kare')
  assert.deepEqual(amounts(recipe), [
    'oxtail 1.5 2 lb',
    'water 6 cup',
    'annatto 0.5 cup',
    'eggplant 3 piece',
    'beans 1 lb',
    'blossom 1 piece',
    'garlic 1 head',
    'onion 1 piece',
    'oil 0.25 cup',
    'peanuts 1 cup',
    'ground_rice 1 cup',
    'fish_sauce',
    'rice',
    'bagoong',
  ])
  assert.ok(recipe.steps.some((step) => step.seconds === 300 && step.lines.includes('annatto')))
  assert.ok(
    recipe.steps.some(
      (step) => step.critical && step.lines.includes('oxtail') && /thermometer/i.test(step.instruction.en),
    ),
  )
  assert.ok(recipe.allergens.some((warning) => /peanut/i.test(warning.en)))
  assert.ok(recipe.allergens.some((warning) => /shrimp/i.test(warning.en)))
})

test('halo-halo preserves the exact third, flan cube size, optional rice and cold storage', () => {
  const recipe = readRecipe('halo')
  assert.deepEqual(amounts(recipe), [
    'ice 1.5 cup',
    'chickpeas 0.5 cup',
    'mung 0.5 cup',
    'nata 1/3 cup',
    'kaong 0.25 cup',
    'ube_jam 1 tbsp',
    'ube_ice 2 scoop',
    'flan 2 cube',
    'milk 0.5 cup',
    'pinipig optional',
  ])
  assert.match(recipe.ingredients.find((line) => line.id === 'flan')?.prep.en ?? '', /2.inch/i)
  assert.match(recipe.safety.en, /4°C/)
  assert.match(recipe.safety.fil, /4°C/)
})

test('aglio keeps the original title, metric quantities and two-person yield', () => {
  const recipe = readRecipe('aglio')
  assert.equal(recipe.cuisine, 'Italian')
  assert.equal(recipe.country, 'IT')
  for (const locale of ['en', 'fil'] as const) {
    assert.equal(recipe.title[locale], 'Spaghetti aglio, olio e peperoncino')
    const single = scaleRecipe(recipe, '1', locale)
    assert.deepEqual(
      single.lines.map((line) => line.scaled?.min),
      ['80', '1000', '1/2', '1/2', '5', '21/2'],
    )
  }
  assert.deepEqual(amounts(recipe), [
    'spaghetti 160 g',
    'water 2000 ml',
    'garlic 1 clove',
    'peperoncino 1 piece',
    'salt 10 g',
    'olive_oil 21 g',
  ])
  assert.match(recipe.ingredients.find((line) => line.id === 'spaghetti')?.prep.en ?? '', /durum wheat/i)
})

test('aglio removes the chile, keeps the garlic and finishes the drained spaghetti in the pan', () => {
  const { steps } = readRecipe('aglio')
  const chile = steps.findIndex(
    (step) => step.lines.includes('peperoncino') && /remove/i.test(step.instruction.en),
  )
  const drain = steps.findIndex(
    (step) => /al dente/i.test(step.instruction.en) && /drain/i.test(step.instruction.en),
  )
  const transfer = steps.findIndex((step) => step.critical && /splatt?er/i.test(step.instruction.en))
  const toss = steps.findIndex((step) => step.seconds === 30)
  assert.ok(chile >= 0 && chile < drain && drain < transfer && transfer < toss)
  assert.match(steps[chile]?.instruction.en ?? '', /off the heat/i)
  assert.match(steps[chile]?.instruction.en ?? '', /leave the garlic/i)
  assert.match(steps[drain]?.instruction.fil ?? '', /al dente/i)
  assert.match(steps[toss]?.instruction.en ?? '', /remaining oil/i)
  assert.match(steps[toss]?.instruction.fil ?? '', /30 segundo/i)
  assert.match(steps.at(-1)?.instruction.en ?? '', /without cheese/i)
})

test('Artusi boils only the syrup and peel, chills it, then adds lemon juice to taste before churning', () => {
  const recipe = readRecipe('gelato')
  assert.equal(recipe.cuisine, 'Italian')
  assert.equal(recipe.country, 'IT')
  assert.equal(recipe.servings, 6)
  assert.match(recipe.source.changes.en, /estimat/i)
  assert.deepEqual(amounts(recipe), ['sugar 300 g', 'water 500 ml', 'lemon 3 piece'])
  assert.deepEqual(
    scaleRecipe(recipe, '1', 'en').lines.map((line) => line.scaled?.min),
    ['50', '250/3', '1/2'],
  )
  const { steps } = recipe
  const boil = steps.findIndex((step) => step.seconds === 600)
  const chill = steps.findIndex((step) => step.critical && /cold/i.test(step.instruction.en))
  const lemon = steps.findIndex((step) => /taste/i.test(step.instruction.en))
  const strain = steps.findIndex((step) => /strain/i.test(step.instruction.en))
  const churn = steps.findIndex((step) => /churn/i.test(step.instruction.en))
  assert.ok(boil >= 0 && boil < chill && chill < lemon && lemon < strain && strain <= churn)
  assert.match(steps[boil]?.instruction.en ?? '', /uncovered/i)
  assert.match(steps[boil]?.instruction.fil ?? '', /10 minuto/i)
  assert.match(steps[lemon]?.instruction.en ?? '', /one at a time/i)
})

test('Soyer stews halved pears on very low heat with a trace of water and gives no time or portion count', () => {
  const recipe = readRecipe('pears')
  assert.equal(recipe.cuisine, 'British cookbook')
  assert.equal(recipe.country, 'GB')
  assert.equal(recipe.servings, null)
  assert.deepEqual(amounts(recipe), ['pear 6 piece', 'powdered_sugar 0.25 lb', 'lemon 1 piece', 'water'])
  assert.match(recipe.ingredients.find((line) => line.id === 'water')?.prep.en ?? '', /drop/i)
  assert.deepEqual(
    scaleRecipe(recipe, '0.5', 'fil').lines.map((line) => line.scaled?.min ?? null),
    ['3', '1/8', '1/2', null],
  )
  const method = recipe.steps.map((step) => step.instruction.en).join(' ')
  assert.match(method, /hal(?:ve|f).*peel.*core/i)
  assert.match(method, /strips/i)
  assert.match(method, /very low heat.*tender/i)
  assert.match(method, /own syrup/i)
  assert.match(method, /serve.*cold/i)
  assert.doesNotMatch(method, /minutes?|hours?|seconds?/i)
})
