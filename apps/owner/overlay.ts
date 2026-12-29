import type { Glyph } from '../mobile/icons.ts'
import { Ellipsis, X } from '../mobile/icons.ts'
import { button, type Child, el, icon, round } from './dom.ts'

/** What lies over the page: a sheet with one question, and the menu of a few further things. */
let open: { close: () => void } | null = null
export const closeSheet = () => open?.close()

export type Sheet = { node: HTMLDialogElement; body: HTMLElement; foot: HTMLElement; close: () => void }
/** From below on a phone, in the middle of a larger screen. Escape, the cross and the page behind close it. */
export function sheet(title: string, kind = '', gone: () => void = () => {}): Sheet {
  closeSheet()
  const heading = el('h2', '', title)
  heading.id = 'sheet-title'
  const body = el('div', 'sheet-body')
  const foot = el('div', 'sheet-foot')
  const close = () => node.close()
  const panel = el(
    'div',
    'sheet-panel',
    el('header', 'sheet-head', heading, round('Close', X, close)),
    body,
    foot,
  )
  const node = el('dialog', `sheet ${kind}`, panel)
  node.setAttribute('aria-labelledby', heading.id)
  node.addEventListener('click', (event) => {
    if (event.target === node) close()
  })
  node.addEventListener('close', () => {
    open = null
    node.remove()
    gone()
  })
  document.body.append(node)
  node.showModal()
  open = { close }
  return { node, body, foot, close }
}

type Item = { name: string; glyph: Glyph; go: () => void; grave?: boolean }
/** The menu behind one round button. It closes by itself once something else is pressed. */
export function menu(title: string, items: readonly Item[], glyph: Glyph = Ellipsis, head?: Child) {
  const list = el('div', 'menu-list', head)
  list.hidden = true
  const show = (on: boolean) => {
    list.hidden = !on
    opener.setAttribute('aria-expanded', String(on))
  }
  const opener = round(title, glyph, () => show(list.hidden === true))
  opener.setAttribute('aria-expanded', 'false')
  for (const { name, glyph: mark, go, grave } of items) {
    const item = button(grave ? 'menu-item grave' : 'menu-item', () => {
      show(false)
      opener.focus()
      go()
    })
    item.append(icon(mark, 20), name)
    list.append(item)
  }
  const node = el('div', 'menu', opener, list)
  node.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || list.hidden) return
    show(false)
    opener.focus()
  })
  node.addEventListener('focusout', (event) => {
    if (event.relatedTarget instanceof Node && !node.contains(event.relatedTarget)) show(false)
  })
  const outside = (event: Event) => {
    if (!node.isConnected) document.removeEventListener('pointerdown', outside)
    else if (event.target instanceof Node && !node.contains(event.target)) show(false)
  }
  // Only once it is on the page: until then the menu would take itself for gone.
  queueMicrotask(() => setTimeout(() => document.addEventListener('pointerdown', outside)))
  return node
}
