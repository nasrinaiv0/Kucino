import type { Meal } from '../contracts/plan.ts'

/** How requests are worded in English, Filipino and Italian, as patterns for whole words. */

const alone = (pattern: string, flags: string) =>
  new RegExp(`(?<![\\p{L}\\d])${pattern}(?![\\p{L}\\d])`, flags)
/** The first of these patterns found as whole words. */
export const first = (text: string, ...patterns: string[]) => {
  for (const pattern of patterns) {
    const found = alone(pattern, 'u').exec(text)
    if (found) return found
  }
  return null
}
/** The line without these words. A comma stands in, so what was apart is not read as one. */
export const without = (text: string, pattern: string) => text.replace(alone(pattern, 'gu'), ' , ')
export const MEAL_WORDS: Record<Meal, string> = {
  breakfast: '(?:breakfast|almusal|agahan|colazione)',
  lunch: '(?:lunch|tanghalian|pranzo)',
  dinner: '(?:dinner|supper|hapunan|cena)',
  // "No snacks" asks for none.
  snack:
    '(?<!(?:no|without|skip|walang|huwag|senza|niente)\\s)(?:snacks?|merienda|meryenda|miryenda|spuntin[oi]|merend[ae])',
}
export const DAY =
  '(?:whole day|all day|full day|day menu|three meals|3 meals|buong araw|maghapon|tatlong kainan|tutta la giornata|tutto il giorno|tre pasti)'
/** What may stand before a week and belongs to it, so "next week" is not "another dish". */
const WHICH = '(?:(?:the|this|my|our|a|an|one|1|all|whole|entire|full|next|coming)[\\s-])*'
const QUALE = "(?:un'\\s?|(?:tutta|la|una|1|questa|intera|prossima)\\s)*"
/**
 * A week from now on. A week gone by, or a dish cooked once a week, is not one to plan. In Filipino
 * "linggo" by itself is Sunday, and in Italian "fine settimana" is a weekend, so neither counts.
 */
export const WEEK = `(?:${[
  `(?<!(?:last|past|previous|once|twice|times)\\s(?:a\\s)?)${WHICH}(?:week(?:'s)?|weekly|(?:7|seven)[\\s-]?days?)(?!\\sago)`,
  '(?:(?:7|pito)\\s(?:na\\s)?|pitong\\s)araw',
  '(?<!noong\\s)(?:buong|isang|1|susunod na)\\slinggo(?:ng)?|lingguhang?',
  `(?<!(?:fine|scorsa|volte (?:a|alla))\\s)${QUALE}settimana(?!\\s(?:scorsa|passata|fa))(?:\\s(?:prossima|intera))?`,
  'settimanal[ei]|(?:i\\s)?(?:prossimi\\s)?(?:7|sette)\\sgiorni',
].join('|')})`
/** Other lengths of time, which a number may stand before without counting people. */
export const TIME = '(?:days?|weeks?|months?|araw|linggo|buwan|giorn[oi]|settiman[ae]|mes[ei])'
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
