import type { Glyph } from '../icons.ts'
import { button, el, icon } from '../ui.ts'

/** A round picture with one word under it, for a thing done while the hands are busy. */
export function tool(glyph: Glyph, label: string, onclick: () => void) {
  return button('tool', null, onclick, el('span', 'tool-face', icon(glyph, 24)), el('span', '', label))
}
/** Changes the picture and the word of a tool that does more than one thing. */
export function retool(node: HTMLElement, glyph: Glyph, label: string) {
  node.replaceChildren(el('span', 'tool-face', icon(glyph, 24)), el('span', '', label))
}
