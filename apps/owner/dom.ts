import type { Glyph } from '../mobile/icons.ts'
import { draw } from '../mobile/shell/draw.ts'

/** The few things every page is made of. Text goes in as text, never as markup. */
export type Child = Node | string | null | undefined | false
export function append(node: Node, ...kids: Child[]) {
  for (const kid of kids)
    if (kid !== null && kid !== undefined && kid !== false)
      node.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid)
}
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: Child[]) {
  const node = document.createElement(tag)
  if (cls) node.className = cls
  append(node, ...kids)
  return node
}
export const icon = (glyph: Glyph, size = 22) => draw(glyph, size)
export function button(cls: string, onclick: () => void, ...kids: Child[]) {
  const node = el('button', cls, ...kids)
  node.type = 'button'
  node.addEventListener('click', onclick)
  return node
}
/** A button that is only an icon, with its name for whoever cannot see it. */
export function round(name: string, glyph: Glyph, onclick: () => void) {
  const node = button('round', onclick, icon(glyph))
  node.setAttribute('aria-label', name)
  node.title = name
  return node
}
export function heading(text: string) {
  const node = el('h1', '', text)
  node.tabIndex = -1
  return node
}
/** One line that is read out when it changes. Empty, it takes no room. */
export function line(cls = 'said') {
  const node = el('p', cls)
  node.setAttribute('role', 'status')
  return node
}
/** A group of rows under its name. */
export function group(name: string, ...kids: Child[]) {
  const node = el('section', 'group', el('h2', '', name), ...kids)
  node.setAttribute('aria-label', name)
  return node
}
/** Grey shapes as large as what is about to come. */
export function bones(kind: string, many: number) {
  const node = el('div', 'bones', ...Array.from({ length: many }, () => el('div', `bone ${kind}`)))
  node.setAttribute('aria-hidden', 'true')
  return node
}
/** Nothing here, or nothing came: a few words, and one thing to do about it. */
export function empty(title: string, text: string, act?: { name: string; go: () => void }) {
  return el(
    'div',
    'empty',
    el('p', 'empty-title', title),
    el('p', 'quiet', text),
    act && button('soft', act.go, act.name),
  )
}
/** While something is on its way its button cannot be pressed again. */
export async function busy<T>(node: HTMLButtonElement, work: Promise<T>) {
  node.setAttribute('aria-disabled', 'true')
  return work.finally(() => node.removeAttribute('aria-disabled'))
}
export const isBusy = (node: HTMLButtonElement) => node.getAttribute('aria-disabled') === 'true'

const toast = line('toast')
let timer = 0
/** Something was done. Said for a few seconds, over the page. */
export function announce(text: string) {
  if (!toast.isConnected) document.body.append(toast)
  toast.textContent = text
  toast.classList.add('shown')
  clearTimeout(timer)
  timer = window.setTimeout(() => toast.classList.remove('shown'), 4500)
}
export function copied(text: string) {
  return navigator.clipboard.writeText(text).then(
    () => true,
    () => false,
  )
}
