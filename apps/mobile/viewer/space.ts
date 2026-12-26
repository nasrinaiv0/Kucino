// Everything is expressed in CSS pixels. An orthographic camera maps one world unit to
// one of these pixels, including when the drawing buffer changes resolution.
export type Rect = { x: number; y: number; w: number; h: number }
export type Slot = { index: number; model: Rect; label: Rect | null }
const frame = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h })
export function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}
export function contains(a: Rect, b: Rect) {
  return (
    b.x >= a.x - 0.01 && b.y >= a.y - 0.01 && b.x + b.w <= a.x + a.w + 0.01 && b.y + b.h <= a.y + a.h + 0.01
  )
}
export function center(box: Rect) {
  return { x: box.x + box.w / 2, y: box.y + box.h / 2 }
}

// The same measurement is used on every page. A new orientation, text scale or
// locale can reflow the grid. Camera changes and content loading cannot.
export function plan(w: number, h: number, total: number, measure: (width: number) => number) {
  const narrow = w < 370
  const rail = w >= 960 ? 84 : w >= 620 ? 68 : narrow ? 52 : 56
  const tiny = h < 106
  const side = tiny && w >= 480 ? 96 : rail
  const controls = tiny && w >= 480 ? 1 : 2
  const inset = Math.max(0, Math.min(14, (h - 88) / 3, (rail - 44) / 2))
  const size = 44
  const left = side / 2 - size / 2
  const top = controls === 1 ? h / 2 - size / 2 : inset
  const gapY = controls === 1 ? 0 : h - 2 * inset - size
  const x = controls === 1 ? (side - 2 * size) / 3 : left
  const second = controls === 1 ? side - x - size : x
  const rails = [
    frame(x, top, size, size),
    frame(w - x - size, top, size, size),
    frame(second, top + gapY, size, size),
    frame(w - second - size, top + gapY, size, size),
  ]
  // Keep the serving vessel in its own small recess, even in short landscape.
  const stack = gapY - 44 >= 42
  const plateSize = stack ? Math.min(rail - 6, gapY - 50) : Math.min(46, h * 0.43)
  const extra = stack ? 0 : plateSize + 4
  const plate = frame(stack ? (rail - plateSize) / 2 : side + 2, (h - plateSize) / 2, plateSize, plateSize)
  const start = side + extra + 3
  const width = w - start - side - 3
  const gap = 8
  const markers = h >= 160 ? 22 : 0
  const height = h - markers - 12
  const group = (count: number, cols: number, lines: number, beside: boolean, moveText = false) => ({
    w,
    h,
    plate,
    rails,
    total,
    start,
    width,
    height,
    count,
    cols,
    rows: Math.ceil(count / cols),
    gap,
    lines,
    beside,
    moveText,
    markers,
    pages: Math.max(1, Math.ceil(total / Math.max(1, count))),
  })
  const minSize = w >= 750 ? 146 : w >= 540 ? 126 : w >= 350 ? 116 : 100
  const maxCols = Math.max(1, Math.min(7, total, Math.floor((width + gap) / (minSize + gap))))
  let best: ReturnType<typeof group> | null = null
  for (let rows = h >= 370 ? 2 : 1; rows > 0; rows--) {
    for (let cols = maxCols; cols >= 1; cols--) {
      const cell = (width + gap) / cols - gap
      const lines = Math.ceil(measure(cell))
      const space = (height + gap) / rows - gap - lines - 6
      const count = Math.min(total, rows * cols)
      if (space >= Math.min(86, Math.max(56, h * 0.33)) && (!best || count > best.count))
        best = group(count, cols, lines, false)
    }
  }
  if (best) return best
  // One item at a time, usually with the name and quantity beside the model.
  const labelWidth = width - Math.min(width * 0.4, height * 1.3) - gap
  const lines = Math.ceil(measure(labelWidth))
  if (labelWidth >= 72 && lines <= height) return group(1, 1, lines, true)
  const below = Math.ceil(measure(width))
  if (below + 50 <= height) return group(1, 1, below, false)
  // At extreme text sizes, show the complete selected row below the viewport.
  return group(1, 1, 0, false, true)
}
export type Grid = ReturnType<typeof plan>
export function layout(grid: Grid, page: number) {
  const { height, count, cols, rows, gap, lines, start, width, plate, rails, total } = grid
  const first = page * count,
    n = Math.min(count, total - first)
  const slots: Slot[] = []
  const cw = (width + gap) / cols - gap,
    ch = (height + gap) / rows - gap
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols),
      col = i % cols
    const rowCols = Math.min(n - row * cols, cols)
    const x = start + ((cols - rowCols) * (cw + gap)) / 2 + col * (cw + gap)
    const y = 6 + row * (ch + gap)
    const side = Math.min(cw * 0.4, ch * 1.3)
    const model = grid.beside ? frame(x, y, side, ch) : frame(x, y, cw, grid.moveText ? ch : ch - lines - 6)
    const label = grid.moveText
      ? null
      : grid.beside
        ? frame(x + side + gap, y + (ch - lines) / 2, cw - side - gap, lines)
        : frame(x, y + ch - lines, cw, lines)
    slots.push({ index: first + i, model, label })
  }
  return { slots, plate, rails }
}
