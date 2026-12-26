import { BALANCED, CHEAPER, DAY, MEAL_WORDS, NEXT, ORIGINS } from './phrases.ts'

const set = (words: string) => new Set(words.split(' '))
/** A person who cannot have a food, as opposed to one who does not care for it. */
const CANNOT =
  "(?:(?:can't|cannot|cant|can not|must not|non (?:posso|puo|possiamo)) (?:eat|have|drink|take|mangiare|avere|bere)|hindi (?:ako |siya |kami )?pu?wede(?:ng)?(?: kumain ng| uminom ng| sa| ng)|bawal sa (?:akin|amin|kanya)(?: ang)?)(?: mga)?"
const WITHOUT =
  "(?:(?:(?:i|we) )?(?:don't|do not|dont) (?:like|want|eat)|dislike|nothing with|no|without|avoid|not|skip|hate|bawal(?: ang)?|walang|huwag|ayaw(?: ng| ko ng)?|hindi (?:ako|kami) (?:kumakain|mahilig) (?:ng|sa)|non (?:mi|ci) piac\\p{L}+|non (?:mangio|mangiamo|voglio)|senza|niente|evita)"
const ALLERGY = '(?:allerg\\p{L}*|alerh\\p{L}*|intoller\\p{L}*|intoleran\\p{L}*|coeliac\\p{L}*|celiac\\p{L}*)'
/** Between "allergic" and the food. */
const TO =
  '(?:\\s(?:ako|kami|siya|sila|po|kasi|rin|din))*(?:\\s(?:to|sa|a|al|ai|alla|alle|agli|allo))?(?:\\s?:)?'
/** Saying that there is no allergy. It names none, and never takes away one named before. */
const NO_ALLERGY = `(?:no longer|not|no|never|without|don't have|do not have|hindi(?: ako| kami| siya)?|wala(?:ng)?(?: akong| kaming| siyang)?|non (?:sono|siamo|ho|abbiamo)|nessun[ao]?|senza)\\s(?:(?:an?|any|food|known)\\s)*${ALLERGY}`
const EATING = '(?: to (?:eat|cook|have|make))?'
/** A favourite, said as one. */
const LIKE = `(?:(?:i|we)(?: really| also| both)? (?:like|love|prefer|enjoy)${EATING}|(?:my |our )?favou?rites?(?: foods?| ingredients?)?(?: is| are|:)?|(?:mas )?gusto (?:ko|kong|namin|naming)(?: kumain| magluto)?(?: ng| ang)?(?: mga)?|mahilig (?:ako|kami) sa(?: mga)?|paborito (?:ko|namin)(?: ang)?(?: mga)?|(?:mi|ci) piac\\p{L}+|adoro|adoriamo|preferisco|preferiamo)`
/** Words that often come before a food, and as often before anything else. Only a food counts. */
const PERHAPS = `(?:(?:i|we) want${EATING}|(?:i|we) would like${EATING}|(?:i|we)'d like${EATING}|craving|with|may|vorrei|vorremmo|voglio|vogliamo|con)`
const HAVE =
  "(?:i have|we have|i've got|we've got|i already have|i still have|meron(?: na)?(?: akong| kaming)?|mayroon(?: na)?(?: akong| kaming)?|ho(?: gia)?|abbiamo(?: gia)?)"

/** What a list of foods is for, by the words that open it. The first that fits is the one. */
const KINDS = {
  fine: NO_ALLERGY + TO,
  allergy: ALLERGY + TO,
  cannot: CANNOT,
  like: LIKE,
  out: WITHOUT,
  have: HAVE,
  perhaps: PERHAPS,
}
export type Kind = keyof typeof KINDS
const kinds = Object.keys(KINDS) as (keyof typeof KINDS)[]
const OPENINGS = new RegExp(
  `(?<![\\p{L}\\d'])(?:${Object.entries(KINDS)
    .map(([kind, words]) => `(?<${kind}>${words})`)
    .join('|')})(?![\\p{L}\\d'])`,
  'gu',
)
/** A list of foods ends where the person moves on: to a meal, a country, a diet, the price, or people. */
const MOVES_ON = `(?:${[...Object.values(MEAL_WORDS), DAY, CHEAPER, NEXT, BALANCED, ...Object.values(ORIGINS)].join('|')}|halal|haram|kosher|budget|badyet|spesa|under|below|around|about|only|make|give|show|please|thanks?|for|para|per|with|because|since|kasi|perche|dish(?:es)?|recipes?|na ako|na kami|we|we're|i|i'm|he|she|they|it|is|are)`
const ENDS = new RegExp(`(?:^|\\s)(?:₱?\\d|${MOVES_ON}(?![\\p{L}'])).*$`, 'u')
const AND = /[,/&+]|\s(?:and|or|at|o|e|ed|ni|saka|pati)\s/u
/** "But" and a full stop turn to something else. */
const TURN = /[.;!?\n]|\s(?:but|pero|kaso|ma)\s/u

/** Words around a food that change nothing about which one it is. */
export const AROUND = set(
  'product products food foods dish white whites yolk yolks fresh raw whole anything everything things stuff also too even anche prodotti pagkain cibi',
)
/** What may stand before the food in "a bad peanut allergy" without being part of its name. */
const BEFORE = set(
  'a an the my our his her their has have had with and or for of to no not without avoid is are bad severe serious mild strong slight food some i we he she they ho ha abbiamo ang ng may un una grave son daughter kid kids child children baby wife husband mother father mom dad sister brother friend guest family someone somebody one person people anak asawa nanay tatay figlio figlia moglie marito',
)
const POLITE = set('please pls po kasi because since')
export const strip = (words: string, small: Set<string>) =>
  words
    .split(' ')
    .filter((word) => word && !small.has(word))
    .join(' ')

export type List = {
  kind: Kind
  /** Where the words that open it begin. */
  start: number
  /** The foods, as they were typed. */
  words: string[]
  /** What follows a full stop or a "but". */
  more: string[]
  /** The line runs on into the next list, with no comma between them. */
  runs: boolean
}
const NEGATIVE: readonly Kind[] = ['allergy', 'cannot', 'out']
/** The foods in one stretch of the line. A list goes on through commas and "and". */
function listed(clause: string) {
  const words: string[] = []
  for (const part of clause.split(AND)) {
    const said = part
      .replace(ENDS, '')
      .replace(/(?<=\p{L})\s(?:and|or|at|o|e|ed|ni|ang\s.*|si\s.*)$/u, '')
      .trim()
    if (said) words.push(said)
    // Another wish begins here, so what follows is no longer this list.
    if (ENDS.test(part)) break
  }
  return words
}
/** Every list of foods in the line, in order. */
export function lists(text: string): List[] {
  const starts = [...text.matchAll(OPENINGS)]
  const found: List[] = []
  for (const [i, opening] of starts.entries()) {
    const kind = kinds.find((one) => opening.groups?.[one] !== undefined) ?? 'perhaps'
    const end = opening.index + opening[0].length
    const clause = text.slice(end, starts[i + 1]?.index)
    const [here = '', ...later] = clause.split(TURN)
    const words = listed(here)
    const last = found.at(-1)
    // In "no food with milk" the food comes after "with", and it is not one they want.
    if (kind === 'perhaps' && last?.runs && NEGATIVE.includes(last.kind)) {
      if (!strip(last.words.at(-1) ?? '', AROUND)) last.words.push(...words)
      continue
    }
    const more = later.flatMap((one) => one.split(AND))
    found.push({ kind, start: opening.index, words, more, runs: !/[,.;!?\n]/.test(clause) })
  }
  return found
}
/** The words at the end of this stretch that name one thing: "peanut" in "has a bad peanut". */
export function ending(part: string) {
  const words = part
    .trim()
    .split(/[\s-]+/)
    .filter((word) => !POLITE.has(word))
  const from = words.findLastIndex((word) => BEFORE.has(word) || !/^\p{L}+$/u.test(word))
  return words.slice(from + 1).join(' ')
}
/** The foods in "egg and milk allergies", nearest last. `belongs` tells whether a food further off counts. */
export function before(text: string, belongs: (word: string, joined: boolean) => boolean) {
  const stretch = text.split(/[.;!?\n]/).at(-1) ?? ''
  const parts = stretch.split(/([,/&+]|\s(?:and|or|at|o|e|ed|ni)\s)/u)
  while (parts.length > 1 && !parts.at(-1)?.trim()) parts.splice(-2)
  const found: string[] = []
  for (let at = parts.length - 1; at >= 0; at -= 2) {
    const word = ending(parts[at] ?? '')
    if (!word || (found.length && !belongs(word, /\p{L}/u.test(parts[at + 1] ?? '')))) break
    found.unshift(word)
  }
  return found
}
