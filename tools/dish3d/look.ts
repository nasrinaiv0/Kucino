// node tools/dish3d/look.ts <dish>            the forge, the packer, then a sheet of views beside the photographs
// node tools/dish3d/look.ts <dish> turn       the packed dish turned in eight steps, from low and from high
// node tools/dish3d/look.ts <dish> 90 12 2.4  one large picture: turn and height in degrees, how close
// Run by make.sh and turn.sh. The dish is drawn as the app draws it: forged, slimmed and packed.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
import { build } from 'esbuild'
import sharp from 'sharp'
import { compile } from '../forge/engine.ts'
import { finish } from '../forge/finish.ts'
import { servings } from '../forge/gloss.ts'
import { compile as pack } from '../pack.ts'
import { slim } from '../slim.ts'
import { parseGlb } from '../validate.ts'

const WORK = '.cache/dish3d'
const PLACE = 'http://127.0.0.1:4173'
const SOFT = Number(process.env.SOFT ?? 16)
const TILE = 620
const GROUND = '#e9dcc9'
const [dish = '', ...asked] = process.argv.slice(2)

const raised = await readFile(join(WORK, `made/${dish}.glb`))
const front = (parseGlb(raised).json as { asset: { extras: { yaw?: number } } }).asset.extras.yaw ?? 0
const packed = join(WORK, `packed/${dish}.glb`)
if (!asked.length) {
  const plan = (await servings(join(WORK, 'plans')))[dish] ?? {}
  const forged = await finish(await compile(), `plated/${dish}`, raised, plan)
  const { full, lite } = await pack(await slim(forged), 'cooked', true)
  const size = (bytes: Buffer) => `${(bytes.length / 1e6).toFixed(2)} MB`
  console.log(`${dish}: in the app ${full.triangles} triangles, ${size(full.bytes)}`)
  console.log(
    `${' '.repeat(dish.length)}  for lighter phones ${lite.triangles} triangles, ${size(lite.bytes)}`,
  )
  await mkdir(join(WORK, 'packed'), { recursive: true })
  await writeFile(packed, full.bytes)
}

const { outputFiles } = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
 import {Figure,inspect} from './apps/mobile/viewer/figure.ts'
 import {loadModel} from './apps/mobile/viewer/load.ts'
 import {Studio} from './apps/mobile/viewer/studio.ts'
 import {SAMPLES} from './apps/mobile/viewer/develop.ts'
 SAMPLES.full=${SOFT} // fewer lights, the same soft shadows a little coarser
 const canvas=document.createElement('canvas'); const studio=new Studio(canvas,false,true); let figure=null
 window.photo=async function(yaw,elevation,dim,zoom){
  if(!figure){ const model=await loadModel(await (await fetch('/m')).arrayBuffer(),true)
   model.traverse(({material:m})=>{ if(m)for(const map of [m.map,m.normalMap,m.roughnessMap])if(map)map.anisotropy=8 })
   figure=new Figure(model); studio.scene.add(figure.pivot) }
  studio.resize(dim,dim,1)
  const pose=figure.pose({x:0,y:0,w:dim,h:dim},yaw,elevation,.86*zoom)
  const bounds=figure.apply(pose,dim,dim); studio.light(pose,bounds,true)
  if(figure.ground)figure.ground.lay(1,dim,dim,1); else studio.contact(0,inspect(bounds,dim,dim),elevation,.91,true)
  if(studio.canDevelop){ studio.startDevelop(); while(!studio.developStep()){} } else studio.draw()
  return canvas.toDataURL() }`,
  },
  bundle: true,
  write: false,
  platform: 'browser',
})
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const page = await browser.newPage()
page.on('pageerror', (error) => console.error(error))
page.on('console', (word) => word.type() === 'error' && console.error(word.text()))
const model = await readFile(packed)
await page.route('**/*', (route) =>
  new URL(route.request().url()).pathname === '/m'
    ? route.fulfill({ body: model, contentType: 'model/gltf-binary' })
    : route.fulfill({ contentType: 'text/html', body: '<html lang="en"></html>' }),
)
await page.goto(PLACE)
await page.addScriptTag({ content: outputFiles[0]?.text ?? '' })
type Photo = (yaw: number, elevation: number, dim: number, zoom: number) => Promise<string>
/** The dish turned by `yaw` from its first side, seen from `high` degrees above the table. */
async function shoot(yaw: number, high: number, size: number, zoom: number) {
  const data = await page.evaluate((given) => (window as unknown as { photo: Photo }).photo(...given), [
    yaw,
    high,
    size,
    zoom,
  ] as [number, number, number, number])
  return Buffer.from(data.split(',')[1] ?? '', 'base64')
}
async function sheet(tiles: Buffer[], wide: number, tile: number, file: string) {
  await sharp({
    create: {
      width: wide * tile,
      height: Math.ceil(tiles.length / wide) * tile,
      channels: 3,
      background: '#888',
    },
  })
    .composite(
      tiles.map((input, i) => ({ input, left: (i % wide) * tile, top: Math.floor(i / wide) * tile })),
    )
    .jpeg({ quality: 90 })
    .toFile(file)
}
const tile = async (yaw: number, high: number, zoom: number, size = TILE) =>
  sharp(await shoot(front + yaw, high, Math.round(size * 1.12), zoom))
    .resize(size, size)
    .flatten({ background: GROUND })
    .png()
    .toBuffer()

if (asked[0] === 'turn') {
  const tiles: Buffer[] = []
  for (const high of [14, 48])
    for (let step = 0; step < 8; step++) tiles.push(await tile(step * 45, high, 1.25, 420))
  await sheet(tiles, 4, 420, join(WORK, `turn/${dish}.jpg`))
  console.log(`turned: ${WORK}/turn/${dish}.jpg (two rows from low, two from high)`)
} else if (asked.length) {
  const [yaw = 0, high = 30, zoom = 1.25] = asked.map(Number)
  const file = join(WORK, `turn/${dish}-${yaw}-${high}-${zoom}.jpg`)
  await writeFile(
    file,
    await sharp(await tile(yaw, high, zoom, 1200))
      .jpeg({ quality: 92 })
      .toBuffer(),
  )
  console.log(`view: ${file}`)
} else {
  await writeFile(join(WORK, `above/${dish}.png`), await shoot(0, 89.5, 1000, 1))
  // The first of two runs only measures the colours.
  if (!process.env.QUICK) {
    const views = [
      [0, 40, 1.25],
      [130, 36, 1.25],
      [250, 20, 1.25],
      [0, 40, 2.4],
      [180, 34, 2.4],
    ] as const
    const tiles: Buffer[] = []
    for (const [yaw, high, zoom] of views) tiles.push(await tile(yaw, high, zoom))
    const near = await readFile(join(WORK, `seen/${dish}/near.jpg`))
    tiles.push(await sharp(near).resize(TILE, TILE, { fit: 'cover' }).png().toBuffer())
    await sheet(tiles, 3, TILE, join(WORK, `one/${dish}.views.jpg`))
  }
}
await browser.close()
