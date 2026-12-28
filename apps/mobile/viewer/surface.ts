import {
  Box3,
  Color,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Vector3,
  Vector4,
} from 'three'
import { arrange } from './arrange.ts'
import { ClearMaterial, layered } from './clear.ts'
import { DewMaterial } from './dew.ts'
import { type Bath, FoodMaterial } from './food.ts'
import { GlassMaterial } from './glass.ts'
import { LiquidMaterial } from './liquid.ts'
import { MetalMaterial, metalOf } from './metal.ts'
import { MoistMaterial } from './moist.ts'

// How light meets each food. The authored colour, normal and roughness maps stay
// as published; this only adds the optical layer glTF core cannot describe.
type Finish = {
  coat?: number
  coatRoughness?: number
  /** Light carried through soft, pale food, as a share of its own colour. */
  glow?: number
  sheen?: number
  soft?: number
  thin?: number
  pores?: number
  patches?: number
  vivid?: number
  tint?: string
  /** Brightens food whose painted maps are darker than the real thing. */
  lift?: number
  /** Strength of the painted relief. */
  relief?: number
  blur?: number
}
const WET = { coat: 0.8, coatRoughness: 0.12 } as const
const PICTURED = /^pictured/i
/** Those pictures were taken in warm light. Ours is warm too, and one of the two is enough. */
const DAY = '#f3faff'
/** For dishes whose photograph the forge has also read for how wet each spot of it is. */
const MOIST: readonly (readonly [RegExp, Finish])[] = [
  [/^glazed (?:in|out)side/i, { coat: 0.55, coatRoughness: 0.16, tint: DAY, vivid: 0.84 }],
  [
    PICTURED,
    { coat: 1, coatRoughness: 0.13, soft: 0.34, patches: 0.05, pores: 0.03, vivid: 1.04, tint: DAY },
  ],
]
const FINISHES: readonly (readonly [RegExp, Finish])[] = [
  // Raised from a photograph (tools/plated). Colour, grain and shine are its own, so little is added.
  [/^glazed/i, { coat: 0.55, coatRoughness: 0.16 }],
  [/^pictured (?:bed|soup)/i, { coat: 0.22, coatRoughness: 0.12, soft: 0.6, patches: 0.04, lift: 1.06 }],
  [/^pictured/i, { coat: 0.3, coatRoughness: 0.2, soft: 0.8, patches: 0.06, pores: 0.02, lift: 1.06 }],
  [/porcelain|stoneware/i, { coat: 0.7, coatRoughness: 0.14, pores: 0.02, patches: 0.05, tint: '#eceffb' }],
  [/^MAT_liquid/i, { coat: 1, coatRoughness: 0.05, relief: 0.8 }],
  // Papery, earthy skins have no shine at all.
  [/^MAT_(?:taro|ginger|horseradish)_skin/i, { soft: 0.5, patches: 0.2, relief: 1.3 }],
  [/glaze|soy|sauce|caramel|syrup|oil|liquid|droplet/i, { coat: 1, coatRoughness: 0.07, patches: 0.12 }],
  [/egg custard/i, { coat: 0.5, coatRoughness: 0.24, soft: 0.8, blur: 3, relief: 0.4, pores: 0.03 }],
  [/custard|leche|yam jam|jam_paste|bagoong|tamarind_paste/i, { coat: 0.55, coatRoughness: 0.2, soft: 0.6 }],
  [
    /coconut_gel|palm_fruit/i,
    { coat: 1, coatRoughness: 0.06, soft: 1, glow: 0.12, patches: 0.1, relief: 0.4 },
  ],
  [/nata|kaong|gel|palm_fruit|sacs|mung|chickpea|MAT_bean/i, { ...WET, soft: 0.9, glow: 0.06, patches: 0.2 }],
  [
    /churned|gelato/i,
    { soft: 1, glow: 0.05, relief: 0.28, blur: 2.4, pores: 0.1, patches: 0.12, vivid: 0.4, tint: '#fff7ec' },
  ],
  [/^shaved ice/i, { soft: 1, pores: 0.1, relief: 0.35, blur: 3, vivid: 0.25, tint: '#f6f9ff', lift: 1.75 }],
  [/ice|frozen/i, { soft: 1, glow: 0.05, pores: 0.12, relief: 0.75, vivid: 0.92 }],
  [
    /^steamed rice|steamed_grain/i,
    {
      soft: 1,
      glow: 0.1,
      coat: 0.3,
      coatRoughness: 0.28,
      patches: 0.14,
      vivid: 0.8,
      tint: '#fffaf0',
      lift: 1.05,
    },
  ],
  [
    /^milled grains|rice_bed/i,
    { soft: 1, glow: 0.2, patches: 0.1, vivid: 0.7, tint: '#fffaf0', lift: 1.2, relief: 0.6 },
  ],
  [
    /^durum wheat|^turned pasta/i,
    {
      soft: 0.9,
      coat: 0.3,
      coatRoughness: 0.24,
      patches: 0.2,
      pores: 0.03,
      vivid: 0.66,
      tint: '#fff3dc',
      lift: 1.12,
    },
  ],
  [
    /grain|rice|noodle|vermicelli|pasta|wheat/i,
    { soft: 0.8, coat: 0.2, coatRoughness: 0.34, patches: 0.24, pores: 0.04 },
  ],
  [/tomato/i, { ...WET, soft: 0.8, patches: 0.5, pores: 0.03, vivid: 0.86 }],
  // One long, even curve. A sharper skin would stretch the lamp into a panel along it.
  [/aubergine|eggplant/i, { coat: 0.8, coatRoughness: 0.3, soft: 0.45, patches: 0.4, vivid: 0.88 }],
  [/chile|chili|calamansi|citrus|lemon/i, { ...WET, soft: 0.45, patches: 0.4, vivid: 0.88 }],
  // Boiled roots turn pale, with a faint cool cast against the warm stock.
  [
    /^taro|^sliced roots/i,
    { ...WET, soft: 1, patches: 0.3, pores: 0.05, vivid: 0.6, tint: '#f7f2f4', lift: 1.1, relief: 0.5 },
  ],
  [/papaya/i, { ...WET, soft: 1, glow: 0.03, patches: 0.6, pores: 0.05, vivid: 0.62, tint: '#fdf6dc' }],
  [
    /pear/i,
    {
      ...WET,
      soft: 1,
      glow: 0.05,
      patches: 0.45,
      pores: 0.04,
      vivid: 0.62,
      tint: '#fff6e4',
      lift: 1.8,
      blur: 1.5,
      relief: 0.25,
      coat: 0.45,
      coatRoughness: 0.3,
    },
  ],
  [
    /taro|onion|garlic|ginger|root|marrow|cabbage|fat/i,
    { coat: 0.5, coatRoughness: 0.2, soft: 1, glow: 0.03, patches: 0.45, pores: 0.06, vivid: 0.88 },
  ],
  [
    /poached_fibre/i,
    {
      soft: 1,
      coat: 0.35,
      coatRoughness: 0.3,
      patches: 0.25,
      vivid: 0.7,
      tint: '#fcf4ea',
      lift: 1.04,
      blur: 0.2,
      relief: 1.6,
    },
  ],
  [
    /clove/i,
    { soft: 1, coat: 0.35, coatRoughness: 0.28, patches: 0.2, vivid: 0.42, tint: '#fffaf3', lift: 1.12 },
  ],
  [/shrimp|prawn/i, { ...WET, soft: 1, patches: 0.4, pores: 0.05, vivid: 0.82 }],
  // Sculpted meat brings its own colour and relief, so little is added: a thin wet film.
  [
    /^pork belly|^simmered/i,
    { coat: 0.42, coatRoughness: 0.27, soft: 0.9, patches: 0.35, pores: 0.05, vivid: 0.96 },
  ],
  [
    /^poached skin/i,
    {
      ...WET,
      soft: 1,
      patches: 0.5,
      pores: 0.08,
      vivid: 0.9,
      tint: '#fcf4ea',
      lift: 1.16,
      blur: 1.6,
      relief: 0.7,
    },
  ],
  [
    /oxtail|chicken|beef|pork|belly|tendon|skin|fibre|poached/i,
    { coat: 0.6, coatRoughness: 0.2, soft: 0.85, patches: 0.6, pores: 0.12, vivid: 0.92 },
  ],
  [
    /leaf|leaves|greens|bean|stem|stalk|kangkong|bay/i,
    { coat: 0.35, coatRoughness: 0.26, soft: 0.3, thin: 0.8, patches: 0.5, pores: 0.05, vivid: 0.82 },
  ],
]
/** Vegetables that keep their own strong colour under the stock. */
const COLOURFUL = /tomato|chile|greens|stem|bean/i
/** An open bowl of liquid in the ingredient set. */
const BOWLFUL = /^MAT_liquid/
const PLAIN: Finish = { soft: 0.4, patches: 0.25, pores: 0.05 }
const finishFor = (name: string, moist: boolean) =>
  [...(moist ? MOIST : []), ...FINISHES].find(([pattern]) => pattern.test(name))?.[1] ?? PLAIN

// The body of a stock hides the inside of the bowl; a clear bath replaces it. The
// thin layer above it stays and becomes the reflecting surface.
type Stock = {
  surface: RegExp
  hidden: RegExp
  /** Used when no hidden body says which colour the stock was painted. */
  color: string
  density: [number, number, number]
  body: number
  /** Share of floating fat drops. A sugar syrup has none. */
  fat: number
  /** Light the walls of its dish send back in. */
  walls: number
}
const STOCKS: readonly Stock[] = [
  {
    surface: /^consomme/i,
    hidden: /^broth/i,
    color: '#b98a4c',
    density: [19, 23, 30],
    body: 0.3,
    fat: 1,
    walls: 1,
  },
  {
    surface: /^lemon syrup/i,
    hidden: /^$/,
    color: '#b57a38',
    density: [18, 30, 52],
    body: 0.2,
    fat: 0,
    walls: 0.15,
  },
]

function upgrade(source: MeshStandardMaterial, mesh: Mesh, bath: Bath | null, gleam: number, moist: boolean) {
  const finish = finishFor(source.name, moist)
  const { userData } = source
  const nature = {
    soft: finish.soft ?? 0,
    thin: finish.thin ?? 0,
    pores: finish.pores ?? 0,
    patches: finish.patches ?? 0,
    vivid: finish.vivid ?? 1,
    tint: new Color(finish.tint ?? '#ffffff').multiplyScalar(finish.lift ?? 1),
    blur: finish.blur ?? 0,
    steeped: COLOURFUL.test(source.name) ? 0.12 : 0.62,
    gleam,
  }
  const place = mesh.matrixWorld.clone()
  const metal = metalOf(userData.metal)
  const clear = moist && userData.clear === 1
  const Wet = clear ? ClearMaterial : MoistMaterial
  const next =
    moist && PICTURED.test(source.name)
      ? new Wet(nature, place, userData.poured === 1)
      : metal
        ? new MetalMaterial(nature, place, metal)
        : new FoodMaterial(nature, place, bath)
  MeshStandardMaterial.prototype.copy.call(next, source)
  if (clear) next.transparent = next.premultipliedAlpha = true
  // Copying the standard half resets the shader defines, so restore both.
  next.defines = { STANDARD: '', PHYSICAL: '' }
  next.normalScale.multiplyScalar(finish.relief ?? 1)
  next.clearcoat = finish.coat ?? 0
  next.clearcoatRoughness = finish.coatRoughness ?? 0
  next.sheen = finish.sheen ?? 0
  if (metal) {
    next.clearcoat = 0
    next.metalness = metal[0]
    next.metalnessMap = null
  }
  next.sheenRoughness = 0.6
  if (finish.glow && !source.transparent) {
    next.emissive.copy(source.color)
    next.emissiveMap = source.map
    next.emissiveIntensity = finish.glow
  }
  return next
}
type Part = { mesh: Mesh; source: MeshStandardMaterial }

/** The height at which a stock lies flat: the middle of its upward-facing points. */
function levelOf({ mesh }: Part) {
  const { position, normal } = mesh.geometry.attributes
  if (!position || !normal) return null
  const point = new Vector3()
  const heights: number[] = []
  for (let i = 0; i < position.count; i++) {
    if (point.fromBufferAttribute(normal, i).transformDirection(mesh.matrixWorld).y < 0.9) continue
    heights.push(point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).y)
  }
  heights.sort((a, b) => a - b)
  return heights[Math.floor(heights.length / 2)] ?? null
}
/** The average colour painted on the hidden body, lifted because light passes through it. */
function painted(parts: Part[], stock: Stock) {
  const colors = parts.find(({ source }) => stock.hidden.test(source.name))?.mesh.geometry.attributes.color
  if (!colors) return null
  const sum = new Color(0, 0, 0)
  const one = new Color()
  for (let i = 0; i < colors.count; i++) sum.add(one.fromBufferAttribute(colors, i))
  sum.multiplyScalar(1 / colors.count)
  return sum.lerp(new Color('#d9bb8a'), 0.6).multiplyScalar(0.54)
}
function bathFor(parts: Part[]) {
  for (const stock of STOCKS) {
    const surface = parts.find(({ source }) => stock.surface.test(source.name))
    const level = surface && levelOf(surface)
    if (!surface || !level) continue
    const bath: Bath = {
      level,
      color: painted(parts, stock) ?? new Color(stock.color),
      vessel: false,
      walls: stock.walls,
      density: new Color().fromArray(stock.density),
      tide: new Vector4(),
    }
    return { stock, surface, bath }
  }
  return null
}
const soak = (bath: Bath | undefined, source: Material) =>
  bath ? { ...bath, vessel: /stoneware|porcelain/i.test(source.name) } : null
/** Gives a loaded model physically layered materials. Shared materials stay shared. */
export function dress(root: Object3D) {
  root.updateMatrixWorld(true)
  const meshes: Mesh[] = []
  root.traverse((node) => {
    if (node instanceof Mesh) meshes.push(node)
  })
  arrange(meshes)
  root.updateMatrixWorld(true)
  const parts: Part[] = []
  root.traverse((node) => {
    if (node instanceof Mesh && node.material instanceof MeshStandardMaterial)
      parts.push({ mesh: node, source: node.material })
  })
  const found = bathFor(parts)
  const moist = parts.some(({ source }) => source.userData.moist === 1)
  const done = new Map<string, Material>()
  for (const { mesh, source } of parts) {
    if (found?.stock.hidden.test(source.name)) {
      mesh.visible = false
      continue
    }
    // The liquid draws its own drops of fat, lit as part of its surface.
    if (found && /^floating oil/i.test(source.name)) {
      mesh.visible = false
      continue
    }
    if (/glass/i.test(source.name) && source.transparent) {
      mesh.material = new GlassMaterial(/thick/i.test(source.name))
      continue
    }
    if (/ dew$/i.test(source.name)) {
      const drops = new DewMaterial(source)
      mesh.material = drops
      mesh.renderOrder = 2
      continue
    }
    if (mesh === found?.surface.mesh) {
      const edge = new Box3().setFromObject(mesh).max.x
      const { stock, bath } = found
      const place = mesh.matrixWorld.clone()
      const surface = new LiquidMaterial(stock.body, place, stock.fat, edge, bath.level, bath.tide)
      surface.color.copy(found.bath.color)
      mesh.material = surface
      mesh.renderOrder = 1
      continue
    }
    // Two meshes may share a material but sit in different places.
    const key = `${source.uuid}${mesh.matrixWorld.elements.join()}`
    const next =
      done.get(key) ??
      upgrade(
        source,
        mesh,
        soak(found?.bath, source),
        BOWLFUL.test(source.name) || (moist && PICTURED.test(source.name))
          ? new Box3().setFromObject(mesh).max.x
          : 0,
        moist,
      )
    done.set(key, next)
    mesh.material = next
    if (next instanceof ClearMaterial) {
      // A film throws no shadow on the plate it lies on. A noodle still does. See loadModel.
      mesh.userData.casts = layered(mesh) >= 0.5
      mesh.renderOrder = 1
    }
  }
  for (const source of new Set(parts.map((part) => part.source))) source.dispose()
}
