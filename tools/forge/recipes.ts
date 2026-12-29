// What the C++ forge does to each food. Lengths are centimetres.

/** Bumps the forge knows how to raise, in the order the C++ side numbers them. */
export const RELIEFS = ['none', 'flesh', 'cream', 'skin', 'crystal'] as const

/** Ways to lie on a food, in the order the C++ side numbers them. */
export const KINDS = ['film', 'crumbs', 'drops'] as const

export type Heap = {
  middle: [number, number, number]
  size: [number, number, number]
  core: number
  /** Grains packed, and the most kept once hidden ones are dropped. */
  count: number
  keep: number
  length: number
  girth: number
  sides: number
  rings: number
  /** Linear light, not screen colour. */
  color: [number, number, number]
  loose: number
  floor: number
  taper: number
}
export type Work = {
  relax?: number
  edge?: number
  rounds?: number
  relief?: (typeof RELIEFS)[number]
  height?: number
  width?: number
  /** How fast light fades inside, per centimetre. Leave out for food that lets none through. */
  fade?: number
  /** Does not block light: glass, and stock that the app draws as a clear liquid. */
  clear?: boolean
  /** Shrinks the piece towards the middle of the heap that covers it. */
  under?: number
  /** Strength of the shade in the model's own material. */
  shade?: number
}
/** Something that lies on a finished food. See `layers.hpp` for how each kind finds its place. */
export type Layer = {
  kind: (typeof KINDS)[number]
  /** Materials it may lie on. */
  on: RegExp
  /** An existing material it adds to, or a new one that travels with the first food it lies on. */
  into: RegExp | { name: string; color?: Rgb; opacity?: number; rough: number }
  count: number
  /** Smallest and largest: half the width of a run, or the radius of a crumb or drop. */
  size: readonly [number, number]
  /** Thickness of a film, or height of a drop as a share of its radius. */
  height: number
  /** How far sauce runs, or how strongly crumbs and drops gather in patches, 0 to 1. */
  run?: number
  /** The least a surface may face up to be landed on: 1 is level, -1 is any. */
  up?: number
  /** Keeps poured sauce near the summit. */
  crown?: number
  floor?: number
  /** Nearest and furthest from the middle of the food it lies on. */
  ring?: readonly [number, number]
  /** Linear light where it is thin and where it is deep, or from one crumb to the next. */
  thin?: Rgb
  deep?: Rgb
}
type Rgb = readonly [number, number, number]
const WORK: readonly (readonly [RegExp, Work])[] = [
  [/^broth/i, { clear: true }],
  [/^milled grains/i, { under: 0.84, fade: 1.5 }],
  [/^steamed rice/i, { fade: 5, shade: 0.62 }],
  [/^pork belly|^simmered/i, { fade: 1.5 }],
  [/^oxtail/i, { edge: 0.42, rounds: 2, relief: 'flesh', height: 0.045, width: 0.45, fade: 2.6 }],
  [/^reduced soy/i, { edge: 0.46, rounds: 1, relief: 'skin', height: 0.02, width: 0.3, fade: 2.4 }],
  [/^poached skin/i, { edge: 0.34, rounds: 1, relief: 'skin', height: 0.028, width: 0.34, fade: 1.5 }],
  [/^chicken flakes/i, { edge: 0.3, rounds: 1, relief: 'flesh', height: 0.02, width: 0.2, fade: 2.2 }],
  [/^peeled shrimp/i, { edge: 0.28, rounds: 1, fade: 1.6 }],
  [/^amber tendons|^stock tendons|^marrow/i, { edge: 0.32, rounds: 1, fade: 1.6 }],
  [/^sour tomato/i, { relax: 1, edge: 0.3, rounds: 1, relief: 'skin', height: 0.018, width: 0.5, fade: 0.9 }],
  [/^taro/i, { relax: 2, edge: 0.26, rounds: 3, relief: 'skin', height: 0.022, width: 0.35, fade: 1 }],
  [/^sliced roots/i, { relax: 1, edge: 0.34, rounds: 2, relief: 'skin', height: 0.016, width: 0.3, fade: 1 }],
  [
    /^green papaya/i,
    { relax: 1, edge: 0.34, rounds: 2, relief: 'skin', height: 0.022, width: 0.4, fade: 0.8 },
  ],
  [/^banana heart/i, { edge: 0.36, rounds: 2, relief: 'flesh', height: 0.015, width: 0.3, fade: 1.6 }],
  [
    /^poached pear/i,
    { relax: 3, edge: 0.2, rounds: 1, relief: 'skin', height: 0.014, width: 0.18, fade: 0.7 },
  ],
  [
    /^churned lemon ice|^ube ice cream/i,
    { relax: 9, edge: 0.26, rounds: 1, relief: 'cream', height: 0.17, width: 0.95, fade: 1.1 },
  ],
  [
    /^shaved ice/i,
    { relax: 1, edge: 0.3, rounds: 1, relief: 'crystal', height: 0.12, width: 0.24, fade: 0.5 },
  ],
  [
    /^purple yam jam/i,
    { relax: 2, edge: 0.32, rounds: 2, relief: 'cream', height: 0.07, width: 0.8, fade: 2.4 },
  ],
  [/^egg custard/i, { edge: 0.45, rounds: 2, relief: 'skin', height: 0.01, width: 0.3, fade: 0.8 }],
  [/^caramel/i, { edge: 0.3, rounds: 2, fade: 1 }],
  [/^nata|^kaong/i, { relax: 1, edge: 0.34, rounds: 1, fade: 0.6 }],
  [/^chickpeas|^red mung/i, { edge: 0.4, rounds: 1, relief: 'skin', height: 0.012, width: 0.3, fade: 1.6 }],
  [/^durum wheat|^turned pasta/i, { fade: 7 }],
  [/^rice noodles|^vermicelli/i, { fade: 9 }],
  [/^string bean|^green chile/i, { edge: 0.3, rounds: 1, fade: 1.1 }],
  [/^carrot|^ginger|^lemon zest|^juice sacs|^calamansi/i, { edge: 0.36, rounds: 1, fade: 1.8 }],
  [/^soft onion|onion fragments/i, { edge: 0.24, rounds: 1, fade: 1.6 }],
  [/^wilted greens|^bay leaf|^cabbage/i, { edge: 0.34, rounds: 1, fade: 5 }],
  [/^stem/i, { fade: 3 }],
  [/garlic/i, { relax: 1, edge: 0.2, rounds: 1, relief: 'skin', height: 0.012, width: 0.15, fade: 2 }],
  [/fragments/i, { fade: 3 }],
  [/^bagoong/i, { fade: 3 }],
  [/^annatto peanut sauce|^soy and vinegar/i, { edge: 0.7, rounds: 1 }],
  // Raised from a photograph (tools/plated), so the shape and the grain are already there.
  [/^pictured egg/i, { fade: 1 }],
  [/^pictured (pork|beef|lamb|chicken|duck|fish|shrimp|crab)/i, { fade: 1.7 }],
  [/^pictured (rice|seaweed)/i, { fade: 5 }],
  // Built piece by piece: every edge is meant, so nothing is smoothed away, and less light comes through.
  // What the eye passes through keeps its own measure of that, so none is worked out for it.
  [/^pictured pieces clear/i, {}],
  [/^pictured pieces/i, { fade: 2.8 }],
  [/^pictured/i, { relax: 1, fade: 1.7 }],
  [/^bare paper/i, { fade: 9 }],
]
/** Raw ingredients. Their names come from the ingredient studio and start with MAT_. */
const RAW: readonly (readonly [RegExp, Work])[] = [
  [/belly/, { fade: 1.4 }],
  [/(beef|lamb)_cut/, { fade: 1.3 }],
  [/papaya_half/, { fade: 1 }],
  [/chicken_skin/, { fade: 1.2 }],
  [/beef/, { fade: 1.3 }],
  [/poached_fibre/, { fade: 1.5 }],
  [/prawn/, { edge: 0.34, rounds: 1, fade: 1 }],
  [/clove/, { fade: 1.4 }],
  [/ginger_skin|taro_skin/, {}],
  [
    /(ginger|taro|horseradish|carrot|calamansi|onion|eggplant)_cut/,
    { edge: 0.4, rounds: 1, relief: 'skin', height: 0.008, width: 0.3, fade: 1 },
  ],
  [
    /horseradish_skin|carrot_skin/,
    { edge: 0.5, rounds: 1, relief: 'skin', height: 0.014, width: 0.28, fade: 1.5 },
  ],
  [/papery_rind/, { edge: 0.45, rounds: 1, fade: 2 }],
  [/tomato_peel|tomato_flesh|papaya_flesh|green_papaya/, { fade: 1.1 }],
  [/calyx|_stem/, { fade: 4 }],
  [/pear_skin|citrus_rind|lemon_zest/, { edge: 0.42, rounds: 1, fade: 1.2 }],
  [/tomato_cut/, { edge: 0.42, rounds: 2, relief: 'skin', height: 0.014, width: 0.35, fade: 0.8 }],
  [/aubergine$/, { edge: 0.8, rounds: 1 }],
  [/banana_bract|heart/, { edge: 1.2, rounds: 1, fade: 3 }],
  [/cabbage_veins/, { edge: 1.7, rounds: 1, fade: 3 }],
  [/_veins/, { fade: 5 }],
  [/chil[ei]_skin|snap_bean/, { edge: 0.3, rounds: 1, fade: 1.2 }],
  [/leche_flan/, { fade: 0.7 }],
  [/ice_cream/, { fade: 1 }],
  [/frozen_curls/, { relax: 2, fade: 1 }],
  [/^MAT_ice_/, { fade: 0.6 }],
  [/coconut_gel|palm_fruit/, { fade: 0.28 }],
  [/steamed_grain|soaked_noodle/, { fade: 4 }],
  [/bean|cartilage|marrow|seed|rice_bed/, { fade: 1.6 }],
  [/_pieces|_flecks|clumps|crystals/, { fade: 4 }],
]
/** Steamed long-grain rice, turned out of a bowl. Colour is a warm white. */
const RICE = {
  core: 0.8,
  length: 0.74,
  girth: 0.225,
  sides: 6,
  rings: 4,
  color: [0.9, 0.86, 0.77],
  taper: 1,
} as const
const heap = (part: Pick<Heap, 'middle' | 'size' | 'count' | 'keep' | 'loose' | 'floor'>): Heap => ({
  ...RICE,
  color: [...RICE.color],
  ...part,
})
export const HEAPS: Readonly<Record<string, Heap>> = {
  adobo: heap({
    middle: [5.17, 0.61, -4.145],
    size: [4.85, 4.75, 4.72],
    count: 2100,
    keep: 1280,
    loose: 9,
    floor: 0.7,
  }),
  kare: heap({
    middle: [6.13, 0.61, -3.83],
    size: [3.91, 4.15, 3.72],
    count: 1300,
    keep: 900,
    loose: 7,
    floor: 0.7,
  }),
}
/** Water, stock or oil that beads on a food. Clear, so the food under it still shows. */
const beads = (name: string, color: Rgb = [1, 1, 1], opacity = 0.1) => ({
  name: `${name} dew`,
  color,
  opacity,
  rough: 0.06,
})
const SOY = { thin: [0.115, 0.032, 0.009], deep: [0.03, 0.008, 0.003] } as const
const PEANUT = { thin: [0.5, 0.17, 0.04], deep: [0.4, 0.115, 0.02] } as const
/** Black pepper, cracked: grey-white hearts among black husks. */
const PEPPER = { thin: [0.02, 0.015, 0.012], deep: [0.13, 0.09, 0.055] } as const
const GARLIC = { thin: [0.62, 0.4, 0.17], deep: [0.4, 0.17, 0.045] } as const
/** Stock beads on whatever stands out of the bowl. */
const SOUP: readonly Layer[] = [
  {
    kind: 'drops',
    on: /^green chile/i,
    into: beads('Green chile'),
    count: 60,
    size: [0.04, 0.2],
    height: 0.46,
    up: 0.1,
    floor: 5.9,
  },
  {
    kind: 'drops',
    on: /^sour tomato/i,
    into: beads('Sour tomato'),
    count: 70,
    size: [0.04, 0.2],
    height: 0.46,
    up: 0.1,
    floor: 5.9,
  },
  {
    kind: 'drops',
    on: /^wilted greens/i,
    into: beads('Wilted greens'),
    count: 80,
    size: [0.04, 0.17],
    height: 0.5,
    up: 0.3,
    floor: 5.9,
  },
]
export const LAYERS: Readonly<Record<string, readonly Layer[]>> = {
  'cooked/adobo': [
    {
      kind: 'film',
      on: /^reduced soy/i,
      into: { name: 'Reduced soy glaze film', rough: 0.16 },
      count: 22,
      size: [0.24, 0.58],
      height: 0.07,
      run: 3.6,
      up: 0.3,
      crown: 1.1,
      ...SOY,
    },
    {
      kind: 'drops',
      on: /^soy and vinegar/i,
      into: beads('Pooled glaze', [0.95, 0.5, 0.16], 0.3),
      count: 120,
      size: [0.035, 0.24],
      height: 0.14,
      run: 0.9,
      up: 0.9,
    },
    {
      kind: 'crumbs',
      on: /^reduced soy|^steamed rice/i,
      into: /^pepper fragments/i,
      count: 90,
      size: [0.025, 0.075],
      height: 1,
      run: 0.8,
      up: 0.35,
      ...PEPPER,
    },
    {
      kind: 'crumbs',
      on: /^reduced soy/i,
      into: /^garlic fragments/i,
      count: 60,
      size: [0.045, 0.11],
      height: 1,
      run: 0.9,
      up: 0.4,
      ...GARLIC,
    },
  ],
  'cooked/kare': [
    {
      kind: 'film',
      on: /^oxtail/i,
      into: { name: 'Oxtail sauce film', rough: 0.2 },
      count: 20,
      size: [0.3, 0.75],
      height: 0.085,
      run: 2.6,
      up: 0.35,
      crown: 0.8,
      ...PEANUT,
    },
    {
      kind: 'crumbs',
      on: /^oxtail|^annatto peanut sauce/i,
      into: /^peanuts fragments/i,
      count: 105,
      ring: [0, 4.7],
      size: [0.035, 0.13],
      height: 1,
      run: 0.75,
      up: 0.4,
      thin: [0.72, 0.42, 0.17],
      deep: [0.5, 0.22, 0.07],
    },
    {
      kind: 'drops',
      on: /^annatto peanut sauce/i,
      into: beads('Annatto oil', [1, 0.42, 0.08], 0.34),
      count: 100,
      size: [0.04, 0.27],
      height: 0.13,
      run: 0.9,
      up: 0.8,
    },
  ],
  'cooked/halo': [
    {
      kind: 'film',
      on: /^ube ice cream/i,
      into: { name: 'Milk glaze film', rough: 0.2 },
      count: 9,
      size: [0.4, 0.85],
      height: 0.1,
      run: 4.2,
      up: 0.45,
      crown: 3,
      thin: [0.8, 0.7, 0.72],
      deep: [0.9, 0.86, 0.78],
    },
    {
      kind: 'drops',
      on: /^sundae glass/i,
      into: beads('Sundae'),
      count: 230,
      size: [0.025, 0.12],
      height: 0.45,
      run: 0.55,
      up: -0.9,
    },
  ],
  'cooked/pancit': [
    {
      kind: 'crumbs',
      on: /^peeled shrimp|^rice noodles|^cabbage|^chicken flakes/i,
      into: /^pepper fragments/i,
      count: 110,
      size: [0.025, 0.07],
      height: 1,
      run: 0.7,
      up: 0.3,
      ...PEPPER,
    },
    {
      kind: 'crumbs',
      on: /^peeled shrimp|^rice noodles|^cabbage/i,
      into: /^garlic fragments/i,
      count: 90,
      size: [0.05, 0.13],
      height: 1,
      run: 0.8,
      up: 0.35,
      ...GARLIC,
    },
    {
      kind: 'drops',
      on: /^peeled shrimp/i,
      into: beads('Peeled shrimp', [1, 0.86, 0.62], 0.12),
      count: 80,
      size: [0.03, 0.13],
      height: 0.42,
      up: 0,
    },
  ],
  'cooked/aglio': [
    {
      kind: 'crumbs',
      on: /^durum wheat/i,
      into: /^golden garlic/i,
      count: 110,
      size: [0.04, 0.12],
      height: 1,
      run: 0.75,
      up: 0.3,
      thin: [1, 0.86, 0.6],
      deep: [0.9, 0.62, 0.32],
    },
    {
      kind: 'drops',
      on: /^speckled stoneware/i,
      into: beads('Olive oil', [0.8, 0.53, 0.1], 0.4),
      count: 24,
      size: [0.05, 0.24],
      height: 0.18,
      run: 0.95,
      up: 0.93,
      ring: [6.5, 8.4],
    },
  ],
  'cooked/gelato': [
    {
      kind: 'drops',
      on: /^churned lemon ice/i,
      into: beads('Churned lemon ice', [1, 0.98, 0.9], 0.14),
      count: 90,
      size: [0.03, 0.13],
      height: 0.42,
      run: 0.7,
      up: -0.4,
    },
  ],
  'cooked/pears': [
    {
      kind: 'drops',
      on: /^poached pear/i,
      into: beads('Poached pear', [1, 0.84, 0.5], 0.14),
      count: 120,
      size: [0.03, 0.17],
      height: 0.42,
      run: 0.5,
      up: -0.3,
    },
  ],
  'cooked/sinigang': SOUP,
  'cooked/sinigang_beef': SOUP,
  'cooked/sinigang_chicken': SOUP,
  'cooked/sinigang_lamb': SOUP,
  'cooked/tinola': SOUP.slice(2),
}
export const HEAPED = /^steamed rice/i
export const workFor = (material: string): Work =>
  (material.startsWith('MAT_') ? RAW : WORK).find(([pattern]) => pattern.test(material))?.[1] ?? {}
