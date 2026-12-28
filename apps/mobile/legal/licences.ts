/** Whose work is in Kucino, and under which licence. The list is written by the build (tools/licences.ts). */
import type { Licence } from '../../../packages/contracts/legal.ts'
import { el, t } from '../ui.ts'

const text = (value: unknown, key: string) => {
  const found: unknown = typeof value === 'object' && value !== null ? Reflect.get(value, key) : null
  return typeof found === 'string' ? found : null
}
/** Anything that is not exactly a licence is left out. */
function read(value: unknown): Licence[] {
  if (!Array.isArray(value)) throw new Error('No licences')
  return value.flatMap((one: unknown) => {
    const [name, version, licence, use, words] = ['name', 'version', 'licence', 'use', 'text'].map((key) =>
      text(one, key),
    )
    return name && licence && use && words
      ? [{ name, version: version ?? '', licence, use, text: words }]
      : []
  })
}
/** One of them: what it is, and its licence in full for whoever opens it. */
function entry({ name, version, licence, use, text: words }: Licence) {
  const title = el(
    'summary',
    '',
    el('strong', '', version ? `${name} ${version}` : name),
    el('small', '', licence),
  )
  const one = el('details', 'reading-licence', title, el('p', 'quiet', use), el('pre', '', words))
  // Names and licences are English, whatever the app speaks.
  one.lang = 'en'
  one.dir = 'ltr'
  return one
}
export async function licenceList(): Promise<HTMLElement[]> {
  const answer = await fetch('/licences.json')
  if (!answer.ok) throw new Error('No licences')
  const all = read(await answer.json())
  if (!all.length) throw new Error('No licences')
  return [
    el(
      'p',
      'quiet',
      t(
        'Work by others that is in Kucino. Thank you.',
        'Mga gawa ng iba na nasa Kucino. Salamat.',
        'Opere di altri presenti in Kucino. Grazie.',
      ),
    ),
    el('div', 'reading-licences', ...all.map(entry)),
  ]
}
