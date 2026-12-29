// node tools/dish3d/same.ts <model from make.py> : short digests of it before and after the forge. Used by same.sh.
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { compile } from '../forge/engine.ts'
import { finish } from '../forge/finish.ts'
import { servings } from '../forge/gloss.ts'

const short = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex').slice(0, 16)
const file = process.argv[2] ?? ''
const dish = basename(file, '.glb')
const model = await readFile(file)
const forged = await finish(await compile(), `plated/${dish}`, model, (await servings())[dish] ?? {})
console.log('model', short(model), 'forged', short(forged))
