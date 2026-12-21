import {
  BookOpen,
  ChartNoAxesColumnIncreasing,
  ChefHat,
  ChevronRight,
  CircleAlert,
  Clock3,
  CookingPot,
  Ellipsis,
  Minus,
  Play,
  Plus,
  ShieldCheck,
  Timer,
  Utensils,
} from 'lucide'
import type { Local, Recipe, Scaled, Session } from '../../packages/contracts/cooking.ts'
import type { RecipeCard } from '../../packages/contracts/scene.ts'
import type { Kitchen } from './data.ts'
import {
  action,
  alertText,
  announce,
  button,
  checking,
  el,
  icon,
  language,
  link,
  local,
  picture,
  pressed,
  showInList,
  t,
} from './ui.ts'
import { Viewer } from './viewer/index.ts'

type Actions = { browse: () => void; settings: () => void; cook: (data: Scaled, resume?: Session) => void }
export const portionLabel = (data: Scaled, count = data.portions) =>
  quantityLabel(data.recipe.servings, count)
export function quantityLabel(servings: number | null, count: string) {
  const one = count === '1'
  const number = count.replace('.5', '½').replace('0½', '½')
  const serving = one ? t('serving', 'hain', 'porzione') : t('servings', 'hain', 'porzioni')
  const batch = one || count === '0.5' ? t('batch', 'luto', 'dose') : t('batches', 'luto', 'dosi')
  return `${number} ${servings !== null ? serving : batch}`
}
export function origin(country: string) {
  return new Intl.DisplayNames([language, 'en'], { type: 'region' }).of(country) ?? country
}
function tradition(recipe: Recipe) {
  const cuisine =
    recipe.cuisine === 'Italian'
      ? t('Italian', 'Italyano', 'Italiana')
      : recipe.cuisine === 'Filipino'
        ? t('Filipino', 'Pilipino', 'Filippina')
        : t('British cookbook', 'Aklat-luto mula sa Britanya', 'Ricettario britannico')
  return `${cuisine} · ${origin(recipe.country)}`
}
export function minutes(value: number) {
  return `${new Intl.NumberFormat(language).format(value)} ${t('min', 'min', 'min')}`
}
function skill(recipe: Recipe) {
  switch (recipe.difficulty) {
    case 'easy':
      return t('Easy', 'Madali', 'Facile')
    case 'medium':
      return t('Intermediate', 'Katamtaman', 'Intermedia')
    case 'hard':
      return t('Advanced', 'Mahirap', 'Avanzata')
    default:
      return null
  }
}
export function list(values: Local[], ordered = false) {
  return el(ordered ? 'ol' : 'ul', 'items', ...values.map((v) => el('li', '', local(v))))
}
export function warnings(r: Recipe) {
  return el(
    'section',
    'safety',
    el('h3', '', icon(ShieldCheck, 20), t('Food safety', 'Kaligtasan sa pagkain', 'Sicurezza alimentare')),
    el('p', '', local(r.safety)),
    link(r.safetyURL, t('Safety guidance', 'Patnubay sa kaligtasan', 'Indicazioni di sicurezza')),
    el(
      'h3',
      '',
      icon(CircleAlert, 19),
      t('Ingredients to check', 'Suriin ang mga sangkap', 'Ingredienti da controllare'),
    ),
    el('p', '', r.allergens.map(local).join(' · ')),
    el(
      'p',
      'quiet',
      t(
        'Check labels and possible cross-contact. This list may be incomplete.',
        'Suriin ang mga etiketa at panganib ng paghahalo. Maaaring may kulang sa talaan.',
        'Controlla le etichette e il possibile contatto incrociato. Questo elenco può essere incompleto.',
      ),
    ),
  )
}
function provenance(recipe: Recipe) {
  const { source, version } = recipe
  const unspecified = [
    !recipe.prepMinutes && t('prep time', 'paghahanda', 'preparazione'),
    !recipe.cookMinutes && t('cooking time', 'pagluluto', 'cottura'),
    !recipe.difficulty && t('difficulty', 'antas', 'difficoltà'),
    !recipe.servings && t('servings', 'dami ng hain', 'porzioni'),
  ].filter((v): v is string => typeof v === 'string')
  return el(
    'footer',
    'credits',
    el('h3', '', icon(BookOpen, 19), t('About this version', 'Tungkol sa bersiyong ito', 'Questa versione')),
    el(
      'p',
      '',
      source.author,
      ' · ',
      link(source.url, source.title),
      ' · ',
      link(source.licenseURL, source.license),
    ),
    el('p', '', local(source.changes)),
    el(
      'p',
      'quiet',
      t(
        'This is one interpretation. Techniques can vary by region and household. 3D shows ingredients, not their amounts.',
        'Isang paraan lang ito. Maaaring iba ang pagluto sa bawat rehiyon o tahanan. Sangkap ang ipinapakita sa 3D, hindi dami.',
        'Una delle possibili interpretazioni. Le tecniche variano tra regioni e famiglie. Il 3D illustra gli ingredienti, non le quantità.',
      ),
    ),
    unspecified.length > 0 &&
      el(
        'p',
        'quiet',
        t('The source does not specify ', 'Walang nakasaad na ', 'La fonte non specifica '),
        new Intl.ListFormat(language).format(unspecified),
        '.',
      ),
    el(
      'p',
      'quiet',
      t(
        'No verified cost or nutrition estimate.',
        'Walang napagtibay na tantiya ng halaga o nutrisyon.',
        'Nessuna stima verificata per costo o valori nutrizionali.',
      ),
    ),
    el('small', 'version', version),
  )
}
export class Detail {
  readonly root = el('main', 'recipe')
  #scroll = el('article', 'scroll')
  #quantity = el('output', '')
  #plus: HTMLButtonElement
  #minus: HTMLButtonElement
  #guide = el('div', 'guide-actions')
  #viewer: Viewer
  #data: Scaled
  #card: RecipeCard
  #kitchen: Kitchen
  #list = el('ul', 'ingredients')
  #rows: HTMLLIElement[] = []
  #count = el('span', 'tally')
  #status = el('div', 'network')
  #tip = el('div', 'fallback')
  #actions: Actions
  #checked = new Set<string>()
  #unsubscribe: () => void
  #disposed = false
  #hold = false
  #saving = false
  #selected = -1
  #active = ''
  #requested = ''

  constructor(kitchen: Kitchen, data: Scaled, card: RecipeCard, actions: Actions) {
    this.#data = data
    this.#card = card
    this.#kitchen = kitchen
    this.#actions = actions
    this.#requested = data.portions
    this.#viewer = new Viewer(data, card.preview, kitchen.bookmarked(card.id, card.version), {
      browse: actions.browse,
      save: () => this.#save(),
      select: (i, from) => this.#select(i, from),
      fallback: (msg) => {
        this.#tip.textContent =
          msg +
          ' · ' +
          t(
            'You can still follow the full recipe.',
            'Magagamit pa rin ang buong resipe.',
            'Puoi comunque seguire tutta la ricetta.',
          )
      },
    })
    this.#scroll.tabIndex = 0
    this.#scroll.setAttribute('aria-labelledby', 'title')
    this.#status.setAttribute('role', 'status')
    this.#tip.setAttribute('role', 'status')
    this.#minus = button(
      'decrease',
      t('Decrease quantity', 'Bawasan ang dami', 'Diminuisci quantità'),
      () => this.#scale(-1),
      icon(Minus, 19),
    )
    this.#plus = button(
      'increase',
      t('Increase quantity', 'Dagdagan ang dami', 'Aumenta quantità'),
      () => this.#scale(1),
      icon(Plus, 19),
    )
    const heading = el('h2', '', t('Ingredients', 'Mga sangkap', 'Ingredienti'))
    const control = el('div', 'stepper', this.#minus, this.#quantity, this.#plus)
    const rows = el(
      'section',
      'column pantry',
      el('div', 'section-header', heading, control),
      el(
        'div',
        'list-caption',
        this.#count,
        button(
          'plain inspect',
          t('View ingredients in 3D', 'Tingnan sa 3D', 'Vedi ingredienti in 3D'),
          () => {
            this.#viewer.toggle(true)
          },
          t('View in 3D', 'Tingnan sa 3D', 'Vedi in 3D'),
          icon(ChevronRight, 15),
        ),
      ),
      this.#list,
      this.#equipment(),
    )
    this.#renderRows()
    this.#portions()
    const method = el('div', 'column method', this.#prep(), this.#steps(), warnings(data.recipe))
    this.#scroll.append(
      el(
        'div',
        'content',
        this.#status,
        this.#tip,
        this.#heading(),
        el('div', 'columns', rows, method),
        provenance(data.recipe),
      ),
    )
    this.root.append(this.#viewer.root, this.#scroll)
    this.#unsubscribe = kitchen.listen(() => this.refresh())
    this.refresh()
  }
  #heading() {
    const recipe = this.#data.recipe
    const title = el('h1', '', local(recipe.title))
    title.id = 'title'
    const level = skill(recipe)
    const label = t('Recipe options', 'Mga opsiyon', 'Opzioni ricetta')
    const options = button('options circle', label, this.#actions.settings, icon(Ellipsis))
    const attrs = el(
      'div',
      'metadata',
      el('span', 'byline', icon(ChefHat, 18), recipe.source.author),
      level && el('span', 'level', icon(ChartNoAxesColumnIncreasing, 17), level),
      !!recipe.prepMinutes &&
        el(
          'span',
          '',
          icon(Clock3, 16),
          `${t('Prep', 'Paghahanda', 'Preparazione')} ${minutes(recipe.prepMinutes)}`,
        ),
      !!recipe.cookMinutes &&
        el(
          'span',
          '',
          icon(CookingPot, 17),
          `${t('Cook', 'Luto', 'Cottura')} ${minutes(recipe.cookMinutes)}`,
        ),
    )
    return el(
      'header',
      'intro',
      el(
        'div',
        'summary',
        el('div', 'overline', tradition(recipe)),
        title,
        attrs,
        el('p', 'lede', local(recipe.description)),
      ),
      el('div', 'commands', this.#guide, options),
    )
  }
  #equipment() {
    return el(
      'section',
      'equipment',
      el('h2', '', icon(Utensils, 20), t('Equipment', 'Kagamitan', 'Utensili')),
      list(this.#data.recipe.equipment),
    )
  }
  #prep() {
    return el(
      'section',
      'preparation',
      el('h2', '', t('Preparation', 'Paghahanda', 'Preparazione')),
      list(this.#data.recipe.preparation, true),
    )
  }
  #steps() {
    const { lines, recipe } = this.#data
    return el(
      'section',
      'directions',
      el('h2', '', t('Cooking instructions', 'Paraan ng pagluto', 'Procedimento')),
      el(
        'ol',
        'instructions',
        ...recipe.steps.map((step, i) => {
          const names = step.lines.map((id) => lines.find((line) => line.id === id)?.label).join(', ')
          const row = el(
            'li',
            '',
            el('span', 'number', String(i + 1)),
            el(
              'div',
              '',
              el('h3', '', local(step.title)),
              el('p', '', local(step.instruction)),
              !!step.seconds &&
                el(
                  'span',
                  'duration',
                  icon(Timer, 16),
                  step.seconds % 60 === 0 ? minutes(step.seconds / 60) : `${step.seconds} s`,
                ),
              names && el('span', 'step-lines', names),
            ),
          )
          if (step.critical) row.dataset.critical = 'true'
          return row
        }),
      ),
    )
  }
  #select(index: number, fromViewer: boolean) {
    this.#selected = index
    this.#rows.forEach((row, i) => {
      const active = index === i
      row.classList.toggle('chosen', active)
      const line = row.querySelector('button')
      if (line) pressed(line, active)
      if (active && fromViewer) showInList(row, this.#scroll)
    })
  }
  #tally() {
    this.#count.textContent = `${this.#checked.size} / ${this.#data.lines.length} ${t('ready', 'handa', 'pronti')}`
  }
  #renderRows() {
    this.#rows = this.#data.lines.map((line, i) => {
      const label = `${line.label} · ${line.measurement} · ${local(line.prep)}`
      const image = this.#card.thumbnails[i]
      const thumb = image ? picture(image.url, '', 'thumb') : el('span', 'thumb', icon(Utensils, 18))
      if (thumb instanceof HTMLImageElement) thumb.loading = 'lazy'
      const row = el('li', '')
      const select = button(
        'select',
        label,
        () => this.#viewer.select(i),
        thumb,
        el(
          'span',
          'ingredient',
          el('strong', '', line.label),
          el(
            'span',
            'hint',
            (line.optional ? `${t('Optional', 'Opsiyonal', 'Facoltativo')} · ` : '') + local(line.prep),
          ),
        ),
        el('span', 'amount', line.measurement),
      )
      row.dataset.line = line.id
      const checked = this.#checked.has(line.id)
      row.classList.toggle('checked', checked)
      const check = checking(`${t('Ready', 'Handa', 'Pronto')} · ${line.label}`, checked, (value) => {
        if (value) this.#checked.add(line.id)
        else this.#checked.delete(line.id)
        row.classList.toggle('checked', value)
        this.#tally()
      })
      row.append(check, select)
      return row
    })
    this.#list.replaceChildren(...this.#rows)
    this.#select(this.#selected, false)
    this.#tally()
  }
  #portions() {
    const servings = this.#data.recipe.servings !== null
    this.#quantity.textContent = portionLabel(this.#data)
    this.#minus.disabled = Number(this.#requested) <= (servings ? 1 : 0.5) || this.#kitchen.disconnected
    this.#plus.disabled = Number(this.#requested) >= (servings ? 24 : 8) || this.#kitchen.disconnected
  }
  async #scale(direction: number) {
    if (this.#disposed) return
    const factor = this.#data.recipe.servings === null ? 0.5 : 1
    this.#requested = String(Number(this.#requested) + direction * factor)
    this.#portions()
    if (this.#hold) return
    this.#hold = true
    this.#list.setAttribute('aria-busy', 'true')
    this.#guide.inert = true
    try {
      while (this.#requested !== this.#data.portions) {
        const current = this.#requested
        const next = await this.#kitchen.detail(this.#card, current)
        if (this.#disposed) return
        if (this.#requested !== current) continue
        this.#data = next
        this.#portions()
        this.#renderRows()
        this.#viewer.update(next)
      }
    } catch {
      this.#requested = this.#data.portions
      this.#portions()
      announce(alertText())
    } finally {
      this.#hold = false
      this.#list.removeAttribute('aria-busy')
      this.#guide.inert = false
    }
  }
  async #save() {
    if (this.#saving) return
    this.#saving = true
    try {
      const on = await this.#kitchen.save(this.#card)
      announce(
        on
          ? t('Saved to My Kitchen', 'Nai-save sa Aking Kusina', 'Salvata in La mia cucina')
          : t('Bookmark removed', 'Inalis sa naka-save', 'Rimossa dai preferiti'),
      )
    } catch {
      announce(
        t(
          'Reconnect to update saved recipes.',
          'Kumonekta upang mag-save.',
          'Riconnettiti per aggiornare le ricette salvate.',
        ),
      )
    } finally {
      this.#saving = false
    }
  }
  refresh() {
    const kitchen = this.#kitchen
    const { id, version } = this.#card
    this.#viewer.saved(kitchen.bookmarked(id, version))
    this.#status.textContent = kitchen.disconnected
      ? t(
          'Offline · Showing your last available recipe.',
          'Offline · Huling nakuhang resipe ang ipinapakita.',
          'Offline · Ultima ricetta disponibile.',
        )
      : ''
    this.#portions()
    const active = kitchen.active.find(
      (s) => s.snapshot.recipe.id === id && s.snapshot.recipe.version === version,
    )
    const token = `${active?.id ?? 'start'}-${active?.revision ?? 0}`
    if (token === this.#active) return
    this.#active = token
    const label = active
      ? t('Continue cooking', 'Ituloy ang pagluto', 'Riprendi la ricetta')
      : t('Start cooking', 'Simulan ang pagluto', 'Inizia a cucinare')
    const start = action(label, active ? Play : CookingPot, () => this.#actions.cook(this.#data, active))
    this.#guide.replaceChildren(start)
  }
  dispose() {
    this.#disposed = true
    this.#unsubscribe()
    this.#viewer.dispose()
    this.root.remove()
  }
}
