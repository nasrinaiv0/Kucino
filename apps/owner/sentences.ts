import type { LogLine } from '../../packages/contracts/owner.ts'
import {
  DEFAULTS,
  PARTS,
  readSettings,
  SECTIONS,
  type Section,
  type Settings,
} from '../../packages/contracts/settings.ts'
import { difference, same } from './changes.ts'
import { shortDay } from './dates.ts'
import { PALETTES, PART_NAMES, THEMES } from './words.ts'

/** The log in plain sentences. Pure. */
type Zone = { timeZone?: string }
type Of<S extends Section> = (before: Settings[S], after: Settings[S]) => string[]

const limit = (n: number | null) => (n === null ? 'no limit' : String(n))
const list = (name: string, before: readonly string[], after: readonly string[]) => {
  const { added, taken } = difference(before, after)
  if (!added && !taken) return same(before, after) ? [] : [`${name} put in another order`]
  const said = [added ? `${added} added` : '', taken ? `${taken} taken out` : ''].filter(Boolean)
  return [`${name}: ${said.join(', ')}`]
}
const SAID: { [S in Section]: Of<S> } = {
  parts: (before, after) =>
    PARTS.filter((part) => before[part] !== after[part]).map(
      (part) => `${PART_NAMES[part].name} switched ${after[part] ? 'on' : 'off'}`,
    ),
  limits: (before, after) => [
    ...(before.hearts === after.hearts
      ? []
      : [`Saved dishes without a plan: ${limit(after.hearts)}, was ${limit(before.hearts)}`]),
    ...(before.days === after.days
      ? []
      : [`Planned days without a plan: ${limit(after.days)}, was ${limit(before.days)}`]),
  ],
  dishes: (before, after) => [
    ...list('Hidden dishes', before.hidden, after.hidden),
    ...list('Dishes only with a plan', before.premium, after.premium),
    ...list('Chef’s picks', before.picks, after.picks),
  ],
  notice: (before, after) => {
    const text = after.en || after.fil || after.it
    if (!text) return ['Notice on Home taken away']
    const words = before.en !== after.en || before.fil !== after.fil || before.it !== after.it
    return [words ? `Notice on Home: “${text}”` : 'Notice on Home: another last day']
  },
  look: (_, after) => [
    `Look for new people: ${PALETTES[after.palette]}, ${after.theme === 'system' ? 'light or dark by the device' : THEMES[after.theme].toLowerCase()}`,
  ],
  plans: (before, after) => [
    ...(before.required === after.required
      ? []
      : [after.required ? 'A plan is needed after the free days' : 'A plan is no longer needed']),
    ...(before.freeDays === after.freeDays ? [] : [`Free days: ${after.freeDays}, was ${before.freeDays}`]),
  ],
}
function told<S extends Section>(section: S, before: unknown, after: unknown) {
  // What was never written before was the built-in value.
  const read = (kept: unknown) => (kept === null ? DEFAULTS : readSettings({ [section]: kept }))[section]
  return SAID[section](read(before), read(after))
}
const untilOf = (value: unknown): unknown =>
  typeof value === 'object' && value !== null ? Reflect.get(value, 'until') : undefined

export function sentence(line: LogLine, now: Date, zone: Zone = {}): string {
  const who = line.person ?? 'somebody who is gone'
  switch (line.what) {
    case 'person_deleted':
      return 'A person was deleted'
    case 'plan_ended':
      return `Premium of ${who} ended`
    case 'plan_given': {
      const until = untilOf(line.after)
      const date = typeof until === 'string' ? new Date(until) : null
      const end = date && !Number.isNaN(date.getTime()) ? `until ${shortDay(date, now, zone)}` : 'with no end'
      return `Premium given to ${who} ${end}`
    }
    case 'settings_written': {
      const section = SECTIONS.find((one) => one === line.subject)
      const said = section ? told(section, line.before, line.after) : []
      return said.length ? said.join('. ') : 'Settings saved'
    }
  }
}
