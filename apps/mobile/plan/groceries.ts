import type { Basket, Grocery, Plan } from '../../../packages/contracts/plan.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { append, button, checking, el, language, link, local, picture, sheet, t } from '../ui.ts'
import { amount, peso, toBuy } from './words.ts'

export type Change = { ingredientId: string; home?: boolean; price?: number | null }
type Options = { cards: () => RecipeCard[]; change: (change: Change) => void }
const day = (date: string) =>
  new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(date),
  )
const noPrice = () => t('no price yet', 'wala pang presyo', 'ancora senza prezzo')
const atHome = () => t('at home', 'nasa bahay', 'in casa')

/** The shopping list for the dish in front, or for the whole day once a menu is chosen. */
export function groceries({ cards, change }: Options) {
  const heading = el('h2', '', t('Shopping list', 'Listahan ng bibilhin', 'Lista della spesa'))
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
      t(
        `Your price for ${per}, in pesos`,
        `Presyo mo sa ${per}, sa piso`,
        `Il tuo prezzo per ${per}, in pesos`,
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
            ? t(
                `${peso(line.price.amount_minor)} for ${per}`,
                `${peso(line.price.amount_minor)} sa ${per}`,
                `${peso(line.price.amount_minor)} per ${per}`,
              )
            : noPrice(),
        ),
      source && el('p', 'quiet', link(source.url, source.title), `, ${day(source.date)}`),
      line.source === 'own' &&
        el(
          'p',
          'quiet',
          t(
            'This is the price you typed.',
            'Ito ang presyong inilagay mo.',
            'Questo è il prezzo che hai scritto.',
          ),
        ),
      line.buy &&
        el(
          'label',
          'plan-row',
          el('span', '', t(`What you pay for ${per}`, `Bayad mo sa ${per}`, `Quanto paghi per ${per}`)),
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
    update(basket: Basket | null, plan: Plan, whole: boolean) {
      root.hidden = !basket
      if (!basket) return
      sources = plan.sources
      heading.textContent = whole
        ? t('Shopping list for the day', 'Listahan para sa buong araw', 'Lista della spesa per la giornata')
        : t('Shopping list', 'Listahan ng bibilhin', 'Lista della spesa')
      list.replaceChildren(...basket.groceries.filter((line) => line.buy).map(row))
      const short = basket.left_minor < 0
      sums.replaceChildren(
        ...sum(t('At the till', 'Sa kahera', 'Alla cassa'), peso(basket.total_minor), 'total'),
        ...sum(
          t('Used in the cooking', 'Magagamit sa pagluluto', 'Usato in cucina'),
          peso(basket.used_minor),
        ),
        ...sum(
          short ? t('Short by', 'Kulang ng', 'Mancano') : t('Left', 'Matitira', 'Restano'),
          peso(Math.abs(basket.left_minor)),
          short ? 'short' : '',
        ),
        ...(basket.unpriced
          ? sum(t('Without a price', 'Walang presyo', 'Senza prezzo'), String(basket.unpriced), 'short')
          : []),
      )
      const listed = Object.values(plan.sources).map(({ url, title, date }) =>
        el('li', '', link(url, title), `, ${day(date)}`),
      )
      where.replaceChildren(
        el(
          'summary',
          '',
          t('Where these prices come from', 'Saan galing ang mga presyo', 'Da dove vengono i prezzi'),
        ),
        el(
          'p',
          'quiet',
          t(
            `Estimates for ${local(plan.area)} from published price lists. Your market, the day and the brand will differ. You pay for whole packs, so the till is more than the cooking uses.`,
            `Tantiya para sa ${local(plan.area)} mula sa mga inilathalang listahan ng presyo. Mag-iiba sa palengke mo, sa araw at sa tatak. Buong pakete ang binabayaran, kaya mas malaki ang sa kahera kaysa sa magagamit.`,
            `Stime per ${local(plan.area)} da listini pubblicati. Mercato, giorno e marca cambiano. Si pagano confezioni intere, quindi alla cassa si spende più di quanto si usa.`,
          ),
        ),
        el('ul', 'quiet', ...listed),
      )
    },
  }
}
