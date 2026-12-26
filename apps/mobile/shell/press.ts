/**
 * A glass button under a finger: it grows, light gathers in it, and it leans after a finger that
 * wanders off, as the buttons of iOS do. Only the drawing moves. The button itself stays where
 * it is and is pressed as any other.
 */
import type { PressFrame } from '@moerat/liquid-glass'
import { motion } from '../ui.ts'
import type { Part } from './engine.ts'

/** Room around a button for its growth and its lean, so neither is cut off. */
const REACH = 40
/** Read by styles/material.css, which moves what stands on the glass along with it. */
const MOVED = '--pressed'

/** Moves what stands on the glass as the glass itself has moved. */
function along({ body, scale }: PressFrame, width: number, height: number) {
  const x = body.x + (body.width - width) / 2
  const y = body.y + (body.height - height) / 2
  return `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${scale.toFixed(4)})`
}

export const press: Part = ({ kit, scene, handle }) => {
  const button = handle.element
  const machine = kit.createPressMachine({ reducedMotion: () => !motion() })
  const over = new AbortController()
  let finger: number | null = null
  let resting = true
  handle.update({ overhang: REACH })
  const stop = scene.animate(
    (_, dt) => {
      if (resting && !machine.pressed) return false
      const { width, height } = handle.size
      machine.size(width, height)
      const frame = machine.advance(dt)
      resting = !frame.moving && !machine.pressed
      handle.setShapes(resting ? [] : kit.pressShapes(frame, handle.radii), 'press')
      if (resting) button.style.removeProperty(MOVED)
      else button.style.setProperty(MOVED, along(frame, width, height))
      return frame.moving
    },
    { movesLayout: false },
  )
  const release = ({ pointerId }: PointerEvent) => {
    if (pointerId !== finger) return
    finger = null
    machine.release()
    scene.requestFrame()
  }
  const options = { signal: over.signal, passive: true }
  button.addEventListener(
    'pointerdown',
    ({ pointerId, button: which }) => {
      if (which !== 0 || finger !== null) return
      finger = pointerId
      resting = false
      machine.press()
      scene.requestFrame()
    },
    options,
  )
  window.addEventListener(
    'pointermove',
    ({ pointerId, clientX, clientY }) => {
      if (pointerId !== finger) return
      const box = button.getBoundingClientRect()
      machine.move({ x: clientX - box.left, y: clientY - box.top })
      scene.requestFrame()
    },
    options,
  )
  window.addEventListener('pointerup', release, options)
  window.addEventListener('pointercancel', release, options)
  return () => {
    over.abort()
    stop()
    button.style.removeProperty(MOVED)
  }
}
