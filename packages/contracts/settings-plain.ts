/**
 * The owner's settings as the page needs them: their names, their built-in values and a reader
 * that needs no library, so that none comes into the app for it. The rules themselves are the
 * catalogue's (settings.ts), which the server reads with; the page only ever sees what the server
 * has read, or its own copy of that, and a test holds the two readers to the same answers.
 */
export const SECTIONS = ['parts', 'limits', 'dishes', 'notice', 'look', 'plans'] as const
export type Section = (typeof SECTIONS)[number]
export const PARTS = [
  ...(['chat', 'planner', 'hearts', 'voice'] as const),
  ...(['intro', 'videos', 'healthRing', 'steam'] as const),
]
export type Part = (typeof PARTS)[number]
export const PALETTES = ['cozy', 'mono', 'olive'] as const
export const THEMES = ['system', 'light', 'dark'] as const
/** The most of each thing. */
export const MOST = { hearts: 500, days: 7, freeDays: 30, line: 140, dishes: 600, picks: 24 } as const
export const DISH = /^[a-z0-9_]{1,64}$/
/** One short line of plain text: no line break, no control character, nothing that looks like markup. */
export const LINE = /^[^\p{Cc}<>]*$/u
export const DAY = /^\d{4}-\d{2}-\d{2}$/

export type Settings = {
  parts: Record<Part, boolean>
  limits: { hearts: number | null; days: number | null }
  dishes: { hidden: string[]; premium: string[]; picks: string[] }
  notice: { en: string; fil: string; it: string; until: string | null }
  look: { palette: (typeof PALETTES)[number]; theme: (typeof THEMES)[number] }
  plans: { required: boolean; freeDays: number }
}
export const DEFAULTS: Settings = {
  parts: {
    ...{ chat: true, planner: true, hearts: true, voice: true },
    ...{ intro: true, videos: true, healthRing: true, steam: true },
  },
  limits: { hearts: 20, days: 3 },
  dishes: { hidden: [], premium: [], picks: [] },
  notice: { en: '', fil: '', it: '', until: null },
  look: { palette: 'cozy', theme: 'system' },
  plans: { required: false, freeDays: 7 },
}
const at = (kept: unknown, name: string): unknown =>
  typeof kept === 'object' && kept !== null ? Reflect.get(kept, name) : undefined
const count = (value: unknown, most: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= most
const limit = (value: unknown, most: number, builtIn: number | null) =>
  value === null || count(value, most) ? value : builtIn
function list(value: unknown, most: number): string[] {
  if (!Array.isArray(value) || value.length > most) return []
  const ids = value.filter((id): id is string => typeof id === 'string' && DISH.test(id))
  return ids.length === value.length && new Set(ids).size === ids.length ? ids : []
}
const among = <T extends string>(all: readonly T[], value: unknown, builtIn: T): T =>
  all.find((one) => one === value) ?? builtIn
/** A day of the calendar, not only its form: there is no 31 February. */
function realDay(text: string) {
  const day = DAY.test(text) ? new Date(`${text}T00:00:00Z`) : null
  return !!day && !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === text
}
function notice(kept: unknown): Settings['notice'] {
  const text = (name: string) => {
    const value = at(kept, name)
    return typeof value === 'string' && value.length <= MOST.line && LINE.test(value) ? value.trim() : null
  }
  const [en, fil, it, until] = [text('en'), text('fil'), text('it'), at(kept, 'until')]
  const day = until === null || (typeof until === 'string' && realDay(until))
  // A notice is one thing: half of one, or one whose end cannot be read, is not shown.
  const more = Object.keys(typeof kept === 'object' && kept !== null ? kept : {}).length > 4
  if (en === null || fil === null || it === null || !day || more) return DEFAULTS.notice
  return { en, fil, it, until: typeof until === 'string' ? until : null }
}
/** The settings out of whatever was kept or sent, key by key. Never throws. */
export function readPlain(kept: unknown): Settings {
  const [parts, limits, dishes, look, plans] = ['parts', 'limits', 'dishes', 'look', 'plans'].map((name) =>
    at(kept, name),
  )
  const on = (name: Part) => {
    const value = at(parts, name)
    return typeof value === 'boolean' ? value : DEFAULTS.parts[name]
  }
  const freeDays = at(plans, 'freeDays')
  return {
    parts: {
      ...{ chat: on('chat'), planner: on('planner'), hearts: on('hearts'), voice: on('voice') },
      ...{ intro: on('intro'), videos: on('videos'), healthRing: on('healthRing'), steam: on('steam') },
    },
    limits: {
      hearts: limit(at(limits, 'hearts'), MOST.hearts, DEFAULTS.limits.hearts),
      days: limit(at(limits, 'days'), MOST.days, DEFAULTS.limits.days),
    },
    dishes: {
      hidden: list(at(dishes, 'hidden'), MOST.dishes),
      premium: list(at(dishes, 'premium'), MOST.dishes),
      picks: list(at(dishes, 'picks'), MOST.picks),
    },
    notice: notice(at(kept, 'notice')),
    look: {
      palette: among(PALETTES, at(look, 'palette'), DEFAULTS.look.palette),
      theme: among(THEMES, at(look, 'theme'), DEFAULTS.look.theme),
    },
    // Only the plain word `true` switches it on.
    plans: {
      required: at(plans, 'required') === true,
      freeDays: count(freeDays, MOST.freeDays) ? freeDays : DEFAULTS.plans.freeDays,
    },
  }
}
/** The line of the notice in a language, or nothing: empty, or past its last day (by the day in UTC). */
export function noticeNow(notice: Settings['notice'], now: number): Settings['notice'] | null {
  if (notice.until !== null && new Date(now).toISOString().slice(0, 10) > notice.until) return null
  return notice.en || notice.fil || notice.it ? notice : null
}
