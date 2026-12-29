import { animate } from 'motion/mini'
import type { Local, Locale } from '../../packages/contracts/cooking.ts'
import { ArrowLeft, ArrowRight, Check, type Glyph, X } from './icons.ts'
import { draw } from './shell/draw.ts'
import { glass } from './shell/material.ts'
import { closest, formatTag, TONGUES, type Tongue, WRITTEN } from './shell/tongues.ts'
import { fill, pieces, type Words, wordsFor } from './shell/words.ts'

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
declare const __TONGUES__: string[]
const device = () => navigator.languages ?? [navigator.language]
/** The languages on offer: the three written ones, and each one whose words came with the build. */
const translated = typeof __TONGUES__ === 'undefined' ? [] : __TONGUES__
export const offered = TONGUES.filter(({ tag }) => WRITTEN.includes(tag) || translated.includes(tag))
/** Recipes are written in three languages. Every other language reads them in English. */
const recipesIn = (tag: string): Locale => (tag === 'it' ? 'it' : tag === 'fil' ? 'fil' : 'en')
let chosen: Tongue = closest([stored(languageKey) ?? '', ...device()], offered)
let words: Words | null = null
let turn = 0
/** The language the app is read in. */
export let tongue = chosen.tag
/** The language recipes are read in, which the server knows. */
export let language: Locale = recipesIn(chosen.tag)
/** How numbers, dates and lists are written: the app's language, in the device's region. */
export let writing = formatTag(chosen, device())
export const preferredLocale = (): Locale => language
const ENGLISH = closest(['en'], offered)
/**
 * Changes the language of the app, once that language's words are there. Says whether it did.
 * Where they cannot be had, as without a connection, a choice changes nothing and is not kept:
 * the page would stay as it is and be read out in the wrong voice. Only at the `start` English
 * stands in, and the choice stays kept for the next start. `follow` takes over what another
 * tab chose and kept.
 */
export async function speak(tag: string, how: 'choose' | 'start' | 'follow' = 'choose') {
  const mine = ++turn
  const wanted = closest([tag], offered)
  const loaded = WRITTEN.includes(wanted.tag) ? null : await wordsFor(wanted.tag)
  // A later choice made while these words were on their way wins.
  if (mine !== turn) return false
  const missing = !WRITTEN.includes(wanted.tag) && loaded === null
  if (missing && how !== 'start') return false
  const next = missing ? ENGLISH : wanted
  chosen = next
  words = loaded
  tongue = next.tag
  language = recipesIn(next.tag)
  writing = formatTag(next, device())
  document.documentElement.lang = next.tag
  document.documentElement.dir = next.rtl ? 'rtl' : 'ltr'
  if (how === 'choose') preference(languageKey, next.tag)
  return !missing
}
/** Whether the words on screen were written by a person in this language. */
export const written = () => WRITTEN.includes(tongue)
const pick = (en: string, fil: string, it: string) =>
  language === 'it' ? it : language === 'fil' ? fil : (words?.[en] ?? en)
/**
 * A text of the app in the language in use. The English text must be a plain string, written
 * out in the call, because `tools/locales.ts` reads it there to know what to translate.
 */
export function t(en: string, fil: string, it: string) {
  return pick(en, fil, it)
}
/** One text in the three written languages. */
type Texts = readonly [en: string, fil: string, it: string]
/**
 * A text about a count, such as "{n} dishes", in the form the language in use has for that
 * number. English has two forms. A language with more keeps them in its catalogue under the
 * second text followed by `#few`, `#many`, `#two` or `#zero`.
 */
export function tn(
  n: number,
  one: Texts,
  other: Texts,
  more: Readonly<Record<string, string | number>> = {},
) {
  const kind = written() ? (n === 1 ? 'one' : 'other') : new Intl.PluralRules(tongue).select(n)
  const plain = pick(...(kind === 'one' ? one : other))
  const text = kind === 'one' || kind === 'other' ? plain : (words?.[`${other[0]}#${kind}`] ?? plain)
  return fill(text, { n: new Intl.NumberFormat(writing).format(n), ...more })
}
/** A name set inside a sentence. Only the written languages are known to lower its first letter. */
export const inSentence = (name: string) => (written() ? name.toLocaleLowerCase(language) : name)
export { fill, pieces }
export function local(value: Local) {
  return value[language] ?? value.en
}
const systemDark = matchMedia('(prefers-color-scheme: dark)')
function updateAppearance() {
  const root = document.documentElement
  const dark = root.dataset.theme === 'dark' || (root.dataset.theme === 'system' && systemDark.matches)
  root.dataset.appearance = dark ? 'dark' : 'light'
  // Match the native launch surfaces so the status bar never flashes another tone.
  const paper = getComputedStyle(root).getPropertyValue('--paper').trim()
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', paper)
}
systemDark.addEventListener('change', updateAppearance)
export function applyTheme(theme?: Theme) {
  // Nothing chosen on this device: the look the owner set for everybody, which is "system" as built.
  const active = theme ?? stored(themeKey) ?? ownerLook.theme
  document.documentElement.dataset.theme = active === 'light' || active === 'dark' ? active : 'system'
  updateAppearance()
  markSteam()
  if (theme) preference(themeKey, theme)
}
/** Moving vapour never stops by itself, so people need a way to stop it. */
export const steamWanted = () => steamAllowed && stored(steamKey) !== 'off'
let steamAllowed = true
/** The owner can switch the vapour off for everybody (shell/parts.ts). */
export function allowSteam(on: boolean) {
  if (steamAllowed === on) return
  steamAllowed = on
  markSteam()
  document.dispatchEvent(new Event('steam-changed'))
}
/** The look for somebody who has not chosen one. The owner's settings may say another (shell/parts.ts). */
export const ownerLook: { palette: 'cozy' | 'mono' | 'olive'; theme: Theme } = {
  palette: 'cozy',
  theme: 'system',
}
/** The vapour of the cards is moved by the style sheet, which reads this. */
const markSteam = () => document.documentElement.toggleAttribute('data-calm', !steamWanted())
export function setSteam(on: boolean) {
  preference(steamKey, on ? 'on' : 'off')
  markSteam()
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
  const drawn = icon(glyph)
  // An arrow on a button says which way the reading goes on, so it turns with the text.
  if (glyph === ArrowLeft || glyph === ArrowRight) drawn.classList.add('way')
  return button(cls, label, onclick, drawn, el('span', '', label))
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
const LEAST_SEEN = 5000
const PER_LETTER = 120
const hush = () => toast.classList.remove('visible')
toast.addEventListener('click', hush)
let timer = 0
export function announce(message: string) {
  if (!toast.isConnected) document.body.append(toast)
  const target = document.querySelector('dialog[open]') ?? document.body
  if (target !== toast.parentElement) target.appendChild(toast)
  toast.textContent = message
  toast.classList.add('visible')
  clearTimeout(timer)
  // Long enough to be read slowly. A tap puts it away sooner.
  timer = window.setTimeout(hush, Math.max(LEAST_SEEN, message.length * PER_LETTER))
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
/** What the round button of a sheet is called. */
export const closeName = () => t('Close', 'Isara', 'Chiudi')
export function sheet(title: string, kind = '', onClose?: () => void): Sheet {
  const dialog = el('dialog', `sheet ${kind}`)
  const body = el('div', 'sheet-body')
  const heading = el('h2', '', title)
  heading.id = 'sheet-title'
  const back = button('circle close', closeName(), () => close(), icon(X, 19))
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
