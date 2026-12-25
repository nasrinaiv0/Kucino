import { animate } from 'motion/mini'
import type { Local, Recipe, Scaled, Session } from '../../packages/contracts/cooking.ts'
import type { RecipeCard } from '../../packages/contracts/scene.ts'
import type { Kitchen } from './data.ts'
import { photosFor } from './gallery/photos.ts'
import { photoStrip } from './gallery/strip.ts'
import { halalMark } from './halal/about.ts'
import { buying, halalName } from './halal/mark.ts'
import {
  Bookmark,
  BookOpen,
  CookingPot,
  Ellipsis,
  ForkKnife,
  Minus,
  Play,
  Plus,
  ShieldCheck,
  Tiles,
  Timer,
  WarningCircle,
} from './icons.ts'
import type { Meat } from './meats/family.ts'
import { swapButton } from './meats/swap.ts'
import { portionRange, readPortions } from './portions.ts'
import { glass } from './shell/material.ts'
import {
  action,
  alertText,
  announce,
  button,
  checking,
  el,
  fill,
  icon,
  link,
  local,
  motion,
  picture,
  pressed,
  sentences,
  showInList,
  t,
  tn,
  writing,
} from './ui.ts'
import { videoSection } from './videos/player.ts'
import { videosFor } from './videos/videos.ts'
import { Viewer } from './viewer/index.ts'

type Actions = {
  browse: () => void
  settings: () => void
  cook: (data: Scaled, resume?: Session) => void
  step: (delta: number) => void
  /** Cooks the same dish with another meat, for the amount already chosen. */
  swap: (meat: Meat, portions: string) => void
}
export type Surroundings = {
  previous: RecipeCard | null
  next: RecipeCard | null
  index: number
  total: number
  /** Which way the dish arrived: -1 from the left, 1 from the right, 0 otherwise. */
  arrival: number
}
const dish = (card: RecipeCard | null) =>
  card && { id: card.id, title: local(card.title), image: card.preview?.url ?? null }
const SECTION_GAP = 80
export const portionLabel = (data: Scaled, count = data.portions) =>
  quantityLabel(data.recipe.servings, count)
const shown = (count: string) => count.replace('.5', '½').replace(/^0½/, '½')
// Half a batch reads as one thing, so it takes the form a language keeps for one.
const counted = (count: string) => (count === '0.5' ? 1 : Number(count))
/** The unit alone, beside the field the number is typed in. */
function unitLabel(servings: number | null, count: string) {
  return servings !== null
    ? tn(counted(count), ['serving', 'hain', 'porzione'], ['servings', 'hain', 'porzioni'])
    : tn(counted(count), ['batch', 'luto', 'dose'], ['batches', 'luto', 'dosi'])
}
/** "2 servings", "½ batch", "1–12 servings": an amount and its unit as one text. */
export function quantityLabel(servings: number | null, count: string, amount = shown(count)) {
  return servings !== null
    ? tn(
        counted(count),
        ['{amount} serving', '{amount} hain', '{amount} porzione'],
        ['{amount} servings', '{amount} hain', '{amount} porzioni'],
        { amount },
      )
    : tn(
        counted(count),
        ['{amount} batch', '{amount} luto', '{amount} dose'],
        ['{amount} batches', '{amount} luto', '{amount} dosi'],
        { amount },
      )
}
export function origin(country: string) {
  return new Intl.DisplayNames([writing, 'en'], { type: 'region' }).of(country) ?? country
}
function tradition(recipe: Recipe) {
  return recipe.cuisine === 'Italian'
    ? t('Italian', 'Italyano', 'Italiana')
    : recipe.cuisine === 'Filipino'
      ? t('Filipino', 'Pilipino', 'Filippina')
      : t('British cookbook', 'Aklat-luto mula sa Britanya', 'Ricettario britannico')
}
/** What to know about one ingredient: that it may be left out, and how it is prepared. */
export function optional(may: boolean | undefined, note: string) {
  if (!may) return note
  return note
    ? fill(t('Optional. {note}', 'Opsiyonal. {note}', 'Facoltativo. {note}'), { note })
    : t('Optional', 'Opsiyonal', 'Facoltativo')
}
export function minutes(value: number) {
  return fill(t('{n} min', '{n} min', '{n} min'), { n: new Intl.NumberFormat(writing).format(value) })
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
      icon(WarningCircle, 19),
      t('Allergens to check', 'Mga allergen', 'Allergeni da controllare'),
    ),
    el('ul', 'tags', ...r.allergens.map((a) => el('li', '', local(a)))),
    el(
      'p',
      'quiet',
      t(
        'Check labels and cross-contact. The list may be incomplete.',
        'Suriin ang etiketa at paghahalo. Maaaring may kulang.',
        'Controlla etichette e contaminazioni. L’elenco può essere incompleto.',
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
    !recipe.servings && t('number of servings', 'dami ng hain', 'numero di porzioni'),
  ].filter((v): v is string => typeof v === 'string')
  return el(
    'details',
    'credits',
    el(
      'summary',
      '',
      icon(BookOpen, 18),
      fill(t('Recipe by {author}', 'Resipe ni {author}', 'Ricetta di {author}'), { author: source.author }),
    ),
    el('p', '', link(source.url, source.title), ', ', link(source.licenseURL, source.license)),
    el(
      'p',
      '',
      t(
        'Not an original recipe. Recreated from the one linked above, with these changes:',
        'Hindi orihinal na resipe. Ginaya sa naka-link sa itaas, na may mga pagbabagong ito:',
        'Non è una ricetta originale. Ricreata da quella indicata sopra, con queste modifiche:',
      ),
    ),
    el('p', '', local(source.changes)),
    el(
      'p',
      'quiet',
      t(
        'One version of many. 3D shows ingredients, not amounts.',
        'Isa sa maraming paraan. Sangkap ang nasa 3D, hindi dami.',
        'Una versione tra tante. Il 3D mostra gli ingredienti, non le dosi.',
      ),
    ),
    unspecified.length > 0 &&
      el(
        'p',
        'quiet',
        fill(
          t(
            'Not stated by the source: {list}.',
            'Wala sa pinagkunan: {list}.',
            'Non indicato dalla fonte: {list}.',
          ),
          { list: new Intl.ListFormat(writing).format(unspecified) },
        ),
      ),
    el(
      'p',
      'quiet',
      t(
        'No verified cost or nutrition estimate.',
        'Walang napagtibay na halaga o nutrisyon.',
        'Nessuna stima verificata di costo o nutrizione.',
      ),
    ),
    el('small', 'version', version),
  )
}
export class Detail {
  readonly root = el('main', 'recipe')
  #scroll = el('article', 'scroll')
  #quantity = el('input', 'quantity')
  #unit = el('span', 'unit')
  #spoken = el('span', 'sr')
  #plus: HTMLButtonElement
  #minus: HTMLButtonElement
  #guide = el('div', 'guide-actions')
  #save: HTMLButtonElement
  #swap: HTMLButtonElement | null
  #viewer: Viewer
  #nav = el('nav', 'sections')
  #sections: HTMLElement[] = []
  #method = el('ol', 'instructions')
  #frame = 0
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

  constructor(kitchen: Kitchen, data: Scaled, card: RecipeCard, around: Surroundings, actions: Actions) {
    this.#data = data
    this.#card = card
    this.#kitchen = kitchen
    this.#actions = actions
    this.#requested = data.portions
    this.#viewer = new Viewer(data, card.preview, {
      step: actions.step,
      previous: dish(around.previous),
      next: dish(around.next),
      position: around,
      mark: halalMark(card),
      select: (i, from) => this.#select(i, from),
      fallback: (msg) => {
        this.#tip.textContent = fill(
          t(
            '{problem} · You can still follow the full recipe.',
            '{problem} · Magagamit pa rin ang buong resipe.',
            '{problem} · Puoi comunque seguire tutta la ricetta.',
          ),
          { problem: msg },
        )
      },
    })
    this.#viewer.root.dataset.subject = card.id
    this.#scroll.tabIndex = 0
    this.#scroll.setAttribute('aria-labelledby', 'title')
    this.#status.setAttribute('role', 'status')
    this.#tip.setAttribute('role', 'status')
    this.#minus = button(
      'decrease',
      t('Decrease quantity', 'Bawasan ang dami', 'Diminuisci quantità'),
      () => this.#step(-1),
      icon(Minus, 19),
    )
    this.#plus = button(
      'increase',
      t('Increase quantity', 'Dagdagan ang dami', 'Aumenta quantità'),
      () => this.#step(1),
      icon(Plus, 19),
    )
    const heading = el('h2', '', t('Ingredients', 'Mga sangkap', 'Ingredienti'))
    const field = el('label', 'amount-field', this.#quantity, this.#unit)
    const control = el('div', 'stepper', this.#minus, field, this.#plus, this.#spoken)
    const pantry = el(
      'section',
      'column pantry',
      el('div', 'section-header', el('div', 'section-title', heading, this.#count), control),
      this.#list,
      this.#equipment(),
    )
    this.#save = button('circle save', '', () => this.#bookmark(), icon(Bookmark, 20))
    this.#swap = swapButton(kitchen.cards, card, (meat) => actions.swap(meat, this.#requested))
    this.#field()
    this.#renderRows()
    this.#renderSteps()
    this.#portions()
    const method = el(
      'div',
      'column method',
      videoSection(videosFor(data.recipe.id), card.preview?.url),
      this.#prep(),
      this.#steps(),
    )
    const notes = el('div', 'notes', warnings(data.recipe), provenance(data.recipe))
    this.#sections = [pantry, method, notes]
    this.#sectionNav()
    const content = el(
      'div',
      'content enter',
      this.#status,
      this.#tip,
      this.#heading(),
      photoStrip(photosFor(data.recipe.id), local(data.recipe.title)),
      this.#nav,
      el('div', 'columns', pantry, method),
      notes,
    )
    if (around.arrival) content.dataset.from = around.arrival > 0 ? 'right' : 'left'
    this.#scroll.append(content)
    // Entrance motion plays once; later list updates must not replay it.
    window.setTimeout(() => content.classList.remove('enter'), 1100)
    this.#scroll.addEventListener('scroll', () => this.#follow(), { passive: true })
    const library = t('Recipe collection', 'Koleksiyon ng resipe', 'Raccolta di ricette')
    const dock = el(
      'nav',
      'dock',
      glass(button('circle shelf', library, actions.browse, icon(Tiles, 22))),
      this.#guide,
    )
    dock.setAttribute('aria-label', t('Recipe actions', 'Mga aksiyon', 'Azioni'))
    this.root.append(this.#viewer.root, this.#scroll, dock)
    this.#unsubscribe = kitchen.listen(() => this.refresh())
    this.refresh()
  }
  #heading() {
    const recipe = this.#data.recipe
    const title = el('h1', '', local(recipe.title))
    title.id = 'title'
    const level = skill(recipe)
    const label = t('Recipe options', 'Mga opsiyon', 'Opzioni ricetta')
    const options = button('circle options', label, this.#actions.settings, icon(Ellipsis))
    const facts = el(
      'div',
      'metadata',
      el('span', 'cuisine', tradition(recipe)),
      level && el('span', '', level),
      !!recipe.prepMinutes &&
        el(
          'span',
          '',
          fill(t('Prep {time}', 'Paghahanda {time}', 'Preparazione {time}'), {
            time: minutes(recipe.prepMinutes),
          }),
        ),
      !!recipe.cookMinutes &&
        el(
          'span',
          '',
          fill(t('Cook {time}', 'Luto {time}', 'Cottura {time}'), { time: minutes(recipe.cookMinutes) }),
        ),
      // The mark beside the dish says one word. Here it is said in full.
      buying(this.#card.id) && el('span', '', halalName()),
      this.#swap,
    )
    return el(
      'header',
      'intro',
      el('div', 'title-row', title, this.#save, options),
      facts,
      el('p', 'lede', local(recipe.description)),
    )
  }
  #sectionNav() {
    const names = [
      t('Ingredients', 'Mga sangkap', 'Ingredienti'),
      t('Method', 'Paraan', 'Metodo'),
      t('Safety', 'Kaligtasan', 'Sicurezza'),
    ]
    this.#nav.setAttribute('aria-label', t('Recipe sections', 'Mga bahagi', 'Sezioni'))
    this.#nav.append(el('span', 'indicator'))
    for (const [i, name] of names.entries()) {
      const tab = button('tab', null, () => {
        const target = this.#sections[i]
        if (!target) return
        const top =
          target.getBoundingClientRect().top - this.#scroll.getBoundingClientRect().top - SECTION_GAP
        this.#scroll.scrollBy({ top, behavior: motion() ? 'smooth' : 'instant' })
      })
      tab.textContent = name
      this.#nav.append(tab)
    }
    this.#mark(0)
  }
  #mark(index: number) {
    this.#nav.style.setProperty('--at', String(index))
    this.#nav.querySelectorAll('.tab').forEach((tab, i) => {
      if (i === index) tab.setAttribute('aria-current', 'true')
      else tab.removeAttribute('aria-current')
    })
  }
  #follow() {
    if (this.#frame) return
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0
      const top = this.#scroll.getBoundingClientRect().top + SECTION_GAP + 40
      const end = this.#scroll.scrollTop + this.#scroll.clientHeight >= this.#scroll.scrollHeight - 4
      let current = 0
      this.#sections.forEach((section, i) => {
        if (section.getBoundingClientRect().top <= top) current = i
      })
      this.#mark(end ? this.#sections.length - 1 : current)
      this.#nav.classList.toggle('stuck', this.#nav.getBoundingClientRect().top <= top - SECTION_GAP)
    })
  }
  #equipment() {
    return el(
      'section',
      'equipment',
      el('h3', '', icon(ForkKnife, 18), t('Equipment', 'Kagamitan', 'Utensili')),
      el('ul', 'tags', ...this.#data.recipe.equipment.map((e) => el('li', '', local(e)))),
    )
  }
  #prep() {
    return el(
      'section',
      'preparation',
      el('h2', '', t('Get ready', 'Maghanda', 'Prepara')),
      list(this.#data.recipe.preparation, true),
    )
  }
  #steps() {
    return el(
      'section',
      'directions',
      el('h2', '', t('Cooking instructions', 'Paraan ng pagluto', 'Procedimento')),
      this.#method,
    )
  }
  #renderSteps() {
    const { lines, recipe } = this.#data
    this.#method.replaceChildren(
      ...recipe.steps.map((step, i) => {
        const used = step.lines.flatMap((id) => {
          const at = lines.findIndex((line) => line.id === id)
          const line = lines[at]
          if (!line) return []
          const image = this.#card.thumbnails[at]
          const chip = el(
            'li',
            'chip',
            image ? picture(image.url) : null,
            el('span', '', line.label),
            el('b', '', line.measurement),
          )
          return [chip]
        })
        const row = el(
          'li',
          '',
          el('span', 'number', String(i + 1)),
          el(
            'div',
            'body',
            el('h3', '', local(step.title)),
            ...sentences(local(step.instruction)).map((line) => el('p', 'line', line)),
            used.length > 0 && el('ul', 'chips', ...used),
            !!step.seconds &&
              el(
                'span',
                'duration',
                icon(Timer, 15),
                step.seconds % 60 === 0 ? minutes(step.seconds / 60) : `${step.seconds} s`,
              ),
          ),
        )
        if (step.critical) row.dataset.critical = 'true'
        return row
      }),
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
    this.#count.textContent = fill(
      t('{done} / {total} ready', '{done} / {total} handa', '{done} / {total} pronti'),
      {
        done: this.#checked.size,
        total: this.#data.lines.length,
      },
    )
  }
  #renderRows() {
    this.#rows = this.#data.lines.map((line, i) => {
      const image = this.#card.thumbnails[i]
      const thumb = image ? picture(image.url, '', 'thumb') : el('span', 'thumb', icon(ForkKnife, 24))
      if (thumb instanceof HTMLImageElement) thumb.loading = 'lazy'
      const row = el('li', 'tile')
      row.style.setProperty('--i', String(i))
      const select = button(
        'select',
        null,
        () => this.#viewer.select(i),
        thumb,
        el('span', 'amount', line.measurement),
        el('strong', 'name', line.label),
        el('span', 'hint', optional(line.optional, local(line.prep))),
      )
      row.dataset.line = line.id
      const checked = this.#checked.has(line.id)
      row.classList.toggle('checked', checked)
      const check = checking(
        fill(t('Ready · {name}', 'Handa · {name}', 'Pronto · {name}'), { name: line.label }),
        checked,
        (value) => {
          if (value) this.#checked.add(line.id)
          else this.#checked.delete(line.id)
          row.classList.toggle('checked', value)
          this.#tally()
        },
      )
      row.append(check, select)
      return row
    })
    this.#list.replaceChildren(...this.#rows)
    this.#select(this.#selected, false)
    this.#tally()
  }
  // Type any amount the recipe supports, or step through them.
  #field() {
    const input = this.#quantity
    const { servings } = this.#data.recipe
    input.type = 'text'
    input.inputMode = servings === null ? 'decimal' : 'numeric'
    input.enterKeyHint = 'done'
    input.autocomplete = 'off'
    input.maxLength = 12
    this.#spoken.setAttribute('role', 'status')
    input.setAttribute(
      'aria-label',
      servings === null
        ? t('Number of batches', 'Dami ng luto', 'Numero di dosi')
        : t('Number of servings', 'Dami ng hain', 'Numero di porzioni'),
    )
    input.addEventListener('focus', () => input.select())
    input.addEventListener('change', () => this.#typed())
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') input.value = shown(this.#requested)
      if (event.key === 'Enter' || event.key === 'Escape') {
        event.preventDefault()
        input.blur()
      }
    })
  }
  #typed() {
    const { servings } = this.#data.recipe
    const read = readPortions(this.#quantity.value, servings)
    const { min, max } = portionRange(servings)
    const range = quantityLabel(servings, String(max), `${shown(String(min))}–${max}`)
    if (!read) {
      this.#quantity.value = shown(this.#requested)
      announce(
        fill(t('Enter a number: {range}', 'Maglagay ng numero: {range}', 'Inserisci un numero: {range}'), {
          range,
        }),
      )
      return
    }
    this.#quantity.value = shown(read.value)
    if (read.adjusted)
      announce(
        fill(
          t(
            'Changed to {amount} ({range})',
            'Ginawang {amount} ({range})',
            'Modificato in {amount} ({range})',
          ),
          {
            amount: quantityLabel(servings, read.value),
            range,
          },
        ),
      )
    this.#scale(read.value)
  }
  #step(direction: number) {
    const { step } = portionRange(this.#data.recipe.servings)
    this.#scale(String(Number(this.#requested) + direction * step))
  }
  #portions() {
    const { servings } = this.#data.recipe
    const { min, max } = portionRange(servings)
    this.#quantity.value = shown(this.#requested)
    this.#quantity.disabled = this.#kitchen.disconnected
    this.#unit.textContent = unitLabel(servings, this.#requested)
    this.#minus.disabled = Number(this.#requested) <= min || this.#kitchen.disconnected
    this.#plus.disabled = Number(this.#requested) >= max || this.#kitchen.disconnected
  }
  async #scale(portions: string) {
    if (this.#disposed) return
    const direction = Math.sign(Number(portions) - Number(this.#requested))
    this.#requested = portions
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
        this.#renderSteps()
        this.#viewer.update(next)
        this.#roll(direction)
        this.#spoken.textContent = portionLabel(next)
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
  // New amounts roll in from the direction of the change.
  #roll(direction: number) {
    if (!motion()) return
    const from = `translateY(${direction > 0 ? 9 : -9}px)`
    for (const node of [this.#quantity, ...this.#list.querySelectorAll<HTMLElement>('.amount')])
      animate(
        node,
        { transform: [from, 'translateY(0px)'], opacity: [0, 1] },
        { duration: 0.34, ease: [0.16, 1, 0.3, 1] },
      )
  }
  async #bookmark() {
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
    this.#saved(kitchen.bookmarked(id, version))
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
  #saved(value: boolean) {
    const label = value
      ? t('Remove bookmark', 'Alisin sa naka-save', 'Rimuovi dai preferiti')
      : t('Save recipe', 'I-save ang resipe', 'Salva ricetta')
    this.#save.setAttribute('aria-label', label)
    this.#save.title = label
    pressed(this.#save, value)
  }
  focusSwap() {
    this.#swap?.focus({ preventScroll: true })
  }
  focusPeek(side: number) {
    this.#viewer.root.querySelector<HTMLButtonElement>(`.peek.${side < 0 ? 'before' : 'after'}`)?.focus()
  }
  dispose() {
    cancelAnimationFrame(this.#frame)
    this.#disposed = true
    this.#unsubscribe()
    this.#viewer.dispose()
    this.root.remove()
  }
}
