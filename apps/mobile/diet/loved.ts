/** The third question: the countries whose food someone loves. */
import { fold } from '../settings/find.ts'
import { button, el, fill, pressed, t } from '../ui.ts'
import type { Land } from './countries.ts'
import type { Draft, Question, Setter } from './steps.ts'
import { photoTile } from './tiles.ts'

/** Six rows of two on a phone. The rest wait behind one press. */
const FIRST = 12
export function countries(
  draft: Draft,
  lands: readonly Land[],
  origin: (country: string) => string,
  set: Setter,
  go: string,
): Question {
  // A country with nothing left to show this person is let go of.
  let chosen = draft.countries.filter((one) => lands.some(({ country }) => country === one))
  set({ countries: chosen })
  const loved = (country: string) => chosen.includes(country)
  // What was chosen before stands first: changing one of them is no search through a hundred.
  const ordered = [
    ...lands.filter(({ country }) => loved(country)),
    ...lands.filter((one) => !loved(one.country)),
  ]
  const tiles = ordered.map(({ country, image, tone }, at) => {
    const name = origin(country)
    const node = photoTile('', { name, image, tone, on: loved(country) }, (now) => {
      pressed(node, now)
      chosen = now ? [...chosen, country] : chosen.filter((one) => one !== country)
      set({ countries: chosen })
    })
    node.hidden = at >= FIRST && !loved(country)
    return { node, name: fold(name) }
  })
  const rest = tiles.filter(({ node }) => node.hidden)
  // The field comes with the long list: a dozen pictures need none.
  const hint = fill(t('Find: {name}', 'Hanapin: {name}', 'Trova: {name}'), {
    name: t('Countries you love', 'Mga bansang gusto mo', 'Paesi che ami'),
  })
  const field = el('input', 'filter-find ask-find')
  field.type = 'search'
  field.placeholder = t('Find', 'Hanapin', 'Trova')
  field.autocomplete = 'off'
  field.spellcheck = false
  field.enterKeyHint = 'search'
  field.setAttribute('aria-label', hint)
  field.hidden = true
  const none = el('p', 'quiet', t('No match.', 'Walang tugma.', 'Nessun risultato.'))
  none.setAttribute('role', 'status')
  none.hidden = true
  field.addEventListener('input', () => {
    const typed = fold(field.value.trim())
    let shown = 0
    for (const { node, name } of tiles) {
      node.hidden = !name.includes(typed)
      if (!node.hidden) shown += 1
    }
    none.hidden = shown > 0
  })
  const more = button(
    'plain ask-more',
    null,
    () => {
      for (const { node } of rest) node.hidden = false
      more.remove()
      field.hidden = false
      rest[0]?.node.focus({ preventScroll: true })
    },
    t('More', 'Higit pa', 'Altro'),
  )
  return {
    title: t('Which food do you love?', 'Anong pagkain ang gusto mo?', 'Quali cucine ami?'),
    body: el(
      'div',
      '',
      field,
      none,
      el('div', 'ask-countries', ...tiles.map(({ node }) => node)),
      rest.length > 0 && more,
    ),
    go,
    pass: {
      label: t('All countries', 'Lahat ng bansa', 'Tutti i paesi'),
      does: () => set({ countries: [] }),
    },
  }
}
