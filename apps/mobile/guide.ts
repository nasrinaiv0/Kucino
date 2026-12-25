import type { Finish, Progress, Scaled, Session } from '../../packages/contracts/cooking.ts'
import type { Kitchen } from './data.ts'
import { list, optional, portionLabel, warnings } from './detail.ts'
import { ArrowLeft, ArrowRight, Check, Clock, Pause, Play, Timer as TimerIcon, Undo, X } from './icons.ts'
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

function duration(ms: number) {
  const s = Math.ceil(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
export function startGuide(kitchen: Kitchen, data: Scaled, resume?: Session) {
  let session = resume
  const snapshot = resume?.snapshot ?? data
  const recipe = snapshot.recipe
  const title = local(recipe.title)
  const card = kitchen.cards.find((c) => c.id === recipe.id && c.version === recipe.version)
  const panel = sheet(title, 'guided', () => void kitchen.refresh())
  const { body } = panel
  let busy = false,
    alive = true,
    clock = 0
  // Reading aloud, and in the phone apps the spoken commands. Its pause is not a cooking pause.
  const spoken = cookVoice()
  let onStep = false
  const timers = el('div', 'timers')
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
  })
  const left = t('Previous', 'Bumalik', 'Indietro')
  const finishText = t('Review and finish', 'Suriin at tapusin', 'Rivedi e termina')
  function render(...nodes: HTMLElement[]) {
    if (!alive) return
    clearInterval(clock)
    // Only a step is read. Any other screen ends the reading.
    if (!onStep) spoken?.rest()
    onStep = false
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
      el('h3', '', t('Progress changed', 'Nagbago ang progreso', 'Progressi modificati')),
      el(
        'p',
        '',
        t(
          'Another session changed these steps. Reload to discard conflicting local changes.',
          'May nagbago sa ibang sesyon. I-reload upang alisin ang lokal na pagbabago.',
          'Modifiche da un’altra sessione. Ricarica per scartare le modifiche locali in conflitto.',
        ),
      ),
      action(
        t('Reload saved steps', 'I-reload ang mga hakbang', 'Ricarica passaggi'),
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
            'Saved on this device. Reconnect to sync.',
            'Nasa device ang datos. Kumonekta para mai-sync.',
            'Salvato sul dispositivo. Riconnettiti per sincronizzare.',
          )
        : ''
      if (pending) {
        finishing = pending === 'finish' ? session?.id : undefined
        render(
          el('h3', '', t('Awaiting sync', 'Naghihintay ng sync', 'In attesa di sincronizzazione')),
          el(
            'p',
            '',
            t(
              'History updates after the server confirms.',
              'Ia-update ang tala kapag nakumpirma na.',
              'La cronologia si aggiorna dopo la conferma del server.',
            ),
          ),
          action(t('Retry sync', 'Subukang muli', 'Riprova'), Undo, () => {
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
              ? t(
                  'Time’s up · Check the food',
                  'Tapos na · Suriin ang luto',
                  'Tempo scaduto · Controlla il cibo',
                )
              : duration(value)
        if (text.textContent !== label) text.textContent = label
        toggle.hidden = !value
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
            'Clock changed. Check the food and each timer manually.',
            'Nagbago ang oras. Suriin ang pagkain at bawat timer.',
            'L’orologio è cambiato. Verifica il cibo e ogni timer manualmente.',
          )
        : ''
      if (clockWarning.textContent !== message) clockWarning.textContent = message
      for (const fn of ticks) fn(uncertain)
    }
    tick()
    if (ticks.length) clock = window.setInterval(tick, 400)
  }
  function quantities(ids: string[]) {
    const items = el('ul', 'gather ingredients-total')
    for (const id of ids) {
      const at = snapshot.lines.findIndex((l) => l.id === id)
      const line = snapshot.lines[at]
      if (!line) continue
      const note = optional(line.optional, local(line.prep))
      const image = card?.thumbnails[at]
      items.append(
        el(
          'li',
          '',
          image ? picture(image.url) : null,
          el('span', 'name', line.label),
          ' ',
          el('b', '', line.measurement),
          ' ',
          el('small', '', note),
        ),
      )
    }
    return items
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
      ? t(
          'I completed this safety step',
          'Nagawa ko ang hakbang pangkaligtasan',
          'Ho completato questo controllo',
        )
      : t('Step complete', 'Tapos na', 'Fatto')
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
    const advance = action(next ? t('Next step', 'Susunod', 'Avanti') : finishText, ArrowRight, () => {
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
              announce(
                t(
                  'Confirm the safety step first.',
                  'Kumpirmahin muna ang hakbang pangkaligtasan.',
                  'Conferma prima il controllo di sicurezza.',
                ),
              )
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
      onStep = true
    }
    if (current.seconds) {
      const seconds = current.seconds
      tools.append(
        action(duration(seconds * 1000), TimerIcon, () => makeTimer(seconds), 'small-action start'),
      )
    }
    const input = el('input', 'seconds')
    input.type = 'number'
    input.step = '1'
    input.min = '1'
    input.max = '86400'
    input.required = true
    input.placeholder = t('Seconds', 'Segundo', 'Secondi')
    input.setAttribute('aria-label', input.placeholder)
    const add = action(
      t('Add timer', 'Magdagdag ng oras', 'Aggiungi timer'),
      Clock,
      () => {
        if (input.reportValidity()) makeTimer(input.valueAsNumber)
      },
      'small-action',
    )
    const edit = el('div', 'custom-timer', input, add)
    const pause = action(
      t('Pause cooking', 'Huminto muna', 'Pausa ricetta'),
      Pause,
      () => send({ kind: 'pause' }, () => panel.close()),
      'plain',
    )
    render(
      el('div', 'count', status),
      bar,
      el('h3', 'step-title', local(current.title)),
      prep,
      ...(items.children.length
        ? [
            el(
              'h4',
              '',
              t('Amounts for the whole recipe', 'Dami para sa buong resipe', 'Dosi per l’intera ricetta'),
            ),
            items,
          ]
        : []),
      ...(current.critical ? [safety] : []),
      tools,
      edit,
      timers,
      pause,
      ...(spoken ? [spoken.note] : []),
      el('div', 'step-actions', previous, advance),
    )
    updateTimers()
  }
  function complete() {
    render(
      el('h3', 'step-title', t('Cooking complete', 'Tapos na ang pagluluto', 'Preparazione completata')),
      el(
        'p',
        '',
        t(
          'Saved to your history. Pantry unchanged.',
          'Naitala na. Walang binawas sa imbakan.',
          'Salvato. Dispensa invariata.',
        ),
      ),
      action(t('Done', 'Tapos', 'Fine'), Check, panel.close),
    )
    void kitchen.refresh()
  }
  function review() {
    if (!session) return
    const missing = recipe.steps.find((s) => s.critical && !session?.completedSteps.includes(s.id))
    const batches = recipe.servings === null
    const actual = el('select', 'cooked-quantity')
    const label = batches
      ? t('Batches cooked', 'Dami ng niluto', 'Dosi preparate')
      : t('Servings cooked', 'Mga inihandang hain', 'Porzioni preparate')
    const choices = batches ? 16 : 24
    for (let n = 1; n <= choices; n++) {
      const value = String(batches ? n / 2 : n)
      const option = el('option', '', portionLabel(snapshot, value))
      option.value = value
      actual.append(option)
    }
    actual.value = snapshot.portions
    const confirm = action(
      t('Confirm cooked', 'Kumpirmahin ang pagluto', 'Conferma preparazione'),
      Check,
      () => {
        send({ confirmCooked: true, actualPortions: actual.value, consumePantry: false }, complete)
      },
    )
    confirm.disabled = !!missing
    render(
      el('h3', 'step-title', finishText),
      el('p', '', `${title} · ${portionLabel(snapshot)}`),
      el('label', 'cooked-choice', label, actual),
      el(
        'p',
        '',
        t(
          'Confirm after cooking. Timers stop and one meal is saved.',
          'Kumpirmahin kapag luto na. Titigil ang mga timer at itatala.',
          'Conferma dopo la cottura. I timer si fermano e il piatto viene salvato.',
        ),
      ),
      warnings(recipe),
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
      resume
        ? t('Resume', 'Ituloy', 'Riprendi')
        : t('Begin step 1', 'Simulan ang unang hakbang', 'Inizia dal primo passaggio'),
      Play,
      () => {
        void perform(async () => {
          if (!session) session = await kitchen.begin(snapshot)
          else if (session.state === 'paused') session = await kitchen.update(session, { kind: 'resume' })
        })
      },
    )
    start.disabled = !resume && kitchen.disconnected
    render(
      el('h3', 'step-title', t('Before you start', 'Bago magsimula', 'Prima di iniziare')),
      el('p', 'quiet', portionLabel(snapshot)),
      start,
      el(
        'p',
        'quiet',
        start.disabled
          ? t('Reconnect to start.', 'Kumonekta para magsimula.', 'Riconnettiti per iniziare.')
          : t(
              'Timers keep running when you pause.',
              'Tuloy ang timer kahit huminto.',
              'I timer continuano in pausa.',
            ),
      ),
      warnings(recipe),
      el('h3', '', t('Gather', 'Ihanda', 'Procurati')),
      quantities(snapshot.lines.map((line) => line.id)),
      el('h3', '', t('Equipment', 'Kagamitan', 'Utensili')),
      el('ul', 'tags', ...recipe.equipment.map((e) => el('li', '', local(e)))),
      el('h3', '', t('Get ready', 'Maghanda', 'Prepara')),
      list(recipe.preparation, true),
      timers,
      el(
        'small',
        'version quiet',
        fill(
          t('Recipe version {version}', 'Bersiyon ng recipe {version}', 'Versione della ricetta {version}'),
          { version: recipe.version },
        ),
      ),
    )
    updateTimers()
    if (resume)
      void kitchen.recovery?.conflicts().then((ids) => {
        if (ids.includes(resume.id)) conflict()
      })
  }
  preflight()
}
