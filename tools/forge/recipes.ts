// What the C++ forge does to each food. Lengths are centimetres.

/** Bumps the forge knows how to raise, in the order the C++ side numbers them. */
export const RELIEFS = ['none', 'flesh', 'cream', 'skin', 'crystal'] as const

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
const WORK: readonly (readonly [RegExp, Work])[] = [
  [/^broth/i, { clear: true }],
  [/^milled grains/i, { under: 0.84, fade: 1.5 }],
  [/^steamed rice/i, { fade: 5, shade: 0.62 }],
  [/^pork belly/i, { edge: 0.34, rounds: 2, relief: 'flesh', height: 0.035, width: 0.42, fade: 1.5 }],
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
]
/** Raw ingredients. Their names come from the ingredient studio and start with MAT_. */
const RAW: readonly (readonly [RegExp, Work])[] = [
  [/belly/, { edge: 0.45, rounds: 1, relief: 'flesh', height: 0.03, width: 0.4, fade: 1.4 }],
  [/chicken_skin/, { edge: 0.45, rounds: 1, relief: 'skin', height: 0.02, width: 0.3, fade: 1.2 }],
  [/beef/, { edge: 0.5, rounds: 1, relief: 'flesh', height: 0.03, width: 0.4, fade: 1.3 }],
  [/poached_fibre/, { relief: 'flesh', height: 0.018, width: 0.2, fade: 1.5 }],
  [/prawn/, { edge: 0.34, rounds: 1, fade: 1 }],
  [/clove/, { relax: 2, edge: 0.24, rounds: 1, relief: 'skin', height: 0.012, width: 0.2, fade: 1.4 }],
  [/ginger_skin|taro_skin/, { edge: 0.5, rounds: 1, relief: 'skin', height: 0.025, width: 0.28 }],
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
  [/leche_flan/, { edge: 0.45, rounds: 2, relief: 'skin', height: 0.012, width: 0.4, fade: 0.7 }],
  [/ice_cream/, { relax: 4, edge: 0.34, rounds: 1, relief: 'cream', height: 0.12, width: 0.9, fade: 1 }],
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
    keep: 1400,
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
export const HEAPED = /^steamed rice/i
export const workFor = (material: string): Work =>
  (material.startsWith('MAT_') ? RAW : WORK).find(([pattern]) => pattern.test(material))?.[1] ?? {}
