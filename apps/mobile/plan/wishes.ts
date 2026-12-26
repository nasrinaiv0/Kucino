/** What Kucino says about favourites and macros, in answer to a typed line that named them. */
import type { Plan } from '../../../packages/contracts/plan.ts'
import { familyOf } from '../meats/family.ts'
import { fill, t, writing } from '../ui.ts'
import { listed, quoted } from './words.ts'

/** A dish is a favourite whatever its version, as the server counts it. */
const shared = (id: string) => (id.startsWith('dish_') ? `dish_${familyOf(id.slice(5))}` : id)

export function wishLines({ understood: read, request, dishes }: Plan): string[] {
  if (!read) return []
  const lines: string[] = []
  const shown = new Set(dishes.flatMap(({ liked = [] }: { liked?: string[] }) => liked))
  const like = read.like ?? []
  const here = like.filter(({ ids }) => ids.some((id) => shown.has(shared(id))))
  // A favourite dish in front needs no words. A favourite food is why the first dish is first.
  const foods = here.filter(({ ids }) => !ids.some((id) => id.startsWith('dish_')))
  if (foods.length && request.sort === 'value')
    lines.push(
      fill(
        t(
          'Dishes with {foods} come first.',
          'Nauuna ang mga putaheng may {foods}.',
          'Prima i piatti con {foods}.',
        ),
        { foods: listed(foods.map(({ word }) => word)) },
      ),
    )
  const absent = [
    ...like.filter((one) => !here.includes(one)).map(({ word }) => word),
    ...(read.missing ?? []),
  ]
  if (absent.length)
    lines.push(
      fill(
        t(
          'No dish with {foods} here yet.',
          'Wala pang putaheng may {foods} dito.',
          'Ancora nessun piatto con {foods} qui.',
        ),
        { foods: new Intl.ListFormat(writing, { type: 'disjunction' }).format(absent.map(quoted)) },
      ),
    )
  if (read.balance === true && request.sort === 'value')
    lines.push(
      t(
        'Dishes closest to balanced come first. These are estimates.',
        'Nauuna ang mga pinakamalapit sa balanse. Mga tantiya ito.',
        'Prima i piatti più vicini all’equilibrio. Sono stime.',
      ),
    )
  if (read.balance === false)
    lines.push(
      t(
        'OK. Balanced macros is off.',
        'Sige. Naka-off na ang balanseng macros.',
        'Va bene. I macro equilibrati sono disattivati.',
      ),
    )
  return lines
}
