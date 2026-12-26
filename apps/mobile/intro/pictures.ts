/** The pictures of the welcome, baked in by tools/intro.ts. */
import type { Photo } from '../gallery/photos.ts'
import { type Kind, keyOf } from './scenes.ts'

export type Picture = Pick<Photo, 'src' | 'thumb' | 'width' | 'height' | 'tone'>
export type IntroLibrary = Readonly<Record<string, Picture>>
declare const __INTRO__: IntroLibrary
const library: IntroLibrary = typeof __INTRO__ === 'undefined' ? {} : __INTRO__

export const pictureOf = (dish: string, shot: Kind): Picture | null => library[keyOf(dish, shot)] ?? null
