import { ChevronLeft, ChevronRight } from '../icons.ts'
import { button, el, fill, icon, link, motion, picture, pieces, sheet, t } from '../ui.ts'
import { type Motion, offset, place, settle, spring } from './drum.ts'
import { AI_IMAGE, type Photo } from './photos.ts'

// Degrees between neighbouring photos on the cylinder.
const STEP = 40
const SLOP = 8
const DISMISS = 110

type Drag = {
  id: number
  x: number
  y: number
  from: number
  axis: 'undecided' | 'turn' | 'dismiss'
  lastX: number
  lastTime: number
  speed: number
}

/** Enlarges a photo onto a cylinder that can be swiped round in either direction. */
export function openPhotos(photos: Photo[], start: number, origin: HTMLElement, dish: string) {
  const total = photos.length
  const view = sheet('', 'gallery')
  const drum = el('div', 'drum')
  const credit = el('p', 'credit')
  credit.setAttribute('aria-live', 'polite')
  drum.setAttribute('role', 'group')
  drum.setAttribute(
    'aria-label',
    fill(t('Photos of {dish}', 'Mga larawan ng {dish}', 'Foto di {dish}'), { dish }),
  )
  const slides = photos.map((photo, i) => {
    const image = picture(
      '',
      fill(t('{dish}, photo {n}', '{dish}, larawan {n}', '{dish}, foto {n}'), { dish, n: i + 1 }),
    )
    image.removeAttribute('src')
    image.width = photo.width
    image.height = photo.height
    const slide = el('figure', 'slide', image)
    slide.dataset.index = String(i)
    return slide
  })
  drum.append(...slides)

  let state: Motion = { position: start, velocity: 0 }
  let target = start
  let front = -1
  let frame = 0
  let drag: Drag | null = null

  function describe(index: number) {
    const photo = photos[index]
    if (!photo) return
    view.title.textContent = `${index + 1} / ${total}`
    if (photo.license === AI_IMAGE)
      credit.textContent = t(
        'AI image made for Kucino',
        'Larawang gawa ng AI para sa Kucino',
        'Immagine creata con l’IA per Kucino',
      )
    else if (!photo.source)
      credit.textContent = fill(t('Photo by {author}', 'Larawan ni {author}', 'Foto di {author}'), {
        author: photo.author,
      })
    else
      credit.replaceChildren(
        ...pieces<string | Node>(
          t('Photo by {author}, {license}', 'Larawan ni {author}, {license}', 'Foto di {author}, {license}'),
          {
            author: link(photo.source, photo.author),
            license: photo.licenseURL ? link(photo.licenseURL, photo.license) : photo.license,
          },
        ),
      )
  }
  function render() {
    const width = slides[0]?.offsetWidth ?? 0
    const radius = (width / 2 / Math.tan((STEP * Math.PI) / 360)) * 1.08
    const current = ((Math.round(state.position) % total) + total) % total
    for (const [i, slide] of slides.entries()) {
      const distance = offset(i, state.position, total)
      const { angle, opacity, hidden } = place(distance, STEP)
      slide.style.transform = `translateZ(${-radius}px) rotateY(${angle}deg) translateZ(${radius}px)`
      slide.style.opacity = String(opacity)
      slide.style.visibility = hidden ? 'hidden' : 'visible'
      slide.style.zIndex = String(100 - Math.round(Math.abs(angle)))
      slide.setAttribute('aria-hidden', String(i !== current))
      // Only the photos near the front are downloaded.
      const image = slide.querySelector('img')
      const source = photos[i]?.src
      if (image && source && Math.abs(distance) <= 2 && !image.hasAttribute('src')) image.src = source
    }
    if (current !== front) {
      front = current
      describe(current)
    }
  }
  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
  }
  function run() {
    stop()
    if (!motion()) {
      state = { position: target, velocity: 0 }
      render()
      return
    }
    let before = performance.now()
    const tick = (now: number) => {
      state = spring(state, target, (now - before) / 1000)
      before = now
      const resting = Math.abs(target - state.position) < 0.001 && Math.abs(state.velocity) < 0.01
      if (resting) state = { position: target, velocity: 0 }
      render()
      frame = resting ? 0 : requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }
  const turn = (by: number) => {
    target = Math.round(target) + by
    run()
  }

  drum.addEventListener('pointerdown', (event) => {
    if (drag || !event.isPrimary || event.button !== 0) return
    stop()
    drum.setPointerCapture(event.pointerId)
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      from: state.position,
      axis: 'undecided',
      lastX: event.clientX,
      lastTime: event.timeStamp,
      speed: 0,
    }
  })
  drum.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (drag.axis === 'undecided') {
      if (Math.hypot(dx, dy) < SLOP) return
      drag.axis = dy > Math.abs(dx) ? 'dismiss' : 'turn'
    }
    if (drag.axis === 'dismiss') {
      drum.style.transform = `translateY(${Math.max(0, dy)}px)`
      return
    }
    const spacing = (slides[0]?.offsetWidth ?? 1) * 0.95
    const elapsed = event.timeStamp - drag.lastTime
    if (elapsed > 0) drag.speed = -(event.clientX - drag.lastX) / spacing / (elapsed / 1000)
    drag.lastX = event.clientX
    drag.lastTime = event.timeStamp
    state = { position: drag.from - dx / spacing, velocity: 0 }
    render()
  })
  function release(event: PointerEvent) {
    if (drag?.id !== event.pointerId) return
    const done = drag
    drag = null
    drum.style.transform = ''
    if (done.axis === 'dismiss') {
      if (event.type === 'pointerup' && event.clientY - done.y > DISMISS) view.close()
      else run()
      return
    }
    if (done.axis === 'undecided') {
      // A tap on a neighbouring photo brings it to the front.
      const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('.slide')
      if (hit) target = Math.round(state.position + offset(Number(hit.dataset.index), state.position, total))
      run()
      return
    }
    // A finger that paused before lifting should not fling.
    const speed = event.timeStamp - done.lastTime > 80 ? 0 : done.speed
    target = settle(state.position, speed, Math.round(done.from))
    state = { ...state, velocity: speed }
    run()
  }
  drum.addEventListener('pointerup', release)
  drum.addEventListener('pointercancel', release)

  const rtl = document.documentElement.dir === 'rtl'
  view.dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') turn(rtl ? -1 : 1)
    else if (event.key === 'ArrowLeft') turn(rtl ? 1 : -1)
    else return
    event.preventDefault()
  })
  const before = button(
    'turn before',
    t('Previous photo', 'Naunang larawan', 'Foto precedente'),
    () => turn(-1),
    icon(ChevronLeft),
  )
  const after = button(
    'turn after',
    t('Next photo', 'Susunod na larawan', 'Foto successiva'),
    () => turn(1),
    icon(ChevronRight),
  )
  view.body.append(drum, before, after, credit)

  const resize = new ResizeObserver(render)
  resize.observe(drum)
  view.setCleanup(() => {
    stop()
    resize.disconnect()
  })
  render()
  grow(origin, slides[((start % total) + total) % total])
}

// The tapped thumbnail grows into the enlarged photo.
function grow(origin: HTMLElement, slide: HTMLElement | undefined) {
  const image = slide?.querySelector('img')
  if (!image || !motion()) return
  const from = origin.getBoundingClientRect()
  const to = image.getBoundingClientRect()
  if (!to.width || !to.height) return
  const scale = Math.max(from.width / to.width, from.height / to.height)
  const x = from.x + from.width / 2 - (to.x + to.width / 2)
  const y = from.y + from.height / 2 - (to.y + to.height / 2)
  image.animate([{ transform: `translate(${x}px, ${y}px) scale(${scale})` }, { transform: 'none' }], {
    duration: 420,
    easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
  })
}
