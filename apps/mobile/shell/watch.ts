/** Tells the glass (pane.ts) what happens on the page behind it. Every watch ends with the page. */
type Told = {
  /** The page scrolls, or the glass moves by itself, for about this long, in ms. */
  moves(time: number, itself?: boolean): void
  /** A finger is on the page, or has left it. */
  touched(down: boolean): void
  /** These look different now, and everything else is where it was. */
  changed(nodes: ReadonlySet<Element>): void
  /** A row has been scrolled sideways and lies still again. */
  slid(row: HTMLElement): void
  /** Nothing that was drawn is right any more. */
  afresh(): void
}
/** Changes are gathered for this long, in ms. */
const GATHER = 120
const [SCROLLED, FOLDING] = [34, 700]
const THEME = ['data-appearance', 'data-palette', 'data-accent']

export function watch(
  page: HTMLElement,
  scroll: HTMLElement,
  { moves, touched, changed, slid, afresh }: Told,
) {
  const stop = new AbortController()
  const nodes = new Set<Element>()
  let tall = scroll.scrollHeight
  let gathering = 0
  let sliding = 0
  const settle = () => {
    gathering = 0
    const same = scroll.scrollHeight === tall
    tall = scroll.scrollHeight
    if (same) changed(nodes)
    else afresh()
    nodes.clear()
  }
  const gather = (node: EventTarget | null) => {
    if (!(node instanceof Element) || node.closest('.material') || !scroll.contains(node)) return
    nodes.add(node)
    gathering ||= window.setTimeout(settle, GATHER)
  }
  const inside = new MutationObserver((list) => {
    // What comes or goes moves the rest along.
    for (const { target, type } of list)
      gather(type === 'childList' ? scroll : target instanceof Text ? target.parentElement : target)
  })
  inside.observe(scroll, { subtree: true, childList: true, attributes: true, characterData: true })
  const themed = new MutationObserver(afresh)
  themed.observe(document.documentElement, { attributeFilter: THEME })
  const shaped = new ResizeObserver(afresh)
  shaped.observe(scroll)

  const on = { signal: stop.signal, capture: true, passive: true }
  for (const name of ['load', 'transitionend', 'animationend'])
    scroll.addEventListener(name, ({ target }) => gather(target), on)
  page.addEventListener(
    'scroll',
    ({ target }) => {
      moves(SCROLLED)
      if (target === scroll || !(target instanceof HTMLElement)) return
      window.clearTimeout(sliding)
      sliding = window.setTimeout(slid, GATHER, target)
    },
    on,
  )
  page.addEventListener(
    'transitionrun',
    ({ target }) => {
      if (target instanceof Element && target.matches('.material, :has(> .material)')) moves(FOLDING, true)
    },
    on,
  )
  for (const name of ['touchstart', 'touchend', 'touchcancel'] as const)
    scroll.addEventListener(name, ({ touches }) => touched(touches.length > 0), on)
  document.fonts.addEventListener('loadingdone', afresh, on)
  // A phone may have emptied the canvases while the app was out of sight.
  document.addEventListener('visibilitychange', afresh, on)
  return () => {
    stop.abort()
    window.clearTimeout(gathering)
    window.clearTimeout(sliding)
    for (const one of [inside, themed, shaped]) one.disconnect()
  }
}
