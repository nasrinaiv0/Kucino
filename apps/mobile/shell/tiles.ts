/**
 * The page behind the glass, in pieces. Each is drawn once, some time before the glass gets to it,
 * and stays right while the page scrolls: a frame only has to know how far it has scrolled. The
 * page is cut into rows, of which each piece of glass gets the part that passes behind it. A row
 * that scrolls sideways by itself is a page of its own, cut into squares and laid over the first.
 */
import { apart, type Box, grown, meet, moved, type Point, shared, TILE, tilesOver } from './behind.ts'
import { LAP, type Laid, type Optics, type Taken } from './optics.ts'
import { type Shrink, type Sketch, sketch } from './sketch.ts'

/** Pieces are ready this many screens ahead, and are given up when they are twice as far. */
const AHEAD = 0.75
/** The page has to go this far, in px, before pieces are looked for again. */
const STEP = 64
const FAR = 1e6
type Tile = {
  area: Box
  /** Its picture for each piece of glass, and those whose picture is still right. */
  pictures: Map<Optics, Taken & { part: Box }>
  fresh: Set<Optics>
  /** The page there as it was read. It is read once, and again when it has changed. */
  read: Sketch | null
  /** Pictures it waits for, and whether it waits for the page itself to show its own. */
  waits: string[]
  bare: boolean
  /** Counts up with every drawing. */
  stamp: number
}
/** A piece of glass: where it is on the screen, and what draws it. */
export type Glass = { box: Box; optics: Optics }
type Layer = {
  node: HTMLElement
  /** The part of its parent, or of the screen, that it shows itself in. */
  box: Box
  within: Layer | null
  tiles: Map<string, Tile>
}
const blank = (area: Box): Tile => ({
  ...{ area, pictures: new Map(), fresh: new Set(), read: null },
  ...{ waits: [], bare: false, stamp: 0 },
})
function forget(tile: Tile, optics: Optics) {
  const picture = tile.pictures.get(optics)
  if (picture) optics.drop(picture)
  tile.pictures.delete(optics)
  tile.fresh.delete(optics)
}

export function tiles(page: HTMLElement, shrink: Shrink) {
  const paper = document.createElement('canvas')
  // Kept beside the page's own work: it is read at once, for the graphics chip.
  const pen = paper.getContext('2d', { willReadFrequently: true })
  const seen = () => {
    const { left, top } = page.getBoundingClientRect()
    return { x: left, y: top, width: page.clientWidth, height: page.clientHeight }
  }
  const first: Layer = { node: page, box: seen(), within: null, tiles: new Map() }
  let layers: Layer[] = [first]
  let stamp = 0
  /** Where the page was when nothing was left to draw. */
  let calm: string | null = null
  /** Where a layer's own first dot is on the screen now. */
  const origin = ({ node, box, within }: Layer): Point => {
    const from = within ? origin(within) : { x: 0, y: 0 }
    return { x: from.x + box.x - node.scrollLeft, y: from.y + box.y - node.scrollTop }
  }
  const frame = ({ box, within }: Layer) => (within ? moved(box, origin(within)) : box)
  const key = (layer: Layer, { x, y }: Box) => (layer === first ? `${y}` : `${x} ${y}`)
  /** The rows of the page are one piece from side to side. */
  const cut = (layer: Layer, area: Box) => tilesOver(layer === first ? { ...area, x: 0, width: 1 } : area)

  const paint = (layer: Layer, tile: Tile, wanted: readonly Glass[], near: boolean) => {
    if (!pen) throw new Error('No canvas')
    const from = origin(layer)
    const side = layer === first ? { x: 0, width: page.scrollWidth } : {}
    tile.read ??= sketch(layer.node, from, grown({ ...tile.area, ...side }, LAP, LAP), shrink)
    const { read } = tile
    for (const { node, box } of read.rails) {
      const known = layers.find((one) => one.node === node)
      if (known) known.box = box
      else layers.push({ node, box, within: layer, tiles: new Map() })
    }
    const there = read.pictures.filter(({ image }) => image.complete)
    // It is drawn when they are there. Under the glass it shows what the page shows.
    tile.bare = there.length < read.pictures.length && !near
    if (tile.bare) return
    const small = there.map(({ image, small, box }) => ({ box, one: image.naturalWidth ? small() : '' }))
    tile.waits = small.flatMap(({ one }) => (typeof one === 'string' && one ? [one] : []))
    if (tile.waits.length) return
    for (const { one, box } of small) if (!one && one !== '') read.blind.push(box)

    const parts = wanted.map(({ box, optics }) => ({
      optics,
      part:
        layer === first
          ? { ...tile.area, x: Math.floor(box.x - from.x), width: Math.ceil(box.width) + 1 }
          : tile.area,
    }))
    const left = Math.min(...parts.map(({ part }) => part.x))
    const right = Math.max(...parts.map(({ part }) => part.x + part.width))
    // Setting a size also empties the paper.
    paper.width = right - left + 2 * LAP
    paper.height = tile.area.height + 2 * LAP
    if (layer === first) {
      pen.fillStyle = plain(page)
      pen.fillRect(0, 0, paper.width, paper.height)
    }
    pen.translate(LAP - left, LAP - tile.area.y)
    for (const stroke of read.strokes) stroke(pen)
    for (const { optics, part } of parts) {
      const old = tile.pictures.get(optics)
      if (old) optics.drop(old)
      tile.pictures.set(optics, { ...optics.take(paper, part.x - left, 0, part.width, part.height), part })
      tile.fresh.add(optics)
    }
    tile.stamp = ++stamp
  }
  /** What of a layer a piece of glass will soon lie over, measured from the layer's first dot. */
  const reach = (layer: Layer, glass: Box, screens: number) => {
    const from = origin(layer)
    const zone = grown(glass, layer === first ? 0 : TILE / 2, page.clientHeight * screens)
    const area = layer === first ? zone : shared(zone, grown(frame(layer), TILE / 2, 0))
    return area && moved(area, { x: -from.x, y: -from.y })
  }
  return {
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
        const from = origin(layer)
        const area = moved(view, { x: -from.x, y: -from.y })
        for (const square of cut(layer, area)) {
          const tile = layer.tiles.get(key(layer, square))
          const picture = tile?.pictures.get(optics)
          if (!tile || !picture || tile.read?.blind.some((box) => meet(box, area))) return null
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
    next(glasses: readonly Glass[]): boolean | null {
      const at = [glasses.length, page.scrollTop / STEP, page.scrollLeft / STEP].map(Math.round).join()
      if (calm === at) return null
      let best: { layer: Layer; tile: Tile; far: number } | undefined
      const needs = (layer: Layer, area: Box, screens: number) =>
        glasses.filter(({ box }) => {
          const zone = reach(layer, box, screens)
          return zone && meet(zone, layer === first ? { ...area, x: zone.x, width: 1 } : area)
        })
      for (const layer of layers) {
        for (const { box, optics } of glasses) {
          const [zone, near] = [reach(layer, box, AHEAD), reach(layer, box, 0)]
          for (const square of zone ? cut(layer, zone) : []) {
            const tile = layer.tiles.get(key(layer, square)) ?? blank(square)
            const far = near ? apart(near, layer === first ? { ...square, x: near.x } : square) : FAR
            if (tile.fresh.has(optics) || tile.waits.length || (tile.bare && far)) continue
            if (!best || far < best.far) best = { layer, tile, far }
          }
        }
        for (const [name, tile] of layer.tiles) {
          const kept = needs(layer, tile.area, AHEAD * 2)
          for (const optics of tile.pictures.keys())
            if (!kept.some((one) => one.optics === optics)) forget(tile, optics)
          if (!kept.length) layer.tiles.delete(name)
        }
      }
      if (!best) {
        calm = at
        return null
      }
      const { layer, tile, far } = best
      layer.tiles.set(key(layer, tile.area), tile)
      const wanted = needs(layer, tile.area, AHEAD).filter(({ optics }) => !tile.fresh.has(optics))
      paint(layer, tile, wanted, !far)
      return !far
    },
    /** A piece of glass has gone from the page. */
    gone(optics: Optics) {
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
      const { left, top, width, height } = node.getBoundingClientRect()
      const { x, y } = origin(layer)
      const box = { x: left - x, y: top - y, width, height }
      for (const tile of layer.tiles.values()) {
        const area = layer === first ? { ...tile.area, x: box.x, width: 1 } : tile.area
        if (!meet(grown(area, LAP, LAP), box)) continue
        tile.fresh.clear()
        Object.assign(tile, { waits: [], bare: false })
        if (!(node instanceof HTMLImageElement)) tile.read = null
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
/** The colour a page lies on: its own, or that of the nearest thing around it that has one. */
function plain(page: HTMLElement) {
  for (let node: Element | null = page; node; node = node.parentElement) {
    const { backgroundColor } = getComputedStyle(node)
    if (backgroundColor !== 'rgba(0, 0, 0, 0)' && backgroundColor !== 'transparent') return backgroundColor
  }
  return '#fff'
}
