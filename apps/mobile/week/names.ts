import type { Meal } from '../../../packages/contracts/plan.ts'
import { Cookie, type Glyph, Moon, Sun, Sunrise } from '../icons.ts'
import { begun, mealName } from '../plan/words.ts'
import { t, writing } from '../ui.ts'

/** A meal is known by the light outside, for someone who would rather not read. */
export const LIGHT: Record<Meal, Glyph> = { breakfast: Sunrise, lunch: Sun, dinner: Moon, snack: Cookie }

const part = (date: Date, options: Intl.DateTimeFormatOptions) =>
  begun(new Intl.DateTimeFormat(writing, options).format(date))
const today = () => t('Today', 'Ngayon', 'Oggi')
/** `ahead` counts from today. The first day has a name that every language keeps short. */
export const dayName = (date: Date, ahead: number) => (ahead ? part(date, { weekday: 'long' }) : today())
export const dayShort = (date: Date, ahead: number) => (ahead ? part(date, { weekday: 'short' }) : today())
export const dayNumber = (date: Date) => part(date, { day: 'numeric' })
export { mealName }
