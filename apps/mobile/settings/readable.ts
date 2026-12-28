/**
 * The copy as a page a person can read: what they told Kucino and their dishes by name, in
 * plain lines, and at its end the exact data (copy.ts). One file that opens by a tap. It is in
 * English, like the exact data. Nothing here touches the page, so it is tested alone.
 */
import { answersFrom } from '../diet/kept.ts'
import { readMeals, readSaves } from '../kept.ts'
import { isRecord } from '../plan/checks.ts'
import { readWeek } from '../week/days.ts'
import { type CopyParts, copyOf, copyText } from './copy.ts'

export type Part = { title: string; lines: string[] }
/** The name of a dish by its number in the collection. One that is not known keeps its number. */
export type Named = (recipeId: string) => string
export const EXACT = 'The exact data'
const EATS = { any: 'Anything', vegetarian: 'Vegetarian', halal: 'Halal' }
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
const or = (lines: string[], none: string) => (lines.length ? lines : [none])
const parsed = (raw: string | undefined): unknown => {
  try {
    return JSON.parse(raw ?? 'null')
  } catch {
    return null
  }
}
function country(code: string) {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code
  } catch {
    return code
  }
}
/** The dishes in a list the server or the offline copy gave, whatever else each entry holds. */
function dishes(list: unknown, named: Named) {
  if (!Array.isArray(list)) return []
  return list.flatMap((one) => {
    const recipe = isRecord(one) && isRecord(one.snapshot) ? one.snapshot.recipe : one
    const id = isRecord(recipe) ? (recipe.recipeId ?? recipe.id) : null
    return typeof id === 'string' ? [named(id)] : []
  })
}
/** The copy in parts, each a heading and short lines. */
export function copyParts(parts: CopyParts, named: Named): Part[] {
  const { kept, server, made } = parts
  const told = answersFrom(kept['kucino-diet'] ?? null)
  const food = parsed(kept['kucino-food'])
  const allergies = isRecord(food) && Array.isArray(food.allergies) ? food.allergies : []
  const loved = Object.entries(readSaves(kept['kucino-loved'], made.getTime()).items)
  const cooked = readMeals(kept['kucino-cooked'] ?? null)
  const week = Object.entries(readWeek(kept['kucino-week'] ?? null, made))
  const mine: Part[] = [
    { title: 'How you eat', lines: [told ? EATS[told.eat] : 'Not answered'] },
    {
      title: 'Allergies',
      lines: or(
        allergies.filter((one) => typeof one === 'string').map((one) => String(one).replaceAll('_', ' ')),
        'None chosen',
      ),
    },
    { title: 'Countries you love', lines: or((told?.countries ?? []).map(country), 'All countries') },
    {
      title: 'Dishes you love',
      lines: or(
        loved.flatMap(([id, { on }]) => (on ? [named(id)] : [])),
        'None',
      ),
    },
    {
      title: 'Dishes you cooked',
      lines: or(
        cooked.map((meal) => `${named(meal.recipeId)}, ${day.format(meal.completedAt)}`),
        'None',
      ),
    },
    {
      title: 'Planner',
      lines: or(
        week.flatMap(([date, menu]) =>
          Object.entries(menu).map(([meal, id]) => `${date}, ${meal}: ${named(id)}`),
        ),
        'Nothing planned',
      ),
    },
  ]
  const theirs: Part = {
    title: 'On Kucino’s server',
    lines: server
      ? [
          `Your random number: ${server.number}`,
          `Dishes you love: ${or(dishes(server.hearts, named), 'none').join(', ')}`,
          `Dishes you cooked: ${or(dishes(server.cooked, named), 'none').join(', ')}`,
          `Cooking in progress: ${or(dishes(server.cooking, named), 'none').join(', ')}`,
        ]
      : ['Kucino’s server could not be reached when this copy was made.'],
  }
  return [...mine, theirs, { title: 'Not in this file', lines: copyOf(parts).notInThisFile }]
}
const about = ({ made, release }: CopyParts) =>
  `Made on ${day.format(made)} with ${release}. It was made on your device and sent to nobody.`
const safe = (text: string) =>
  text.replace(/[&<>"]/g, (mark) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[mark] ?? mark)
const STYLE =
  'body{font:17px/1.5 system-ui,sans-serif;max-width:40rem;margin:0 auto;padding:1.2rem;color:#222;background:#fbf7ef}' +
  'h1{font-size:1.7rem}h2{font-size:1.15rem;margin:1.6rem 0 .3rem}ul{margin:0;padding-left:1.2rem}' +
  'pre{overflow:auto;font-size:.8rem;padding:1rem;border-radius:12px;background:#efe9dc}'

/** The whole copy as one page. The exact data stands at its end, in `<pre id="exact">`. */
export function copyPage(parts: CopyParts, named: Named) {
  const body = copyParts(parts, named)
    .map(
      ({ title, lines }) =>
        `<h2>${safe(title)}</h2>\n<ul>\n${lines.map((line) => `<li>${safe(line)}</li>`).join('\n')}\n</ul>`,
    )
    .join('\n')
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<title>Your Kucino data</title>',
    `<style>${STYLE}</style>`,
    '<h1>Your Kucino data</h1>',
    `<p>${safe(about(parts))}</p>`,
    body,
    `<h2>${EXACT}</h2>`,
    '<p>Everything above once more, as Kucino keeps it.</p>',
    `<pre id="exact">${safe(copyText(parts))}</pre>`,
    '</html>',
    '',
  ].join('\n')
}
/** The same as plain text, for a device that can neither save nor share a file. */
export function copyPlain(parts: CopyParts, named: Named) {
  const body = copyParts(parts, named).map(
    ({ title, lines }) => `${title}\n${lines.map((line) => `- ${line}`).join('\n')}`,
  )
  return ['Your Kucino data', about(parts), ...body, `${EXACT}\n${copyText(parts)}`].join('\n\n')
}
