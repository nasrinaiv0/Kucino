import { type Material, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, type Object3D } from 'three'

// How light meets each food. The authored colour, normal and roughness maps stay
// as published; this only adds the optical layer glTF core cannot describe.
type Finish = {
  coat?: number
  coatRoughness?: number
  /** Light carried through soft, pale food, as a share of its own colour. */
  glow?: number
  sheen?: number
  specular?: number
}
const FINISHES: readonly (readonly [RegExp, Finish])[] = [
  [
    /glaze|soy|sauce|caramel|syrup|consomme|broth|stock|oil|liquid|tamarind_paste/i,
    { coat: 1, coatRoughness: 0.09 },
  ],
  [/custard|leche|yam jam|jam_paste|bagoong/i, { coat: 0.55, coatRoughness: 0.2, glow: 0.07 }],
  [/porcelain|stoneware/i, { coat: 0.7, coatRoughness: 0.16 }],
  [/glass/i, { specular: 1 }],
  [/nata|kaong|gel|palm_fruit|sacs|mung|chickpea/i, { coat: 0.85, coatRoughness: 0.08, glow: 0.1 }],
  [/ice|frozen|churned|gelato/i, { glow: 0.08, sheen: 0.25 }],
  [/grain|rice|noodle|vermicelli|pasta|wheat/i, { glow: 0.05, coat: 0.12, coatRoughness: 0.42 }],
  [
    /tomato|chile|chili|aubergine|eggplant|calamansi|citrus|lemon/i,
    { coat: 0.65, coatRoughness: 0.14, glow: 0.04 },
  ],
  [
    /pear|papaya|taro|onion|garlic|shrimp|prawn|fat|belly|cabbage/i,
    { coat: 0.3, coatRoughness: 0.24, glow: 0.09 },
  ],
  [/oxtail|chicken|beef|tendon|marrow|fibre/i, { coat: 0.4, coatRoughness: 0.26, glow: 0.03 }],
  [/leaf|leaves|greens|bean|stem|kangkong/i, { coat: 0.25, coatRoughness: 0.3, glow: 0.05 }],
]
const finishFor = (name: string) => FINISHES.find(([pattern]) => pattern.test(name))?.[1]

function upgrade(source: MeshStandardMaterial, finish: Finish) {
  const next = new MeshPhysicalMaterial()
  MeshStandardMaterial.prototype.copy.call(next, source)
  // Copying the standard half resets the shader defines, so restore both.
  next.defines = { STANDARD: '', PHYSICAL: '' }
  next.clearcoat = finish.coat ?? 0
  next.clearcoatRoughness = finish.coatRoughness ?? 0
  next.sheen = finish.sheen ?? 0
  next.sheenRoughness = 0.6
  next.specularIntensity = finish.specular ?? 1
  if (finish.glow && !source.transparent) {
    next.emissive.copy(source.color)
    next.emissiveMap = source.map
    next.emissiveIntensity = finish.glow
  }
  source.dispose()
  return next
}
/** Gives a loaded model physically layered materials. Shared materials stay shared. */
export function dress(root: Object3D) {
  const done = new Map<Material, Material>()
  root.traverse((node) => {
    if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return
    const source: MeshStandardMaterial = node.material
    const finish = finishFor(source.name)
    if (!finish) return
    const next = done.get(source) ?? upgrade(source, finish)
    done.set(source, next)
    node.material = next
  })
}
