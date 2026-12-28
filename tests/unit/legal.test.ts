import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'
import { Documents, type LegalDocument, Licences } from '../../packages/contracts/legal.ts'
import {
  addressesIn,
  dayOf,
  isPolicy,
  LEGAL_PAGES,
  POLICIES,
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
  'privacy 2026-12-28.2': 'ae7a165ba54847433f5ff1624dc64b1708b060b7a27fb2d2602647cf6ca96ca3',
  'terms 2026-12-28.1': '655b18a70a306d37a0e1c4dcc7096188705fa8e321aafebdf40b31c0969b46dd',
  'delete 2026-12-28.2': '4202c08b6f355e9921098ea1e60bbd8cdc3b23e5cefa0743fa59b2805b95d539',
  'account 2026-12-28.2': '1909c991401643413d12535796db9e348270b7fe451989184c502aeee6266fa3',
  'support 2026-12-28.2': '98371826c050b64e7e0068648cac1b470f0399a174c0977130b94db66cf5d341',
}

test('the five documents are whole, and each says which version it is', () => {
  assert.deepEqual(Object.keys(documents), ['privacy', 'terms', 'delete', 'account', 'support'])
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
  for (const doc of [documents.privacy, documents.terms, documents.delete, documents.account])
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
    /\bsecure(?:ly)?\b|bank-grade|military|no data (?:is )?collected|collects? no data|guarantee|100%|\bwithin \d+ (?:hours|days) we delete/i
  for (const doc of all)
    for (const line of lines(doc)) assert.doesNotMatch(line, promised, `${doc.id}: ${line}`)
  // "Encrypted" is said once, of the way between a device and Kucino, in the one part about protection.
  const said = all.flatMap((doc) =>
    doc.sections.flatMap((part) =>
      [part.heading, ...part.paragraphs, ...(part.list ?? []), ...(part.after ?? [])]
        .filter((line) => /encrypt/i.test(line))
        .map((line) => `${doc.id} / ${part.heading}: ${line}`),
    ),
  )
  assert.equal(said.length, 1, said.join('\n'))
  assert.match(said[0] ?? '', /^privacy \/ How your information is protected: .*HTTPS.*encrypted on the way/)
  // A time to answer is something we aim for, never a promise nobody has agreed to keep.
  for (const doc of all)
    for (const line of lines(doc)) if (line.includes('30 days')) assert.match(line, /\baim\b/, line)
  // No account exists, so the word only ever stands behind "no". The page the stores ask for about
  // deleting an account is the one that may use it, and it says first that there is none today.
  assert.match(lines(documents.account).join(' '), /Kucino has no accounts today\./)
  for (const doc of all.filter(({ id }) => id !== 'account'))
    for (const line of lines(doc))
      assert.doesNotMatch(line, /(?<!\bno )\b(?:accounts?|passwords?)\b|card number/i, `${doc.id}: ${line}`)
})
test('a number of days or hours in a text is the one the code holds', async () => {
  const text = all.flatMap(lines).join('\n')
  // The cookie: its name and its 7 days (apps/api/http.ts).
  const http = await readFile('apps/api/http.ts', 'utf8')
  assert.ok(text.includes('The cookie lasts 7 days.'))
  assert.ok(text.includes('a cookie named “kucino”'))
  assert.match(http, /const WEEK = 7 \* 86400000\b/)
  assert.match(http, /`kucino=\$\{raw\}; \$\{COOKIE\}; Secure; Max-Age=\$\{WEEK \/ 1000\}`/)
  assert.match(http, /const COOKIE = 'Path=\/; HttpOnly; SameSite=Strict'/)
  // The offline copy: 24 hours after the device last reached Kucino (apps/mobile/offline/clock.ts).
  const clock = await readFile('apps/mobile/offline/clock.ts', 'utf8')
  assert.ok(text.includes('The copy can be used for 24 hours'))
  assert.match(clock, /const day = 86_400_000\b/)
  assert.match(clock, /until: Math\.min\(until, serverNow \+ day\)/)
  // No other number of days or hours is promised anywhere.
  const periods = [...new Set(text.match(/\b\d+ (?:days|hours)\b/g))].sort()
  assert.deepEqual(periods, ['24 hours', '30 days', '7 days'])
  // The day a text applies from is the day its version names.
  for (const doc of [documents.privacy, documents.terms])
    assert.ok(
      lines(doc)
        .join('\n')
        .includes(`This version applies from ${updatedOn(doc.version)}.`),
      doc.id,
    )
})
test('a button or page named in “ ” is one the app shows, under that very name', async () => {
  const files = (await readdir('apps/mobile', { recursive: true })).filter((name) => name.endsWith('.ts'))
  const code = (await Promise.all(files.map((name) => readFile(`apps/mobile/${name}`, 'utf8')))).join('\n')
  // Parts of the texts themselves, and words that are not something to press.
  const own = new Set([
    ...all.flatMap((doc) => [doc.title, ...doc.sections.map(({ heading }) => heading)]),
    'we',
    'us',
    'You',
    'kucino',
  ])
  const named = [...new Set(all.flatMap(lines).flatMap((line) => line.match(/“[^”]*”/g) ?? []))].map(
    (quoted) => quoted.slice(1, -1),
  )
  assert.ok(named.length >= 12)
  const missing = named.filter((name) => !own.has(name) && !code.includes(`'${name}'`))
  assert.deepEqual(missing, [])
  // The way to erase is told with the names the settings page shows today, and with no other.
  for (const name of [
    'Me',
    'Settings',
    'Your data',
    'Download a copy',
    'Erase my data',
    'Erase it',
    'Keep it',
    'Start again',
  ])
    assert.ok(named.includes(name), name)
  // The old way to erase asked once more and needed a connection. None of it is told any more.
  for (const gone of [
    'Yes, erase it',
    'No connection. Try again.',
    'needs a connection',
    'Kucino asks once more',
  ])
    assert.ok(!all.flatMap(lines).join('\n').includes(gone), gone)
  // Whoever is asked for their random number is told where they see it.
  for (const line of all.flatMap(lines))
    if (/random number in your message|Put it in your message/.test(line))
      assert.match(line, /in a copy made with a connection/, line)
  // Every opening mark has its closing one.
  for (const line of all.flatMap(lines)) assert.equal(line.split('“').length, line.split('”').length, line)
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
    'Links to other sites',
    'When you write to us',
    'Where Kucino runs',
    'How your information is protected',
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
    // The country sent with a plan comes from the time zone only where Kucino knows the zone.
    'from your device’s time zone or, where it does not know that zone, from your device’s language',
    // The video player is told the site it plays on, so that much reaches YouTube too.
    'which video you play and that you play it in Kucino',
    'whether you want balanced macros',
    'we get the address you write from and what you wrote',
    'No native speaker has checked its Filipino and Italian yet',
  ])
    assert.ok(text.includes(fact), fact)
  // Nothing is said to be written or checked by people when nobody has shown that it was.
  for (const doc of all) for (const line of lines(doc)) assert.doesNotMatch(line, /written by us/i, line)
  // The sentence the stores ask of an app that touches health, where people look first: in the
  // terms and in the first answer of help.
  const device = 'Kucino is not a medical device. It does not diagnose, treat, cure or prevent any condition'
  assert.ok(lines(documents.terms).join('\n').includes(device))
  assert.ok(documents.support.sections[0]?.paragraphs.join('\n').includes(device))
})
test('a short address leads to its page, and to nothing else', () => {
  assert.deepEqual(
    LEGAL_PAGES.map(({ address }) => address),
    ['/privacy', '/terms', '/delete-data', '/delete-account', '/support'],
  )
  assert.equal(publicFile('/privacy'), 'privacy.html')
  assert.equal(publicFile('/delete-data/'), 'delete-data.html')
  assert.equal(publicFile('/delete-account'), 'delete-account.html')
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
    assert.ok(html.includes(`Updated ${updatedOn(doc.version)}`), page.id)
    assert.ok(html.includes(`Version ${doc.version}`), page.id)
    assert.equal(html.match(/<h2\b/g)?.length, doc.sections.length, page.id)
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
test('a public page says whose it is, has the three policies as tabs, and numbers its parts itself', () => {
  assert.deepEqual([...POLICIES], ['terms', 'privacy', 'delete'])
  for (const page of LEGAL_PAGES) {
    const doc = documents[page.id]
    const html = legalPage(doc, page, '/s.css', '/f.png')
    const policy = isPolicy(page.id)
    assert.ok(html.includes('<p>Kucino by NasrinAI</p>'), page.id)
    // Kucino's own mark is drawn into the page, and nothing there is read twice.
    assert.match(html, /<span class="brand" aria-hidden="true"><svg [^>]*fill="currentColor"/, page.id)
    for (const [svg] of html.matchAll(/<svg [^>]*>/g)) assert.ok(svg.includes('aria-hidden="true"'), page.id)
    // Every page leads to all five, the open one among them.
    for (const { address } of LEGAL_PAGES) assert.ok(html.includes(`<a href="${address}"`), page.id)
    assert.equal(html.match(/<nav class="policies"/g)?.length ?? 0, policy ? 1 : 0, page.id)
    if (policy) {
      const [tabs = ''] = html.match(/<nav class="policies".*?<\/nav>/) ?? []
      assert.deepEqual(
        [...tabs.matchAll(/>([^<]+)<\/a>/g)].map(([, name]) => name),
        ['Terms', 'Privacy', 'Erase data'],
      )
      assert.equal(tabs.match(/aria-current="page"/g)?.length, 1, page.id)
    }
    // "On this page" names every part, folded shut, and every link has its part.
    const links = [...html.matchAll(/<a href="#(section-\d+)">/g)].map(([, id]) => id)
    assert.equal(links.length, policy ? doc.sections.length : 0, page.id)
    for (const id of links) assert.ok(html.includes(`<h2 id="${id}" tabindex="-1">`), `${page.id}: ${id}`)
    assert.equal(html.includes('On this page'), policy, page.id)
    assert.doesNotMatch(html, /<details[^>]* open/, page.id)
    // The numbers are the page's, never the text's, and a screen reader is spared them.
    if (page.id === 'support') assert.doesNotMatch(html, /<h2[^>]*><span/)
    else
      doc.sections.forEach((_, at) => {
        assert.ok(html.includes(`tabindex="-1"><span aria-hidden="true">${at + 1}. </span>`), page.id)
      })
    for (const { heading } of doc.sections) assert.doesNotMatch(heading, /^\d/, heading)
    assert.ok(html.includes('<a href="#text">Back to top</a>'), page.id)
    assert.ok(html.includes('This page is in English.'), page.id)
    assert.ok(html.includes('Nasa Ingles ang pahinang ito.'), page.id)
  }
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
