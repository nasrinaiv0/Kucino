import type { Soon } from './dishes.ts'

/** A page would rather open without these dishes than wait longer for them. */
const PATIENCE = 1500
let held: Promise<readonly Soon[]> | null = null
/**
 * Dishes whose recipes are still to come. The list is fetched on its own once the app is open,
 * and pages work without it: with no connection there are simply no such dishes.
 */
export function comingSoon(): Promise<readonly Soon[]> {
  held ??= import('./dishes.ts').then(
    ({ menu }) => menu,
    () => {
      held = null
      return []
    },
  )
  return Promise.race([
    held,
    new Promise<readonly Soon[]>((resolve) => {
      setTimeout(() => resolve([]), PATIENCE)
    }),
  ])
}
