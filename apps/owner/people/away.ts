import type { OwnerPerson } from '../../../packages/contracts/owner.ts'
import { ask } from '../api.ts'
import { busy, button, el, isBusy, line } from '../dom.ts'
import { field } from '../fields.ts'
import { sheet } from '../overlay.ts'
import * as reads from '../reads.ts'
import { TROUBLE } from '../words.ts'

/** Ends a gift, after one plain question. */
export function endSheet(person: OwnerPerson, done: (person: OwnerPerson) => void) {
  const { body, foot, close } = sheet('End Premium?')
  const said = line('said wrong')
  const end = button(
    'main',
    async () => {
      if (isBusy(end)) return
      const answer = await busy(end, ask(reads.person, `people/${person.id}/plan`, { method: 'DELETE' }))
      if (answer.kind === 'refused') {
        said.textContent = TROUBLE[answer.code]
        return
      }
      close()
      done(answer.value)
    },
    'End Premium',
  )
  body.append(el('p', 'quiet address', `${person.email} is on the free plan again at once.`))
  foot.append(said, end)
}
/** Deletes a person. The button wakes up only once their address was typed. */
export function deleteSheet(person: OwnerPerson, done: () => void) {
  const { body, foot, close } = sheet('Delete this person?')
  const typed = field('Type the address', 'email', { autocomplete: 'off', spellcheck: false })
  typed.input.setAttribute('autocapitalize', 'none')
  const said = line('said wrong')
  const fits = () => typed.input.value.trim().toLowerCase() === person.email.toLowerCase()
  const go = button(
    'main grave',
    async () => {
      if (isBusy(go) || !fits()) return
      const body = { email: typed.input.value.trim() }
      const answer = await busy(
        go,
        ask(reads.deleted, `people/${person.id}/delete`, { method: 'POST', body }),
      )
      if (answer.kind === 'refused') {
        said.textContent = TROUBLE[answer.code]
        return
      }
      close()
      done()
    },
    'Delete for good',
  )
  go.disabled = true
  typed.input.addEventListener('input', () => {
    go.disabled = !fits()
  })
  body.append(
    el('p', 'address strong', person.email),
    el(
      'p',
      'quiet',
      'The account goes, with every saved dish, plan and cooked meal. Nobody can bring it back.',
    ),
    typed.node,
  )
  foot.append(said, go)
}
