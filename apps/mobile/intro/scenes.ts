/**
 * What is seen while each phrase of the welcome is said. The pictures are the owner's own, from
 * the menu's library, and the same files the dishes' pages show. The build stops when one of
 * them is missing (tools/intro.ts). None of these dishes has pork in it, because everyone who
 * comes in sees them before anyone could say what they do not eat.
 */
import type { Focus } from '../gallery/photos.ts'

/** What a picture in the library shows, by its number: tools/menu.ts names them. */
export type Kind = 1 | 2 | 3 | 4 | 5
/** Where the eye is drawn, across and down the screen, and how much closer the camera comes. */
export type Look = readonly [x: number, y: number, closer: number]
export type Frame = {
  readonly dish: string
  readonly shot: Kind
  /** The part of the picture that stays in view on a tall screen. */
  readonly part: Focus
  readonly from: Look
  readonly to: Look
  /** Milliseconds after the phrase begins. */
  readonly after?: number
}
export type Scene =
  /** One picture, or a few that follow one another. */
  | { readonly kind: 'views'; readonly frames: readonly Frame[]; readonly melt: number }
  /** A dish from above, which opens onto what it is made of. */
  | { readonly kind: 'opens'; readonly dish: Frame; readonly inside: Frame }
  /** Many dishes at once. */
  | { readonly kind: 'wall'; readonly dishes: readonly string[] }

const still: Look = [0.5, 0.5, 1]
const SLOW = 1100
const QUICK = 380

/** Seen behind "Come in". The press walks into it, and the first phrase is said on the way. */
export const DOORWAY: Frame = {
  dish: 'halo',
  shot: 4,
  part: [0.43, 0.5, 1],
  from: [0.5, 0.5, 1],
  to: [0.62, 0.62, 1.55],
}

/** By line and phrase, like the script. `null` leaves the picture that is there to go on. */
export const SCENES: readonly (readonly (Scene | null)[])[] = [
  [
    // Come in.
    null,
    // The kitchen is warm.
    {
      kind: 'views',
      melt: SLOW,
      frames: [
        { dish: 'jhol_momo', shot: 4, part: [0.5, 0.5, 1], from: [0.4, 0.3, 1.16], to: [0.5, 0.6, 1.02] },
      ],
    },
  ],
  [
    // Every dish begins as simple things: the eye goes from the rice to the garlic.
    {
      kind: 'views',
      melt: SLOW,
      frames: [{ dish: 'plov', shot: 1, part: [0.58, 0.5, 1], from: [0.4, 0, 1.16], to: [0.8, 0.12, 1.6] }],
    },
    // rice, garlic, a little patience: the patience is a pot that is stirred for hours.
    {
      kind: 'views',
      melt: 900,
      frames: [
        { dish: 'haleem', shot: 4, part: [0.52, 0.5, 1], from: still, to: [0.5, 0.7, 1.14], after: 1150 },
      ],
    },
  ],
  [
    // Here I will show you each one.
    {
      kind: 'views',
      melt: QUICK,
      frames: [
        { dish: 'kunefe', shot: 3, part: [0.47, 0.5, 1], from: still, to: [0.5, 0.4, 1.12] },
        {
          dish: 'jaffna_crab_curry',
          shot: 3,
          part: [0.5, 0.5, 1],
          from: still,
          to: [0.5, 0.4, 1.12],
          after: 700,
        },
        {
          dish: 'mango_sticky_rice',
          shot: 3,
          part: [0.5, 0.5, 1],
          from: still,
          to: [0.5, 0.4, 1.12],
          after: 1400,
        },
      ],
    },
    // Open a dish, and see what goes in it.
    {
      kind: 'opens',
      dish: { dish: 'bibimbap', shot: 2, part: [0.5, 0.5, 1], from: [0.5, 0.5, 1.02], to: [0.5, 0.5, 1.3] },
      inside: {
        dish: 'bibimbap',
        shot: 1,
        part: [0.52, 0.5, 1],
        from: [0.5, 0.5, 1.35],
        to: [0.5, 0.5, 1.02],
      },
    },
  ],
  [
    // Tell me who is eating and what you can spend,
    {
      kind: 'views',
      melt: SLOW,
      frames: [
        { dish: 'haleem', shot: 5, part: [0.5, 0.5, 1], from: [0.5, 0.8, 1.18], to: [0.5, 0.4, 1.02] },
      ],
    },
    // and we will plan it together.
    {
      kind: 'wall',
      dishes: [
        'bibimbap',
        'gulab_jamun',
        'lamb_karahi',
        'mango_pomelo_sago',
        'galbi',
        'rasmalai',
        'shorshe_ilish',
        'kung_pao_chicken',
        'halo',
        'japchae',
        'rogan_josh',
        'kunefe',
      ],
    },
  ],
  [
    // Now wash your hands.
    {
      kind: 'views',
      melt: SLOW,
      frames: [{ dish: 'cendol', shot: 4, part: [0.47, 0.5, 1], from: still, to: [0.55, 0.75, 1.16] }],
    },
    // Let us cook.
    {
      kind: 'views',
      melt: 700,
      frames: [
        { dish: 'lamb_karahi', shot: 4, part: [0.5, 0.5, 1], from: [0.6, 0.8, 1.2], to: [0.5, 0.5, 1.02] },
      ],
    },
  ],
]
/** The wall shows the small pictures that Explore uses, of the dish close by. */
export const WALL: Kind = 3

/**
 * The camera at one place. Coming closer to a point inside the picture never shows its edge,
 * and neither does any place on the way between two such looks.
 */
export const camera = ([x, y, closer]: Look) =>
  `translate(${(1 - closer) * x * 100}%, ${(1 - closer) * y * 100}%) scale(${closer})`

export const keyOf = (dish: string, shot: Kind) => `${dish}-${shot}`
function framesOf(scene: Scene): readonly Frame[] {
  if (scene.kind === 'views') return scene.frames
  return scene.kind === 'opens' ? [scene.dish, scene.inside] : []
}
/** Every picture the welcome needs, each once. */
export function needed(): string[] {
  const scenes = SCENES.flat().filter((scene) => scene !== null)
  const large = [DOORWAY, ...scenes.flatMap(framesOf)].map(({ dish, shot }) => keyOf(dish, shot))
  const small = scenes.flatMap((scene) => (scene.kind === 'wall' ? scene.dishes : []))
  return [...new Set([...large, ...small.map((dish) => keyOf(dish, WALL))])]
}
