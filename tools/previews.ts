// Render local derivative stills through the same Three.js lighting and camera
// as the interactive view. No network access or external sites are involved.

import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { build } from 'esbuild'
import sharp from 'sharp'
import { cameraDefaults } from '../apps/api/media.ts'
import type { Packed } from '../packages/contracts/scene.ts'

const index: Record<string, Packed> = JSON.parse(await readFile('build/library/index.json', 'utf8'))
const job = process.argv.slice(2)
/** As many pixels as the largest place each is shown in has on a sharp phone. */
const size = Number(process.env.SIZE ?? 1280)
const rawSize = Number(process.env.RAW_SIZE ?? 420)
/** Drawn larger than kept, so fine grains and noodles stay smooth. The resting light also shifts each pass. */
const OVER = 1.5
// Shipped stills are made here, so they match the live view they hand over to.
const output = process.env.OUTPUT ?? 'build/previews'
await mkdir(output, { recursive: true })
const shapes: Record<string, number> = {}
const source = await build({
  stdin: {
    contents: `
 import {Figure,inspect,clearModel} from './apps/mobile/viewer/figure.ts'
 import {loadModel} from './apps/mobile/viewer/load.ts'
 import {Studio} from './apps/mobile/viewer/studio.ts'
 const canvas=document.createElement('canvas')
 const studio=new Studio(canvas,false,true)
 // Keeps the food's skin sharp where it turns away. It slows drawing by a third and cannot be seen
 // in the moving view, so only stills have it. Set custard has no grain: its sides would show lines.
 const sharpen=root=>root.traverse(({material:m})=>{
  if(m&&!/flan|custard/i.test(m.name))for(const map of [m.map,m.normalMap,m.roughnessMap])if(map)map.anisotropy=8
 })
 window.photo=async function(sha,cooked,elevation,dim,yaw){
  const model=await loadModel(await (await fetch('/'+sha)).arrayBuffer(),cooked)
  sharpen(model)
  const figure=new Figure(model)
  studio.scene.add(figure.pivot)
  studio.resize(dim,dim,1)
  // A dish leaves room for its shadow; style.css undoes this share exactly.
  const pose=figure.pose({x:0,y:0,w:dim,h:dim},yaw,elevation,cooked?.8:.93)
  const bounds=figure.apply(pose,dim,dim)
  studio.light(pose,bounds,cooked)
  if(figure.ground)figure.ground.lay(1,dim,dim,cooked?1:dim*.16)
  else studio.contact(0,inspect(bounds,dim,dim),elevation,cooked?.91:.54,cooked)
  if(studio.canDevelop){
   // The same soft light food gathers when it rests in the app.
   studio.startDevelop()
   while(!studio.developStep()){}
  }else studio.draw()
  const data=canvas.toDataURL()
  clearModel(figure.pivot)
  return {data,shape:2*figure.radius/(pose.bounds.max.y-pose.bounds.min.y)}
 }
`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  minify: true,
  platform: 'browser',
})
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error(e))
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error(msg.text())
  })
  await page.route('**/*', async (route) => {
    const uri = new URL(route.request().url()),
      path = uri.pathname.slice(1)
    if (uri.origin !== 'http://127.0.0.1:4173') return route.abort()
    if (!path)
      return route.fulfill({
        contentType: 'text/html',
        body: '<html lang="en"><title>Local renderer</title></html>',
      })
    if (!/^[a-f0-9]{64}$/.test(path)) return route.abort()
    return route.fulfill({ path: `build/library/${path}`, contentType: 'model/gltf-binary' })
  })
  await page.goto('http://127.0.0.1:4173/')
  await page.addScriptTag({ content: source.outputFiles[0]?.text })
  for (const [key, entry] of Object.entries(index)) {
    if (job.length && !job.includes(key) && !job.includes(key.split('/')[0] ?? '')) continue
    const cooked = key.startsWith('cooked/'),
      id = key.slice(key.indexOf('/') + 1),
      width = cooked ? size : rawSize
    const { data, shape } = await page.evaluate(
      async (vars) => {
        const capture = window as unknown as {
          photo: (
            sha: string,
            dish: boolean,
            elevation: number,
            size: number,
            yaw: number,
          ) => Promise<{ data: string; shape: number }>
        }
        return capture.photo(vars.sha, vars.cooked, vars.elevation, vars.dim, vars.yaw)
      },
      {
        sha: entry[process.env.LITE ? 'lite' : 'full'].sha256,
        cooked,
        elevation: Number(process.env.ANGLE ?? (cooked ? (cameraDefaults[id] ?? 40) : 43)),
        dim: width * OVER,
        yaw: Number(process.env.YAW ?? 0),
      },
    )
    const bytes = Buffer.from(data.split(',')[1] ?? '', 'base64')
    const raster = sharp(bytes).resize(width, width)
    if (cooked) shapes[id] = Number(shape.toFixed(4))
    const webp = await raster.webp({ quality: cooked ? 91 : 87, effort: 5 }).toBuffer()
    await writeFile(`${output}/${cooked ? '' : 'raw_'}${id}.webp`, webp)
    console.log(key, webp.length, 'bytes')
  }
} finally {
  await browser.close()
  await writeFile(`${output}/shapes.json`, `${JSON.stringify(shapes, null, 2)}\n`)
}
