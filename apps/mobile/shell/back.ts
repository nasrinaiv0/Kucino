import { ArrowLeft } from '../icons.ts'
import { el, icon } from '../ui.ts'
import { glass } from './material.ts'

/** A page to go back to, and what it is called. */
export type Way = { name: string; href: string }
/** The round arrow over the picture at the top of a page, named after the place it leads to. */
export function backLink(href: string, name: string) {
  const back = glass(el('a', 'circle back', icon(ArrowLeft, 21)))
  back.href = href
  back.setAttribute('aria-label', name)
  return back
}
