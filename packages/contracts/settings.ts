import { z } from 'zod'
import {
  DEFAULTS,
  DISH,
  LINE,
  MOST,
  PALETTES,
  type Part,
  type Section,
  type Settings,
  THEMES,
} from './settings-plain.ts'

export * from './settings-plain.ts'

/**
 * What the owner can set in the console, in one catalogue. Every key has a built-in value that is
 * safe on its own: with nothing set, Kucino is exactly as it was before there were settings.
 *
 * Not here, and never settable: allergy notices, disclaimers, food-safety steps, legal texts, keys
 * and passwords, 3D models and pictures. Those are published with the app.
 */
const dish = z.string().regex(DISH)
const dishes = (most: number) =>
  z
    .array(dish)
    .max(most)
    .refine((ids) => new Set(ids).size === ids.length)
/** One short line of plain text: no line break, no control character, nothing that looks like markup. */
const line = z
  .string()
  .max(MOST.line)
  .regex(LINE)
  .transform((text) => text.trim())
const on = z.boolean()

export const sections = {
  /** Each part of the app, on or off. Off: its tab, row or button is not there, and the server answers "unavailable". */
  parts: z.strictObject({
    ...{ chat: on, planner: on, hearts: on, voice: on },
    ...{ intro: on, videos: on, healthRing: on, steam: on },
  }),
  /** What is kept without a plan: so many hearts, so many planned days. `null`: no limit. With a plan there is none. */
  limits: z.strictObject({
    hearts: z.int().min(1).max(MOST.hearts).nullable(),
    days: z.int().min(1).max(MOST.days).nullable(),
  }),
  /** Dishes by their id in the menu: not shown at all, only with a plan, and the Chef's specials in order. */
  dishes: z.strictObject({
    hidden: dishes(MOST.dishes),
    premium: dishes(MOST.dishes),
    picks: dishes(MOST.picks),
  }),
  /** One line on Home, until the end of a day ("2027-01-31"), or with no end. Empty: no line. */
  notice: z.strictObject({ en: line, fil: line, it: line, until: z.iso.date().nullable() }),
  /** How the app looks to somebody who has not chosen yet. */
  look: z.strictObject({
    palette: z.enum(PALETTES),
    theme: z.enum(THEMES),
  }),
  /**
   * `required`: after `freeDays` days a plan is needed to go on. Off until there is something to
   * buy: the database refuses to switch it on before a purchase was verified.
   */
  plans: z.strictObject({ required: on, freeDays: z.int().min(1).max(MOST.freeDays) }),
} as const
/** What the catalogue reads is what the page's own reader is typed to: the two cannot drift apart unseen. */
type Read = { [S in Section]: z.output<(typeof sections)[S]> }
export const sameShape: [Read] extends [Settings] ? ([Settings] extends [Read] ? true : never) : never = true

/** One key of one section: what was kept if it can be read, the built-in value if not. */
function key<T>(reads: z.ZodType<T>, kept: unknown, name: string, builtIn: T): T {
  const value: unknown = typeof kept === 'object' && kept !== null ? Reflect.get(kept, name) : undefined
  const read = reads.safeParse(value)
  return read.success ? read.data : builtIn
}
const part = (kept: unknown, name: Part) => key(on, kept, name, DEFAULTS.parts[name])

/**
 * The settings out of whatever the project answered. Read key by key: a key that is missing,
 * unknown or broken falls back to its built-in value and costs no other key. Never throws.
 */
export function readSettings(kept: unknown): Settings {
  const of = (section: Section): unknown =>
    typeof kept === 'object' && kept !== null ? Reflect.get(kept, section) : undefined
  const { limits, dishes: lists, notice, look, plans } = sections
  const { shape } = sections.dishes
  return {
    parts: {
      ...{ chat: part(of('parts'), 'chat'), planner: part(of('parts'), 'planner') },
      ...{ hearts: part(of('parts'), 'hearts'), voice: part(of('parts'), 'voice') },
      ...{ intro: part(of('parts'), 'intro'), videos: part(of('parts'), 'videos') },
      ...{ healthRing: part(of('parts'), 'healthRing'), steam: part(of('parts'), 'steam') },
    },
    limits: {
      hearts: key(limits.shape.hearts, of('limits'), 'hearts', DEFAULTS.limits.hearts),
      days: key(limits.shape.days, of('limits'), 'days', DEFAULTS.limits.days),
    },
    dishes: {
      hidden: key(shape.hidden, of('dishes'), 'hidden', []),
      premium: key(shape.premium, of('dishes'), 'premium', []),
      picks: key(lists.shape.picks, of('dishes'), 'picks', []),
    },
    // A notice is one thing: half of one, or one whose end cannot be read, is not shown.
    notice: notice.safeParse(of('notice')).data ?? DEFAULTS.notice,
    look: {
      palette: key(look.shape.palette, of('look'), 'palette', DEFAULTS.look.palette),
      theme: key(look.shape.theme, of('look'), 'theme', DEFAULTS.look.theme),
    },
    plans: {
      // Only the plain word `true` switches it on.
      required: key(on, of('plans'), 'required', false),
      freeDays: key(plans.shape.freeDays, of('plans'), 'freeDays', DEFAULTS.plans.freeDays),
    },
  }
}
