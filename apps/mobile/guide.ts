import type { Finish, Progress, Scaled, Session } from '../../packages/contracts/cooking.ts'
import { portionLabel } from './amounts.ts'
import { backAt, leftWith } from './cooking/away.ts'
import { readyBell, ring } from './cooking/bell.ts'
import { duration, timerTools, timeUp } from './cooking/timer.ts'
import type { Kitchen } from './data.ts'
import { list, optional, warnings } from './detail.ts'
import { heldBy, markHeld } from './facts/held.ts'
import { photosFor } from './gallery/photos.ts'
import { ArrowLeft, ArrowRight, Check, Pause, Play, ShieldCheck, Undo, X } from './icons.ts'
import { partOn } from './plans/state.ts'
import { awake } from './shell/awake.ts'
import {
  action,
  alertText,
  announce,
  button,
  checking,
  el,
  fill,
  icon,
  local,
  picture,
  sentences,
  sheet,
  t,
} from './ui.ts'
import { cookVoice } from './voice/controls.ts'
import { remain, sceneOf } from './voice/scene.ts'

export function startGuide(kitchen: Kitchen, data: Scaled, resume?: Session) {
  let session = resume
  const snapshot = resume?.snapshot ?? data
  const recipe = snapshot.recipe
  const title = local(recipe.title)
  const card = kitchen.every.find((c) => c.id === recipe.id && c.version === recipe.version)
  const panel = sheet(title, 'guided', () => {
    // Leaving is pausing: the place is kept, the timers run on, and "Continue cooking" waits on
    // the recipe. Nothing is lost if it cannot be noted, so a failure needs no word to anyone.
    const left = cooking && !busy && session?.state === 'in_progress' ? session : null
    const noted = left ? kitchen.update(left, { kind: 'pause' }).catch(() => {}) : Promise.resolve()
    void noted.then(() => kitchen.refresh())
  })
  const { body } = panel
  let busy = false,
    alive = true,
    clock = 0
  // Reading aloud, and in the phone apps the spoken commands. Its pause is not a cooking pause.
  const spoken = partOn('voice') ? cookVoice() : null
  let onStep = false
  // Whether a step is on the screen, rather than what comes before the first or after the last.
  let cooking = false
  const timers = el('div', 'timers')
  // The timers seen running here. One that had already ended before does not ring.
  const counting = new Set<string>()
  const clockWarning = el('p', 'network')
  clockWarning.setAttribute('role', 'status')
  const warning = el('p', 'network')
  warning.setAttribute('role', 'status')
  let finishing: string | undefined
  const reconcileFinish = async () => {
    const id = finishing
    if (!id || !alive || kitchen.denied || kitchen.disconnected) return
    // Only a confirmed record for this exact session and edition can finish a
    // queued meal. A conflict requires a conscious choice to reload server state.
    const conflicts = await kitchen.recovery?.conflicts()
    if (finishing !== id || !alive || kitchen.denied || !kitchen.has(recipe)) return
    if (conflicts?.includes(id)) {
      finishing = undefined
      warning.textContent = ''
      conflict()
    } else if (
      kitchen.history.some(
        (h) => h.sessionId === id && h.recipeId === recipe.id && h.version === recipe.version,
      )
    ) {
      finishing = undefined
      warning.textContent = ''
      complete()
    }
  }
  const checkFinish = () =>
    void reconcileFinish().catch(() => {
      if (alive && finishing) announce(alertText())
    })
  const unsubscribe = kitchen.listen(checkFinish)
  panel.setCleanup(() => {
    alive = false
    unsubscribe()
    spoken?.dispose()
    clearInterval(clock)
    awake(false)
    if (session) leftWith(kitchen, session)
  })
  if (session) backAt(session.id)
  const left = t('Back', 'Bumalik', 'Indietro')
  const finishText = t('Finish', 'Tapusin', 'Termina')
  function render(...nodes: HTMLElement[]) {
    if (!alive) return
    clearInterval(clock)
    // Only a step is read. Any other screen ends the reading.
    if (!onStep) spoken?.rest()
    cooking = onStep
    onStep = false
    awake(cooking)
    // Restore interaction before trying to focus descendants of an inert body.
    body.inert = false
    body.replaceChildren(warning, ...nodes)
    body.scrollTop = 0
    const first = body.querySelector('h3')
    if (first) {
      first.tabIndex = -1
      first.focus({ preventScroll: true })
    }
  }
  function conflict() {
    render(
      el('h3', '', t('Steps changed', 'Nagbago ang mga hakbang', 'Passaggi cambiati')),
      el(
        'p',
        '',
        t(
          'These steps changed on another device.',
          'Nagbago ang mga hakbang sa ibang device.',
          'Questi passaggi sono cambiati su un altro dispositivo.',
        ),
      ),
      action(
        t('Get the latest', 'Kunin ang bago', 'Aggiorna'),
        Undo,
        () =>
          void perform(async () => {
            if (session) session = await kitchen.latest(session)
          }),
      ),
    )
  }
  async function perform(task: () => Promise<unknown>, after = step) {
    if (busy) return
    busy = true
    body.inert = true
    try {
      await task()
      if (!alive) return
      const pending = session ? await kitchen.recovery?.pendingTerminal(session.id) : null
      const unsynced = await kitchen.recovery?.pending()
      warning.textContent = unsynced
        ? t(
            'Offline. Saved on this device.',
            'Offline. Naka-save sa device.',
            'Offline. Salvato sul dispositivo.',
          )
        : ''
      if (pending) {
        finishing = pending === 'finish' ? session?.id : undefined
        render(
          el('h3', '', t('Saved here for now', 'Naka-save muna rito', 'Salvato qui per ora')),
          el(
            'p',
            '',
            t(
              'It joins your history once you are online.',
              'Mapupunta ito sa kasaysayan mo kapag online ka na.',
              'Entrerà nella cronologia quando sarai online.',
            ),
          ),
          action(t('Try again', 'Subukan muli', 'Riprova'), Undo, () => {
            if (!navigator.onLine) return announce(warning.textContent || alertText())
            void kitchen.reconnect().catch(() => {
              if (alive && finishing) announce(alertText())
            })
          }),
        )
        checkFinish()
      } else after()
    } catch (error) {
      if (!alive || kitchen.denied || !kitchen.has(recipe)) return
      if (error && typeof error === 'object' && 'status' in error && error.status === 409) conflict()
      else {
        announce(alertText())
        if (session) step()
      }
    } finally {
      busy = false
      body.inert = false
    }
  }
  function send(event: Progress | Finish, after = step) {
    void perform(async () => {
      if (session) session = await kitchen.update(session, event)
    }, after)
  }
  function updateTimers() {
    clearInterval(clock)
    if (!session) return
    timers.replaceChildren(clockWarning)
    const visible = session.timers.filter((i) => i.state !== 'canceled')
    const ticks = visible.map((timer) => {
      const text = el('span', 'time')
      const running = timer.state === 'running'
      const toggle = button(
        'circle',
        running ? t('Pause timer', 'Ihinto muna', 'Pausa') : t('Resume timer', 'Ituloy', 'Riprendi'),
        () => send({ kind: running ? 'timer_pause' : 'timer_resume', timerId: timer.id }),
        icon(running ? Pause : Play, 17),
      )
      const reset = button(
        'circle',
        t('Reset timer', 'Ulitin', 'Riavvia'),
        () => send({ kind: 'timer_reset', timerId: timer.id }),
        icon(Undo, 17),
      )
      const cancel = button(
        'circle',
        t('Remove timer', 'Alisin', 'Elimina timer'),
        () => send({ kind: 'timer_cancel', timerId: timer.id }),
        icon(X, 17),
      )
      const card = el('div', 'timer-row', el('span', '', timer.label, text), toggle, reset, cancel)
      timers.append(card)
      let sent = false
      return (uncertain: boolean) => {
        const value = remain(timer, kitchen.now())
        const label =
          uncertain && timer.state !== 'paused'
            ? t('Check time', 'Suriin ang oras', 'Verifica il tempo')
            : value === 0
              ? timeUp()
              : duration(value)
        if (text.textContent !== label) text.textContent = label
        toggle.hidden = !value
        if (value && running) counting.add(timer.id)
        else if (!value && !uncertain && counting.delete(timer.id)) void ring()
        if (!value && !sent && !uncertain) {
          announce(`${timer.label} · ${label}`)
          sent = true
        }
      }
    })
    const tick = () => {
      const uncertain = !!ticks.length && !!kitchen.recovery?.uncertain()
      const message = uncertain
        ? t(
            'Your clock changed. Check the food.',
            'Nagbago ang oras. Suriin ang luto.',
            'L’orologio è cambiato. Controlla il cibo.',
          )
        : ''
      if (clockWarning.textContent !== message) clockWarning.textContent = message
      for (const fn of ticks) fn(uncertain)
    }
    tick()
    if (ticks.length) clock = window.setInterval(tick, 400)
  }
  /** The ingredients as pictures. How each is prepared is said once, before the first step. */
  function quantities(ids: string[], notes = false) {
    const items = el('ul', notes ? 'gather' : 'gather used')
    for (const id of ids) {
      const at = snapshot.lines.findIndex((l) => l.id === id)
      const line = snapshot.lines[at]
      if (!line) continue
      const note = optional(line.optional, local(line.prep))
      const image = card?.thumbnails[at]
      const item = el(
        'li',
        '',
        image ? picture(image.url) : null,
        el('span', 'name', line.label),
        ' ',
        el('b', '', line.measurement),
        ' ',
        notes && note ? el('small', '', note) : null,
      )
      markHeld(item, item, heldBy(card, line.ingredientId))
      items.append(item)
    }
    return items
  }
  /** Where the pictures have a side of their own (styles/cooking.css) no step leaves it empty. */
  function goal() {
    const src = photosFor(recipe.id)[0]?.src ?? card?.preview?.url
    if (!src) return []
    const image = picture(src)
    image.loading = 'lazy'
    return [el('div', 'step-dish', image)]
  }
  function step() {
    if (!session || !alive) return
    if (session.state === 'completed') {
      complete()
      return
    }
    if (session.state === 'abandoned') {
      panel.close()
      return
    }
    const i = recipe.steps.findIndex((s) => s.id === session?.currentStep)
    const current = recipe.steps[i]
    if (!current) return
    const n = i + 1,
      total = recipe.steps.length
    const status = fill(t('Step {n} of {total}', 'Hakbang {n} sa {total}', 'Passaggio {n} di {total}'), {
      n,
      total,
    })
    const bar = el('div', 'trail')
    bar.setAttribute('aria-hidden', 'true')
    for (let at = 1; at <= total; at++) bar.append(el('i', at < n ? 'done' : at === n ? 'now' : ''))
    const lines = sentences(local(current.instruction)).map((line) => el('p', '', line))
    const prep = el('div', 'step-lines', ...lines)
    const items = quantities(current.lines)
    const checkText = current.critical
      ? t('I checked this', 'Nasuri ko na ito', 'Ho controllato')
      : t('Done', 'Tapos na', 'Fatto')
    const done = session.completedSteps.includes(current.id)
    const safety = checking(checkText, done, (value) =>
      send({ kind: 'check', stepId: current.id, done: value }),
    )
    safety.append(checkText)
    safety.classList.add('confirm')
    const next = recipe.steps[i + 1],
      prev = recipe.steps[i - 1]
    const makeTimer = (seconds: number, after = step) =>
      send(
        {
          kind: 'timer_start',
          timerId: crypto.randomUUID(),
          stepId: current.id,
          label: local(current.title).slice(0, 80),
          durationMs: seconds * 1000,
          elapsedMs: 0,
        },
        after,
      )
    const at = session
    const previous = action(
      left,
      ArrowLeft,
      () => {
        if (prev) send({ kind: 'step', stepId: prev.id })
      },
      'secondary',
    )
    previous.disabled = !prev
    const advance = action(next ? t('Next', 'Susunod', 'Avanti') : finishText, ArrowRight, () => {
      if (next) send({ kind: 'step', stepId: next.id })
      else review()
    })
    advance.disabled = current.critical && !done
    const tools = el('div', 'step-tools')
    if (spoken) {
      tools.append(
        spoken.step(current.id, lines, {
          // A spoken "next" obeys the button's rules: it never passes an unconfirmed safety
          // step and never finishes the recipe.
          next() {
            if (!next)
              announce(
                t('This is the last step.', 'Ito na ang huling hakbang.', 'Questo è l’ultimo passaggio.'),
              )
            else if (current.critical && !done)
              announce(t('Check the food first.', 'Suriin muna ang luto.', 'Prima controlla il cibo.'))
            else send({ kind: 'step', stepId: next.id })
          },
          back() {
            if (prev) send({ kind: 'step', stepId: prev.id })
          },
          scene: () => sceneOf(kitchen, session ?? at, snapshot),
          timer: (seconds, started) =>
            makeTimer(seconds, () => {
              step()
              started()
            }),
        }),
      )
    }
    onStep = true
    const timer = timerTools(current.seconds, makeTimer)
    tools.append(...timer.tools)
    render(
      // Two halves: one under the other, or side by side on a phone that lies on its side.
      el(
        'div',
        'half',
        el('div', 'count', status),
        bar,
        el('h3', 'step-title', local(current.title)),
        // What goes in is seen before anything is read.
        ...(items.children.length
          ? [items, el('p', 'quiet', t('Total amounts', 'Kabuuang dami', 'Dosi totali'))]
          : goal()),
      ),
      el('div', 'half', prep, current.critical && safety, tools, timer.row, timers, spoken?.note),
      el('div', 'step-actions', previous, advance),
    )
    updateTimers()
  }
  function complete() {
    render(
      el('h3', 'step-title', t('Enjoy your meal!', 'Kain na!', 'Buon appetito!')),
      el('p', '', t('Saved to your history.', 'Naitala na sa kasaysayan mo.', 'Salvato nella cronologia.')),
      action(t('Done', 'Tapos', 'Fine'), Check, panel.close),
    )
    void kitchen.refresh()
  }
  function review() {
    if (!session) return
    const missing = recipe.steps.find((s) => s.critical && !session?.completedSteps.includes(s.id))
    const batches = recipe.servings === null
    const actual = el('select', 'cooked-quantity')
    const label = batches ? t('How much?', 'Gaano karami?', 'Quanto?') : t('How many?', 'Ilan?', 'Quante?')
    const choices = batches ? 16 : 24
    for (let n = 1; n <= choices; n++) {
      const value = String(batches ? n / 2 : n)
      const option = el('option', '', portionLabel(snapshot, value))
      option.value = value
      actual.append(option)
    }
    actual.value = snapshot.portions
    const confirm = action(t('Yes, I cooked it', 'Oo, niluto ko', 'Sì, l’ho cucinato'), Check, () => {
      send({ confirmCooked: true, actualPortions: actual.value, consumePantry: false }, complete)
    })
    confirm.disabled = !!missing
    render(
      el('h3', 'step-title', finishText),
      el('p', '', `${title} · ${portionLabel(snapshot)}`),
      el('label', 'cooked-choice', label, actual),
      el('p', '', t('This stops the timers.', 'Titigil ang mga timer.', 'Questo ferma i timer.')),
      el(
        'details',
        'credits',
        el(
          'summary',
          '',
          icon(ShieldCheck, 18),
          t('Food safety', 'Kaligtasan sa pagkain', 'Sicurezza alimentare'),
        ),
        warnings(recipe),
      ),
      timers,
      el(
        'div',
        'step-actions',
        action(
          missing ? local(missing.title) : left,
          ArrowLeft,
          () => {
            if (missing) send({ kind: 'step', stepId: missing.id })
            else step()
          },
          'secondary',
        ),
        confirm,
      ),
    )
    updateTimers()
  }
  function preflight() {
    const start = action(
      resume ? t('Resume', 'Ituloy', 'Riprendi') : t('Start', 'Simulan', 'Inizia'),
      Play,
      () => {
        readyBell()
        void perform(async () => {
          if (!session) session = await kitchen.begin(snapshot)
          else if (session.state === 'paused') session = await kitchen.update(session, { kind: 'resume' })
        })
      },
    )
    start.disabled = !resume && kitchen.disconnected
    render(
      el('h3', 'step-title', t('Get ready', 'Maghanda', 'Prepara')),
      el('p', 'quiet', portionLabel(snapshot)),
      quantities(
        snapshot.lines.map((line) => line.id),
        true,
      ),
      warnings(recipe),
      el('h3', '', t('Do this first', 'Gawin muna ito', 'Prima di tutto')),
      list(recipe.preparation, true),
      el('h3', '', t('Tools', 'Kagamitan', 'Utensili')),
      el('ul', 'tags', ...recipe.equipment.map((e) => el('li', '', local(e)))),
      timers,
      ...(start.disabled
        ? [el('p', 'quiet', t('No connection.', 'Walang koneksyon.', 'Nessuna connessione.'))]
        : []),
      el('div', 'step-actions', start),
    )
    updateTimers()
    if (resume)
      void kitchen.recovery?.conflicts().then((ids) => {
        if (ids.includes(resume.id)) conflict()
      })
  }
  preflight()
}
