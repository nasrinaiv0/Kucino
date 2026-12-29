/** Keeps a dish, or the menu of one day, in the planner. It asks one thing: which day. */
import type { DayMenu } from '../../../packages/contracts/plan.ts'
import { MEALS } from '../../../packages/contracts/plan.ts'
import { daysFull } from '../account/door.ts'
import { ChevronRight } from '../icons.ts'
import { afterClose } from '../shell/after.ts'
import { announce, button, el, fill, icon, sheet, t } from '../ui.ts'
import { daysFrom, keyOf, withMeal } from '../week/days.ts'
import { dayName, dayNumber } from '../week/names.ts'
import { keepWeek, theWeek } from '../week/store.ts'
import { listed } from './words.ts'

export const saveToPlanner = () => t('Save to planner', 'I-save sa planner', 'Salva nella settimana')

/** Each day says which of its dishes would make room, so nothing goes without being named. */
export function keepIn(menu: DayMenu, title: (recipeId: string) => string) {
  const panel = sheet(t('Which day?', 'Aling araw?', 'Quale giorno?'), 'plan-sheet day-sheet')
  const week = theWeek()
  const rows = daysFrom(new Date()).map((date, ahead) => {
    const key = keyOf(date)
    const before = week[key] ?? {}
    const gone = MEALS.flatMap((meal) => {
      const id = before[meal]
      return id && menu[meal] && id !== menu[meal] ? [title(id)] : []
    })
    const name = dayName(date, ahead)
    return button(
      'row day-row',
      null,
      () => {
        let next = theWeek()
        for (const meal of MEALS) {
          const id = menu[meal]
          if (id) next = withMeal(next, key, meal, id)
        }
        if (daysFull(theWeek(), next)) {
          afterClose(panel, () => void import('../account/limit.ts').then((one) => one.daysLimit()))
          return
        }
        keepWeek(next)
        announce(fill(t('Saved for {day}.', 'Na-save para sa {day}.', 'Salvato per {day}.'), { day: name }))
        panel.close()
      },
      el('b', '', dayNumber(date)),
      ' ',
      el(
        'span',
        'row-text',
        el('strong', '', name),
        gone.length > 0 && ' ',
        gone.length > 0 &&
          el(
            'small',
            '',
            fill(t('Replaces {dishes}', 'Papalitan ang {dishes}', 'Sostituisce {dishes}'), {
              dishes: listed(gone),
            }),
          ),
      ),
      icon(ChevronRight, 18),
    )
  })
  panel.body.append(...rows)
}
