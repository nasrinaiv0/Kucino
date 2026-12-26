/**
 * Liquid glass in browsers and the Android app. It bends and frosts what lies behind a surface,
 * magnifies its edge and catches the light there, as the glass of current iOS does. Until the
 * kit has drawn a surface, and wherever it cannot, the page's own frosted glass is there
 * (standin.ts).
 *
 * There are two kinds, as on iOS. Small glass is a bar, a button or a field. It has no colour of
 * its own and turns dark or light with what is behind it, and what stands on it turns with it
 * (styles/material.css). A sheet is large, holds words to read, and never turns. It keeps some
 * of the theme's colour.
 *
 * The live 3D picture is not handed to the kit. Copying it out every frame stalls the drawing.
 */
import type { GlassSurfaceHandle } from '@moerat/liquid-glass'
import { channels } from './colour.ts'
import { load, type Part, wanted } from './engine.ts'
import { corners, presence } from './presence.ts'
import { press } from './press.ts'
import { standIn } from './standin.ts'

/** The kit's own limit for glass that turns with what is behind it, on its shorter side. */
const SMALL = 88
/**
 * The theme's colour in a sheet. Measured with pure black and pure white behind it, text then
 * keeps more than 4.5:1 in every theme; the kit's bare glass does not.
 */
const VEIL = 'var(--veil)'

/** Whether the page draws the surface dark, whatever the theme: the photo viewer is. */
const isDark = (surface: HTMLElement) =>
  Math.max(...channels(getComputedStyle(surface).backgroundColor).slice(0, 3)) < 0.5

/** Draws the kit's glass under a surface while it is on the page. */
export function liquid(surface: HTMLElement, part?: Part) {
  if (!wanted()) return
  const own = standIn(surface)
  const moves = part ?? (surface.matches('button, a') ? press : undefined)
  let handle: GlassSurfaceHandle | undefined
  let still: (() => void) | undefined
  const place = async () => {
    // Read before the kit takes over and the colour is its own.
    const dark = isDark(surface)
    const engine = await load()
    if (!engine || engine.scene.error || !surface.isConnected || handle) return
    const panel = Math.min(surface.offsetWidth, surface.offsetHeight) > SMALL
    handle = engine.scene.addSurface(surface, {
      radius: corners(surface),
      material: 'regular',
      ...(panel
        ? { tint: VEIL, floating: true, appearance: dark ? 'dark' : 'light', adaptive: false }
        : { shadowLift: 1 }),
    })
    still = moves?.({ ...engine, handle })
  }
  presence(surface, {
    here(size) {
      own.start(size)
      void place()
    },
    resized(size) {
      handle?.update({ radius: corners(surface) })
      own.resized(size)
    },
    gone() {
      still?.()
      still = undefined
      handle?.remove()
      handle = undefined
      own.stop()
    },
  })
}
