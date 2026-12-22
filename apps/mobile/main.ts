import {
  BookOpen,
  Check,
  History,
  Languages,
  RefreshCw,
  Search,
  Settings2,
  SlidersHorizontal,
  Trash2,
} from 'lucide'
import type { Locale, Scaled, Session } from '../../packages/contracts/cooking.ts'
import type { RecipeCard } from '../../packages/contracts/scene.ts'
import { Kitchen } from './data.ts'
import { Detail, origin, quantityLabel } from './detail.ts'
import { startGuide } from './guide.ts'
import {
  action,
  announce,
  applyTheme,
  button,
  checking,
  dismissSheet,
  el,
  icon,
  language,
  local,
  locale,
  modalOpen,
  picture,
  pressed,
  type Sheet,
  sheet,
  t,
} from './ui.ts'

const app = document.querySelector('#app') as HTMLElement
const kitchen = new Kitchen()
let active: Detail | null = null
let revision = 0
let current: RecipeCard | null = null
const excluded = new Set<string>()
const recipes = () => t('Recipes', 'Mga resipe', 'Ricette')
const options = () => t('Recipe options', 'Mga opsiyon', 'Opzioni ricetta')
const recipeUrl = (card: RecipeCard) => `#/recipe/${card.id}/${card.version}`
const spoken = el('p', 'sr')
spoken.setAttribute('role', 'status')
const shelf = () => kitchen.cards.filter((c) => !c.ingredients.some((i) => excluded.has(i.ingredientId)))
// The dishes either side of this one, in collection order, honouring ingredient filters.
function surroundings(card: RecipeCard, arrival: number) {
  const cards = shelf().some((c) => c.id === card.id) ? shelf() : kitchen.cards
  const index = Math.max(
    0,
    cards.findIndex((c) => c.id === card.id),
  )
  const at = (delta: number) =>
    cards.length > 1 ? (cards[(index + delta + cards.length) % cards.length] ?? null) : null
  return { previous: at(-1), next: at(1), index, total: cards.length, arrival }
}
function step(delta: number) {
  if (!current || modalOpen()) return
  const around = surroundings(current, delta)
  const card = delta > 0 ? around.next : around.previous
  if (!card) return
  const focused = document.activeElement?.classList.contains('peek')
  // Browsing sideways replaces the address, so Back still leaves in one step.
  history.replaceState(null, '', recipeUrl(card))
  void route(undefined, delta).then(() => {
    if (current?.id !== card.id) return
    spoken.textContent = local(card.title)
    if (focused) active?.focusPeek(delta)
  })
}
function afterClose(panel: Sheet, fn: () => void) {
  if (history.state?.sheet) {
    window.addEventListener('popstate', fn, { once: true })
    panel.close()
  } else {
    panel.close()
    fn()
  }
}
function failure() {
  active?.dispose()
  active = null
  app.replaceChildren(
    el(
      'main',
      'launch',
      el('h1', '', 'Kucino'),
      el(
        'p',
        '',
        t(
          'This recipe isn’t available. Check your connection or choose another recipe.',
          'Hindi makuha ang resipe. Suriin ang koneksiyon o pumili ng iba.',
          'Ricetta non disponibile. Controlla la connessione o scegline un’altra.',
        ),
      ),
      action(t('Try again', 'Subukan muli', 'Riprova'), RefreshCw, () => location.reload()),
      kitchen.cards.length > 0 && action(recipes(), BookOpen, browse, 'secondary'),
    ),
  )
}
function cook(data: Scaled, resume?: Session) {
  startGuide(kitchen, data, resume)
}
async function route(portions?: string, arrival = 0) {
  const token = ++revision
  const [, kind, id, version] = location.hash.split('/')
  const card =
    kind === 'recipe'
      ? kitchen.cards.find((c) => c.id === id && (!version || c.version === version))
      : kitchen.cards[0]
  if (!card) {
    failure()
    return
  }
  try {
    const data = await kitchen.detail(card, portions)
    if (token !== revision) return
    const before = active
    const next = new Detail(kitchen, data, card, surroundings(card, arrival), {
      cook,
      browse,
      settings,
      step,
    })
    current = card
    active = next
    before?.dispose()
    app.replaceChildren(next.root, spoken)
    document.title = `${local(card.title)} · Kucino`
    if (location.hash !== recipeUrl(card)) history.replaceState(null, '', recipeUrl(card))
  } catch {
    if (token === revision) failure()
  }
}

function browse() {
  const panel = sheet('Kucino', 'library')
  const query = el('input', '')
  query.type = 'search'
  query.placeholder = t(
    'Search dishes and authors',
    'Hanapin ang putahe at may-akda',
    'Cerca piatti e autori',
  )
  query.setAttribute('aria-label', query.placeholder)
  const tabs = el('div', 'segments'),
    results = el('div', 'collection')
  const labels = [recipes(), t('Saved', 'Naka-save', 'Salvate'), t('History', 'Kasaysayan', 'Cronologia')]
  let selected = 0
  const filters = button(
    'small-action',
    t('Ingredient filters', 'Salain sa sangkap', 'Filtra ingredienti'),
    () => {
      filter.hidden = !filter.hidden
    },
    icon(SlidersHorizontal, 19),
    t('Filter', 'Salain', 'Filtra'),
  )
  const filter = el('section', 'filter')
  filter.hidden = true
  const choices = new Map(
    kitchen.cards.flatMap((c) => c.ingredients.map((i) => [i.ingredientId, local(i.name)] as const)),
  )
  const show = () => {
    results.replaceChildren()
    for (const [i, option] of tabs.querySelectorAll('button').entries()) pressed(option, selected === i)
    const matching = kitchen.cards.filter(
      (card) =>
        !card.ingredients.some((i) => excluded.has(i.ingredientId)) &&
        [local(card.title), card.author, card.cuisine, origin(card.country)]
          .join(' ')
          .toLocaleLowerCase(language)
          .includes(query.value.trim().toLocaleLowerCase(language)),
    )
    const cards =
      selected === 2
        ? kitchen.history.flatMap((h) => {
            const card = matching.find((c) => c.id === h.recipeId && c.version === h.version)
            if (!card) return []
            const time = new Date(h.completedAt).toLocaleString(language, {
              dateStyle: 'medium',
              timeStyle: 'medium',
            })
            const date = [time, quantityLabel(card.servings, h.actualPortions), h.version].join(' · ')
            return [{ card, date, portions: h.actualPortions }]
          })
        : matching
            .filter((c) => !selected || kitchen.bookmarked(c.id, c.version))
            .map((card) => ({ card, date: '', portions: undefined }))
    for (const { card, date, portions } of cards) {
      const live = kitchen.active.some(
        (s) => s.snapshot.recipe.id === card.id && s.snapshot.recipe.version === card.version,
      )
      const row = button(
        'catalog-item',
        null,
        () =>
          afterClose(panel, () => {
            if (portions) {
              // Preserve quantity only in this navigation. Private meal details
              // do not belong in a shareable URL or a browser history entry.
              if (location.hash !== recipeUrl(card)) history.pushState(null, '', recipeUrl(card))
              void route(portions)
            } else if (location.hash !== recipeUrl(card)) location.hash = recipeUrl(card)
            else if (!active) void route()
          }),
        el('span', 'mini', card.preview ? picture(card.preview.url) : icon(BookOpen, 28)),
        el(
          'span',
          '',
          el('strong', '', local(card.title)),
          el(
            'small',
            '',
            date ||
              (live
                ? t('In progress', 'Ipinagpapatuloy', 'In corso')
                : card.author === 'Wikibooks contributors'
                  ? origin(card.country)
                  : card.author),
          ),
        ),
        current?.id === card.id && el('span', 'here', icon(Check, 14)),
      )
      row.style.setProperty('--i', String(results.childElementCount))
      results.append(row)
    }
    if (!cards.length)
      results.append(
        el(
          'p',
          'quiet',
          selected === 2
            ? t(
                'No confirmed meals here yet.',
                'Wala pang nakumpirmang luto.',
                'Ancora nessun piatto confermato.',
              )
            : t('No matching recipes.', 'Walang katugmang resipe.', 'Nessuna ricetta corrispondente.'),
        ),
      )
    filters.setAttribute('aria-expanded', String(!filter.hidden))
    filters.classList.toggle('highlight', excluded.size > 0)
  }
  filter.append(
    el('h3', '', t('Hide dishes containing', 'Itago ang mga putaheng may', 'Nascondi piatti con')),
    el(
      'p',
      'quiet',
      t(
        'Only for this tab. Still check every label.',
        'Sa tab na ito lang. Suriin pa rin ang etiketa.',
        'Solo in questa scheda. Controlla le etichette.',
      ),
    ),
  )
  const reset = button(
    'plain',
    t('Clear filters', 'Alisin ang mga salaan', 'Azzera filtri'),
    () => {
      excluded.clear()
      filter.querySelectorAll('input').forEach((i) => {
        i.checked = false
      })
      show()
    },
    t('Clear filters', 'Alisin ang mga salaan', 'Azzera filtri'),
  )
  filter.append(reset)
  const choicesView = el('div', 'choices')
  for (const [id, name] of [...choices].sort((a, b) => a[1].localeCompare(b[1], language))) {
    const row = checking(name, excluded.has(id), (value) => {
      if (value) excluded.add(id)
      else excluded.delete(id)
      show()
    })
    row.append(name)
    choicesView.append(row)
  }
  filter.append(choicesView)
  for (const [i, label] of labels.entries()) {
    tabs.append(
      button(
        '',
        label,
        () => {
          selected = i
          show()
        },
        label,
      ),
    )
  }
  query.oninput = show
  filters.addEventListener('click', show)
  panel.body.append(
    tabs,
    el('div', 'search', el('label', '', icon(Search, 18), query), filters),
    filter,
    results,
  )
  if (kitchen.disconnected)
    panel.body.prepend(
      el(
        'p',
        'quiet',
        t(
          'Offline · Only previously opened recipes are available.',
          'Offline · Mga nabuksan na lang ang makikita.',
          'Offline · Sono disponibili solo le ricette già aperte.',
        ),
      ),
    )
  show()
  void kitchen.refresh().then(show)
}
function settings() {
  const dialog = sheet(options())
  const body = dialog.body
  const picker = el('div', 'segments')
  for (const lang of ['en', 'fil', 'it'] as Locale[]) {
    const label = { en: 'English', fil: 'Filipino', it: 'Italiano' }[lang]
    const b = button(
      '',
      label,
      () =>
        afterClose(dialog, () => {
          locale(lang)
          void route()
        }),
      label,
    )
    b.lang = lang
    pressed(b, language === lang)
    picker.append(b)
  }
  const themes = el('div', 'segments')
  for (const style of ['system', 'light', 'dark'] as const) {
    const label = {
      system: t('System', 'Sistema', 'Sistema'),
      light: t('Light', 'Maliwanag', 'Chiaro'),
      dark: t('Dark', 'Madilim', 'Scuro'),
    }[style]
    const b = button(
      '',
      label,
      () => {
        applyTheme(style)
        for (const option of themes.querySelectorAll('button')) pressed(option, option === b)
      },
      label,
    )
    pressed(b, document.documentElement.dataset.theme === style)
    themes.append(b)
  }
  const clear = action(
    t('Forget this profile', 'Alisin ang profile', 'Dimentica questo profilo'),
    Trash2,
    () => {
      const warn = el(
        'p',
        '',
        t(
          'You will lose local access to saved recipes and any unsynced cooking progress.',
          'Mawawala ang access sa mga resipe at hindi pa na-sync na gawain.',
          'Perderai l’accesso locale alle ricette e ai progressi non sincronizzati.',
        ),
      )
      const confirm = action(t('Confirm reset', 'Kumpirmahin', 'Conferma'), Trash2, async () => {
        confirm.disabled = true
        try {
          await kitchen.leave()
          location.reload()
        } catch {
          confirm.disabled = false
          announce(t('Please reconnect and retry.', 'Kumonekta at subukan muli.', 'Riconnettiti e riprova.'))
        }
      })
      clear.replaceWith(warn, confirm)
    },
    'secondary',
  )
  body.append(
    el('h3', '', icon(Languages), t('Language', 'Wika', 'Lingua')),
    picker,
    el('h3', '', icon(Settings2), t('Appearance', 'Hitsura', 'Aspetto')),
    themes,
    el('h3', '', icon(History), t('Cooking and privacy', 'Pagluluto at privacy', 'Cucina e privacy')),
    el(
      'p',
      'quiet',
      t(
        'Temporary demo profile. No location. Only meals you confirm are saved.',
        'Pansamantalang profile. Walang lokasyon. Kumpirmadong luto lang ang itatala.',
        'Profilo demo temporaneo. Nessuna posizione. Salviamo solo i piatti confermati.',
      ),
    ),
    el(
      'p',
      'quiet',
      kitchen.recovery?.persistent
        ? t(
            'Encrypted offline recovery for up to 24 hours.',
            'Naka-encrypt na pag-recover hanggang 24 na oras.',
            'Ripristino offline cifrato fino a 24 ore.',
          )
        : t(
            'Offline recovery unavailable.',
            'Walang offline recovery.',
            'Ripristino offline non disponibile.',
          ),
    ),
    clear,
  )
}
function disconnected() {
  kitchen.disconnected = true
  active?.refresh()
}
applyTheme()
locale(language, false)
if (history.state?.sheet) history.replaceState(null, '', location.href)
window.addEventListener('hashchange', () => void route())
window.addEventListener('offline', disconnected)
window.addEventListener('online', () => void kitchen.reconnect().catch(disconnected))
kitchen.listen(() => {
  if (kitchen.denied || (current && !kitchen.has(current))) {
    ++revision
    current = null
    if (modalOpen()) dismissSheet()
    failure()
  }
})
if ('serviceWorker' in navigator)
  void navigator.serviceWorker.register('/worker.js', { updateViaCache: 'none' }).catch(() => {})
void kitchen
  .init()
  .then(() => route())
  .catch(failure)
