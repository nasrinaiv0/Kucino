import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { offersMeat } from '../diet/choice.ts'
import { valueName } from '../explore/labels.ts'
import { ArrowLeftRight } from '../icons.ts'
import { segmented } from '../shell/segments.ts'
import { button, el, icon, picture, pressed, sheet, t } from '../ui.ts'
import { chosenMeat } from './choice.ts'
import { MEATS, type Meat, versionsOf } from './family.ts'

/** Food rules are personal, so the app says plainly what it has not checked. */
const labelNote = () =>
  t(
    'Halal or kosher? Look for the mark. Kucino cannot check it.',
    'Halal o kosher? Hanapin ang tatak. Hindi ito masusuri ng Kucino.',
    'Halal o kosher? Cerca il marchio. Kucino non può verificarlo.',
  )
function portrait(card: RecipeCard, meat: Meat) {
  const at = card.ingredients.findIndex((line) => line.ingredientId === meat)
  const image = card.thumbnails[at]
  return image ? picture(image.url) : null
}
/** One small button under the title, only where a dish can be cooked with another meat. */
export function swapButton(cards: RecipeCard[], card: RecipeCard, choose: (meat: Meat) => void) {
  const versions = versionsOf(cards, card.id)
  if (!versions.length) return null
  const name = t('Change meat', 'Palitan ang karne', 'Cambia carne')
  const open = () => {
    const panel = sheet(name, 'meats')
    const options = versions.map(({ meat, card: version }) => {
      const option = button(
        'meat',
        null,
        () => {
          // Closing steps back past the sheet's own history entry first.
          if (version.id !== card.id && history.state?.sheet)
            window.addEventListener('popstate', () => choose(meat), { once: true })
          panel.close()
        },
        portrait(version, meat),
        el('span', '', valueName(meat)),
      )
      pressed(option, version.id === card.id)
      return option
    })
    panel.body.append(el('div', 'meat-options', ...options), el('p', 'quiet', labelNote()))
  }
  return button('swap', null, open, icon(ArrowLeftRight, 15), el('span', '', name))
}
/** The same choice in the settings, for every dish that offers it. */
export function meatPicker(choose: (meat: Meat) => void) {
  const row = el('div', 'segments')
  const offered = MEATS.filter((meat) => offersMeat(meat))
  // Without pork the first meat left is what the dish comes with, as it does on every page.
  const current = chosenMeat() ?? offered[0]
  for (const meat of offered) {
    const option = button(
      '',
      null,
      () => {
        for (const other of row.querySelectorAll('button')) pressed(other, other === option)
        choose(meat)
      },
      valueName(meat),
    )
    pressed(option, meat === current)
    row.append(option)
  }
  return segmented(row)
}
