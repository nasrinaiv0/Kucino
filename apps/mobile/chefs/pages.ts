import { backLink } from '../shell/back.ts'
import { head } from '../shell/chrome.ts'
import { glass } from '../shell/material.ts'
import { meLink } from '../shell/me.ts'
import { recipeNotice } from '../shell/notice.ts'
import type { Page } from '../shell/page.ts'
import type { Tab } from '../shell/tabs.ts'
import { button, el, link, local, picture, pieces, t } from '../ui.ts'
import { type Chef, chefs } from './chefs.ts'
import { chefFilter } from './filter.ts'
import { knownFor, type Menu, plates } from './plates.ts'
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
      el('header', 'page-head', el('h1', '', title)),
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
              'Not affiliated with Kucino. Not their recipes.',
              'Walang kaugnayan sa Kucino. Hindi nila resipe ang mga ito.',
              'Nessun legame con Kucino. Le ricette non sono loro.',
            ),
          ),
          recipeNotice(),
        ),
    ),
    head(title, filter && glass(filter.root), glass(meLink())),
    bar('chefs'),
  )
  return { root, title: `${title} · Kucino` }
}

export function chefPage(chef: Chef, menu: Menu): Page {
  const { photo } = chef
  const portrait = picture(photo.src, chef.name)
  portrait.style.objectPosition = chef.focus
  const frame = el('div', 'chef-portrait', portrait)
  frame.dataset.subject = `chef-${chef.id}`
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
        el('p', 'place', `${chef.city}, ${menu.origin(chef.country)}`),
        el('p', 'summary', local(chef.summary)),
        link(chef.source, t('Read more', 'Magbasa pa', 'Leggi di più')),
        knownFor(chef),
        plates(chef, menu),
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
              'Not affiliated with Kucino. Not their recipes.',
              'Walang kaugnayan sa Kucino. Hindi nila resipe ang mga ito.',
              'Nessun legame con Kucino. Le ricette non sono loro.',
            ),
          ),
          recipeNotice(),
        ),
      ),
    ),
    backLink('#/chefs', t('All chefs', 'Lahat ng chef', 'Tutti gli chef')),
  )
  return { root, title: `${chef.name} · Kucino` }
}
