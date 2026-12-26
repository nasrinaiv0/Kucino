/**
 * Finds every text the app can show, by reading each `t(` call for its English words.
 *
 *   node tools/locales.ts            lists what each catalogue is missing or no longer needs
 *   node tools/locales.ts --english  writes build/english.json and build/english.tsv, the
 *                                    numbered list translators work from
 *   node tools/locales.ts --take DIR reads DIR/<tag>.tsv, one numbered translation a line, and
 *                                    writes or adds to that language's catalogue. DIR/english.tsv
 *                                    is the list those numbers were given against
 *   node tools/locales.ts --prune    drops texts the app no longer has from every catalogue
 *
 * The reader is a small one written for this job, because the texts are plain string
 * literals and nothing else may stand first in a `t(` call. A call it cannot read is an error.
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { TONGUES, WRITTEN } from '../apps/mobile/shell/tongues.ts'

/** `counts` marks the second text of a `tn(` call, which languages may need more forms of. */
export type Found = { english: string; file: string; line: number; counts?: true }
export type Unread = { file: string; line: number; why: string }

const QUOTES = ["'", '"', '`']
/** A slash after one of these starts a pattern; after anything else it divides. */
const BEFORE_PATTERN = '(,=:[!&|?{};+-*%<>~^'

/** Where the quoted string that starts at `at` ends. */
function quoted(source: string, at: number): number {
  const quote = source[at]
  let i = at + 1
  while (i < source.length && source[i] !== quote && source[i] !== '\n') i += source[i] === '\\' ? 2 : 1
  return i + 1
}
/** Where the pattern that starts at `at` ends. A slash inside square brackets does not end it. */
function pattern(source: string, at: number): number {
  let i = at + 1
  let set = false
  while (i < source.length && source[i] !== '\n' && (set || source[i] !== '/')) {
    if (source[i] === '\\') i++
    else if (source[i] === '[') set = true
    else if (source[i] === ']') set = false
    i++
  }
  return i + 1
}
/** The value of a plain string literal starting at `at`, and where it ends. */
function literal(source: string, at: number): { value: string; end: number } | null {
  const quote = source[at] ?? ''
  if (!QUOTES.includes(quote)) return null
  let value = ''
  let i = at + 1
  while (i < source.length && source[i] !== quote) {
    if (quote === '`' && source.startsWith('${', i)) return null
    if (source[i] === '\\') {
      const next = source[++i] ?? ''
      if (next === 'u') {
        value += String.fromCodePoint(Number.parseInt(source.slice(i + 1, i + 5), 16))
        i += 4
      } else value += next === 'n' ? '\n' : next === 't' ? '\t' : next
    } else value += source[i]
    i++
  }
  return { value, end: i + 1 }
}
/** Every `t(` call in one file: its English text, or why it could not be read. */
export function read(source: string, file: string): { found: Found[]; unread: Unread[] } {
  const found: Found[] = []
  const unread: Unread[] = []
  const line = (at: number) => source.slice(0, at).split('\n').length
  function call(at: number) {
    const open = /^t\(\s*/.exec(source.slice(at, at + 200))
    if (!open || /[\w$.]/.test(source[at - 1] ?? '')) return
    const first = at + open[0].length
    // The function's own definition, `t(en: string, …)`, is not a call.
    if (/^\w+\s*:/.test(source.slice(first, first + 40))) return
    const text = literal(source, first)
    if (!text) unread.push({ file, line: line(at), why: 'the English text is not a plain string' })
    else if (!/^\s*,/.test(source.slice(text.end, text.end + 40)))
      unread.push({ file, line: line(at), why: 'the English text is joined to something else' })
    else found.push({ english: text.value, file, line: line(at) })
  }
  /** `tn(n, ['{n} dish', …], ['{n} dishes', …])`: the first text of each list. */
  function plural(at: number) {
    if (!source.startsWith('tn(', at) || /[\w$.]/.test(source[at - 1] ?? '')) return
    if (/function\s+$/.test(source.slice(Math.max(0, at - 12), at))) return
    let i = at + 'tn('.length
    // The count comes first and may be any expression: it ends at the first comma outside brackets.
    for (let open = 0; i < source.length && !(open === 0 && source[i] === ','); i++) {
      const char = source[i] ?? ''
      if (QUOTES.includes(char)) i = quoted(source, i) - 1
      else if ('([{'.includes(char)) open++
      else if (')]}'.includes(char)) open--
    }
    for (const counts of [false, true]) {
      const list = /^,\s*\[\s*/.exec(source.slice(i, i + 80))
      const text = list && literal(source, i + list[0].length)
      if (!text) {
        unread.push({ file, line: line(at), why: 'a counted text is not a list of plain strings' })
        return
      }
      found.push({ english: text.value, file, line: line(at), ...(counts ? { counts } : {}) })
      i = text.end
      while (i < source.length && source[i] !== ']')
        i = QUOTES.includes(source[i] ?? '') ? quoted(source, i) : i + 1
      i++
    }
  }
  /** A template is text, except between `${` and `}`, which is code like any other. */
  function template(at: number): number {
    let i = at + 1
    while (i < source.length && source[i] !== '`') {
      if (source[i] === '\\') i += 2
      else if (source.startsWith('${', i)) i = code(i + 2, true)
      else i++
    }
    return i + 1
  }
  /** Reads code from `from`. Inside a template it stops after the brace that closes it. */
  function code(from: number, inTemplate: boolean): number {
    let i = from
    let open = 0
    let last = ''
    while (i < source.length) {
      const char = source[i] ?? ''
      const two = source.slice(i, i + 2)
      if (two === '//') {
        const end = source.indexOf('\n', i)
        i = end < 0 ? source.length : end
      } else if (two === '/*') {
        const end = source.indexOf('*/', i)
        i = end < 0 ? source.length : end + 2
      } else if (char === "'" || char === '"') {
        i = quoted(source, i)
        last = char
      } else if (char === '`') {
        i = template(i)
        last = char
      } else if (
        char === '/' &&
        (!last || BEFORE_PATTERN.includes(last) || /\breturn\s*$/.test(source.slice(i - 12, i)))
      ) {
        i = pattern(source, i)
        last = '/'
      } else {
        if (char === '{') open++
        if (char === '}') {
          if (inTemplate && !open) return i + 1
          open--
        }
        if (char === 't') {
          call(i)
          plural(i)
        }
        if (!/\s/.test(char)) last = char
        i++
      }
    }
    return i
  }
  code(0, false)
  return { found, unread }
}
async function files(dir: string): Promise<string[]> {
  const out: string[] = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`
    if (entry.isDirectory()) out.push(...(await files(path)))
    else if (entry.name.endsWith('.ts')) out.push(path)
  }
  return out.sort()
}
/** Everything the app says, in the order it is found, each text once. */
export async function english(root = 'apps/mobile') {
  const found: Found[] = []
  const unread: Unread[] = []
  for (const file of await files(root)) {
    const one = read(await readFile(file, 'utf8'), file)
    found.push(...one.found)
    unread.push(...one.unread)
  }
  const texts = [...new Set(found.map(({ english: text }) => text))]
  const counts = [...new Set(found.filter((one) => one.counts).map(({ english: text }) => text))]
  return { texts, counts, found, unread }
}
/** The forms of a counted text a language has beyond English's two. */
export const forms = (tag: string) =>
  new Intl.PluralRules(tag)
    .resolvedOptions()
    .pluralCategories.filter((kind) => kind !== 'one' && kind !== 'other')
/** What a catalogue lacks, has too much of, or has wrong, against the app's texts. */
export function audit(
  tag: string,
  words: Readonly<Record<string, string>>,
  texts: string[],
  counts: string[],
) {
  const wanted = new Set(texts)
  for (const text of counts) for (const kind of forms(tag)) wanted.add(`${text}#${kind}`)
  const missing = [...wanted].filter((text) => !(text in words))
  const extra = Object.keys(words).filter((text) => !wanted.has(text))
  // A translation that loses a gap, or invents one, would print the gap's name to people.
  const broken = Object.entries(words).filter(
    ([text, theirs]) => wanted.has(text) && gaps(text.split('#')[0] ?? text).join() !== gaps(theirs).join(),
  )
  return { missing, extra, broken: broken.map(([text]) => text) }
}
/** The gaps a text leaves to fill, such as `{n}`; a translation must keep exactly these. */
export const gaps = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(([gap]) => gap).sort()

const DIR = 'apps/mobile/locales'
/**
 * Reads a translator's sheet: `12<TAB>text` for text 12, and `12#few<TAB>text` for one more form
 * of a counted text. Numbers keep a long list in step where bare lines would slip by one.
 */
export function sheet(lines: string, texts: readonly string[]) {
  const words: Record<string, string> = {}
  const wrong: string[] = []
  for (const line of lines.split('\n')) {
    if (!line.trim()) continue
    const [, number = '', kind = '', theirs = ''] = /^(\d+)(#[a-z]+)?\t(.*)$/.exec(line) ?? []
    const text = number ? texts[Number(number)] : undefined
    if (!text || !theirs.trim()) wrong.push(line.slice(0, 60))
    else if (`${text}${kind}` in words) wrong.push(`twice: ${number}${kind}`)
    else words[`${text}${kind}`] = theirs.trim()
  }
  return { words, wrong }
}
const save = (tag: string, words: Record<string, string>) =>
  writeFile(`${DIR}/${tag}.json`, `${JSON.stringify(words, null, 1)}\n`)
async function main() {
  const { texts, counts, found, unread } = await english()
  for (const { file, line, why } of unread) console.error(`${file}:${line}: ${why}`)
  if (unread.length) process.exitCode = 1
  if (process.argv.includes('--english')) {
    await mkdir('build', { recursive: true })
    await writeFile('build/english.json', `${JSON.stringify({ texts, counts }, null, 1)}\n`)
    // A third column says where a text is used, since "Light" alone could be a weight or a lamp.
    const where = (text: string) => {
      const files = found
        .filter((one) => one.english === text)
        .map((one) => one.file.replace(/^apps\/mobile\/|\.ts$/g, ''))
      return (
        [...new Set(files)].slice(0, 2).join(', ') + (counts.includes(text) ? '; a count, see the brief' : '')
      )
    }
    await writeFile('build/english.tsv', texts.map((text, at) => `${at}\t${text}\t${where(text)}\n`).join(''))
    console.log(`${texts.length} texts, ${counts.length} of them counted, in build/english.json and .tsv`)
    return
  }
  const from = process.argv[process.argv.indexOf('--take') + 1]
  if (process.argv.includes('--take') && from) {
    await mkdir(DIR, { recursive: true })
    // The numbers belong to the list the translators were given, which the app may have outgrown.
    const given = (await readFile(`${from}/english.tsv`, 'utf8'))
      .split('\n')
      .map((line) => line.split('\t')[1] ?? '')
    for (const name of (await readdir(from)).filter((file) => file.endsWith('.tsv')).sort()) {
      if (name === 'english.tsv') continue
      const tag = name.slice(0, -4)
      // Other lists may lie beside the sheets. Only a language the app can offer is taken.
      if (WRITTEN.includes(tag) || !TONGUES.some((one) => one.tag === tag)) {
        console.log(`${name}: skipped, not a language to translate`)
        continue
      }
      const { words, wrong } = sheet(await readFile(`${from}/${name}`, 'utf8'), given)
      // A sheet may hold only the texts that are new: what the catalogue has already is kept.
      const before: Record<string, string> = JSON.parse(
        await readFile(`${DIR}/${tag}.json`, 'utf8').catch(() => '{}'),
      )
      const all = { ...before, ...words }
      const { missing, extra, broken } = audit(tag, all, texts, counts)
      for (const text of [...extra, ...broken]) delete all[text]
      await save(tag, Object.fromEntries(Object.entries(all).sort(([a], [b]) => (a < b ? -1 : 1))))
      const left = [...missing, ...broken]
      console.log(
        `${tag}: ${Object.keys(all).length} texts${left.length ? `, ${left.length} still to do` : ''}`,
      )
      for (const line of wrong) console.log(`  not read: ${line}`)
      for (const text of left)
        console.log(
          `  to do: ${given.indexOf(text.split('#')[0] ?? '')}${/#.*/.exec(text)?.[0] ?? ''}\t${text}`,
        )
      if (left.length || wrong.length) process.exitCode = 1
    }
    return
  }
  for (const name of (await readdir(DIR)).filter((file) => file.endsWith('.json')).sort()) {
    const words: Record<string, string> = JSON.parse(await readFile(`${DIR}/${name}`, 'utf8'))
    const { missing, extra, broken } = audit(name.slice(0, -5), words, texts, counts)
    if (process.argv.includes('--prune') && extra.length) {
      for (const text of extra) delete words[text]
      await save(name.slice(0, -5), words)
    }
    if (extra.length || missing.length || broken.length)
      console.log(
        `${name}: ${missing.length} missing, ${extra.length} unused, ${broken.length} with wrong gaps`,
      )
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
