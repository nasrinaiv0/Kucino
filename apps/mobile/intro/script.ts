/**
 * What the welcome says: a mother asking her child into the kitchen. It is content, like a
 * recipe. It is written by hand in the three recipe languages and never goes through the
 * app's word catalogues, so the voice is only ever given a language it can pronounce.
 * The Filipino and Italian lines still need a native reader.
 *
 * A line is a list of phrases. A phrase is what the voice says in one breath, and where the
 * picture may change, so every language keeps the same number of phrases in each line.
 */
import type { Local } from '../../../packages/contracts/cooking.ts'

type Written = Local & { it: string }
export type Line = readonly Written[]

export const SCRIPT: readonly Line[] = [
  [
    { en: 'Come in.', fil: 'Tuloy ka, anak.', it: 'Vieni, entra.' },
    { en: 'The kitchen is warm.', fil: 'Mainit-init ang kusina.', it: 'La cucina è calda.' },
  ],
  [
    {
      en: 'Every dish begins as simple things:',
      fil: 'Bawat ulam ay nagsisimula sa mga simpleng bagay:',
      it: 'Ogni piatto nasce da cose semplici:',
    },
    {
      en: 'rice, garlic, a little patience.',
      fil: 'bigas, bawang, at kaunting tiyaga.',
      it: 'riso, aglio, un po’ di pazienza.',
    },
  ],
  [
    {
      en: 'Here I will show you each one.',
      fil: 'Dito, ipapakita ko sa iyo ang bawat isa.',
      it: 'Qui te le mostro una per una.',
    },
    {
      en: 'Open a dish, and see what goes in it.',
      fil: 'Buksan ang isang ulam, at tingnan ang laman nito.',
      it: 'Apri un piatto, e guarda che cosa c’è dentro.',
    },
  ],
  [
    {
      en: 'Tell me who is eating and what you can spend,',
      fil: 'Sabihin mo sa akin kung sino ang kakain at magkano ang kaya mong gastusin,',
      it: 'Dimmi chi viene a tavola e quanto puoi spendere,',
    },
    {
      en: 'and we will plan it together.',
      fil: 'at sabay nating paplanuhin.',
      it: 'e lo organizziamo insieme.',
    },
  ],
  [
    { en: 'Now wash your hands.', fil: 'Ngayon, maghugas ka muna ng kamay.', it: 'Adesso lavati le mani.' },
    { en: 'Let us cook.', fil: 'Magluto na tayo.', it: 'Cuciniamo.' },
  ],
]

/** The quiet after a line, in which the picture changes. */
export const BREATH = 900
/** The last words stay a little longer before the app is shown. */
export const LAST_BREATH = 1700
const FIND = 1100
const PER_LETTER = 58
const LONGEST = 8000
/**
 * How long a phrase stays up when no voice reads it: a moment to find it, then time to read
 * it. Counted in letters, because a Filipino word is often twice as long as an English one.
 */
export const readingTime = (phrase: string) => Math.min(LONGEST, FIND + phrase.length * PER_LETTER)
/** How long a voice is waited for before it is taken for stuck. Slow voices are still voices. */
export const patience = (phrase: string) => readingTime(phrase) * 2.5 + 3000
