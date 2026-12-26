import type { Grocery, Plan, Shop, Source } from '../../../packages/contracts/plan.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { append, button, checking, el, fill, link, local, picture, pieces, sheet, t, writing } from '../ui.ts'
import type { Wish } from './wish.ts'
import { amount, peso, toBuy } from './words.ts'

export type Change = { ingredientId: string; home?: boolean; price?: number | null }
type Paid = Pick<Wish, 'home' | 'prices'>
/** What is at home and what things cost, after one change. `known` is what the server assumed. */
export function edited(paid: Paid, known: string[], { ingredientId, home, price }: Change): Paid {
  const kept = paid.home ?? known
  const prices = { ...paid.prices }
  if (price === null) delete prices[ingredientId]
  else if (price !== undefined) prices[ingredientId] = price
  if (home === undefined) return { home: kept, prices }
  const others = kept.filter((id) => id !== ingredientId)
  return { home: home ? [...others, ingredientId] : others, prices }
}
type Options = { cards: () => RecipeCard[]; change: (change: Change) => void }
const day = (date: string) =>
  new Intl.DateTimeFormat(writing, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(date))
const noPrice = () => t('no price yet', 'wala pang presyo', 'ancora senza prezzo')
const atHome = () => t('at home', 'nasa bahay', 'in casa')
/** A price list by name, with the day it was published. The name is the link. */
const cited = ({ url, title, date }: Source) =>
  pieces<Node | string>(t('{source}, {date}', '{source}, {date}', '{source}, {date}'), {
    source: link(url, title),
    date: day(date),
  })

type About = Pick<Plan, 'sources' | 'area'> & { title: string }
/** One shopping list: for the dish in front, for a day, or for a week. */
export function groceries({ cards, change }: Options) {
  const heading = el('h2', '')
  const list = el('ul', 'shop')
  const sums = el('dl', 'sums')
  const where = el('details', 'plan-sources')
  const root = el('section', 'plan-shop', heading, list, sums, where)
  let sources: Plan['sources'] = {}
  // Each ingredient's own 3D still, from whichever dish in the collection uses it.
  const thumb = (id: string) => {
    for (const card of cards()) {
      const found = card.thumbnails[card.ingredients.findIndex((line) => line.ingredientId === id)]
      if (found) return picture(found.url, '', 'model')
    }
    return null
  }
  function cost(line: Grocery) {
    if (line.home) return atHome()
    if (line.cost_minor === null) return noPrice()
    return line.cost_minor ? peso(line.cost_minor) : ''
  }
  function open(line: Grocery) {
    let home = line.home
    let price: number | null | undefined
    const panel = sheet(local(line.name), 'plan-sheet', () => {
      const edit: Change = { ingredientId: line.ingredientId }
      if (home !== line.home) edit.home = home
      if (price !== undefined) edit.price = price
      if ('home' in edit || 'price' in edit) change(edit)
    })
    const fact = (label: string, value: string) =>
      el('div', 'plan-row', el('span', '', label), el('strong', '', value))
    const source = line.source && line.source !== 'own' ? sources[line.source] : null
    const per = line.buy ? amount(line.buy.per, line.buy.unit) : ''
    const field = el('input', 'step-value')
    field.inputMode = 'decimal'
    field.autocomplete = 'off'
    field.placeholder = '₱'
    field.setAttribute(
      'aria-label',
      fill(
        t(
          'Your price for {size}, in pesos',
          'Presyo mo sa {size}, sa piso',
          'Il tuo prezzo per {size}, in pesos',
        ),
        { size: per },
      ),
    )
    if (line.source === 'own' && line.price) field.value = String(line.price.amount_minor / 100)
    field.addEventListener('change', () => {
      const value = Number(field.value.replace(/[^\d.]/g, ''))
      price = field.value.trim() && Number.isFinite(value) ? Math.round(value * 100) : null
    })
    const have = el(
      'div',
      'plan-row',
      el('span', '', t('I already have this', 'Mayroon na ako nito', 'Ce l’ho già')),
      checking(t('I already have this', 'Mayroon na ako nito', 'Ce l’ho già'), home, (on) => {
        home = on
      }),
    )
    append(
      panel.body,
      fact(t('The recipe uses', 'Gamit sa resipe', 'La ricetta usa'), line.needs.join(', ')),
      line.buy && fact(t('To buy', 'Bibilhin', 'Da comprare'), toBuy(line)),
      line.buy &&
        fact(
          t('Price', 'Presyo', 'Prezzo'),
          line.price
            ? fill(t('{price} for {size}', '{price} sa {size}', '{price} per {size}'), {
                price: peso(line.price.amount_minor),
                size: per,
              })
            : noPrice(),
        ),
      source && el('p', 'quiet', ...cited(source)),
      line.source === 'own' &&
        el('p', 'quiet', t('Your own price.', 'Sarili mong presyo.', 'Il tuo prezzo.')),
      line.buy &&
        el(
          'label',
          'plan-row',
          el(
            'span',
            '',
            fill(t('Your price for {size}', 'Presyo mo sa {size}', 'Il tuo prezzo per {size}'), {
              size: per,
            }),
          ),
          field,
        ),
      line.buy && have,
      button('primary', null, () => panel.close(), t('Done', 'Tapos', 'Fatto')),
    )
  }
  function row(line: Grocery) {
    const label = el(
      'span',
      'row-text',
      el('strong', '', local(line.name)),
      el('small', '', toBuy(line) || line.needs.join(', ')),
    )
    const value = el('span', 'shop-cost', cost(line))
    value.dataset.kind = line.home ? 'home' : line.cost_minor === null ? 'open' : 'known'
    return el(
      'li',
      '',
      button(
        'shop-row',
        null,
        () => open(line),
        el('span', 'shop-photo', thumb(line.ingredientId)),
        label,
        value,
      ),
    )
  }
  const sum = (label: string, value: string, cls = '') => [el('dt', cls, label), el('dd', cls, value)]
  return {
    root,
    /** Without a budget there is nothing left over to speak of. */
    update(basket: Shop | null, { title, sources: from, area }: About) {
      root.hidden = !basket
      if (!basket) return
      sources = from
      heading.textContent = title
      list.replaceChildren(...basket.groceries.filter((line) => line.buy).map(row))
      const left = basket.left_minor ?? 0
      const short = left < 0
      sums.replaceChildren(
        ...sum(t('To pay', 'Babayaran', 'Da pagare'), peso(basket.total_minor), 'total'),
        ...(basket.left_minor === null
          ? []
          : sum(
              // Each label stands by itself beside its amount, so it reads in any word order.
              short
                ? t('Over budget', 'Sobra sa badyet', 'Oltre il budget')
                : t('Left over', 'Tira', 'Resto'),
              peso(Math.abs(left)),
              short ? 'short' : '',
            )),
        ...(basket.unpriced
          ? sum(t('Prices missing', 'Walang presyo', 'Prezzi mancanti'), String(basket.unpriced), 'short')
          : []),
      )
      const listed = Object.values(from).map((source) => el('li', '', ...cited(source)))
      where.replaceChildren(
        el('summary', '', t('About the prices', 'Tungkol sa presyo', 'Sui prezzi')),
        el(
          'p',
          'quiet',
          fill(
            t(
              'Estimates for {area}. Your market will differ. You pay for whole packs.',
              'Tantiya para sa {area}. Mag-iiba sa palengke mo. Buong pakete ang binabayaran.',
              'Stime per {area}. Al tuo mercato cambiano. Si pagano confezioni intere.',
            ),
            { area: local(area) },
          ),
        ),
        el(
          'p',
          'quiet',
          fill(
            t(
              'The cooking uses {used} of it.',
              '{used} nito ang magagamit sa pagluluto.',
              'In cucina se ne usano {used}.',
            ),
            { used: peso(basket.used_minor) },
          ),
        ),
        el('ul', 'quiet', ...listed),
      )
    },
  }
}
