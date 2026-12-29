/**
 * Where Kucino's legal texts are found, and how their date is read. Nothing here needs a
 * library, so the app, the server and the build all use it.
 */
export const SITE = 'https://kucino.nasrinai.com'
export const PRIVACY_MAIL = 'dpo@nasrinai.com'
export const SUPPORT_MAIL = 'support@nasrinai.com'
/**
 * Apple's standard agreement for apps. It applies to the iPhone app because App Store Connect holds
 * no agreement of our own. Apple asks for a link to it in the description of an app that sells plans.
 */
export const APPLE_TERMS = 'https://www.apple.com/legal/internet-services/itunes/appstore/dev/stdeula/'

export type LegalId = 'privacy' | 'terms' | 'delete' | 'account' | 'support'
/** `address` is the short one given to the stores, `file` what the web build holds, `inApp` the page of the app. */
export type LegalPage = { id: LegalId; address: string; file: string; inApp: string; short: string }
export const LEGAL_PAGES: readonly LegalPage[] = [
  { id: 'privacy', address: '/privacy', file: 'privacy.html', inApp: '#/legal/privacy', short: 'Privacy' },
  { id: 'terms', address: '/terms', file: 'terms.html', inApp: '#/legal/terms', short: 'Terms' },
  {
    id: 'delete',
    address: '/delete-data',
    file: 'delete-data.html',
    inApp: '#/legal/delete',
    short: 'Erase data',
  },
  {
    id: 'account',
    address: '/delete-account',
    file: 'delete-account.html',
    inApp: '#/legal/account',
    short: 'Delete account',
  },
  { id: 'support', address: '/support', file: 'support.html', inApp: '#/help', short: 'Help' },
]
/** The three texts that share one bar of tabs, in its order. The others are pages of their own. */
export const POLICIES = ['terms', 'privacy', 'delete'] as const
export type Policy = (typeof POLICIES)[number]
export const isPolicy = (id: string): id is Policy => POLICIES.some((one) => one === id)
/** The file behind a short address such as `/privacy`, with or without a slash at its end. */
export function publicFile(path: string) {
  const address = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path
  return LEGAL_PAGES.find((page) => page.address === address)?.file ?? null
}
/** "2026-12-28.1" is the first text of 28 December 2026. */
export function dayOf(version: string) {
  const [year = NaN, month = NaN, day = NaN] = version.split('.')[0]?.split('-').map(Number) ?? []
  const date = new Date(Date.UTC(year, month - 1, day))
  if (Number.isNaN(date.getTime())) throw new Error(`No date in version ${version}`)
  return date
}
/** That day in words, in English unless another language is named. */
export const updatedOn = (version: string, language = 'en-GB') =>
  new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dayOf(version))
type Text = {
  title: string
  sections: readonly {
    heading: string
    paragraphs: readonly string[]
    list?: readonly string[] | undefined
    after?: readonly string[] | undefined
  }[]
}
/** Every word of a text in one fixed order, for the fingerprint that pins a version to its words. */
export function wordsOf({ title, sections }: Text) {
  return JSON.stringify([
    title,
    ...sections.map(({ heading, paragraphs, list, after }) => [heading, paragraphs, list ?? [], after ?? []]),
  ])
}
/** A text cut where an e-mail or web address stands in it, so each can be shown as what it is. */
export function addressesIn(text: string): { text: string; kind: 'words' | 'mail' | 'web' }[] {
  return text
    .split(/((?:dpo|support)@nasrinai\.com|https:\/\/[^\s]*[^\s.,:;])/)
    .filter((part) => part !== '')
    .map((part) => ({
      text: part,
      kind: part.startsWith('https://')
        ? 'web'
        : /^(?:dpo|support)@nasrinai\.com$/.test(part)
          ? 'mail'
          : 'words',
    }))
}
