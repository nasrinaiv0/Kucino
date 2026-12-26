/**
 * The page's own frosted glass stands in for the kit's while the kit's is not there yet, or is
 * there at the wrong size. styles/material.css reads the two marks this sets.
 */
import { motion } from '../ui.ts'

/**
 * When a surface changes size, the kit leaves its glass at the old size until it has drawn the
 * new one, which is a few frames on a phone and far longer on a slow machine.
 */
const RESIZING = 'glassResizing'
/**
 * The kit says that its glass is there as soon as it has asked for the picture. A busy phone
 * may need most of a second more to put it on the screen. Until it is there the page's own glass
 * stays, so words behind a bar never show through it bare. If it never comes, it just stays.
 */
const SHOWN = 'glassShown'
const ENTERED = 'data-lg-entered'
const LOOK_EVERY = 60
const LOOK_FOR = 20_000
/** How long the glass may take to follow a new size before it is shown as it is. */
const FOLLOW_FOR = 1500
/** The kit's glass fades in over the page's own, so the change is never seen as a jump. */
const FADE: KeyframeAnimationOptions = { duration: 320, easing: 'ease-out' }

const canvasOf = (surface: HTMLElement) => surface.querySelector<HTMLCanvasElement>(':scope > canvas')
/**
 * Whether a picture has reached the kit's canvas. A canvas drawn from another thread keeps the
 * size every new canvas has, 300 by 150, until its first picture arrives.
 */
function painted(surface: HTMLElement) {
  const canvas = canvasOf(surface)
  return !!canvas && (canvas.width !== 300 || canvas.height !== 150)
}
/** The size of the picture that is on the kit's canvas now. It follows the canvas's place a little later. */
function pictured(surface: HTMLElement) {
  const canvas = canvasOf(surface)
  return canvas ? `${canvas.width}x${canvas.height}` : ''
}
/** Where the kit has put its glass under a surface, as it wrote it. */
function placed(surface: HTMLElement) {
  const glass = canvasOf(surface)
  return glass ? `${glass.style.width} ${glass.style.height}` : ''
}

export function standIn(surface: HTMLElement) {
  let arriving = 0
  let following = 0
  let size = ''
  /** The size the kit's glass still has, and where it stood, while the surface waits for it. */
  let stale = { size: '', glass: '', picture: '' }
  // The kit moves its glass to the new size by writing the canvas's place.
  const settled = new MutationObserver(() => {
    if (surface.hasAttribute(ENTERED) && !arriving) arrive(performance.now() + LOOK_FOR)
    if (RESIZING in surface.dataset && !following && placed(surface) !== stale.glass)
      follow(performance.now() + FOLLOW_FOR)
  })
  /** The canvas has its new place. Its picture is drawn elsewhere and may still be the old one. */
  const follow = (until: number) => {
    following = requestAnimationFrame(() => {
      following = 0
      if (!(RESIZING in surface.dataset)) return
      if (pictured(surface) !== stale.picture || performance.now() > until) delete surface.dataset[RESIZING]
      else follow(until)
    })
  }
  /** Hands the surface over to the kit in the frame after its first picture. */
  const arrive = (until: number) => {
    arriving = window.setTimeout(() => {
      if (painted(surface)) {
        surface.dataset[SHOWN] = ''
        if (motion()) canvasOf(surface)?.animate({ opacity: [0, 1] }, FADE)
      } else if (performance.now() < until) arrive(until)
    }, LOOK_EVERY)
  }
  return {
    start(now: string) {
      size = now
      settled.observe(surface, { attributes: true, attributeFilter: ['style', ENTERED], subtree: true })
    },
    resized(now: string) {
      if (RESIZING in surface.dataset) {
        // Back at the size the glass still has: there is nothing to wait for.
        if (now === stale.size) delete surface.dataset[RESIZING]
      } else if (now !== size && surface.hasAttribute(ENTERED)) {
        stale = { size, glass: placed(surface), picture: pictured(surface) }
        surface.dataset[RESIZING] = ''
      }
      size = now
    },
    stop() {
      settled.disconnect()
      window.clearTimeout(arriving)
      arriving = 0
      cancelAnimationFrame(following)
      following = 0
      delete surface.dataset[SHOWN]
      delete surface.dataset[RESIZING]
    },
  }
}
