/** The pages to read, as a few quiet links at the end of the settings. Both stores ask for them in the app. */
import { type Reading, readingName } from '../legal/page.ts'
import { el } from '../ui.ts'

const PAPERS: readonly (readonly [Reading, string])[] = [
  ['privacy', '#/legal/privacy'],
  ['terms', '#/legal/terms'],
  ['delete', '#/legal/delete'],
  ['licences', '#/legal/licences'],
  ['help', '#/help'],
]
export function papers() {
  return el(
    'ul',
    'papers',
    ...PAPERS.map(([what, href]) => {
      const link = el('a', '', readingName(what))
      link.href = href
      return el('li', '', link)
    }),
  )
}
