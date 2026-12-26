import type { Meal } from '../contracts/plan.ts'

/** How requests are worded in English, Filipino and Italian, as patterns for whole words. */

/** The first of these patterns found as whole words. */
export const first = (text: string, ...patterns: string[]) => {
  for (const pattern of patterns) {
    const found = new RegExp(`(?<![\\p{L}\\d])${pattern}(?![\\p{L}\\d])`, 'u').exec(text)
    if (found) return found
  }
  return null
}
export const MEAL_WORDS: Record<Meal, string> = {
  breakfast: '(?:breakfast|almusal|agahan|colazione)',
  lunch: '(?:lunch|tanghalian|pranzo)',
  dinner: '(?:dinner|supper|hapunan|cena)',
}
export const DAY =
  '(?:whole day|all day|full day|day menu|three meals|3 meals|buong araw|maghapon|tatlong kainan|tutta la giornata|tutto il giorno|tre pasti)'
export const ORIGINS: Record<string, string> = {
  PH: '(?:filipino|filipina|pilipino|pinoy|philippines?|pilipinas|filippin[aeio]|filippine)',
  IT: '(?:italian[aeio]?|italya|italia|italy|italyano)',
  GB: '(?:british|english food|united kingdom|britanya|britannic[aio]|inglese)',
  any: '(?:any(?:where| country| food| cuisine)|kahit saan|kahit ano|qualsiasi|ovunque)',
}
export const CHEAPER =
  '(?:cheaper|cheapest|less expensive|mas mura|pinakamura|tipid|piu economic[oa]|meno car[oa]|economic[oa])'
export const NEXT = '(?:next|another|something else|iba(?:ng)?|sunod|susunod|altro|altra|prossim[ao])'
export const STOCK =
  "(?:what (?:i|we) have|what(?:'s| is) (?:at home|in (?:my|our|the) (?:kitchen|pantry|fridge))|kung ano(?: ang)? (?:meron|mayroon)|ang nasa bahay|(?:quello|cio) che (?:ho|abbiamo))"
// One more at the table. "Another" alone asks for another dish, so a person must follow it.
export const ONE_MORE = "(?:(?:one|1) more|another|isa pang|un(?:'| )altr[oa])"
export const GROWN = '(?:people|person|adult|grown-?up|tao|katao|matanda|persona|adult[oa])'
export const SMALL = '(?:kid|child|toddler|bata|bambin[oa]|figli[oa])'
/** A wish for balanced macros, and for no more of it. */
const MACROS = '(?:macros?|macronutrients?|macronutrienti)'
export const BALANCED = `(?:(?:well[ -])?balanc(?:ed?|ing)|balanse\\p{L}*|balansyad\\p{L}*|bilanciat\\p{L}+|equilibrat\\p{L}+|${MACROS})`
export const UNBALANCED = `(?:no|not|without|stop|forget|huwag|walang|non|senza|niente)\\s(?:\\p{L}{2,8}\\s)?${BALANCED}`
