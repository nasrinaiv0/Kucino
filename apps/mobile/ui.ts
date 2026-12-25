import { animate } from 'motion/mini'
import type { Local, Locale } from '../../packages/contracts/cooking.ts'
import { Check, type Glyph, X } from './icons.ts'
import { draw } from './shell/draw.ts'
import { glass } from './shell/material.ts'

const languageKey = 'kucino-ui-lang'
const themeKey = 'kucino-ui-theme'
const steamKey = 'kucino-ui-steam'
type Theme = 'system' | 'light' | 'dark'
export function stored(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
export function preference(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* Private mode may prohibit persistence. */
  }
}
export function forget(key: string) {
  try {
    localStorage.removeItem(key)
  } catch {
    /* Nothing was kept where storage is closed. */
  }
}
export function preferredLocale(): Locale {
  const lang = (stored(languageKey) ?? navigator.language).split('-')[0]
  if (lang === 'it') return 'it'
  if (lang === 'fil' || lang === 'tl') return 'fil'
  return 'en'
}
export let language: Locale = preferredLocale()
export function locale(value: Locale, persist = true) {
  language = value
  document.documentElement.lang = value
  if (persist) preference(languageKey, value)
}
export function t(en: string, fil: string, it: string) {
  return language === 'it' ? it : language === 'fil' ? fil : en
}
export function local(value: Local) {
  return value[language] ?? value.en
}
const systemDark = matchMedia('(prefers-color-scheme: dark)')
function updateAppearance() {
  const root = document.documentElement
  const dark = root.dataset.theme === 'dark' || (root.dataset.theme === 'system' && systemDark.matches)
  root.dataset.appearance = dark ? 'dark' : 'light'
  // Match the native launch surfaces so the status bar never flashes another tone.
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#231610' : '#fbf7f2')
}
systemDark.addEventListener('change', updateAppearance)
export function applyTheme(theme?: Theme) {
  const active = theme ?? stored(themeKey)
  document.documentElement.dataset.theme = active === 'light' || active === 'dark' ? active : 'system'
  updateAppearance()
  if (theme) preference(themeKey, theme)
}
/** Moving vapour never stops by itself, so people need a way to stop it. */
export const steamWanted = () => stored(steamKey) !== 'off'
export function setSteam(on: boolean) {
  preference(steamKey, on ? 'on' : 'off')
  document.dispatchEvent(new Event('steam-changed'))
}
export const reduced = matchMedia('(prefers-reduced-motion: reduce)')
export const motion = () => !reduced.matches
export type Child = Node | string | undefined | null | false
export function append(node: Node, ...kids: Child[]) {
  for (const kid of kids) {
    if (kid === false || kid == null) continue
    node.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid)
  }
}
export function el<K extends keyof HTMLElementTagNameMap>(type: K, cls = '', ...kids: Child[]) {
  const node = document.createElement(type)
  node.className = cls
  append(node, ...kids)
  return node
}
export type { Glyph }
export const icon = (glyph: Glyph, size = 21) => draw(glyph, size)
export function button(
  cls: string,
  label: string | null,
  onclick: (event: MouseEvent) => void,
  ...kids: Child[]
) {
  const node = el('button', cls, ...kids)
  node.type = 'button'
  if (label !== null) {
    node.setAttribute('aria-label', label)
    node.title = label
  }
  node.addEventListener('click', onclick)
  return node
}
export function action(label: string, glyph: Glyph, onclick: (event: MouseEvent) => void, cls = 'primary') {
  return button(cls, label, onclick, icon(glyph), el('span', '', label))
}
/** One idea per line makes a method easier to follow while cooking. Wording is unchanged. */
export function sentences(text: string) {
  const parts = new Intl.Segmenter(language, { granularity: 'sentence' }).segment(text)
  return Array.from(parts, (part) => part.segment.trim()).filter(Boolean)
}
export function pressed(node: HTMLElement, on: boolean) {
  node.setAttribute('aria-pressed', String(on))
}
export function checking(label: string, checked: boolean, onchange: (value: boolean) => void) {
  const input = el('input', '')
  input.type = 'checkbox'
  input.setAttribute('aria-label', label)
  input.checked = checked
  input.addEventListener('change', () => onchange(input.checked))
  return el('label', 'checkbox', input, el('span', '', icon(Check, 15)))
}
export function link(href: string, text: string) {
  const anchor = el('a', 'source', text)
  anchor.href = href
  anchor.rel = 'noreferrer external'
  return anchor
}
export function picture(src: string, alt = '', cls = '') {
  const img = el('img', cls)
  img.alt = alt
  img.draggable = false
  img.decoding = 'async'
  img.addEventListener('error', () => {
    img.hidden = true
  })
  img.src = src
  return img
}
export function showInList(node: HTMLElement, scroll: HTMLElement) {
  const row = node.getBoundingClientRect(),
    panel = scroll.getBoundingClientRect()
  // Stay clear of the sticky section switcher above and the action dock below.
  if (row.y < panel.y + 68 || row.bottom > panel.bottom - 88)
    scroll.scrollTo({
      top: Math.max(0, scroll.scrollTop + row.y - panel.y - 76),
      behavior: motion() ? 'smooth' : 'instant',
    })
}
export function alertText() {
  return t('Please try again.', 'Subukang muli.', 'Riprova.')
}
const toast = el('div', 'toast')
toast.setAttribute('role', 'status')
let timer = 0
export function announce(message: string) {
  if (!toast.isConnected) document.body.append(toast)
  const target = document.querySelector('dialog[open]') ?? document.body
  if (target !== toast.parentElement) target.appendChild(toast)
  toast.textContent = message
  toast.classList.add('visible')
  clearTimeout(timer)
  timer = window.setTimeout(() => toast.classList.remove('visible'), 3600)
}
export function notice() {
  return t('Unavailable', 'Hindi magagamit', 'Non disponibile')
}

type Sheet = {
  dialog: HTMLDialogElement
  panel: HTMLElement
  body: HTMLElement
  close: () => void
  title: HTMLElement
  setCleanup: (cb: () => void) => void
}
let current: Sheet | null = null
export function modalOpen() {
  return current !== null
}
export function dismissSheet() {
  if (current) current.close()
}
export function sheet(title: string, kind = '', onClose?: () => void): Sheet {
  const dialog = el('dialog', `sheet ${kind}`)
  const body = el('div', 'sheet-body')
  const heading = el('h2', '', title)
  heading.id = 'sheet-title'
  const back = button('circle close', t('Close', 'Isara', 'Chiudi'), () => close(), icon(X, 19))
  const grip = el('div', 'grip', el('span'))
  const header = el('header', 'sheet-header', heading, back)
  const panel = glass(el('section', 'sheet-panel', grip, header, body))
  dialog.setAttribute('aria-labelledby', heading.id)
  dialog.append(panel)
  let cleanup: () => void = () => {}
  const restore = document.activeElement
  let closed = false
  function end() {
    if (closed) return
    closed = true
    cleanup()
    dialog.close()
    dialog.remove()
    if (current?.dialog === dialog) current = null
    window.removeEventListener('popstate', pop)
    if (restore instanceof HTMLElement && restore.isConnected) restore.focus({ preventScroll: true })
    document.dispatchEvent(new Event('sheet-closed'))
    onClose?.()
  }
  function pop() {
    end()
  }
  function close() {
    if (closed) return
    const returnToPage = history.state?.sheet
    end()
    if (returnToPage) history.back()
  }
  if (current) throw new Error('A sheet is already presented')
  const api = {
    dialog,
    body,
    panel,
    title: heading,
    close,
    setCleanup: (cb: () => void) => {
      cleanup = cb
    },
  }
  current = api
  history.pushState({ sheet: true }, '', location.href)
  window.addEventListener('popstate', pop)
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault()
    close()
  })
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) close()
  })
  let start = 0,
    drag = 0
  grip.onpointerdown = (e) => {
    grip.setPointerCapture(e.pointerId)
    start = e.clientY
    drag = 0
  }
  grip.onpointermove = (e) => {
    if (!grip.hasPointerCapture(e.pointerId)) return
    drag = Math.max(0, e.clientY - start)
    if (motion()) panel.style.transform = `translateY(${drag}px)`
  }
  grip.onpointercancel = () => {
    panel.style.transform = ''
  }
  grip.onpointerup = () => {
    if (drag > 88) {
      close()
      return
    }
    panel.style.transform = ''
    if (motion() && drag)
      animate(
        panel,
        { transform: [`translateY(${drag}px)`, 'translateY(0px)'] },
        { duration: 0.24, ease: [0.18, 0.86, 0.28, 1] },
      )
  }
  document.body.append(dialog)
  dialog.showModal()
  document.dispatchEvent(new Event('sheet-open'))
  if (motion())
    animate(
      panel,
      // Moves without fading, because glass cannot be seen through a fade.
      { transform: ['translateY(min(100%, 60dvh))', 'translateY(0%)'] },
      { duration: 0.42, ease: [0.16, 1, 0.3, 1] },
    )
  return api
}
export type { Sheet }
