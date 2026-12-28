import { Play } from '../icons.ts'
import { announce, button, el, fill, icon, picture, pressed, t } from '../ui.ts'
import { embedURL, type Video } from './videos.ts'

// A sheet covers the page, so whatever is playing behind it goes back to its cover.
document.addEventListener('sheet-open', () => {
  for (const frame of document.querySelectorAll('.videos iframe')) frame.dispatchEvent(new Event('stop'))
})

function frame(video: Video) {
  const player = el('iframe', 'embed')
  player.title = video.title
  player.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'
  player.allowFullscreen = true
  // YouTube refuses to play without knowing the site; only the origin is sent.
  player.referrerPolicy = 'strict-origin-when-cross-origin'
  player.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation allow-popups')
  player.src = embedURL(video.id)
  return player
}

export function videoSection(videos: Video[], poster: string | undefined) {
  const first = videos[0]
  if (!first) return null
  let chosen = first
  const stage = el('div', 'stage')
  const title = el('p', 'video-title')
  const channel = el('p', 'quiet')
  const rows: { video: Video; row: HTMLButtonElement }[] = []

  function cover() {
    const solid = icon(Play, 22)
    solid.setAttribute('fill', 'currentColor')
    const start = button(
      'play',
      null,
      play,
      poster ? picture(poster, '', 'cover') : null,
      el('span', 'play-badge', solid),
    )
    start.setAttribute(
      'aria-label',
      fill(t('Play video: {title}', 'I-play ang video: {title}', 'Riproduci video: {title}'), {
        title: chosen.title,
      }),
    )
    stage.replaceChildren(start)
  }
  function play() {
    if (!navigator.onLine) {
      announce(t('Videos need the internet.', 'Kailangan ng internet.', 'I video richiedono internet.'))
      return
    }
    const player = frame(chosen)
    player.addEventListener('stop', cover)
    stage.replaceChildren(player)
    player.focus({ preventScroll: true })
  }
  const by = (video: Video) => (video.channel ? `${video.channel}, YouTube` : 'YouTube')
  function show(video: Video) {
    chosen = video
    title.textContent = video.title
    channel.textContent = by(video)
    for (const item of rows) pressed(item.row, item.video === video)
  }

  const list = el('ul', 'video-list')
  for (const video of videos.length > 1 ? videos : []) {
    const pick = () => {
      show(video)
      cover()
      play()
    }
    const mark = icon(Play, 14)
    mark.setAttribute('fill', 'currentColor')
    const words = el('span', '', el('span', 'video-name', video.title), el('small', '', by(video)))
    const row = button('video-row', null, pick, el('span', 'video-mark', mark), words)
    rows.push({ video, row })
    list.append(el('li', '', row))
  }
  show(first)
  cover()
  return el(
    'section',
    'videos',
    el('h2', '', t('Watch', 'Panoorin', 'Guarda')),
    stage,
    // With several videos the highlighted row already names the one in the player.
    !rows.length && title,
    !rows.length && channel,
    rows.length > 0 && list,
    el(
      'p',
      'quiet',
      t(
        'From YouTube. The recipe may differ, so check allergens.',
        'Mula sa YouTube. Maaaring iba ang resipe, kaya suriin ang allergen.',
        'Da YouTube. La ricetta può essere diversa: controlla gli allergeni.',
      ),
    ),
    // Said before play is pressed, because that press is what tells YouTube who is watching.
    el(
      'p',
      'quiet',
      t(
        'YouTube gets your internet address.',
        'Nakukuha ng YouTube ang internet address mo.',
        'YouTube riceve il tuo indirizzo internet.',
      ),
    ),
  )
}
