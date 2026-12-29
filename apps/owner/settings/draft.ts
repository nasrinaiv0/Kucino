import type { Settings } from '../../../packages/contracts/settings.ts'

/** What the notice looks like in a language, or why there is none. Pure. */
type Notice = Settings['notice']
export type Tongue = 'en' | 'fil' | 'it'
export type Preview = { kind: 'line'; text: string } | { kind: 'none'; why: string }

/** Whoever reads another language than the three reads the English line; so does one with no line of its own. */
export function previewOf(notice: Notice, tongue: Tongue, today: string): Preview {
  if (!notice.en && !notice.fil && !notice.it) return { kind: 'none', why: 'No notice. Home shows nothing.' }
  if (notice.until !== null && notice.until < today)
    return { kind: 'none', why: 'The last day is over. Home shows nothing.' }
  const text = notice[tongue] || notice.en
  return text
    ? { kind: 'line', text }
    : { kind: 'none', why: 'Nothing in this language, and no English line to stand in.' }
}
/** A line as it is kept: no line breaks, nothing that looks like markup, no blanks around it. */
export const lineOf = (text: string) => text.replace(/[\p{Cc}<>]+/gu, ' ').trim()
