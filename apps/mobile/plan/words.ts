import type { Basket, Grocery, Meal, Plan } from '../../../packages/contracts/plan.ts'
import { language, t } from '../ui.ts'

/** Pesos from centavos. A budget reads better without ".00"; a list needs every line alike. */
export function peso(minor: number, round = false) {
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'PHP',
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: round && minor % 100 === 0 ? 0 : 2,
  }).format(minor / 100)
}
export function mealName(meal: Meal) {
  switch (meal) {
    case 'breakfast':
      return t('Breakfast', 'Almusal', 'Colazione')
    case 'lunch':
      return t('Lunch', 'Tanghalian', 'Pranzo')
    default:
      return t('Dinner', 'Hapunan', 'Cena')
  }
}
const some = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`
export function people(adults: number, kids: number) {
  const grown = some(adults, t('adult', 'matanda', 'adulto'), t('adults', 'matanda', 'adulti'))
  const small = some(kids, t('child', 'bata', 'bambino'), t('children', 'bata', 'bambini'))
  if (!kids) return grown
  if (!adults) return small
  return `${grown} ${t('and', 'at', 'e')} ${small}`
}
const plain = (value: number) => new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(value)
/** "750 g", "1.5 kg", "350 ml", "2 bundles". */
export function amount(size: number, unit: string) {
  switch (unit) {
    case 'g':
      return size >= 1000 ? `${plain(size / 1000)} kg` : `${plain(size)} g`
    case 'ml':
      return size >= 1000 ? `${plain(size / 1000)} L` : `${plain(size)} ml`
    case 'bundle':
      return some(size, t('bundle', 'tali', 'mazzo'), t('bundles', 'tali', 'mazzi'))
    case 'pack':
      return some(size, t('pack', 'pakete', 'confezione'), t('packs', 'pakete', 'confezioni'))
    default:
      return some(size, t('piece', 'piraso', 'pezzo'), t('pieces', 'piraso', 'pezzi'))
  }
}
/** What to put in the basket: whole bottles and packets as a count, loose food as a weight. */
export function toBuy({ buy }: Grocery) {
  if (!buy) return ''
  const packed = buy.per === buy.size && (buy.unit === 'g' || buy.unit === 'ml')
  return packed && buy.count > 1
    ? `${buy.count} × ${amount(buy.size, buy.unit)}`
    : amount(buy.count * buy.size, buy.unit)
}
export function fitLine({ fits, left_minor, total_minor, unpriced }: Basket, budget: number) {
  const mine = peso(budget, true)
  if (fits === 'over') {
    const short = peso(-left_minor)
    return t(
      `${short} over your ${mine}`,
      `Kulang ng ${short} ang ${mine} mo`,
      `${short} oltre i tuoi ${mine}`,
    )
  }
  if (fits === 'unsure') {
    const known = peso(total_minor)
    return t(
      `${known} so far. ${some(unpriced, 'item has', 'items have')} no price yet`,
      `${known} sa ngayon. ${unpriced} ang wala pang presyo`,
      `${known} finora. ${some(unpriced, 'voce è', 'voci sono')} senza prezzo`,
    )
  }
  const left = peso(left_minor)
  return t(
    `Fits. ${left} left of your ${mine}`,
    `Kasya. May ${left} pang tira sa ${mine} mo`,
    `Ci sta. Restano ${left} dei tuoi ${mine}`,
  )
}
export const fitWord = (fits: Basket['fits']) =>
  fits === 'fits'
    ? t('fits', 'kasya', 'ci sta')
    : fits === 'over'
      ? t('over', 'sobra', 'oltre')
      : t('not sure', 'di tiyak', 'incerto')
const listed = (words: string[]) => new Intl.ListFormat(language, { type: 'conjunction' }).format(words)

/** Kucino's answer in words. It repeats what the server worked out and adds no number of its own. */
export function reply(plan: Plan, typed: string | null, title: (recipeId: string) => string): string[] {
  const { understood: read, request, dishes, menu } = plan
  if (plan.unclear)
    return [
      t(
        'Which food is the allergy to? Tell me, for example “allergic to peanuts”. I will not suggest a dish until I know.',
        'Sa anong pagkain ang allergy? Sabihin, halimbawa “allergic sa mani”. Hindi muna ako magmumungkahi ng putahe.',
        'A quale alimento è l’allergia? Scrivi, per esempio, “allergia alle arachidi”. Fino ad allora non propongo piatti.',
      ),
    ]
  if (!request.budget)
    return [
      t(
        'What is your budget for this meal? For example “500 for 2 adults and 1 child”.',
        'Magkano ang badyet mo sa kainang ito? Halimbawa “500 para sa 2 matanda at 1 bata”.',
        'Qual è il tuo budget per questo pasto? Per esempio “500 per 2 adulti e 1 bambino”.',
      ),
    ]
  const lines: string[] = []
  if (typed && read && Object.keys(read).length === 0)
    lines.push(
      t(
        'I did not find a budget, people or a meal in that. Try “800 for 4, dinner, no pork”.',
        'Wala akong nakitang badyet, tao o kainan doon. Subukan ang “800 para sa 4, hapunan, walang baboy”.',
        'Non ho trovato budget, persone o pasto. Prova “800 per 4, cena, senza maiale”.',
      ),
    )
  const [best] = dishes
  const meal = mealName(plan.meal).toLowerCase()
  const budget = peso(request.budget.amount_minor, true)
  const who = people(request.adults, request.kids)
  if (!best)
    lines.push(
      t(
        `I have no ${meal} dish that matches yet. Try another country, or leave less out.`,
        `Wala pa akong putaheng pang-${meal} na tugma. Subukan ang ibang bansa, o bawasan ang iniiwasan.`,
        `Non ho ancora un piatto per ${meal} che corrisponda. Prova un altro paese, o escludi meno.`,
      ),
    )
  else if (best.fits === 'over')
    lines.push(
      t(
        `Nothing fits ${budget} for ${who} yet. ${title(best.recipeId)} comes closest.`,
        `Wala pang kasya sa ${budget} para sa ${who}. Pinakamalapit ang ${title(best.recipeId)}.`,
        `Niente rientra in ${budget} per ${who}. ${title(best.recipeId)} è il più vicino.`,
      ),
    )
  else
    lines.push(
      t(
        `${budget} for ${who}, ${meal}. ${some(dishes.length, 'dish', 'dishes')}, best first.`,
        `${budget} para sa ${who}, ${meal}. ${dishes.length} putahe, pinakamainam muna.`,
        `${budget} per ${who}, ${meal}. ${some(dishes.length, 'piatto', 'piatti')}, il migliore per primo.`,
      ),
    )
  if (read?.day && menu) {
    const courses = listed(
      menu.courses.map((course) => `${title(course.recipeId)} (${mealName(course.meal).toLowerCase()})`),
    )
    const till = peso(menu.total_minor)
    lines.push(
      t(
        `For the whole day: ${courses}. ${till} at the till.`,
        `Sa buong araw: ${courses}. ${till} sa kahera.`,
        `Per tutta la giornata: ${courses}. ${till} alla cassa.`,
      ),
    )
  }
  const left = read?.avoid?.map(({ word }) => word) ?? []
  if (read?.uncertified)
    lines.push(
      t(
        'I left out pork. Kucino cannot check halal or kosher: look for the mark on each label.',
        'Inalis ko ang baboy. Hindi masusuri ng Kucino ang halal o kosher: hanapin ang tatak sa bawat label.',
        'Ho escluso il maiale. Kucino non può verificare halal o kosher: cerca il marchio su ogni etichetta.',
      ),
    )
  else if (read?.allergy && left.length)
    lines.push(
      t(
        `I left out every dish that lists ${listed(left)}. Read each label too: I cannot promise a food is free of it.`,
        `Inalis ko ang bawat putaheng may ${listed(left)}. Basahin din ang bawat label: hindi ko maipapangako na wala nito.`,
        `Ho escluso ogni piatto che elenca ${listed(left)}. Leggi anche le etichette: non posso garantirne l’assenza.`,
      ),
    )
  else if (left.length)
    lines.push(t(`Left out: ${listed(left)}.`, `Inalis: ${listed(left)}.`, `Esclusi: ${listed(left)}.`))
  const unknown = read?.unknown?.filter(Boolean) ?? []
  if (unknown.length)
    lines.push(
      t(
        `I do not know “${unknown.join('”, “')}”, so I could not leave it out. Check each recipe.`,
        `Hindi ko kilala ang “${unknown.join('”, “')}”, kaya hindi ko naalis. Tingnan ang bawat resipe.`,
        `Non conosco “${unknown.join('”, “')}”, quindi non ho potuto escluderlo. Controlla ogni ricetta.`,
      ),
    )
  const home = read?.home?.map(({ word }) => word) ?? []
  if (home.length)
    lines.push(
      t(
        `Counted as already at home: ${listed(home)}.`,
        `Itinuring na nasa bahay na: ${listed(home)}.`,
        `Considerati già in casa: ${listed(home)}.`,
      ),
    )
  if (read?.cheaper) lines.push(t('Cheapest first now.', 'Pinakamura muna ngayon.', 'Ora dal più economico.'))
  return lines
}
