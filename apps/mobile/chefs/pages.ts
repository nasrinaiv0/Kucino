import { ArrowLeft } from '../icons.ts'
import { head } from '../shell/chrome.ts'
import { glass } from '../shell/material.ts'
import { recipeNotice } from '../shell/notice.ts'
import type { Page } from '../shell/page.ts'
import type { Tab } from '../shell/tabs.ts'
import { button, el, icon, link, local, picture, pieces, t } from '../ui.ts'
import { type Chef, chefs } from './chefs.ts'
import { chefFilter } from './filter.ts'
import { chefTile } from './tile.ts'

type Origin = (country: string) => string

export function chefsPage(origin: Origin, bar: (tab: Tab) => HTMLElement): Page {
  const title = t('Chefs', 'Mga chef', 'Chef')
  const grid = el('ul', 'chef-grid')
  const said = el('p', 'quiet', t('No chefs match.', 'Walang tugmang chef.', 'Nessuno chef corrisponde.'))
  said.setAttribute('role', 'status')
  // One way out of an empty page: everything the filters were hiding comes back.
  const all = t('Show all chefs', 'Ipakita lahat ng chef', 'Mostra tutti gli chef')
  const none = el('div', 'nothing', said)
  const show = (shown: readonly Chef[]) => {
    grid.replaceChildren(...shown.map((chef) => el('li', '', chefTile(chef, origin))))
    none.hidden = shown.length > 0
  }
  const filter = chefs.length > 1 ? chefFilter(chefs, origin, show) : null
  if (filter) none.append(button('small-action', null, filter.clear, all))
  else show(chefs)
  const root = el(
    'main',
    'page chefs',
    el(
      'div',
      'page-scroll',
      el(
        'header',
        'page-head',
        el('h1', '', title),
        el(
          'p',
          'lede',
          t(
            'Cooks who changed how the world eats.',
            'Mga kusinerong nagbago sa pagkain ng mundo.',
            'Cuochi che hanno cambiato il modo di mangiare.',
          ),
        ),
      ),
      filter?.summary,
      filter && none,
      chefs.length
        ? grid
        : el('p', 'quiet', t('No profiles yet.', 'Wala pang profile.', 'Ancora nessun profilo.')),
      chefs.length > 0 &&
        el(
          'footer',
          'fine',
          el(
            'p',
            '',
            t(
              'These chefs are not affiliated with Kucino. None of the recipes are theirs.',
              'Walang kaugnayan sa Kucino ang mga chef na ito. Hindi sa kanila ang mga resipe.',
              'Questi chef non hanno legami con Kucino. Nessuna ricetta è loro.',
            ),
          ),
          recipeNotice(),
        ),
    ),
    head(title, filter && glass(filter.root)),
    bar('chefs'),
  )
  return { root, title: `${title} · Kucino` }
}

export function chefPage(chef: Chef, origin: Origin): Page {
  const { photo } = chef
  const portrait = picture(photo.src, chef.name)
  portrait.style.objectPosition = chef.focus
  const frame = el('div', 'chef-portrait', portrait)
  frame.dataset.subject = `chef-${chef.id}`
  const back = glass(el('a', 'circle back', icon(ArrowLeft, 21)))
  back.href = '#/chefs'
  back.setAttribute('aria-label', t('All chefs', 'Lahat ng chef', 'Tutti gli chef'))
  const license = photo.licenseURL ? link(photo.licenseURL, photo.license) : photo.license
  const root = el(
    'main',
    'page chef',
    el(
      'div',
      'page-scroll',
      frame,
      el(
        'article',
        'chef-text',
        el('h1', '', chef.name),
        el('p', 'place', `${chef.city}, ${origin(chef.country)}`),
        el('p', 'summary', local(chef.summary)),
        link(chef.source, t('Read more on Wikipedia', 'Magbasa pa sa Wikipedia', 'Continua su Wikipedia')),
        el(
          'footer',
          'fine',
          el(
            'p',
            '',
            ...pieces<string | Node>(
              t(
                'Photo: {author}, {license}, resized.',
                'Larawan: {author}, {license}, binago ang laki.',
                'Foto: {author}, {license}, ridimensionata.',
              ),
              { author: photo.source ? link(photo.source, photo.author) : photo.author, license },
            ),
          ),
          el(
            'p',
            '',
            t(
              'Not affiliated with Kucino. The recipes here are not theirs.',
              'Walang kaugnayan sa Kucino. Hindi sa kanila ang mga resipe rito.',
              'Nessun legame con Kucino. Le ricette qui non sono sue.',
            ),
          ),
          recipeNotice(),
        ),
      ),
    ),
    back,
  )
  return { root, title: `${chef.name} · Kucino` }
}
