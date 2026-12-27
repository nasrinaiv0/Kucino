/**
 * Kucino's public pages: the privacy policy, the terms, how to erase and help, each as one plain
 * file with one shared stylesheet. They carry no script and no style of their own, as the
 * site's security policy asks, and none of the app. The words come from
 * content/legal/documents.json, which the app shows too (apps/mobile/legal).
 */
import { readFile } from 'node:fs/promises'
import { Documents, type LegalDocument } from '../packages/contracts/legal.ts'
import { addressesIn, LEGAL_PAGES, type LegalPage, updatedOn } from '../packages/domain/legal.ts'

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
export function legalPage(doc: LegalDocument, page: LegalPage, style: string, favicon: string) {
  const links = LEGAL_PAGES.map(
    (one) => `<a href="${one.address}"${one === page ? ' aria-current="page"' : ''}>${one.short}</a>`,
  ).join('')
  const sections = doc.sections
    .map(
      ({ heading, paragraphs: first, list, after }) => `<section>
<h2>${plain(heading)}</h2>
${paragraphs(first)}${list ? `\n<ul>${list.map((item) => `<li>${words(item)}</li>`).join('')}</ul>` : ''}
${paragraphs(after)}
</section>`,
    )
    .join('\n')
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
<a class="home" href="/">Kucino</a>
<nav aria-label="Kucino’s pages">${links}</nav>
</header>
<main id="text">
<div>
<h1>${plain(doc.title)}</h1>
<p class="dated"><span>Updated ${updatedOn(doc.version)}</span><span>Version ${plain(doc.version)}</span><span>This page is in English. <span lang="fil">Nasa Ingles ang pahinang ito.</span> <span lang="it">Questa pagina è in inglese.</span></span></p>
</div>
${sections}
</main>
<footer>
<p>Kucino is a product of NasrinAI.</p>
<p>${words('Help: support@nasrinai.com')}</p>
<p>${words('Privacy: dpo@nasrinai.com')}</p>
</footer>
</body>
</html>
`
}
/** Writes the four pages and their stylesheet into the web build. */
export async function legalPages(emit: Emit, { favicon, letters, stamp }: Look) {
  const documents = await legalDocuments()
  const sheet = (await readFile('content/legal/pages.css', 'utf8')).replace('@letters@', letters)
  const style = await emit(`legal-${stamp(sheet)}.css`, sheet)
  for (const page of LEGAL_PAGES) await emit(page.file, legalPage(documents[page.id], page, style, favicon))
  return documents
}
