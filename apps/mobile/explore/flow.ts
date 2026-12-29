import { el, reduced } from '../ui.ts'
import { APART, aside, capsule, joined, outline } from './drops.ts'

/** How far beyond its place a finger can pull the page before the glass is cut off. */
const PULLED = 140
/** Without motion the button steps aside this many points before it would touch the other. */
const CLEAR = 16
const SVG = 'http://www.w3.org/2000/svg'

type Parts = {
  scroll: HTMLElement
  /** The row that stops at the head of the page, and the field for searching in it. */
  row: HTMLElement
  field: HTMLElement
  filter: HTMLElement
  me: HTMLElement
}

/** A line of SVG of its own, to be drawn as an outline: the light on the glass, or its shadow. */
function trace(name: string) {
  const line = document.createElementNS(SVG, 'path')
  const root = document.createElementNS(SVG, 'svg')
  root.setAttribute('class', name)
  root.setAttribute('aria-hidden', 'true')
  root.append(line)
  return { root, draw: (path: string) => line.setAttribute('d', path) }
}
/** Lays a shadow under a piece of glass and light on its edge, and cuts it to any outline. */
function cut(glass: HTMLElement) {
  const shade = trace('shade')
  const light = trace('light')
  glass.append(light.root)
  const draw = (path: string) => {
    glass.style.clipPath = `path("${path}")`
    for (const part of [shade, light]) part.draw(path)
  }
  return { shade: shade.root, draw }
}

/**
 * Filters and Me are two drops of glass while the page is at its top. As it is scrolled, the row
 * with the search comes up to the head, the drops flow into one pill, and the field makes room.
 * All of it follows the finger, so it can stop or turn back anywhere. Nothing changes its size on
 * the way: the drops move and are cut out, and only a row that has arrived is laid out anew.
 */
export function flowing({ scroll, row, field, filter, me }: Parts) {
  const drops = el('div', 'drops material')
  drops.setAttribute('aria-hidden', 'true')
  const pill = cut(drops)
  const end = cut(field)
  row.prepend(end.shade)
  /** Where the button for filters lies by itself, before it is moved. */
  let base = { left: 0, top: 0 }
  /** Where it stands beside the field, and where it stands beside Me. */
  let from = 0
  let to = 0
  let size = 0
  /** The field at its full length, as it is while the page is at its top. */
  let long = 0
  /** On some screens Me stands with the tabs. Then nothing flows, and each keeps its own glass. */
  let alone = false
  let mirrored = false
  const place = () => {
    if (!size) return
    const line = row.getBoundingClientRect().top
    // How far the row still is from its place at the head, and how far it was at the start.
    const down = Math.max(
      0,
      line - scroll.getBoundingClientRect().top - Number.parseFloat(getComputedStyle(row).top),
    )
    const whole = down + scroll.scrollTop
    const arrived = !alone && down < 0.5
    const way = arrived ? 1 : Math.max(0, 1 - down / Math.max(1, whole))
    const still = reduced.matches
    const moved = alone ? 0 : still ? Number(down < size + CLEAR) : aside(way)
    const left = from + (to - from) * moved
    filter.style.transform = `translate(${(left - base.left).toFixed(2)}px, ${(line - base.top).toFixed(2)}px)`
    // Where nothing can be filtered the field reaches the end of the row, and still makes room for Me.
    const room = filter.hidden ? (size + 8) * moved : Math.abs(left - from)
    row.classList.toggle('arrived', arrived)
    field.style.setProperty('--room', `${arrived ? room.toFixed(2) : 0}px`)
    end.draw(mirrored && !arrived ? capsule(room, long, size / 2) : capsule(0, long - room, size / 2))
    if (alone) return
    const r = size / 2
    const wide = size + APART
    const upper = { x: mirrored ? r : wide - r, y: r }
    const lower = { x: upper.x + left - from, y: r + Math.min(down, whole + PULLED) }
    for (const part of [pill.shade, drops]) part.style.width = `${wide}px`
    drops.classList.toggle('arrived', arrived)
    pill.draw(outline(upper, filter.hidden ? upper : lower, r, still ? Number(arrived) : joined(way)))
  }
  const measure = () => {
    filter.style.transform = 'none'
    const own = filter.getBoundingClientRect()
    const person = me.getBoundingClientRect()
    const line = row.getBoundingClientRect()
    mirrored = getComputedStyle(row).direction === 'rtl'
    size = person.width
    base = { left: own.left, top: own.top }
    from = mirrored ? line.left : line.right - size
    to = person.left + (mirrored ? APART : -APART)
    long = line.width - (filter.hidden ? 0 : size + 8)
    const docked = scroll.getBoundingClientRect().top + Number.parseFloat(getComputedStyle(row).top)
    alone = Math.abs(person.top - docked) > 1 || Math.abs(person.left - from) > 1
    for (const button of [filter, me]) button.classList.toggle('material', alone)
    for (const part of [pill.shade, drops]) part.toggleAttribute('hidden', alone)
    place()
  }
  scroll.addEventListener('scroll', place, { passive: true })
  // Also runs when the page is shown again, so there is nothing left behind to clear up.
  const watch = new ResizeObserver(measure)
  // The large name above the row decides how far the row has to come.
  for (const part of [row.previousElementSibling, row, me]) if (part) watch.observe(part)
  return [pill.shade, drops] as const
}
