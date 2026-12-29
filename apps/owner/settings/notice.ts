import type { Settings } from '../../../packages/contracts/settings.ts'
import { X } from '../../mobile/icons.ts'
import { same } from '../changes.ts'
import { dayOf, longDay, readDay } from '../dates.ts'
import { announce, busy, button, el, group, isBusy, line, round } from '../dom.ts'
import { field } from '../fields.ts'
import { SECTION_NAMES, TROUBLE } from '../words.ts'
import { lineOf, previewOf, type Tongue } from './draft.ts'
import type { Keeper } from './keep.ts'
import type { Group } from './page.ts'

type Notice = Settings['notice']
const TONGUES = [
  { key: 'en', name: 'English' },
  { key: 'fil', name: 'Filipino' },
  { key: 'it', name: 'Italian' },
] as const
/** The notice counts its days in UTC, as the server does. */
const today = () => dayOf(new Date(), { timeZone: 'UTC' })
const inWords = (notice: Notice) => {
  const text = notice.en || notice.fil || notice.it
  const day = notice.until ? readDay(notice.until) : null
  return text ? `“${text}”${day ? `, until ${longDay(day)}` : ''}` : 'no notice'
}

/** One line on Home in three languages, with an optional last day. It is saved with its button. */
export function noticeGroup(keeper: Keeper<'notice'>): Group {
  let tongue: Tongue = 'en'
  const lines = TONGUES.map(({ key, name }) => {
    const one = field(name, 'text', { maxLength: 140, autocomplete: 'off', value: keeper.value[key] })
    one.input.lang = key
    one.input.addEventListener('focus', () => {
      tongue = key
      draw()
    })
    return { key, ...one }
  })
  const day = field('Last day', 'date', { value: keeper.value.until ?? '' })
  const clear = round('No last day', X, () => {
    day.input.value = ''
    draw()
    day.input.focus()
  })
  day.node.append(clear)
  day.node.classList.add('day')
  const text = (key: Tongue) => lineOf(lines.find((one) => one.key === key)?.input.value ?? '')
  const typed = (): Notice => ({
    ...{ en: text('en'), fil: text('fil'), it: text('it') },
    until: day.input.value || null,
  })
  const shown = el('p', 'preview')
  const label = el('p', 'field-name')
  const said = line('said')
  const save = button(
    'main',
    async () => {
      if (isBusy(save)) return
      const saved = await busy(save, keeper.save(typed()))
      said.textContent = ''
      if (saved.kind === 'saved') announce('The notice was saved.')
      else if (saved.kind === 'refused') said.textContent = TROUBLE[saved.code]
      // What was typed stays. Saving again writes it over what is there now.
      else
        said.textContent = `This was changed somewhere else. There now: ${inWords(keeper.value)}. What you typed is still here.`
      draw()
    },
    'Save',
  )
  function draw() {
    const notice = typed()
    const preview = previewOf(notice, tongue, today())
    label.textContent = `On Home, ${TONGUES.find(({ key }) => key === tongue)?.name ?? ''}`
    shown.textContent = preview.kind === 'line' ? preview.text : preview.why
    shown.toggleAttribute('data-none', preview.kind === 'none')
    clear.hidden = !day.input.value
    save.hidden = same(notice, keeper.value)
  }
  const box = el('div', 'rows-of pad', ...lines.map(({ node }) => node), day.node, label, shown, said, save)
  box.addEventListener('input', draw)
  draw()
  return { node: group(SECTION_NAMES.notice, box) }
}
