import { animate } from 'motion/mini'
import type { Local, Recipe, Scaled, Session } from '../../packages/contracts/cooking.ts'
import type { RecipeCard } from '../../packages/contracts/scene.ts'
import { minutes, portionLabel, quantityLabel, shown, unitLabel } from './amounts.ts'
import { alsoCookedBy } from './chefs/mark.ts'
import type { Kitchen } from './data.ts'
import { warning } from './diet/sign.ts'
import { shelves } from './explore/facets.ts'
import { allergyNotice } from './facts/allergy.ts'
import { cautionOf } from './facts/caution.ts'
import { alcoholNotice, dangerNotice } from './facts/danger.ts'
import { heldBy, markHeld } from './facts/held.ts'
import { nutritionFacts } from './facts/nutrition.ts'
import { beside } from './gallery/beside.ts'
import { photosFor } from './gallery/photos.ts'
import { photoStrip } from './gallery/strip.ts'
import { halalMark } from './halal/about.ts'
import { buying, halalName } from './halal/mark.ts'
import { healthRing } from './health/ring.ts'
import { heart } from './hearts/heart.ts'
import {
  ArrowLeft,
  BookOpen,
  CookingPot,
  ForkKnife,
  Minus,
  Play,
  Plus,
  ShieldCheck,
  Tiles,
  Timer,
  Warning,
} from './icons.ts'
import type { Meat } from './meats/family.ts'
import { swapButton } from './meats/swap.ts'
import { readWish } from './plan/wish.ts'
import { partOn } from './plans/state.ts'
import { portionRange, readPortions } from './portions.ts'
import { glass } from './shell/material.ts'
import { meLink } from './shell/me.ts'
import { keepPlace } from './shell/place.ts'
import { segmented } from './shell/segments.ts'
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
  writing,
} from './ui.ts'
import { videoSection } from './videos/player.ts'
import { videosFor } from './videos/videos.ts'
import { Viewer } from './viewer/index.ts'

type Actions = {
  browse: () => void
  /** The page that led here, when the way back is there and not to the collection. */
  back: { name: string; go: () => void } | null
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
/** A long list asks for hundreds of names, and making the list of all names anew each time took most of that. */
const lands = new Map<string, Intl.DisplayNames>()
export function origin(country: string) {
  let names = lands.get(writing)
  if (!names) {
    names = new Intl.DisplayNames([writing, 'en'], { type: 'region' })
    lands.set(writing, names)
  }
  return names.of(country) ?? country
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
function skill(recipe: Recipe) {
  switch (recipe.difficulty) {
    case 'easy':
      return t('Easy', 'Madali', 'Facile')
    case 'medium':
      return t('Medium', 'Katamtaman', 'Media')
    case 'hard':
      return t('Hard', 'Mahirap', 'Difficile')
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
    el('h3', '', icon(Warning, 19), t('Allergens to check', 'Mga allergen', 'Allergeni da controllare')),
    el('ul', 'tags', ...r.allergens.map((a) => el('li', '', local(a)))),
    el(
      'p',
      'quiet',
      t(
        'Always check the label. This list may miss some.',
        'Suriin lagi ang label. Maaaring may kulang dito.',
        'Controlla sempre l’etichetta. Qui può mancare qualcosa.',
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
    el('p', '', local(recipe.description)),
    el('p', '', link(source.url, source.title), ', ', link(source.licenseURL, source.license)),
    el(
      'p',
      '',
      t(
        'Not original: recreated from the recipe above, with changes.',
        'Hindi orihinal: ginaya sa resipe sa itaas, na may pagbabago.',
        'Non originale: ricreata dalla ricetta qui sopra, con modifiche.',
      ),
    ),
    el('p', '', local(source.changes)),
    el(
      'p',
      'quiet',
      t(
        '3D shows ingredients, not amounts.',
        'Sangkap ang nasa 3D, hindi dami.',
        'Il 3D mostra gli ingredienti, non le dosi.',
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
  #heart: ReturnType<typeof heart>
  #swap: HTMLButtonElement | null
  #viewer: Viewer
  #nav = el('nav', 'sections')
  #sections: HTMLElement[] = []
  #method = el('ol', 'instructions')
  #frame = 0
  #marked = -1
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
  #unseat: () => void
  #disposed = false
  #hold = false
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
            '{problem} The recipe still works.',
            '{problem} Magagamit pa rin ang resipe.',
            '{problem} La ricetta funziona lo stesso.',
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
      card.facts?.nutrition &&
        nutritionFacts({ ...card.facts.nutrition, scored: !!card.facts.health }, data.lines),
      this.#equipment(),
    )
    this.#heart = heart(kitchen, () => card)
    this.#swap = swapButton(kitchen.cards, card, (meat) => actions.swap(meat, this.#requested))
    this.#field()
    this.#renderRows()
    this.#renderSteps()
    this.#portions()
    const method = el(
      'div',
      'column method',
      videoSection(partOn('videos') ? videosFor(data.recipe.id) : [], card.preview?.url),
      this.#prep(),
      this.#steps(),
    )
    const notes = el('div', 'notes', warnings(data.recipe), provenance(data.recipe))
    this.#sections = [pantry, method, notes]
    this.#sectionNav()
    const caution = cautionOf(card, readWish())
    const photos = photoStrip(photosFor(data.recipe.id), local(data.recipe.title))
    const content = el(
      'div',
      'content enter',
      this.#status,
      this.#tip,
      this.#heading(),
      dangerNotice(shelves[card.id]?.danger),
      alcoholNotice(shelves[card.id]?.alcohol),
      card.facts && allergyNotice(card.facts.allergens, caution && warning(caution)),
      photos,
      this.#nav,
      el('div', 'columns', pantry, method),
      notes,
    )
    if (around.arrival) content.dataset.from = around.arrival > 0 ? 'right' : 'left'
    this.#scroll.append(content)
    // Entrance motion plays once; later list updates must not replay it.
    window.setTimeout(() => content.classList.remove('enter'), 1100)
    this.#scroll.addEventListener('scroll', () => this.#follow(), { passive: true })
    keepPlace(this.#scroll)
    const { back } = actions
    const library = t('Recipe collection', 'Koleksiyon ng resipe', 'Raccolta di ricette')
    const dock = el(
      'nav',
      'dock',
      glass(
        back
          ? button('circle shelf', back.name, back.go, icon(ArrowLeft, 22))
          : button('circle shelf', library, actions.browse, icon(Tiles, 22)),
      ),
      this.#guide,
    )
    dock.setAttribute('aria-label', t('Recipe actions', 'Mga aksiyon', 'Azioni'))
    this.root.append(this.#viewer.root, this.#scroll, dock)
    this.#unseat = beside(photos, this.#viewer.root)
    this.#unsubscribe = kitchen.listen(() => this.refresh())
    this.refresh()
  }
  #heading() {
    const recipe = this.#data.recipe
    const title = el('h1', '', local(recipe.title))
    title.id = 'title'
    const level = skill(recipe)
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
      el('div', 'title-row', title, this.#heart.root, meLink()),
      el('div', 'dish-head', facts, healthRing(this.#card.facts?.health?.score)),
      alsoCookedBy(this.#card.id),
    )
  }
  #sectionNav() {
    const names = [
      t('Ingredients', 'Mga sangkap', 'Ingredienti'),
      t('Steps', 'Hakbang', 'Passaggi'),
      t('Safety', 'Kaligtasan', 'Sicurezza'),
    ]
    this.#nav.setAttribute('aria-label', t('Recipe sections', 'Mga bahagi', 'Sezioni'))
    const track = el('div', 'parts', el('span', 'indicator'))
    const words = names.flatMap((name) => name.split(/\s+/))
    this.#nav.style.setProperty('--letters', String(Math.max(...words.map((word) => [...word].length))))
    for (const [i, name] of names.entries()) {
      const tab = button('tab', null, () => {
        const target = this.#sections[i]
        if (!target) return
        const top =
          target.getBoundingClientRect().top - this.#scroll.getBoundingClientRect().top - SECTION_GAP
        this.#scroll.scrollBy({ top, behavior: motion() ? 'smooth' : 'instant' })
      })
      tab.textContent = name
      track.append(tab)
    }
    this.#nav.append(segmented(track))
    this.#mark(0)
  }
  #mark(index: number) {
    if (index === this.#marked) return
    this.#marked = index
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
      // All is read before anything is written, or the page would be laid out twice in every frame.
      const stuck = this.#nav.getBoundingClientRect().top <= top - SECTION_GAP
      this.#mark(end ? this.#sections.length - 1 : current)
      this.#nav.classList.toggle('stuck', stuck)
    })
  }
  #equipment() {
    return el(
      'section',
      'equipment',
      el('h3', '', icon(ForkKnife, 18), t('Tools', 'Kagamitan', 'Utensili')),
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
    return el('section', 'directions', el('h2', '', t('Steps', 'Mga hakbang', 'Passaggi')), this.#method)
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
      markHeld(row, select, heldBy(this.#card, line.ingredientId))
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
  refresh() {
    const kitchen = this.#kitchen
    const { id, version } = this.#card
    this.#heart.refresh()
    this.#status.textContent = kitchen.disconnected
      ? t(
          'Offline. This is your saved copy.',
          'Offline. Ito ang naka-save mong kopya.',
          'Offline. Questa è la copia salvata.',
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
  /** What is lost when the page is made again: for how many it is shown, and how far it was read. */
  get place() {
    const usual = this.#requested === String(this.#data.recipe.servings ?? 1)
    return { portions: usual ? undefined : this.#requested, top: this.#scroll.scrollTop }
  }
  returnTo(top: number) {
    this.#scroll.scrollTo({ top, behavior: 'instant' })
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
    this.#unseat()
    this.#viewer.dispose()
    this.root.remove()
  }
}
