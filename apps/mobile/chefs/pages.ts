import { ArrowLeft } from 'lucide'
import type { Page } from '../shell/page.ts'
import { tabBar } from '../shell/tabs.ts'
import { el, icon, link, local, picture, t } from '../ui.ts'
import { type Chef, chefs } from './chefs.ts'
import { chefTile } from './tile.ts'

type Origin = (country: string) => string

export function chefsPage(origin: Origin): Page {
  const title = t('Chefs', 'Mga chef', 'Chef')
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
      chefs.length
        ? el('ul', 'chef-grid', ...chefs.map((chef) => el('li', '', chefTile(chef, origin))))
        : el('p', 'quiet', t('No profiles yet.', 'Wala pang profile.', 'Ancora nessun profilo.')),
    ),
    tabBar('chefs'),
  )
  return { root, title: `${title} · Kucino` }
}

export function chefPage(chef: Chef, origin: Origin): Page {
  const { photo } = chef
  const portrait = picture(photo.src, chef.name)
  portrait.style.objectPosition = chef.focus
  const frame = el('div', 'chef-portrait', portrait)
  frame.dataset.subject = `chef-${chef.id}`
  const back = el('a', 'circle back', icon(ArrowLeft, 21))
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
            t('Photo: ', 'Larawan: ', 'Foto: '),
            photo.source ? link(photo.source, photo.author) : photo.author,
            ', ',
            license,
            t(', resized.', ', binago ang laki.', ', ridimensionata.'),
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
        ),
      ),
    ),
    back,
  )
  return { root, title: `${chef.name} · Kucino` }
}
