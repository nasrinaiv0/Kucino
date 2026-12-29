/**
 * The page behind the glass, in pieces. Each is drawn once, some time before the glass gets to it,
 * and stays right while the page scrolls: a frame only has to know how far it has scrolled. The
 * page is cut into rows, of which each piece of glass gets the part that passes behind it. A row
 * that scrolls sideways by itself is a page of its own, cut into squares and laid over the first.
 */
import { apart, type Box, grown, meet, moved, shared, TILE, tilesOver } from './behind.ts'
import { LAP, type Laid } from './chip.ts'
import { easel } from './easel.ts'
import { type Shrink, sketch } from './sketch.ts'
import { blank, type Eye, forget, type Glass, type Layer, type Tile } from './squares.ts'

/** Pieces are ready this many screens ahead. What is drawn for the bar at the bottom is kept for the
    buttons at the top as well, which come to it later. */
const AHEAD = 1.25
/** And this many once nobody has touched the page for a while, so that a swipe finds them ready. */
const FURTHER = 3.5
const GIVEN_UP = 4.5
/** The page has to go this far, in px, before pieces are looked for again. */
const STEP = 64
const FAR = 1e6
/** Parts lie on even px, for the glass that wants half a dot for each. */
const even = (at: number) => Math.floor(at / 2) * 2
/** Counts every drawing, on every page. */
let stamp = 0

export function tiles(page: HTMLElement, shrink: Shrink) {
  const draw = easel(page)
  const seen = () => {
    const { left, top } = page.getBoundingClientRect()
    return { x: left, y: top, width: page.clientWidth, height: page.clientHeight }
  }
  const first: Layer = { node: page, box: seen(), within: null, tiles: new Map(), at: { x: 0, y: 0 } }
  let layers: Layer[] = [first]
  /** Where the page was when nothing was left to draw. */
  let calm: string | null = null
  /** Reads how far everything has scrolled, and says how far the page has gone since the last time.
      This is all that a frame asks of the page. */
  const look = () => {
    const before = first.at.y
    // Those that hold others come before them.
    for (const layer of layers) {
      const { node, box, within } = layer
      const from = within?.at ?? { x: 0, y: 0 }
      layer.at = { x: from.x + box.x - node.scrollLeft, y: from.y + box.y - node.scrollTop }
    }
    return Math.abs(first.at.y - before)
  }
  const frame = ({ box, within }: Layer) => (within ? moved(box, within.at) : box)
  const key = (layer: Layer, { x, y }: Box) => (layer === first ? `${y}` : `${x} ${y}`)
  /** The rows of the page are one piece from side to side. */
  const cut = (layer: Layer, area: Box) => tilesOver(layer === first ? { ...area, x: 0, width: 1 } : area)

  const paint = (layer: Layer, tile: Tile, wanted: readonly Glass[], near: boolean) => {
    const from = layer.at
    const side = layer === first ? { x: 0, width: page.scrollWidth } : {}
    if (!tile.read) {
      tile.slid = layer.node.scrollLeft
      tile.read = sketch(layer.node, from, grown({ ...tile.area, ...side }, LAP, LAP), shrink)
      for (const { node, box } of tile.read.rails) {
        const known = layers.find((one) => one.node === node)
        if (known) known.box = box
        else layers.push({ node, box, within: layer, tiles: new Map(), at: layer.at })
      }
      // Drawing it is the next thing to do, so that no one thing takes long.
      return
    }
    const { read } = tile
    const there = read.pictures.filter(({ image }) => image.complete)
    // Until they are there it shows what the page shows without them, and is drawn once more then.
    tile.bare = there.length < read.pictures.length && !near
    const small = there.map(({ image, small, box }) => ({ box, one: image.naturalWidth ? small() : '' }))
    tile.waits = small.flatMap(({ one }) => (typeof one === 'string' && one ? [one] : []))
    const whole = !tile.bare && !tile.waits.length
    if (!whole && wanted.every(({ optics }) => tile.pictures.has(optics))) return
    if (whole) for (const { one, box } of small) if (!one && one !== '') read.blind.push(box)

    const parts = wanted.map(({ box, optics }) => ({
      optics,
      part:
        layer === first ? { ...tile.area, x: even(box.x - from.x), width: even(box.width) + 4 } : tile.area,
    }))
    const left = Math.min(...parts.map(({ part }) => part.x))
    const paper = draw(
      read,
      parts.map(({ part }) => part),
      wanted[0]?.optics.fine ?? 1,
      layer === first,
    )
    for (const { optics, part } of parts) {
      const old = tile.pictures.get(optics)
      if (old) optics.drop(old)
      tile.pictures.set(optics, { ...optics.take(paper, part.x - left, 0, part.width, part.height), part })
      if (whole) tile.fresh.add(optics)
    }
    tile.stamp = ++stamp
  }
  /** What of a layer a piece of glass will soon lie over, measured from the layer's first dot. */
  const reach = (layer: Layer, glass: Box, screens: number) => {
    const from = layer.at
    const zone = grown(glass, layer === first ? 0 : TILE / 2, first.box.height * screens)
    const area = layer === first ? zone : shared(zone, grown(frame(layer), TILE / 2, 0))
    return area && moved(area, { x: -from.x, y: -from.y })
  }
  return {
    look,
    /** What lies behind a piece of glass, or null while some is missing or cannot be drawn. */
    behind({ box: glass, optics }: Glass): Laid[] | null {
      const laid: Laid[] = []
      const share = (box: Box): Box => ({
        x: (box.x - glass.x) / glass.width,
        y: (box.y - glass.y) / glass.height,
        width: box.width / glass.width,
        height: box.height / glass.height,
      })
      for (const layer of layers) {
        const view = layer === first ? glass : shared(glass, frame(layer))
        if (!view || !layer.node.isConnected) continue
        const from = layer.at
        const area = moved(view, { x: -from.x, y: -from.y })
        for (const square of cut(layer, area)) {
          const tile = layer.tiles.get(key(layer, square))
          const picture = tile?.pictures.get(optics)
          const turned = tile?.read?.turned && Math.abs(tile.slid - layer.node.scrollLeft) > 1
          if (!tile || !picture || turned || tile.read?.blind.some((box) => meet(box, area))) return null
          laid.push({
            ...picture,
            stamp: tile.stamp,
            to: share(moved(picture.part, from)),
            clip: share(view),
          })
        }
      }
      return laid
    },
    /** Draws the piece that is needed soonest, and says whether the glass shows it now. Null when
        there is nothing left to draw. */
    next(glasses: readonly Glass[], rested: boolean): boolean | null {
      look()
      const ahead = rested ? FURTHER : AHEAD
      const at = [
        ahead,
        glasses.filter(({ hidden }) => !hidden).length,
        glasses.length,
        Math.round(first.at.y / STEP),
        Math.round(first.at.x / STEP),
      ].join()
      if (calm === at) return null
      let best: { layer: Layer; tile: Tile; far: number } | undefined
      // What nobody sees is only made ready for where it is.
      const needs = (layer: Layer, area: Box, screens: number) =>
        glasses.filter(({ box, hidden }) => {
          const zone = reach(layer, box, hidden ? 0 : screens)
          return zone && meet(zone, layer === first ? { ...area, x: zone.x, width: 1 } : area)
        })
      for (const layer of layers) {
        for (const { box, optics, hidden } of glasses) {
          const near = reach(layer, box, 0)
          const zone = hidden ? near : reach(layer, box, ahead)
          for (const square of zone ? cut(layer, zone) : []) {
            const tile = layer.tiles.get(key(layer, square)) ?? blank(square)
            const far = near ? apart(near, layer === first ? { ...square, x: near.x } : square) : FAR
            if (tile.fresh.has(optics) || tile.waits.length || (tile.bare && far)) continue
            if (!best || far < best.far) best = { layer, tile, far }
          }
        }
      }
      if (!best) {
        calm = at
        // What was read of the page is kept: it is small, and the finger often comes back.
        for (const layer of layers)
          for (const tile of layer.tiles.values()) {
            const kept = tile.pictures.size ? needs(layer, tile.area, GIVEN_UP) : []
            for (const optics of tile.pictures.keys())
              if (!kept.some((one) => one.optics === optics)) forget(tile, optics)
          }
        return null
      }
      const { layer, tile, far } = best
      layer.tiles.set(key(layer, tile.area), tile)
      const wanted = needs(layer, tile.area, FURTHER).filter(({ optics }) => !tile.fresh.has(optics))
      // The drop over the tabs wants it finer than the others.
      const finer = wanted.filter(({ optics }) => optics.fine > 1)
      paint(layer, tile, finer.length ? finer : wanted, !far)
      return !far
    },
    /** A piece of glass has gone from the page. */
    gone(optics: Eye) {
      for (const { tiles } of layers) for (const tile of tiles.values()) forget(tile, optics)
    },
    /** A picture has arrived for those that waited for it. */
    arrived(name: string) {
      calm = null
      for (const { tiles } of layers)
        for (const tile of tiles.values()) tile.waits = tile.waits.filter((one) => one !== name)
    },
    /** Something on the page looks different now. Its pieces are drawn again, one by one. */
    changed(node: Element) {
      calm = null
      const layer = layers.findLast((one) => one.node.contains(node)) ?? first
      look()
      const { left, top, width, height } = node.getBoundingClientRect()
      const { x, y } = layer.at
      const box = { x: left - x, y: top - y, width, height }
      for (const tile of layer.tiles.values()) {
        const area = layer === first ? { ...tile.area, x: box.x, width: 1 } : tile.area
        if (!meet(grown(area, LAP, LAP), box)) continue
        tile.fresh.clear()
        Object.assign(tile, { waits: [], bare: false })
        if (!(node instanceof HTMLImageElement)) tile.read = null
      }
    },
    /** A row has been scrolled sideways. Only cards that turn as they go look different then. */
    slid(node: HTMLElement) {
      const layer = layers.find((one) => one.node === node)
      if (!layer) return
      calm = null
      for (const tile of layer.tiles.values())
        if (tile.read?.turned) {
          tile.fresh.clear()
          tile.read = null
        }
    },
    /** The page has another shape or other colours: nothing drawn before is right. */
    clear() {
      for (const { tiles } of layers)
        for (const tile of tiles.values()) for (const optics of tile.pictures.keys()) forget(tile, optics)
      first.tiles.clear()
      first.box = seen()
      layers = [first]
      calm = null
    },
  }
}
