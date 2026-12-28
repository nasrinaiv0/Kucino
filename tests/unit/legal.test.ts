import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Documents, type LegalDocument, Licences } from '../../packages/contracts/legal.ts'
import {
  addressesIn,
  dayOf,
  LEGAL_PAGES,
  PRIVACY_MAIL,
  publicFile,
  SUPPORT_MAIL,
  updatedOn,
  wordsOf,
} from '../../packages/domain/legal.ts'
import { legalDocuments, legalPage } from '../../tools/legal.ts'
import { licences, shipped } from '../../tools/licences.ts'

const documents = await legalDocuments()
const all: LegalDocument[] = Object.values(documents)
const lines = (doc: LegalDocument) => [
  doc.title,
  ...doc.sections.flatMap((part) => [
    part.heading,
    ...part.paragraphs,
    ...(part.list ?? []),
    ...(part.after ?? []),
  ]),
]
const fingerprint = (doc: LegalDocument) => createHash('sha256').update(wordsOf(doc)).digest('hex')

/**
 * The words of each version, as a fingerprint. A text that people were shown must not change
 * under the same version: change the words, then give the document a new version in
 * content/legal/documents.json, note it in docs/legal/README.md and put the new pair here.
 */
const PUBLISHED: Record<string, string> = {
  'privacy 2026-12-28.1': '58b4b231fd2a845ae72dbae627e95645eca0aa24368ac97198b8b31b892571ce',
  'terms 2026-12-28.1': 'dfba9ad7b00e806dd8a7f717c32969e81d71fdd5595e5058ea110b89af17bdd0',
  'delete 2026-12-28.1': '0967b985edf15197dbc45e10f615c37a665dde055dccd1dca9cb9ce2fda086c6',
  'support 2026-12-28.1': '65f741ec8120fdec7d11bf568a441792d18625432f058377eb262f687133b07b',
}

test('the four documents are whole, and each says which version it is', () => {
  assert.deepEqual(Object.keys(documents), ['privacy', 'terms', 'delete', 'support'])
  for (const doc of all) {
    assert.match(doc.version, /^\d{4}-\d{2}-\d{2}\.\d+$/, doc.id)
    assert.doesNotThrow(() => dayOf(doc.version), doc.id)
    assert.ok(doc.sections.length >= 6, doc.id)
  }
  assert.equal(updatedOn('2026-12-28.1'), '28 December 2026')
  assert.throws(() => dayOf('soon'))
})
test('a broken text is refused: an empty part, a heading used twice, an untidy line, an unknown field', () => {
  const part = { heading: 'One', paragraphs: ['Some words.'] }
  const swapped = (sections: unknown) => ({ ...documents, terms: { ...documents.terms, sections } })
  assert.ok(Documents.safeParse(swapped([part])).success)
  assert.ok(!Documents.safeParse(swapped([part, part])).success)
  assert.ok(!Documents.safeParse(swapped([{ heading: 'One', paragraphs: [] }])).success)
  assert.ok(!Documents.safeParse(swapped([{ heading: 'One', paragraphs: ['Two  spaces.'] }])).success)
  assert.ok(!Documents.safeParse(swapped([{ ...part, note: 'x' }])).success)
  assert.ok(!Documents.safeParse({ ...documents, terms: { ...documents.terms, version: 'draft' } }).success)
  assert.ok(!Documents.safeParse({ ...documents, privacy: documents.terms }).success)
})
test('words cannot change without a new version', () => {
  for (const doc of all)
    assert.equal(
      fingerprint(doc),
      PUBLISHED[`${doc.id} ${doc.version}`],
      `${doc.id}: the words changed. Give it a new version, and pin that one here.`,
    )
  // The fingerprint follows every word, and nothing else.
  const terms = documents.terms
  const [first, ...rest] = terms.sections
  assert.ok(first)
  const changed = { ...terms, sections: [{ ...first, heading: `${first.heading}.` }, ...rest] }
  assert.notEqual(fingerprint(changed), fingerprint(terms))
  assert.equal(fingerprint({ ...terms, version: '2027-01-01.1' }), fingerprint(terms))
})
test('nothing is left to fill in', () => {
  const unfinished =
    /[[\]{}<>]|_{2,}|\.{4,}|\b(?:todo|tbd|tbc|fixme|xxx|lorem|ipsum|placeholder|insert|example\.com|company name|your name here)\b/i
  for (const doc of all)
    for (const line of lines(doc)) {
      assert.doesNotMatch(line, unfinished, `${doc.id}: ${line}`)
      assert.ok(!/\s[,.;:]/.test(line), `${doc.id}: ${line}`)
    }
})
test('every document gives both addresses to write to, and names who is behind Kucino', () => {
  for (const doc of all) {
    const text = lines(doc).join('\n')
    assert.ok(text.includes(PRIVACY_MAIL), `${doc.id}: ${PRIVACY_MAIL}`)
    assert.ok(text.includes(SUPPORT_MAIL), `${doc.id}: ${SUPPORT_MAIL}`)
  }
  for (const doc of [documents.privacy, documents.terms, documents.delete])
    assert.ok(lines(doc).join('\n').includes('Kucino is a product of NasrinAI'), doc.id)
  // No other address to write to has slipped in.
  const mails = all.flatMap(
    (doc) =>
      lines(doc)
        .join(' ')
        .match(/[\w.+-]+@[\w.-]+\w/g) ?? [],
  )
  assert.deepEqual([...new Set(mails)].sort(), [PRIVACY_MAIL, SUPPORT_MAIL])
})
test('nothing is sold, so no word of selling or signing in appears', () => {
  const sold =
    /subscri|premium|sign[ -]?in|signed in|log[ -]?in|account creation|create an account|password reset|purchase|refund|free trial/i
  for (const doc of all) for (const line of lines(doc)) assert.doesNotMatch(line, sold, `${doc.id}: ${line}`)
})
test('no promise is made that the code does not keep', () => {
  const promised =
    /\bencrypt|\bsecure(?:ly)?\b|bank-grade|military|no data (?:is )?collected|collects? no data|guarantee|100%|\bwithin \d+ (?:hours|days) we delete/i
  for (const doc of all)
    for (const line of lines(doc)) assert.doesNotMatch(line, promised, `${doc.id}: ${line}`)
})
test('the age line is the one that was decided, in the policy and in the terms', () => {
  const age =
    'Kucino is made for adults. If you are under 18, use it with a parent or guardian. It is not directed to children under 13.'
  assert.ok(lines(documents.privacy).includes(age))
  assert.ok(lines(documents.terms).includes(age))
})
test('the privacy policy has every part the stores and the law ask about', () => {
  const headings = documents.privacy.sections.map(({ heading }) => heading)
  assert.equal(headings[0], 'In short')
  for (const heading of [
    'Who is responsible',
    'No account',
    'What stays on your device',
    'What is sent for a plan, and not kept',
    'What the server keeps, under a random number',
    'Allergies and how you eat',
    'The offline copy',
    'The iCloud copy on iPhone',
    'Microphone and speech',
    'Videos from YouTube',
    'Where Kucino runs',
    'AI in Kucino',
    'Why we use this information',
    'No ads, no sale, no tracking',
    'How long things stay',
    'Erasing your data',
    'A copy of your data',
    'Your rights and choices',
    'Rights where you live',
    'Complaints',
    'Age',
    'If something goes wrong',
    'Changes to this policy',
    'Contact',
  ])
    assert.ok(headings.includes(heading), heading)
  const text = lines(documents.privacy).join('\n')
  for (const fact of [
    '7 days',
    'Singapore',
    'National Privacy Commission',
    'YouTube gets your internet address',
  ])
    assert.ok(text.includes(fact), fact)
})
test('a short address leads to its page, and to nothing else', () => {
  assert.deepEqual(
    LEGAL_PAGES.map(({ address }) => address),
    ['/privacy', '/terms', '/delete-data', '/support'],
  )
  assert.equal(publicFile('/privacy'), 'privacy.html')
  assert.equal(publicFile('/delete-data/'), 'delete-data.html')
  assert.equal(publicFile('/support'), 'support.html')
  for (const path of ['/', '/privacy.html', '/privacy/x', '/Privacy', '/legal', '//privacy'])
    assert.equal(publicFile(path), null, path)
  for (const page of LEGAL_PAGES) assert.match(page.file, /^[a-z-]+\.html$/)
})
test('an address inside a sentence is found, without the full stop after it', () => {
  assert.deepEqual(
    addressesIn('Write to dpo@nasrinai.com. Or read https://kucino.nasrinai.com/delete-data.'),
    [
      { text: 'Write to ', kind: 'words' },
      { text: 'dpo@nasrinai.com', kind: 'mail' },
      { text: '. Or read ', kind: 'words' },
      { text: 'https://kucino.nasrinai.com/delete-data', kind: 'web' },
      { text: '.', kind: 'words' },
    ],
  )
  assert.deepEqual(addressesIn('No address here.'), [{ text: 'No address here.', kind: 'words' }])
})
test('a public page is a plain document: its title, its date and version, and no script or style of its own', () => {
  for (const page of LEGAL_PAGES) {
    const doc = documents[page.id]
    const html = legalPage(doc, page, '/legal-0000000000000000.css', '/favicon-0000000000000000.png')
    assert.equal(html.match(/<h1>/g)?.length, 1, page.id)
    assert.ok(html.includes(`<h1>${doc.title}</h1>`), page.id)
    assert.ok(html.includes(`<title>${doc.title} · Kucino</title>`), page.id)
    assert.ok(html.includes('Updated 28 December 2026'), page.id)
    assert.ok(html.includes(`Version ${doc.version}`), page.id)
    assert.equal(html.match(/<h2>/g)?.length, doc.sections.length, page.id)
    // The site's security policy lets no script and no written-in style through.
    assert.doesNotMatch(html, /<script|<style|\sstyle=|\son[a-z]+=|javascript:/i, page.id)
    assert.equal(html.match(/rel="stylesheet"/g)?.length, 1, page.id)
    assert.ok(html.includes(`href="${page.address}" aria-current="page"`), page.id)
    assert.ok(html.includes('<html lang="en">'), page.id)
    assert.ok(html.includes('href="mailto:dpo@nasrinai.com"'), page.id)
    assert.ok(html.includes('href="mailto:support@nasrinai.com"'), page.id)
    // None of the app comes with it.
    assert.doesNotMatch(html, /main-|part-|worker\.js|manifest/, page.id)
  }
  const odd = { ...documents.terms, title: 'A <b> & "c"' }
  const [terms] = LEGAL_PAGES.filter(({ id }) => id === 'terms')
  assert.ok(terms)
  assert.ok(legalPage(odd, terms, '/s.css', '/f.png').includes('<h1>A &lt;b&gt; &amp; &quot;c&quot;</h1>'))
})
test('the stylesheet of the public pages has light and dark, and nothing the look forbids', async () => {
  const sheet = (await readFile('content/legal/pages.css', 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '')
  assert.ok(sheet.includes('prefers-color-scheme: dark'))
  assert.doesNotMatch(sheet, /gradient|\bborder(?:-(?:top|bottom|left|right|inline|block))?:\s*[1-9]/)
  assert.doesNotMatch(sheet, /@import|url\((?!@letters@\))/)
})
test('the licences are of what ships, each with its whole text', async () => {
  const built = {
    inputs: {
      'apps/mobile/main.ts': {},
      'node_modules/three/build/three.module.js': {},
      'node_modules/three/examples/jsm/libs/meshopt_decoder.module.js': {},
      'node_modules/@moerat/liquid-glass/dist/index.js': {},
    },
  }
  const found = shipped(built)
  assert.deepEqual(found.packages, ['@moerat/liquid-glass', 'three'])
  const list = await licences(found)
  assert.ok(Licences.safeParse(list).success)
  const names = list.map(({ name }) => name)
  for (const name of [
    'three',
    '@moerat/liquid-glass',
    'meshoptimizer decoder',
    'Google Sans Flex',
    'Nunito',
    'MingCute Icon',
    'Recipes adapted from Wikibooks',
  ])
    assert.ok(names.includes(name), name)
  assert.equal(new Set(names).size, names.length)
  for (const one of list) assert.ok(one.text.length >= 40 && one.use && one.licence, one.name)
  const text = (name: string) => list.find((one) => one.name === name)?.text ?? ''
  assert.match(text('three'), /MIT License/)
  assert.match(text('MingCute Icon'), /Apache License\s+Version 2\.0/)
  assert.match(text('Nunito'), /SIL OPEN FONT LICENSE/i)
  // What runs only on the server, or only builds the app, is not in the app.
  for (const name of ['zod', '@anthropic-ai/sdk', 'esbuild', 'typescript'])
    assert.ok(!names.includes(name), name)
  // A package nobody has described stops the build, so none ships unnamed.
  await assert.rejects(licences({ packages: ['left-pad'], inside: [] }), /left-pad is in the app/)
})
