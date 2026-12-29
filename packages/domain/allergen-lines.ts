/**
 * What a food in a written recipe holds, read from its English name. These are rules made by
 * reading, to be checked by someone who knows food (docs/engineering/review-request.md). A line
 * without a finding is not a promise that there is nothing in it, and is never shown as one.
 *
 * "Contains" is for what the food is or is made with. "May" is for what some shops sell with it
 * and others without: a cook has to read that label.
 */
import { ALLERGENS, type Allergen, type Held } from '../contracts/nutrition.ts'

type Rule = { food: RegExp; contains?: readonly Allergen[]; may?: readonly Allergen[] }

const RULES: readonly Rule[] = [
  { food: /sesame|tahini|za.?atar|hummus/, contains: ['sesame'] },
  { food: /celery|celeriac/, contains: ['celery'] },
  { food: /mustard/, contains: ['mustard'] },
  { food: /lupin/, contains: ['lupin'] },

  // Milk and what is made of it. Plant milks, cream of tartar and coconut cream have none.
  {
    food: /(?<!coconut |almond |soy |oat |vegetarian |peanut |nut )\b(?:butter|butter ?milk|ghee|milk|cream|cr[eè]me|crema|kajmak|kaymak|kefir|kashk|jameed|khoya|paneer|chhena|yogh?urt|tzatziki|mascarpone|ricotta|gelato|seterr.mme)\b(?! (?:of tartar|beans?))/,
    contains: ['milk'],
  },
  {
    food: /cheese|cheddar|parmesan|pecorino|mozzarella|feta\b|sirene|bryndza|gruy.re|comt.|emmental|bergk.se|edam|caciocavallo|reblochon|vacherin|mizithra|gjiz|kefalotyri|twar.g|squacquerone|queso|trappist/,
    contains: ['milk'],
  },
  { food: /vegetarian vanilla ice cream|chocolate hazelnut spread|hazelnut praline/, contains: ['milk'] },
  {
    food: /dark chocolate|\bnaan\b|ladyfinger|sponge cake|shortcrust|puff pastry|soft bread rolls|pav\)|mint chutney|sausage|frankfurter|wurst|rookworst/,
    may: ['milk'],
  },

  // Eggs.
  {
    food: /\beggs?\b|ladyfinger|sponge cake|(?:fresh|egg) .*lasagne sheets|bread dumpling/,
    contains: ['egg'],
  },
  { food: /tartar sauce|okonomiyaki sauce|takoyaki sauce/, may: ['egg'] },
  {
    food: /ramen noodles|wheat noodles|dumpling wrappers|tenkasu|tempura crumbs|gelato|ice cream/,
    may: ['egg'],
  },

  // Fish, and the sauces and stocks that are made with it.
  {
    food: /\bfish\b|anchov|ansjovis|bonito|dashi (?:stock|powder)|salmon|\bcod\b|haddock|\btuna\b|mackerel|sardine|sprat|kipper|hilsa|\bcarp\b|sea bream|mullet|monkfish|mahi|\beel\b|\broe\b|rockfish/,
    contains: ['fish'],
  },
  {
    food: /kimchi|(?<!vegan )green curry paste|takoyaki sauce|okonomiyaki sauce|tonkatsu sauce/,
    may: ['fish'],
  },

  // Shellfish: crab, prawns, mussels, squid and octopus.
  {
    food: /shrimp|prawn|\bcrabs?\b|mussel|\bclams?\b|cockle|oyster sauce|octopus|squid|cuttlefish|belacan|hae ko/,
    contains: ['shrimp'],
  },
  { food: /kimchi|krupuk|laksa paste/, may: ['shrimp'] },

  // Peanuts and nuts.
  { food: /peanut/, contains: ['peanut'] },
  // A spiced syrup that some makers steep on almonds.
  { food: /falernum/, may: ['nut'] },
  { food: /farsan/, may: ['peanut', 'nut'] },
  {
    food: /almond|walnut|cashew|pistachio|hazelnut|\bpecan|praline|marzipan|chestnut|pine nuts?|candlenut|ginkgo/,
    contains: ['nut'],
  },
  { food: /dark chocolate|chocolate sprinkles/, may: ['nut', 'soy', 'milk'] },

  // Soy.
  {
    food: /\btofu\b|\bmiso\b|tempeh|\bsoy ?beans?\b|black beans? sauce|fermented (?:black|red|soy) ?bean|hoisin|gochujang|(?:okonomiyaki|takoyaki|tonkatsu) sauce/,
    contains: ['soy'],
  },
  { food: /oyster sauce|okonomiyaki or brown sauce/, may: ['soy', 'wheat'] },

  // Wheat where no word says so.
  {
    food: /(?:^|\b(?:plain|white|strong|self-rising) )flour\b|\bpastry\b|phyllo|\bpide\b|panko|breadcrumb|\bbread\b(?! dumpling)|\b(?:bread|white|somun|lepinja) ?(?:rolls?|flatbreads?)\b|\brolls?\b|\bbuns?\b|baguette|\bpitas?\b|\bnaan\b|(?<!injera )flatbread|lavash|chapati|parotta|\brusks?\b|soda cracker|wafer|ladyfinger|sponge cake|gingerbread|spaghetti|macaroni|rigatoni|trofie|\bpasta\b|lasagne|bulgur|udon|ramen|yakisoba|egg noodles|(?:dumpling|wonton) wrappers|tenkasu|tempura crumbs|bread dumpling|(?:okonomiyaki|takoyaki|tonkatsu) sauce|okonomiyaki or brown sauce/,
    contains: ['wheat'],
  },
  { food: /sausage|frankfurter|wurst|rookworst|morcilla/, may: ['wheat'] },
  {
    food: /hoisin|gochujang|soba|miso|fermented soybean paste|prepared potato (?:dumpling|r.sti)|injera|corn tortilla|fish cake|curry paste|dashi/,
    may: ['wheat'],
  },

  { food: /coconut(?! or )/, contains: ['coconut'] },
  { food: /coconut or /, may: ['coconut'] },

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
  { food: /date paste/, may: ['sulphites'] },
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
export const sorted = (contains: ReadonlySet<Allergen>, may: ReadonlySet<Allergen>): Held => ({
  contains: ALLERGENS.filter((name) => contains.has(name)),
  may: ALLERGENS.filter((name) => may.has(name) && !contains.has(name)),
})
/** The food without what it is for: "Butter, for the bread" is butter. */
export const named = (line: string) => line.split(', for ')[0] ?? ''
