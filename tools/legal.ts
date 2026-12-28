/**
 * Kucino's public pages: the privacy policy, the terms, how to erase and help, each as one plain
 * file with one shared stylesheet. They carry no script and no style of their own, as the
 * site's security policy asks, and none of the app. The words come from
 * content/legal/documents.json, which the app shows too, in the same layout (apps/mobile/legal).
 */
import { readFile } from 'node:fs/promises'
import { ChevronDown, ChevronLeft } from '../apps/mobile/icons.ts'
import { BOX, CHEF } from '../apps/mobile/shell/mark.ts'
import { Documents, type LegalDocument, type Section } from '../packages/contracts/legal.ts'
import {
  addressesIn,
  isPolicy,
  LEGAL_PAGES,
  type LegalPage,
  POLICIES,
  updatedOn,
} from '../packages/domain/legal.ts'

type Emit = (file: string, data: Buffer | string) => Promise<string>
type Look = {
  /** The app's own icon for the browser's tab. */
  favicon: string
  /** The app's round letters, already in the build. */
  letters: string
  stamp: (data: string) => string
}
const plain = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
/** Words, with every e-mail and web address in them made a link. */
const words = (text: string) =>
  addressesIn(text)
    .map((part) =>
      part.kind === 'words'
        ? plain(part.text)
        : `<a href="${part.kind === 'mail' ? 'mailto:' : ''}${plain(part.text)}">${plain(part.text)}</a>`,
    )
    .join('')
const paragraphs = (all: readonly string[] = []) => all.map((text) => `<p>${words(text)}</p>`).join('\n')

export async function legalDocuments(path = 'content/legal/documents.json') {
  return Documents.parse(JSON.parse(await readFile(path, 'utf8')))
}
/** An icon or the mark, written into the page. It takes the colour of the words beside it. */
const drawn = (path: string, height: number, box = { width: 24, height: 24 }) =>
  `<svg viewBox="0 0 ${box.width} ${box.height}" width="${((height * box.width) / box.height).toFixed(2)}" height="${height}" fill="currentColor" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`
/** A line that opens to what is under it. It needs no script. */
const unfolding = (title: string) => `<summary>${title}${drawn(ChevronDown, 18)}</summary>`
/** The page makes the number of a part, so it is not in the words and is not read aloud. */
const numbered = (index: number) => `<span aria-hidden="true">${index + 1}. </span>`

/** What stands under a heading. */
const said = ({ paragraphs: first, list, after }: Section) =>
  [
    paragraphs(first),
    list ? `<ul>${list.map((item) => `<li>${words(item)}</li>`).join('')}</ul>` : '',
    paragraphs(after),
  ]
    .filter(Boolean)
    .join('\n')
/** A policy or a page about deleting: a card for every part. */
const parts = (all: readonly Section[]) =>
  all
    .map(
      (one, index) => `<section class="card">
<h2 id="section-${index + 1}" tabindex="-1">${numbered(index)}${plain(one.heading)}</h2>
${said(one)}
</section>`,
    )
    .join('\n')
/** Help: every question on one card, folded shut. */
const answers = (all: readonly Section[]) =>
  `<div class="card answers">
${all
  .map(
    (one) => `<details>
${unfolding(`<h2>${plain(one.heading)}</h2>`)}
${said(one)}
</details>`,
  )
  .join('\n')}
</div>`
const contents = (all: readonly Section[]) =>
  `<details class="contents">
${unfolding('On this page')}
<ul>${all.map((one, index) => `<li><a href="#section-${index + 1}">${numbered(index)}${plain(one.heading)}</a></li>`).join('')}</ul>
</details>`

export function legalPage(doc: LegalDocument, page: LegalPage, style: string, favicon: string) {
  const link = (one: LegalPage) =>
    `<a href="${one.address}"${one === page ? ' aria-current="page"' : ''}>${one.short}</a>`
  const tabs = POLICIES.flatMap((id) => LEGAL_PAGES.filter((one) => one.id === id)).map(link)
  const others = LEGAL_PAGES.filter(({ id }) => !isPolicy(id))
  const policies = (look: string) =>
    `<nav class="${look}" aria-label="Terms, privacy and erasing">${tabs.join('')}</nav>`
  const policy = isPolicy(doc.id)
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<title>${plain(doc.title)} · Kucino</title>
<link rel="icon" type="image/png" href="${favicon}">
<link rel="stylesheet" href="${style}">
</head>
<body>
<a class="skip" href="#text">Skip to the text</a>
<header>
<a class="home" href="/">${drawn(ChevronLeft, 24)}Kucino</a>
<nav aria-label="Account and help">${others.map(link).join('')}</nav>
</header>
<main id="text" tabindex="-1">
<div class="card heading">
<div>
<p>Kucino by NasrinAI</p>
<h1>${plain(doc.title)}</h1>
<p>Updated ${updatedOn(doc.version)}</p>
</div>
<span class="brand" aria-hidden="true">${drawn(CHEF, 34, BOX)}<span>Kucino</span></span>
</div>
${policy ? `${policies('policies')}\n${contents(doc.sections)}\n` : ''}${doc.id === 'support' ? answers(doc.sections) : parts(doc.sections)}
<div class="end">
<p>Version ${plain(doc.version)}</p>
<p>This page is in English. <span lang="fil">Nasa Ingles ang pahinang ito.</span> <span lang="it">Questa pagina è in inglese.</span></p>
${doc.id === 'account' ? '' : '<a href="/delete-account">Delete account</a>\n'}<a href="#text">Back to top</a>
</div>
</main>
<footer>
${policy ? '' : `${policies('plain')}\n`}<p>Kucino is a product of NasrinAI.</p>
<p>${words('Help: support@nasrinai.com')}</p>
<p>${words('Privacy: dpo@nasrinai.com')}</p>
</footer>
</body>
</html>
`
}
/** Writes the five pages and their stylesheet into the web build. */
export async function legalPages(emit: Emit, { favicon, letters, stamp }: Look) {
  const documents = await legalDocuments()
  const sheet = (await readFile('content/legal/pages.css', 'utf8')).replace('@letters@', letters)
  const style = await emit(`legal-${stamp(sheet)}.css`, sheet)
  for (const page of LEGAL_PAGES) await emit(page.file, legalPage(documents[page.id], page, style, favicon))
  return documents
}
