import { count } from '../plan/words.ts'
import { button, el, fill, pressed, t } from '../ui.ts'
import { SPAN } from './days.ts'
import { dayNumber, dayShort } from './names.ts'

export type Day = { date: Date; meals: number }
/** Four meals, four dots. */
const MOST = 4

/** Seven dates to tap. The soft shape behind the open one goes along with the finger. */
export function strip(choose: (index: number) => void) {
  const pill = el('span', 'strip-pill')
  const root = el('div', 'week-strip', pill)
  root.setAttribute('role', 'group')
  let days: HTMLButtonElement[] = []
  let open = 0
  const mark = (index: number) => {
    open = index
    for (const [at, day] of days.entries()) pressed(day, at === index)
  }
  return {
    root,
    mark,
    /** From 0 for the first day to 6 for the last, and anything between while a day is turned. */
    follow(progress: number) {
      const way = getComputedStyle(root).direction === 'rtl' ? -1 : 1
      const at = Math.min(SPAN - 1, Math.max(0, progress))
      pill.style.transform = `translateX(${at * way * 100}%)`
    },
    update(week: readonly Day[]) {
      root.setAttribute('aria-label', t('Days', 'Mga araw', 'Giorni'))
      const focused = days.findIndex((day) => day === document.activeElement)
      days = week.map(({ date, meals }, index) => {
        const dots = Array.from({ length: Math.min(MOST, meals) }, () => el('i', ''))
        const said = fill(t('Meals planned: {n}', 'Nakaplanong kainan: {n}', 'Pasti in programma: {n}'), {
          n: count(meals),
        })
        return button(
          'strip-day',
          null,
          () => choose(index),
          el('small', '', dayShort(date, index)),
          ' ',
          el('b', '', dayNumber(date)),
          el('span', 'strip-dots', ...dots),
          el('span', 'sr', `, ${said}`),
        )
      })
      root.replaceChildren(pill, ...days)
      mark(open)
      days[focused]?.focus({ preventScroll: true })
    },
  }
}
