import { existsSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { build } from 'esbuild'
import sharp from 'sharp'

/** One model to be pictured. */
export type Sitting = {
  key: string
  /** The packed model. */
  file: string
  /** A dish stands in its shadow and leaves room for it. A raw ingredient fills the picture. */
  dish: boolean
  elevation: number
  yaw: number
  size: number
}
/** Drawn larger than kept, so fine grains and noodles stay smooth. The resting light also shifts each pass. */
const OVER = 1.5
const PLACE = 'http://127.0.0.1:4173'

/** The app's own lights, camera and materials, on a page of their own. */
async function studio() {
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
  return source.outputFiles[0]?.text
}

/**
 * Pictures models through the same lighting and camera as the interactive view, so a still
 * matches the live dish it hands over to. No network access or external sites are involved.
 */
export async function* takeStills(sittings: readonly Sitting[]) {
  const content = await studio()
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  try {
    const page = await browser.newPage()
    page.on('pageerror', (e) => console.error(e))
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.error(msg.text())
    })
    await page.route('**/*', async (route) => {
      const uri = new URL(route.request().url())
      if (uri.origin !== PLACE) return route.abort()
      if (uri.pathname === '/')
        return route.fulfill({
          contentType: 'text/html',
          body: '<html lang="en"><title>Local renderer</title></html>',
        })
      const sitting = sittings[Number(uri.pathname.slice(1))]
      if (!sitting) return route.abort()
      return route.fulfill({ path: sitting.file, contentType: 'model/gltf-binary' })
    })
    await page.goto(PLACE)
    await page.addScriptTag({ content })
    for (const [at, { key, dish, elevation, yaw, size }] of sittings.entries()) {
      const { data, shape } = await page.evaluate(
        async (vars) => {
          const capture = window as unknown as {
            photo: (
              file: string,
              dish: boolean,
              elevation: number,
              size: number,
              yaw: number,
            ) => Promise<{ data: string; shape: number }>
          }
          return capture.photo(vars.file, vars.dish, vars.elevation, vars.dim, vars.yaw)
        },
        { file: String(at), dish, elevation, dim: size * OVER, yaw },
      )
      const bytes = Buffer.from(data.split(',')[1] ?? '', 'base64')
      const webp = await sharp(bytes)
        .resize(size, size)
        .webp({ quality: dish ? 91 : 87, effort: 5 })
        .toBuffer()
      yield { key, webp, shape: Number(shape.toFixed(4)) }
    }
  } finally {
    await browser.close()
  }
}
