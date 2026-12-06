import { symbols } from './symbols'

/** The How to play panel: a dialog opened from the top-right toggle or the start screen, with a step-through example. */

type ExampleSlot = { letter?: string; picture?: boolean; typed?: boolean }
type Step = { label: string; slots: Record<number, ExampleSlot>; definition: boolean; text: string }

// A made-up example that is not one of the real puzzles, so it gives nothing away.
const ANSWER = 'SUNSPOT'
const DEFINITION = 'a dark patch on the sun'
const PICTURE = 'sun'
const SUN = [0, 1, 2]
const pictureAt = Object.fromEntries(SUN.map((i) => [i, { picture: true }]))
const potAt = { 4: { letter: 'P' }, 5: { letter: 'O' }, 6: { letter: 'T' } }
const sAt = { 3: { letter: 'S' } }

const STEPS: Step[] = [
  {
    label: 'Start',
    slots: {},
    definition: false,
    text: 'Seven empty slots, so you know the word has seven letters before you play a single round.',
  },
  {
    label: '1 Align',
    slots: { ...pictureAt },
    definition: false,
    text: 'The fairy lights line up into a <b>sun</b>. It goes in the tray as a picture across three slots, so you will need a three-letter name for it.',
  },
  {
    label: '2 Turntable',
    slots: { ...pictureAt, ...potAt },
    definition: false,
    text: 'The clue is “a pan for soup”. The rows are TOP, NAP and DEW. Spin <b>TOP</b> round and from behind it reads <b>POT</b>, the last three slots.',
  },
  {
    label: '3 Cut',
    slots: { ...pictureAt, ...sAt, ...potAt },
    definition: false,
    text: 'Cut the stack of BOOKS so the painted piece is the last 20%. One letter of five stays: <b>S</b>, the fourth slot.',
  },
  {
    label: '4 Balance',
    slots: { ...pictureAt, ...sAt, ...potAt },
    definition: false,
    text: 'The tray holds H·O·T. Slide the peg under its centre of mass and you get the middle letter, <b>O</b>, which backs up the O in POT.',
  },
  {
    label: '5 Laser',
    slots: { ...pictureAt, ...sAt, ...potAt },
    definition: true,
    text: 'Bounce the beam off both mirrors onto the plant and it lights up the <b>definition</b>, shown under the tray.',
  },
  {
    label: 'Solve',
    slots: { ...sAt, ...potAt, ...Object.fromEntries(SUN.map((i) => [i, { letter: ANSWER[i], typed: true }])) },
    definition: true,
    text: 'A sun, then S, then POT: a dark patch on the sun. Type <b>SUN</b> into the open slots: <b>SUNSPOT</b>.',
  },
]

function pictureIcon() {
  const points = symbols.find((symbol) => symbol.name === PICTURE)?.points ?? []
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '-1.2 -1.2 2.4 2.4')
  svg.setAttribute('aria-hidden', 'true')
  const outline = document.createElementNS('http://www.w3.org/2000/svg', 'polygon')
  outline.setAttribute('points', points.map((p) => `${p.x.toFixed(3)},${(-p.y).toFixed(3)}`).join(' '))
  svg.append(outline)
  return svg
}

function renderExample(stepsEl: HTMLElement, trayEl: HTMLElement, defnEl: HTMLElement, textEl: HTMLElement, at: number) {
  const step = STEPS[at]
  const spoken: string[] = []
  trayEl.replaceChildren(
    ...[...ANSWER].map((_, i) => {
      const slot = step.slots[i]
      const tile = document.createElement('span')
      tile.className = 'slot'
      if (slot?.letter) {
        tile.textContent = slot.letter
        tile.classList.add(slot.typed ? 'typed' : 'on')
        spoken.push(slot.letter)
      } else if (slot?.picture) {
        tile.append(pictureIcon())
        tile.classList.add('pic')
        spoken.push('picture')
      } else {
        spoken.push('blank')
      }
      return tile
    }),
  )
  trayEl.setAttribute('aria-label', `Example tray: ${spoken.join(', ')}`)
  defnEl.textContent = `${step.definition ? DEFINITION : 'Definition not earned yet'} (${ANSWER.length})`
  defnEl.classList.toggle('none', !step.definition)
  textEl.innerHTML = step.text
  for (const [i, button] of [...stepsEl.children].entries()) button.setAttribute('aria-pressed', String(i === at))
}

/** Wire up the toggle and dialog. `pause` and `resume` stop the round clock while the panel is open. */
export function initHelp({ pause, resume }: { pause: () => void; resume: () => void }) {
  const dialog = document.getElementById('help') as HTMLDialogElement
  const toggle = document.getElementById('help-toggle') as HTMLButtonElement
  const closeBtn = document.getElementById('help-close') as HTMLButtonElement
  const stepsEl = document.getElementById('help-steps')!
  const trayEl = document.getElementById('help-tray')!
  const defnEl = document.getElementById('help-defn')!
  const textEl = document.getElementById('help-what')!

  stepsEl.replaceChildren(
    ...STEPS.map((step, i) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = step.label
      button.addEventListener('click', () => renderExample(stepsEl, trayEl, defnEl, textEl, i))
      return button
    }),
  )
  renderExample(stepsEl, trayEl, defnEl, textEl, 0)

  const open = () => {
    if (dialog.open) return
    pause()
    dialog.showModal()
    toggle.setAttribute('aria-expanded', 'true')
  }
  toggle.addEventListener('click', () => (dialog.open ? dialog.close() : open()))
  closeBtn.addEventListener('click', () => dialog.close())
  // A click on the dim backdrop (the dialog element itself, outside its content) closes it.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close()
  })
  dialog.addEventListener('close', () => {
    toggle.setAttribute('aria-expanded', 'false')
    resume()
  })

  return { open }
}
