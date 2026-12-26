/** Picks the pictures of the welcome out of the owner's library, and stops when one is missing. */
import type { IntroLibrary, Picture } from '../apps/mobile/intro/pictures.ts'
import { needed } from '../apps/mobile/intro/scenes.ts'

export function introLibrary(all: ReadonlyMap<string, Picture>): IntroLibrary {
  return Object.fromEntries(
    needed().map((key) => {
      const picture = all.get(key)
      if (!picture) throw new Error(`The introduction shows ${key}, which is not in content/menu`)
      const { src, thumb, width, height, tone } = picture
      return [key, { src, thumb, width, height, tone }]
    }),
  )
}
