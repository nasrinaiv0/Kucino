/**
 * Whether a written recipe has alcohol in it, read from the English words of its ingredient lines.
 * Wine, beer, cider, spirits, liqueurs, fortified wine, mirin, sake and Shaoxing wine count: also
 * when they are cooked, and also when they are one of two choices. Cooking leaves some of it.
 *
 * Not marked, on purpose: vinegar of any kind, soy sauce, miso and other fermented pastes, mustard,
 * and vanilla extract. They hold a trace, or are used by the drop. Whether that is right for a
 * reader who avoids every trace is for a food expert (docs/engineering/review-request.md).
 */
export type Written = { food: string; how?: string | undefined }
/** "drink" is one that was never on the fire: for adults only. */
export type Alcohol = 'food' | 'drink'

/** Words that name something with alcohol in them. */
const ALCOHOL =
  /\b(?:wines?|beers?|ales?|stouts?|lagers?|porter|cider|mead|tej|pulque|riesling|pinot|burgundy|chardonnay|sauvignon|merlot|champagne|prosecco|cava|sherry|port|marsala|madeira|vermouth|mirin|sake|shaoxing|soju|makgeolli|spirits?|liquors?|liqueurs?|rums?|brandy|cognac|armagnac|calvados|kirsch|grappa|pisco|cacha[cç]a|whiske?y|bourbon|vodka|gin|tequila|mezcal|ouzo|raki|arak|aquavit|schnapps|amaretto|limoncello|falernum|bitters)\b/
/** The same words in the name of something that has none, or that is only named after it. */
const HARMLESS =
  /\b(?:(?:(?:red|white|rice|sherry) )*wine|cider|beer|ale|sherry|champagne|port|spirit) vinegars?\b|\bvinegar \([^)]*\)|\b(?:ginger|root|birch) (?:beer|ale)\b|\bbeer[- ]cans?\b|\bbeer yeast\b|\bwine (?:gums?|leaves)\b|\bport salut\b|\bmadeira (?:cake|sponge)\b|\bbourbon vanilla\b|\bburgundy (?:ham|snails?|truffles?)\b|\b(?:rum|brandy|whiske?y|bourbon) (?:extract|essence|flavou?ring)\b|\b(?:alcohol-free|non-alcoholic|dealcoholi[sz]ed|unfermented) (?:(?:red|white|pale|dark|apple) )*[a-z]+|\bsweet (?:apple )?cider\b/g
/** What is said about a food can tell a cook to look out for it: "no fish, bonito or mirin". */
const WITHOUT = /\b(?:no|not|without|never|instead of)\b.*$/

/** Whether these words name alcohol, once the harmless names are taken out. */
export const namesAlcohol = (words: string) => ALCOHOL.test(words.toLowerCase().replaceAll(HARMLESS, ' '))

/** Whether one line has it, in the food or in what may be used in its place. */
export const alcoholic = ({ food, how = '' }: Written) =>
  namesAlcohol(food) || how.split(';').some((part) => namesAlcohol(part.toLowerCase().replace(WITHOUT, '')))

/** What is said about a dish. Nothing where no line has any. */
export function alcoholOf(lines: readonly Written[], uncooked: boolean): Alcohol | null {
  if (!lines.some(alcoholic)) return null
  return uncooked ? 'drink' : 'food'
}
