/**
 * The words of one language. Each catalogue in apps/mobile/locales gives the English text of
 * the app and that language's text for it. A language is fetched when it is chosen, never
 * before, so the many catalogues cost nothing to people who do not use them.
 */
export type Words = Readonly<Record<string, string>>

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Reads a catalogue. Anything in it that is not text for text is left out. */
export function readWords(raw: unknown): Words {
  if (!isRecord(raw)) return {}
  const words: Record<string, string> = {}
  for (const [english, theirs] of Object.entries(raw))
    if (typeof theirs === 'string' && theirs.trim()) words[english] = theirs
  return words
}
/** The catalogue for a language, or nothing where there is none or it cannot be fetched. */
export async function wordsFor(tag: string): Promise<Words | null> {
  if (!/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(tag)) return null
  try {
    const loaded: unknown = await import(`../locales/${tag}.json`)
    return isRecord(loaded) ? readWords(loaded.default) : null
  } catch {
    // Offline before this language was ever used, or a language with no catalogue yet.
    return null
  }
}
/**
 * A text with named gaps, cut at the gaps and with each gap filled, in the order of the text.
 * For a sentence that holds a link: every language can put the link where its grammar wants.
 */
export function pieces<T>(text: string, values: Readonly<Record<string, T>>): (string | T)[] {
  return text
    .split(/(\{\w+\})/)
    .filter(Boolean)
    .map((part) => values[/^\{(\w+)\}$/.exec(part)?.[1] ?? ''] ?? part)
}
/** A text with named gaps, filled in: `fill('Step {n} of {total}', { n: 2, total: 6 })`. */
export function fill(text: string, values: Readonly<Record<string, string | number>>) {
  return text.replace(/\{(\w+)\}/g, (gap, name: string) => (name in values ? String(values[name]) : gap))
}
