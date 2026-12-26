/** Checks the recorded voices, kitchen sounds and music of the introduction, and puts them in the build. */
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { z } from 'zod'
import type { SoundLibrary } from '../apps/mobile/intro/sounds.ts'

const take = z.tuple([z.number().nonnegative(), z.number().positive().max(60)])
const takes = z.record(z.string().min(1), take)
const LANGUAGE = /^([a-z]{2,3})\.mp3$/

export async function soundLibrary(
  dir: string,
  emit: (file: string, data: Buffer) => Promise<string>,
): Promise<SoundLibrary> {
  const read = async (file: string): Promise<unknown> => JSON.parse(await readFile(`${dir}/${file}`, 'utf8'))
  async function sound(name: string) {
    const data = await readFile(`${dir}/${name}.mp3`)
    const stamp = createHash('sha256').update(data).digest('hex').slice(0, 16)
    return emit(`sound-${name}-${stamp}.mp3`, data)
  }
  const said = z.record(z.string(), takes).parse(await read('voice.json'))
  const voices: Record<string, SoundLibrary['kitchen']> = {}
  for (const file of await readdir(dir)) {
    const language = LANGUAGE.exec(file)?.[1]
    if (!language) continue
    const own = said[language]
    if (!own) throw new Error(`Nothing says what ${file} says`)
    voices[language] = { src: await sound(language), takes: own }
  }
  const clip = async (name: string) => ({
    src: await sound(name),
    takes: takes.parse(await read(`${name}.json`)),
  })
  return { voices, kitchen: await clip('kitchen'), music: await clip('music') }
}
