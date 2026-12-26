/**
 * The lens of a row of choices on glass, as on iOS. A finger lifts the pill behind the open
 * choice into a clear lens that magnifies what it passes, follows the finger, and settles on the
 * nearest choice when it is let go. The machine that moves it comes with the kit. This connects
 * it to the page, and turns it on its side for a bar that stands upright, which the kit has not
 * thought of.
 */
import type { LensFrame, Point, Radii, Rect, Rgba, Shape } from '@moerat/liquid-glass'
import { motion } from '../ui.ts'
import { channels } from './colour.ts'
import type { Part } from './engine.ts'
import { finger } from './finger.ts'
import { corners } from './presence.ts'

type Row = {
  bar: HTMLElement
  parts: readonly HTMLElement[]
  /**
   * The pill of a bar that floats, as the tabs do. The kit then draws it at rest too, and its
   * text colour is the accent of what lies in the lens. Without one this is a row on the page,
   * which keeps its own look until it is touched.
   */
  pill?: HTMLElement
  /** Which one is open, from 0. */
  chosen: () => number
  /** The finger let go here. */
  choose: (index: number) => void
}
/** While the lens is up the kit draws the marks, so that it can bend them (styles/bars.css). */
const LIFTED = 'lifted'
/** Below this the lens is the pill again. */
const FLAT = 0.001

const flip = ({ x, y, width, height }: Rect): Rect => ({ x: y, y: x, width: height, height: width })
const turn = ([a, b, c, d]: Radii): Radii => [a, d, c, b]
const box = (node: HTMLElement): Rect => ({
  x: node.offsetLeft,
  y: node.offsetTop,
  width: node.offsetWidth,
  height: node.offsetHeight,
})
const rgba = (node: HTMLElement): Rgba => {
  const [red = 0, green = 0, blue = 0, opacity = 1] = channels(getComputedStyle(node).color)
  return [red, green, blue, opacity]
}

export function lens({ bar, parts, pill, chosen, choose }: Row) {
  let follow = () => {}
  const profile = pill ? 'tabBar' : 'segmented'
  const part: Part = ({ kit, scene, handle }) => {
    const measure = () => {
      const upright = bar.offsetHeight > bar.offsetWidth
      const place = (node: HTMLElement) => (upright ? flip(box(node)) : box(node))
      const whole = { ...box(bar), x: 0, y: 0 }
      return {
        upright,
        ...(pill && { selectionColor: rgba(pill) }),
        /** In two lines there is no way for a lens to slide along. */
        oneLine: upright || parts.every(({ offsetTop }) => offsetTop === parts[0]?.offsetTop),
        layout: {
          bar: upright ? flip(whole) : whole,
          segments: parts.map(place),
          dpr: window.devicePixelRatio || 1,
        },
      }
    }
    let now = measure()
    let shown: readonly Shape[] = []
    let lifted = false
    const machine = kit.createLensMachine(now.layout, chosen(), {
      profile,
      reducedMotion: () => !motion(),
    })
    const lift = (on: boolean) => {
      if (on === lifted) return
      lifted = on
      bar.classList.toggle(LIFTED, on)
      if (pill) handle.update({ labelsInGlass: on })
    }
    const draw = (frame: LensFrame) => {
      const all = kit.lensShapes(frame, {
        bar: corners(bar),
        segment: null,
        restBar: now.layout.bar,
        ...('selectionColor' in now && { selectionColor: now.selectionColor }),
      })
      // A row is no glass itself, so only what moves on it is drawn, and only while it moves.
      const flat = pill ? all : lifted ? all.filter(({ role }) => role !== 'body') : []
      const shapes = now.upright
        ? flat.map((one) => ({ ...one, rect: flip(one.rect), radii: turn(one.radii) }))
        : flat
      if (!kit.sameShapes(shapes, shown)) handle.setShapes(shapes, 'lens')
      shown = shapes
    }
    const stop = scene.animate(
      (time, dt) => {
        const frame = machine.advance(dt, time)
        lift(frame.lift > FLAT || machine.touching)
        draw(frame)
        return frame.moving
      },
      { movesLayout: false },
    )
    const refresh = () => {
      now = measure()
      machine.layout(now.layout)
      handle.update(kit.lensRoom(now.layout, profile))
      scene.requestFrame()
    }
    const point = ({ x, y }: Point) => (now.upright ? { x: y, y: x } : { x, y })
    const nearest = ({ x }: Point) => {
      const away = now.layout.segments.map((one) => Math.abs(one.x + one.width / 2 - x))
      return away.indexOf(Math.min(...away))
    }
    const letGo = finger(bar, scene, {
      down(touch) {
        refresh()
        if (!now.oneLine) return false
        if (!pill) machine.select(chosen(), false)
        machine.press(nearest(point(touch)), point(touch))
        return true
      },
      move(touch) {
        machine.move(point(touch))
        scene.requestFrame()
      },
      up(kept) {
        const index = machine.release(kept)
        scene.requestFrame()
        if (kept) choose(index)
      },
    })
    const resized = new ResizeObserver(refresh)
    resized.observe(bar)
    follow = () => {
      refresh()
      machine.select(chosen())
    }
    return () => {
      follow = () => {}
      letGo()
      resized.disconnect()
      stop()
      bar.classList.remove(LIFTED)
    }
  }
  /** `follow` brings the lens to the open choice when that was changed by something else. */
  return { part, follow: () => follow() }
}
