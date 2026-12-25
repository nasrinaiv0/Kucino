import type { Box3 } from 'three'
import { contains, overlaps, type Rect, type Slot } from './space.ts'

/**
 * What can be seen in one frame: the dish first, then each ingredient. The lists are kept
 * from frame to frame and only counted afresh, so drawing a frame makes nothing new.
 */
export class Shown {
  readonly boxes: Box3[] = []
  readonly rects: Rect[] = []
  /** The ingredient each one is, or -1 for the dish and for anything still on its way. */
  readonly indexes: number[] = []
  count = 0
  /** The next rectangle not yet in use this frame. */
  spare() {
    const rect = this.rects[this.count] ?? { x: 0, y: 0, w: 0, h: 0 }
    this.rects[this.count] = rect
    return rect
  }
  keep(box: Box3, rect: Rect, index: number) {
    this.boxes[this.count] = box
    this.rects[this.count] = rect
    this.indexes[this.count] = index
    this.count++
  }
  /**
   * Whether a settled ingredient leaves its place or lies over anything else on show.
   * Orthographic projection is conservative even for rotating, concave ingredients, so
   * a hidden ingredient is rejected instead of drawn.
   */
  hidden(home: Rect, box: Box3, rect: Rect, slots: readonly Slot[], rails: readonly Rect[]) {
    if (!contains(home, rect)) return true
    for (let i = 0; i < this.count; i++) {
      const other = this.rects[i]
      if (this.boxes[i]?.intersectsBox(box) || (other && overlaps(rect, other))) return true
    }
    for (const { label } of slots) if (label && overlaps(rect, label)) return true
    for (const rail of rails) if (overlaps(rect, rail)) return true
    return false
  }
}
