/**
 * A finger on the tabs lifts the pill off the open one: a drop of clear glass that stands proud of
 * the bar, follows the finger, gives as it is pulled and stopped, and settles on the tab it is let
 * go over, as on iOS 27. What lies under it is magnified and has the accent. Its sizes and springs
 * are those of the lens in React Bits' glass surface. Nothing moves unless it is touched.
 *
 * The drop has marks of its own, larger and as sharp as the bar's, and the bar's are cut away
 * where it lies, so nothing is seen twice.
 */
import { motion } from '../ui.ts'
import { bend } from './bend.ts'
import { finger } from './finger.ts'
import { advance, type Feel, still } from './spring.ts'

type Row = {
  bar: HTMLElement
  parts: readonly HTMLElement[]
  /** The drop lies beside the bar, not in it, or it could not bend what is behind both. */
  bead: HTMLElement
  chosen: () => number
  choose: (index: number) => void
}
const LIFT: Feel = [0.25, 1]
const FOLLOW: Feel = [0.2, 0.85]
/** A stiffness of 300 with a damping of 28, as the pill of iOS 27 comes to rest. */
const SETTLE: Feel = [0.363, 0.81]
const GIVE: Feel = [0.5, 0.9]
const LARGER = 0.16
/** From here to there, in shares of the way to its rim, the marks go back to the size they have in
    the bar: one that lies half under the rim goes through it in one piece. */
const [FULL, PLAIN] = [0.3, 0.75]
/** How much longer than a tab and taller than its cell the drop is once it is up, in px. It stands
    7 px higher than the bar on either side, so the page shows in it there, as on iOS. */
const PROUD = { along: 30, across: 22 }
/** A tap shows the drop as well: it stays up this long, in seconds, and until it is nearly there. */
const HANG = 0.22
const NEAR = 16
/** Longer than this is a pause of the page, not a frame. */
const LONGEST = 0.05
const EASE = 0.7
const FRAMES = 60
/** A fast finger draws it longer and thinner. Pulled away it does so more, stopped it does the opposite. */
const FAST = 2400
const [LONGER, THINNER] = [0.14, 0.1]
const PUSH = 2500
const WIDER = 0.15
const NARROWER = 0.25

const within = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

export function drop({ bar, parts, bead, chosen, choose }: Row) {
  const gloss = document.createElement('span')
  const row = document.createElement('span')
  gloss.className = 'tab-gloss'
  row.className = 'tab-row'
  bead.setAttribute('aria-hidden', 'true')
  // The glass lies over the marks, so that they bend and part in colours where its rim crosses them.
  bead.append(row, gloss)
  bend(gloss, 'lens')

  const place = still()
  const lift = still()
  const wide = still(1)
  const tall = still(1)
  let feel = FOLLOW
  let frame = 0
  let before = 0
  let risen = 0
  let touching = false
  let [pace, push] = [0, 0]

  const upright = () => bar.offsetHeight > bar.offsetWidth
  const middle = (node: HTMLElement) =>
    upright() ? node.offsetTop + node.offsetHeight / 2 : node.offsetLeft + node.offsetWidth / 2
  const nearest = (at: number) => {
    const away = parts.map((one) => Math.abs(middle(one) - at))
    return away.indexOf(Math.min(...away))
  }
  const marks = () => parts.map((one) => one.querySelector('svg')).filter((mark) => mark !== null)
  const lay = () => {
    const copies = marks().map((mark, index) => {
      const copy = document.createElement('i')
      const part = parts[index]
      copy.append(mark.cloneNode(true))
      if (part) copy.style.setProperty('--place', `${middle(part)}px`)
      return copy
    })
    row.replaceChildren(...copies)
  }
  /** Cuts the drop out of the bar's own marks. */
  const cut = (width: number, height: number) => {
    const across = upright() ? bar.offsetWidth / 2 : place.at
    const down = upright() ? place.at : bar.offsetHeight / 2
    const round = Math.min(width, height) / 2
    for (const [index, mark] of marks().entries()) {
      const part = parts[index]
      if (!part) continue
      const size = mark.clientWidth
      const x = across - (part.offsetLeft + (part.offsetWidth - size) / 2) - width / 2
      const y = down - (part.offsetTop + (part.offsetHeight - size) / 2) - height / 2
      if (x > size || y > size || x + width < 0 || y + height < 0) {
        mark.style.removeProperty('clip-path')
        continue
      }
      const [w, h, r] = [width - 2 * round, height - 2 * round, round].map((one) => one.toFixed(2))
      const corner = (toX: number, toY: number) => `a${r} ${r} 0 0 1 ${toX * round} ${toY * round}`
      const hole = `M${(x + round).toFixed(2)} ${y.toFixed(2)}h${w}${corner(1, 1)}v${h}${corner(-1, 1)}h-${w}${corner(-1, -1)}v-${h}${corner(1, -1)}z`
      mark.style.clipPath = `path(evenodd, "M-9 -9h${size + 18}v${size + 18}h-${size + 18}z${hole}")`
    }
  }
  const rest = () => {
    cancelAnimationFrame(frame)
    frame = 0
    before = 0
    pace = 0
    push = 0
    bar.classList.remove('held')
    for (const mark of marks()) mark.style.removeProperty('clip-path')
    row.replaceChildren()
  }
  /** What a pull does to the drop, from its speed and how that changes. */
  const give = (time: number) => {
    const share = 1 - EASE ** (time * FRAMES)
    const last = Math.abs(pace)
    pace += (place.speed - pace) * share
    push += ((Math.abs(pace) - last) / time - push) * share
    const fast = Math.min(1, Math.abs(pace) / FAST)
    wide.to = 1 + LONGER * fast + within((push / PUSH) * WIDER, -NARROWER, WIDER)
    tall.to = 1 - THINNER * fast + within((-push / PUSH) * NARROWER, -NARROWER, WIDER)
    advance(wide, GIVE, time)
    advance(tall, GIVE, time)
  }
  const draw = (now: number) => {
    const time = Math.min(LONGEST, before ? (now - before) / 1000 : 1 / FRAMES)
    before = now
    advance(place, feel, time)
    advance(lift, LIFT, time)
    give(time)
    if (!touching && lift.to && now - risen > HANG * 1000 && Math.abs(place.to - place.at) < NEAR) lift.to = 0
    if (!lift.to && lift.at < 0.004 && Math.abs(place.to - place.at) < 0.3) return rest()
    const part = parts[nearest(place.at)]
    const [width, height] = [part?.offsetWidth ?? 0, part?.offsetHeight ?? 0]
    const [along, beside] = upright() ? [tall, wide] : [wide, tall]
    // The box is as large as the drop once it is up, so its glass has its true shape there.
    const wider = upright() ? PROUD.across : PROUD.along
    const taller = upright() ? PROUD.along : PROUD.across
    const x = ((width + wider * lift.at) / (width + wider)) * along.at
    const y = ((height + taller * lift.at) / (height + taller)) * beside.at
    const at = `${place.at.toFixed(2)}px`
    bead.style.setProperty('--at', at)
    bead.style.setProperty('--lift', within(lift.at, 0, 1).toFixed(3))
    bead.style.transform = `${upright() ? `translateY(${at})` : `translateX(${at})`} scale(${x.toFixed(4)}, ${y.toFixed(4)})`
    row.style.scale = `${(1 / x).toFixed(4)} ${(1 / y).toFixed(4)}`
    const half = ((upright() ? height + taller : width + wider) * (upright() ? y : x)) / 2
    for (const [index, copy] of [...row.children].entries()) {
      const one = parts[index]
      if (!one || !(copy instanceof HTMLElement)) continue
      const away = within((Math.abs(middle(one) - place.at) / half - FULL) / (PLAIN - FULL), 0, 1)
      copy.style.setProperty(
        '--larger',
        (1 + LARGER * lift.at * (1 - away * away * (3 - 2 * away))).toFixed(4),
      )
    }
    cut((width + wider) * x, (height + taller) * y)
    frame = requestAnimationFrame(draw)
  }
  const along = ({ x, y }: { x: number; y: number }) => {
    const at = upright() ? y : x
    const ends = parts.map(middle)
    return within(at, Math.min(...ends), Math.max(...ends))
  }
  finger(bar, undefined, {
    down(touch) {
      if (!motion()) return false
      const open = parts[chosen()]
      if (!frame && open) {
        Object.assign(place, still(middle(open)))
        Object.assign(lift, still())
        lay()
      }
      touching = true
      feel = FOLLOW
      lift.to = 1
      risen = performance.now()
      const near = parts[nearest(along(touch))]
      if (near) place.to = middle(near)
      bar.classList.add('held')
      frame ||= requestAnimationFrame(draw)
      return true
    },
    move(touch) {
      place.to = along(touch)
    },
    up(kept) {
      touching = false
      feel = SETTLE
      const index = kept ? nearest(place.to) : chosen()
      const one = parts[index]
      if (one) place.to = middle(one)
      if (kept) choose(index)
    },
  })
}
