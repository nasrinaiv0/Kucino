/**
 * The five pictures of the welcome, one for each line. A photograph fills the top of the
 * screen and moves slowly closer. The 3D stills stand on the dark fill: two raw things, a
 * dish that comes apart into what it is made of, and three dishes for a table.
 * A line whose pictures are missing gets the plain fill, and its words.
 */
import { framed } from '../gallery/framed.ts'
import type { Photo } from '../gallery/photos.ts'
import { el, picture } from '../ui.ts'
import type { Cast } from './cast.ts'
import { DRIFT, type Reel } from './reel.ts'

export type Shot = { root: HTMLElement; credit: Photo | null; start(): void }

/** Places are in hundredths of a picture's own size, so they hold on any screen. */
const place = (x: number, y: number, size = 1) => `translate(${x}%, ${y}%) scale(${size})`
/** Shown only once it can be drawn whole, so no picture arrives in strips. */
const drawn = (image: HTMLImageElement) =>
  image.decode().then(
    () => true,
    () => false,
  )
const bare = (): Shot => ({ root: el('div', 'intro-shot'), credit: null, start() {} })

function photograph(photo: Photo | null, reel: Reel): Shot {
  if (!photo) return bare()
  const image = framed(photo)
  const root = el('div', 'intro-shot', el('div', 'intro-photo box', image))
  root.style.setProperty('--tone', photo.tone)
  const ready = drawn(image)
  return {
    root,
    credit: photo,
    start() {
      void ready.then((ok) => {
        if (!ok) return
        reel.play(image, { opacity: [0, 1] }, 1200, { ease: 'ease-out' })
        reel.play(image, { transform: ['scale(1.03)', 'scale(1.15)'] }, 12000, { ease: DRIFT })
      })
    },
  }
}
type Standing = { url: string; cls: string; at: readonly [x: number, y: number, size?: number]; wait: number }
/** Stills that arrive one after another, each rising a little into its place. */
function standing(things: readonly Standing[], reel: Reel, opening?: (group: HTMLElement) => void): Shot {
  if (!things.length) return bare()
  const images = things.map(({ url, cls }) => picture(url, '', cls))
  const group = el('div', 'intro-table', ...images)
  const ready = images.map(drawn)
  return {
    root: el('div', 'intro-shot', group),
    credit: null,
    start() {
      for (const [i, { at, wait }] of things.entries()) {
        const image = images[i]
        if (!image) continue
        const [x, y, size = 1] = at
        void ready[i]?.then((ok) => {
          if (!ok) return
          reel.play(image, { opacity: [0, 1] }, 700, { wait, ease: 'ease-out' })
          reel.play(image, { transform: [place(x, y + 10, size * 0.9), place(x, y, size)] }, 1400, { wait })
        })
      }
      reel.play(group, { transform: ['scale(1)', 'scale(1.05)'] }, 10000, { ease: DRIFT })
      opening?.(group)
    },
  }
}
/** Two raw things, one above the other and to the side, so the eye travels between them. */
const SIMPLE: readonly (readonly [number, number])[] = [
  [-36, -46],
  [36, 46],
]
/** Three dishes: two set back, one in front. */
const TABLE: readonly (readonly [number, number, number])[] = [
  [-60, -40, 0.72],
  [60, -40, 0.72],
  [0, 34, 1],
]
/** How long the dish stands whole before it comes apart. */
const WHOLE = 1100
const SMALL = 0.62
/** The ring is taller than it is wide, like the screens it is mostly seen on. */
const RING = [172, 215] as const
/** A dish, and then what it is made of, laid in a ring round it. */
function apart(whole: string | null, parts: readonly string[], reel: Reel): Shot {
  if (!whole) return bare()
  const dish = picture(whole, '', 'intro-dish')
  const pieces = parts.map((url) => picture(url, '', 'intro-part'))
  const group = el('div', 'intro-table', ...pieces, dish)
  const ready = [dish, ...pieces].map(drawn)
  return {
    root: el('div', 'intro-shot', group),
    credit: null,
    start() {
      void Promise.all(ready).then(([ok]) => {
        if (!ok) return
        reel.play(dish, { opacity: [0, 1] }, 700, { ease: 'ease-out' })
        if (!pieces.length) return
        reel.play(dish, { transform: ['scale(1)', `scale(${SMALL})`] }, 1500, { wait: WHOLE })
        for (const [i, piece] of pieces.entries()) {
          const turn = (i / pieces.length) * 2 * Math.PI - Math.PI / 2
          const out = place(Math.cos(turn) * RING[0], Math.sin(turn) * RING[1])
          const wait = WHOLE + 80 + i * 70
          reel.play(piece, { opacity: [0, 1] }, 500, { wait, ease: 'ease-out' })
          reel.play(piece, { transform: [place(0, 0, 0.4), out] }, 1500, { wait })
        }
      })
      reel.play(group, { transform: ['scale(1)', 'scale(1.05)'] }, 11000, { ease: DRIFT })
    },
  }
}
/** One shot for each line of the script, in order. */
export function shots(cast: Cast, reel: Reel): Shot[] {
  const simple = cast.simple.map((url, i) => ({
    url,
    cls: 'intro-raw',
    at: cast.simple.length > 1 ? (SIMPLE[i] ?? ([0, 0] as const)) : ([0, 0] as const),
    wait: i * 650,
  }))
  // The side dishes come first and the one in front last, so it lands on top.
  const spots = TABLE.slice(-cast.table.length)
  const table = cast.table.map((url, i) => ({
    url,
    cls: 'intro-plate',
    at: spots[i] ?? ([0, 0] as const),
    wait: i * 240,
  }))
  return [
    photograph(cast.welcome, reel),
    standing(simple, reel),
    apart(cast.whole, cast.parts, reel),
    standing(table, reel),
    // The dish itself stands in for a photograph of it that nobody has taken yet.
    cast.cooked || !cast.whole
      ? photograph(cast.cooked, reel)
      : standing([{ url: cast.whole, cls: 'intro-dish', at: [0, 0, 1.2], wait: 0 }], reel),
  ]
}
