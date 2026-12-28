import { animate } from 'motion/mini'
import { miniOf } from '../gallery/mini.ts'
import { ChevronRight } from '../icons.ts'
import { button, el, icon, motion, picture, t, writing } from '../ui.ts'
import { type Book, bookPath, books, byRegion, nextRegion, type Region, regionAt } from './books.ts'
import type { Soon } from './dishes.ts'
import { soonCard } from './shelf.ts'
import { swiped } from './swipe.ts'

/** The way back floats this deep over the page. What is brought into view stays below it. */
const CLEAR = 64
const PANEL = 'region-dishes'

/** The device knows every country by its name in every language, so none has to be translated. */
function named(countries: readonly string[], style: 'long' | 'short') {
  const lands = new Intl.DisplayNames([writing, 'en'], { type: 'region', style })
  const all = countries.map((country) => lands.of(country) ?? country)
  return new Intl.ListFormat(writing, { type: 'conjunction', style }).format(all)
}
/** No browser is sure to know the parts of the world, so the app does. */
const PARTS: Record<string, () => string> = {
  east_asia: () => t('East Asia', 'Silangang Asya', 'Asia orientale'),
  southeast_asia: () => t('Southeast Asia', 'Timog-Silangang Asya', 'Sud-est asiatico'),
  south_asia: () => t('South Asia', 'Katimugang Asya', 'Asia del Sud'),
  west_asia: () => t('West Asia', 'Kanlurang Asya', 'Asia occidentale'),
  africa: () => t('Africa', 'Aprika', 'Africa'),
  europe: () => t('Europe', 'Europa', 'Europa'),
  americas: () => t('Americas', 'Amerika', 'Americhe'),
  sweets: () => t('Desserts', 'Panghimagas', 'Dolci'),
}
const called = (region: Region) => PARTS[region.id]?.() ?? named(region.called, 'short')

function face(dishes: readonly Soon[], { cover }: Region) {
  const [photo] = (dishes.find(({ id }) => id === cover) ?? dishes[0])?.photos ?? []
  return (cls: string) => {
    const image = photo && picture(miniOf(photo.thumb))
    if (image) image.loading = 'lazy'
    const frame = el('span', `${cls} box`, image)
    if (photo) frame.style.setProperty('--tone', photo.tone)
    return frame
  }
}
/**
 * A large menu, one region at a time. A region is chosen by its picture, by moving the dishes
 * aside, or with the row at their foot. These are tabs, for a keyboard and a screen reader too.
 */
export function regionPages(
  book: Book,
  asked: string | undefined,
  dishes: readonly Soon[],
  origin: (country: string) => string,
  moved: (address: string) => void,
) {
  const { regions } = books[book]
  const parts = byRegion(dishes, book, regions)
  const faces = regions.map((region, at) => face(parts[at] ?? [], region))
  let now = regionAt(regions, asked)

  const tabs = regions.map((region, at) => {
    const tab = button(
      'category',
      null,
      () => choose(at),
      faces[at]?.('category-photo'),
      el('span', '', called(region)),
    )
    tab.setAttribute('role', 'tab')
    tab.setAttribute('aria-controls', PANEL)
    tab.id = `region-${region.id}`
    return tab
  })
  const row = el(
    'ul',
    'categories regions',
    ...tabs.map((tab) => {
      const item = el('li', '', tab)
      item.setAttribute('role', 'presentation')
      return item
    }),
  )
  row.setAttribute('role', 'tablist')
  row.setAttribute('aria-label', t('Country', 'Bansa', 'Paese'))
  const panel = el('div', 'region')
  panel.id = PANEL
  panel.setAttribute('role', 'tabpanel')

  const onward = () => {
    const next = nextRegion(parts, now)
    const region = next === null ? undefined : regions[next]
    if (next === null || !region) return null
    return button(
      'row onward',
      null,
      () => {
        choose(next)
        tabs[next]?.focus({ preventScroll: true })
      },
      faces[next]?.('row-photo'),
      el(
        'span',
        'row-text',
        el('small', '', t('Next', 'Susunod', 'Avanti')),
        el('strong', '', called(region)),
      ),
      icon(ChevronRight, 18),
    )
  }
  const draw = () => {
    const region = regions[now]
    if (!region) return
    const shown = parts[now] ?? []
    panel.setAttribute('aria-labelledby', `region-${region.id}`)
    for (const [at, tab] of tabs.entries()) {
      tab.setAttribute('aria-selected', String(at === now))
      // One stop for the Tab key. The arrow keys go from one region to the next.
      tab.tabIndex = at === now ? 0 : -1
    }
    const next = onward()
    panel.replaceChildren(
      region.called.length
        ? el('h2', 'lands', named([...region.called, ...region.with], 'long'))
        : el('h2', 'sr', called(region)),
      shown.length
        ? el('div', 'collection', ...shown.map((dish) => soonCard(dish, origin)))
        : el(
            'p',
            'quiet nothing',
            t('Nothing here for you yet.', 'Wala pang para sa iyo rito.', 'Ancora niente per te qui.'),
          ),
      ...(next ? [next] : []),
    )
  }
  /** Brings the chosen picture to the middle of its row. Works from either end. */
  const reveal = (smooth: boolean) => {
    const tab = tabs[now]?.getBoundingClientRect()
    const box = row.getBoundingClientRect()
    if (!tab) return
    const left = tab.left + tab.width / 2 - (box.left + box.width / 2)
    row.scrollBy({ left, behavior: smooth && motion() ? 'smooth' : 'instant' })
  }
  /** The dishes come from the side their region stands on. */
  function choose(at: number) {
    const region = regions[at]
    if (at === now || !region) return
    const side = (at > now ? 1 : -1) * (document.documentElement.dir === 'rtl' ? -1 : 1)
    now = at
    draw()
    moved(bookPath(book, region.id))
    // Someone far down the last region starts at the head of this one.
    const scroll = row.closest('.page-scroll')
    if (scroll) {
      const above = scroll.getBoundingClientRect().top + CLEAR - row.getBoundingClientRect().top
      if (above > 0) scroll.scrollTop -= above
    }
    reveal(true)
    if (motion())
      animate(
        panel,
        { transform: [`translateX(${side * 56}px)`, 'translateX(0px)'], opacity: [0, 1] },
        { duration: 0.42, ease: [0.16, 1, 0.3, 1] },
      )
  }
  row.addEventListener('keydown', (event) => {
    const ahead = document.documentElement.dir === 'rtl' ? -1 : 1
    const last = tabs.length - 1
    const to = {
      ArrowRight: (now + ahead + tabs.length) % tabs.length,
      ArrowLeft: (now - ahead + tabs.length) % tabs.length,
      Home: 0,
      End: last,
    }[event.key]
    if (to === undefined || event.ctrlKey || event.metaKey || event.altKey) return
    event.preventDefault()
    choose(to)
    tabs[to]?.focus({ preventScroll: true })
  })
  swiped(panel, {
    can: (step) => !!regions[now + step],
    go: (step) => choose(now + step),
  })
  draw()
  return { parts: [row, panel], attached: () => reveal(false) }
}
