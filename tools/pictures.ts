/**
 * Adds finished AI pictures of a dish to the photo folder, ahead of its other photos.
 * The brief for making them is docs/engineering/recipe-pictures.md.
 *
 *   node tools/pictures.ts build/pictures
 */
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { z } from 'zod'
import { Shelf } from '../apps/console/shelf.ts'
import { MADE } from './photos.ts'

export const SHOTS = [1, 2, 3, 4, 5] as const
const SMALLEST = { width: 1600, height: 1200 }
const SHAPE = 4 / 3
const SHAPE_SLACK = 0.02
const MAX_BYTES = 40 * 1024 * 1024

const shot = z.union(SHOTS.map((n) => z.literal(n)))
const line = z.strictObject({
  recipe: z.string().regex(/^[a-z_]+$/),
  shot,
  // A plain name, so nothing outside the given folder can be read.
  file: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*\.(?:png|jpg|webp)$/),
  title: z.string().min(1).max(200),
  prompt: z.string().min(1).max(4000),
  tool: z.string().min(1).max(200),
})
const made = z.strictObject({
  recipe: line.shape.recipe,
  shot,
  photo: z.string(),
  prompt: line.shape.prompt,
  tool: line.shape.tool,
  addedOn: z.iso.date(),
})
type Made = z.infer<typeof made>
const spot = (item: { recipe: string; shot: number }) => `${item.recipe} ${item.shot}`

async function check(name: string, data: Buffer) {
  if (data.length > MAX_BYTES) throw new Error(`${name} is larger than 40 MB`)
  const { width, height } = await sharp(data).metadata()
  if (width < SMALLEST.width || height < SMALLEST.height)
    throw new Error(`${name} is ${width} by ${height}. Use at least ${SMALLEST.width} by ${SMALLEST.height}.`)
  if (Math.abs(width / height / SHAPE - 1) > SHAPE_SLACK)
    throw new Error(`${name} is ${width} by ${height}. Pictures are 4:3, wider than tall.`)
}
async function recorded(path: string): Promise<Made[]> {
  const text = await readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return '[]'
    throw error
  })
  return z.array(made).parse(JSON.parse(text))
}

export async function addPictures(from: string, directory: string, recipes: readonly string[]) {
  const lines = z
    .array(line)
    .min(1)
    .parse(JSON.parse(await readFile(join(from, 'list.json'), 'utf8')))
  if (new Set(lines.map(spot)).size !== lines.length) throw new Error('Two pictures share one dish and shot')
  // Everything is checked before anything is added.
  const jobs = await Promise.all(
    lines.map(async (item) => {
      if (!recipes.includes(item.recipe)) throw new Error(`Unknown dish ${item.recipe}`)
      const data = await readFile(join(from, item.file))
      await check(item.file, data)
      return { ...item, data }
    }),
  )
  const shelf = new Shelf(directory, recipes)
  const path = join(directory, 'made.json')
  const record = new Map((await recorded(path)).map((item) => [spot(item), item]))
  for (const { data, recipe, shot, title, prompt, tool } of jobs) {
    const present = new Set((await shelf.read())[recipe]?.map((entry) => entry.file))
    const last = record.get(spot({ recipe, shot }))?.photo
    const old = last && present.has(last) ? last : undefined
    const credit = { title, author: 'Kucino', license: MADE, licenseURL: null, source: null }
    const entries = await shelf.add(recipe, data, credit, old)
    const photo = entries.find((entry) => !present.has(entry.file))?.file ?? old
    if (!photo) throw new Error(`${recipe} ${shot} was not added`)
    record.set(spot({ recipe, shot }), {
      recipe,
      shot,
      photo,
      prompt,
      tool,
      addedOn: new Date().toISOString().slice(0, 10),
    })
    const lead = [...record.values()]
      .filter((item) => item.recipe === recipe)
      .sort((a, b) => a.shot - b.shot)
      .map((item) => item.photo)
      .filter((file) => entries.some((entry) => entry.file === file))
    await shelf.arrange(recipe, [
      ...lead,
      ...entries.map((entry) => entry.file).filter((file) => !lead.includes(file)),
    ])
    const rows = [...record.values()].sort((a, b) => a.recipe.localeCompare(b.recipe) || a.shot - b.shot)
    await writeFile(path, `${JSON.stringify(rows, null, 1)}\n`)
  }
  return jobs.length
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const from = process.argv[2]
  if (!from) throw new Error('Name the folder that holds list.json')
  const files = await readdir('content/recipes')
  const recipes = files.filter((file) => file.endsWith('.json')).map((file) => file.slice(0, -5))
  console.log(`${await addPictures(from, 'content/photos', recipes)} pictures added`)
}
