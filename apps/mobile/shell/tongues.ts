/**
 * Every language the App Store or Google Play can list an app in, as one list of languages to
 * read the app in. Regional kinds of one language (English for Australia, Spanish for Mexico)
 * share its words and keep their own way of writing numbers and dates.
 *
 * English, Filipino and Italian are written in the code itself. The rest are catalogues in
 * apps/mobile/locales, made by machine translation. No native speaker has checked any of them.
 */
export type Tongue = { tag: string; own: string; english: string; rtl?: true }

/** Written in the code. Recipes exist in these three only. */
export const WRITTEN: readonly string[] = ['en', 'fil', 'it']

export const TONGUES: readonly Tongue[] = [
  { tag: 'en', own: 'English', english: 'English' },
  { tag: 'fil', own: 'Filipino', english: 'Filipino' },
  { tag: 'it', own: 'Italiano', english: 'Italian' },
  { tag: 'af', own: 'Afrikaans', english: 'Afrikaans' },
  { tag: 'sq', own: 'Shqip', english: 'Albanian' },
  { tag: 'am', own: 'አማርኛ', english: 'Amharic' },
  { tag: 'ar', own: 'العربية', english: 'Arabic', rtl: true },
  { tag: 'hy', own: 'Հայերեն', english: 'Armenian' },
  { tag: 'az', own: 'Azərbaycanca', english: 'Azerbaijani' },
  { tag: 'eu', own: 'Euskara', english: 'Basque' },
  { tag: 'be', own: 'Беларуская', english: 'Belarusian' },
  { tag: 'bn', own: 'বাংলা', english: 'Bangla' },
  { tag: 'bg', own: 'Български', english: 'Bulgarian' },
  { tag: 'my', own: 'မြန်မာ', english: 'Burmese' },
  { tag: 'ca', own: 'Català', english: 'Catalan' },
  { tag: 'zh-Hans', own: '简体中文', english: 'Chinese (Simplified)' },
  { tag: 'zh-Hant', own: '繁體中文', english: 'Chinese (Traditional)' },
  { tag: 'hr', own: 'Hrvatski', english: 'Croatian' },
  { tag: 'cs', own: 'Čeština', english: 'Czech' },
  { tag: 'da', own: 'Dansk', english: 'Danish' },
  { tag: 'nl', own: 'Nederlands', english: 'Dutch' },
  { tag: 'et', own: 'Eesti', english: 'Estonian' },
  { tag: 'fi', own: 'Suomi', english: 'Finnish' },
  { tag: 'fr', own: 'Français', english: 'French' },
  { tag: 'gl', own: 'Galego', english: 'Galician' },
  { tag: 'ka', own: 'ქართული', english: 'Georgian' },
  { tag: 'de', own: 'Deutsch', english: 'German' },
  { tag: 'el', own: 'Ελληνικά', english: 'Greek' },
  { tag: 'gu', own: 'ગુજરાતી', english: 'Gujarati' },
  { tag: 'he', own: 'עברית', english: 'Hebrew', rtl: true },
  { tag: 'hi', own: 'हिन्दी', english: 'Hindi' },
  { tag: 'hu', own: 'Magyar', english: 'Hungarian' },
  { tag: 'is', own: 'Íslenska', english: 'Icelandic' },
  { tag: 'id', own: 'Bahasa Indonesia', english: 'Indonesian' },
  { tag: 'ja', own: '日本語', english: 'Japanese' },
  { tag: 'kn', own: 'ಕನ್ನಡ', english: 'Kannada' },
  { tag: 'kk', own: 'Қазақша', english: 'Kazakh' },
  { tag: 'km', own: 'ខ្មែរ', english: 'Khmer' },
  { tag: 'ko', own: '한국어', english: 'Korean' },
  { tag: 'ky', own: 'Кыргызча', english: 'Kyrgyz' },
  { tag: 'lo', own: 'ລາວ', english: 'Lao' },
  { tag: 'lv', own: 'Latviešu', english: 'Latvian' },
  { tag: 'lt', own: 'Lietuvių', english: 'Lithuanian' },
  { tag: 'mk', own: 'Македонски', english: 'Macedonian' },
  { tag: 'ms', own: 'Bahasa Melayu', english: 'Malay' },
  { tag: 'ml', own: 'മലയാളം', english: 'Malayalam' },
  { tag: 'mr', own: 'मराठी', english: 'Marathi' },
  { tag: 'mn', own: 'Монгол', english: 'Mongolian' },
  { tag: 'ne', own: 'नेपाली', english: 'Nepali' },
  { tag: 'nb', own: 'Norsk bokmål', english: 'Norwegian' },
  { tag: 'or', own: 'ଓଡ଼ିଆ', english: 'Odia' },
  { tag: 'fa', own: 'فارسی', english: 'Persian', rtl: true },
  { tag: 'pl', own: 'Polski', english: 'Polish' },
  { tag: 'pt-BR', own: 'Português (Brasil)', english: 'Portuguese (Brazil)' },
  { tag: 'pt-PT', own: 'Português (Portugal)', english: 'Portuguese (Portugal)' },
  { tag: 'pa', own: 'ਪੰਜਾਬੀ', english: 'Punjabi' },
  { tag: 'ro', own: 'Română', english: 'Romanian' },
  { tag: 'rm', own: 'Rumantsch', english: 'Romansh' },
  { tag: 'ru', own: 'Русский', english: 'Russian' },
  { tag: 'sr', own: 'Српски', english: 'Serbian' },
  { tag: 'si', own: 'සිංහල', english: 'Sinhala' },
  { tag: 'sk', own: 'Slovenčina', english: 'Slovak' },
  { tag: 'sl', own: 'Slovenščina', english: 'Slovenian' },
  { tag: 'es', own: 'Español', english: 'Spanish' },
  { tag: 'sw', own: 'Kiswahili', english: 'Swahili' },
  { tag: 'sv', own: 'Svenska', english: 'Swedish' },
  { tag: 'ta', own: 'தமிழ்', english: 'Tamil' },
  { tag: 'te', own: 'తెలుగు', english: 'Telugu' },
  { tag: 'th', own: 'ไทย', english: 'Thai' },
  { tag: 'tr', own: 'Türkçe', english: 'Turkish' },
  { tag: 'uk', own: 'Українська', english: 'Ukrainian' },
  { tag: 'ur', own: 'اردو', english: 'Urdu', rtl: true },
  { tag: 'vi', own: 'Tiếng Việt', english: 'Vietnamese' },
  { tag: 'zu', own: 'isiZulu', english: 'Zulu' },
]
/** Older or other names that devices and stores still use for the same language. */
const ALSO: Record<string, string> = { iw: 'he', tl: 'fil', no: 'nb', nn: 'nb', in: 'id' }
const TRADITIONAL = ['tw', 'hk', 'mo', 'hant']
const BY_TAG = new Map(TONGUES.map((tongue) => [tongue.tag.toLowerCase(), tongue]))

/** The language in the list for one tag from a device or a store, or nothing. */
export function tongueFor(tag: string): Tongue | null {
  const parts = tag.trim().toLowerCase().replaceAll('_', '-').split('-').filter(Boolean)
  const [first = '', ...rest] = parts
  const base = ALSO[first] ?? first
  if (!base) return null
  // The script decides for Chinese and the country for Portuguese; everything else is one.
  if (base === 'zh')
    return BY_TAG.get(rest.some((part) => TRADITIONAL.includes(part)) ? 'zh-hant' : 'zh-hans') ?? null
  if (base === 'pt') return BY_TAG.get(rest.length && !rest.includes('br') ? 'pt-pt' : 'pt-br') ?? null
  return BY_TAG.get(base) ?? null
}
/** The first wanted language that is among those on offer, or English. */
export function closest(wanted: readonly string[], among: readonly Tongue[] = TONGUES): Tongue {
  for (const tag of wanted) {
    const found = tongueFor(tag)
    if (found && among.includes(found)) return found
  }
  return TONGUES[0] ?? { tag: 'en', own: 'English', english: 'English' }
}
/** Numbers and dates the way the device writes them, where it is set to this same language. */
export function formatTag(tongue: Tongue, device: readonly string[]): string {
  return device.find((tag) => tongueFor(tag)?.tag === tongue.tag) ?? tongue.tag
}
/** Finds languages by their own name, their English name or their tag. */
export function search(query: string, among: readonly Tongue[] = TONGUES): readonly Tongue[] {
  const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const asked = plain(query.trim())
  if (!asked) return among
  return among.filter(({ tag, own, english }) =>
    [tag, own, english].some((name) => plain(name).includes(asked)),
  )
}
