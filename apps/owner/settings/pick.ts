import { ask } from '../api.ts'
import { same, toggled } from '../changes.ts'
import { announce, bones, busy, button, el, empty, isBusy, line } from '../dom.ts'
import { field } from '../fields.ts'
import { sheet } from '../overlay.ts'
import * as reads from '../reads.ts'
import { count, TROUBLE } from '../words.ts'
import { chosenRows, foundRow } from './dish-rows.ts'
import type { List } from './dishes.ts'
import { found } from './find.ts'
import type { Keeper } from './keep.ts'

/** So many at first, and so many more with each press. */
const PAGE = 40

/** One list of dishes: what is in it, the whole menu to pick from, and one button once it changed. */
export function pickSheet(list: List, keeper: Keeper<'dishes'>, changed: () => void) {
  const { node, body, foot, close } = sheet(list.name, 'tall', changed)
  let mine: readonly string[] = keeper.value[list.key]
  let menu: readonly reads.Dish[] = []
  let most = PAGE
  const search = field('Search the menu', 'search', { placeholder: 'Search the menu', autocomplete: 'off' })
  search.node.classList.add('search')
  const chosen = el('div', 'chosen')
  const all = el('div', 'found')
  const said = line('said')
  const save = button('main', () => void write(), 'Save')
  const nameOf = (id: string) => menu.find((dish) => dish.id === id)?.name ?? id

  async function write() {
    if (isBusy(save)) return
    const saved = await busy(save, keeper.save({ ...keeper.value, [list.key]: [...mine] }))
    if (saved.kind === 'saved') {
      close()
      announce(`${list.name}: saved.`)
      return
    }
    said.textContent =
      saved.kind === 'refused'
        ? TROUBLE[saved.code]
        : `This was changed somewhere else. There now: ${keeper.value[list.key].map(nameOf).join(', ') || 'no dishes'}. What you chose is still here.`
    draw()
  }
  function put(next: readonly string[]) {
    if (next.length > list.most) {
      said.textContent = `At most ${list.most} dishes fit here. Take one out first.`
      return
    }
    said.textContent = ''
    mine = next
    draw()
  }
  function draw() {
    const query = search.input.value
    const hits = found(menu, query)
    save.hidden = same(mine, keeper.value[list.key])
    chosen.hidden = query.trim() !== '' || !mine.length
    chosen.replaceChildren(
      el('h3', '', count(mine.length, 'dish', 'dishes')),
      chosenRows(mine, { nameOf, ordered: list.ordered, put }),
    )
    const rows = hits
      .slice(0, most)
      .map((dish) => foundRow(dish, mine.includes(dish.id), () => put(toggled(mine, dish.id))))
    const more = button(
      'soft',
      () => {
        most += PAGE
        draw()
      },
      'Show more',
    )
    const nothing = empty('No such dish', 'Try a shorter part of its name.')
    // Drawn anew with every press, so the row that was pressed gets its focus back.
    const pressed = document.activeElement
    const at =
      pressed instanceof HTMLButtonElement ? [...all.querySelectorAll('button')].indexOf(pressed) : -1
    all.replaceChildren(
      el('h3', '', 'The menu'),
      ...(hits.length ? [el('ul', 'list', ...rows.map((row) => el('li', '', row)))] : [nothing]),
      ...(hits.length > most ? [more] : []),
    )
    if (at >= 0) all.querySelectorAll('button')[at]?.focus({ preventScroll: true })
  }
  async function begin() {
    all.replaceChildren(bones('dish', 8))
    const answer = await ask(reads.dishes, 'dishes')
    if (!node.isConnected) return
    if (answer.kind === 'refused') {
      all.replaceChildren(
        empty('Nothing came', TROUBLE[answer.code], { name: 'Try again', go: () => void begin() }),
      )
      return
    }
    menu = answer.value.dishes.toSorted((a, b) => a.name.localeCompare(b.name))
    draw()
  }
  search.input.addEventListener('input', () => {
    most = PAGE
    draw()
    body.scrollTop = 0
  })
  save.hidden = true
  body.append(search.node, chosen, all)
  foot.append(said, save)
  chosen.hidden = true
  void begin()
}
