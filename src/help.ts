import { symbols } from './symbols'

/** The How to play panel: a dialog opened from the top-right toggle, with a step-through CAMPFIRE example. */

type ExampleSlot = { letter?: string; picture?: boolean; typed?: boolean }
type Step = { label: string; slots: Record<number, ExampleSlot>; definition: boolean; text: string }

const ANSWER = 'CAMPFIRE'
const DEFINITION = 'where marshmallows get toasted'
const FIRE = [4, 5, 6, 7]
const pictureAt = Object.fromEntries(FIRE.map((i) => [i, { picture: true }]))
const camAt = { 0: { letter: 'C' }, 1: { letter: 'A' }, 2: { letter: 'M' } }

const STEPS: Step[] = [
  {
    label: 'Start',
    slots: {},
    definition: false,
    text: 'Eight empty slots, so you know the word has eight letters before you play a single round.',
  },
  {
    label: '1 Align',
    slots: { ...pictureAt },
    definition: false,
    text: 'The fairy lights line up into a <b>flame</b>. It goes in the tray as a picture across four slots. Four slots means the word is FIRE, not FLAME.',
  },
  {
    label: '2 Turntable',
    slots: { ...pictureAt, ...camAt },
    definition: false,
    text: 'The clue is “a turning part in an engine”. The rows are MAC, NAP and GUM. Spin <b>MAC</b> round and from behind it reads <b>CAM</b>, the first three slots.',
  },
  {
    label: '3 Cut',
    slots: { ...pictureAt, ...camAt },
    definition: false,
    text: 'Cut the CAMERA so the painted piece is 50%. Half of CAMERA is <b>CAM</b> again, so one good round backs up the other.',
  },
  {
    label: '4 Balance',
    slots: { ...pictureAt, ...camAt, 3: { letter: 'P' } },
    definition: false,
    text: 'The tray holds A·P·P·L·E. Slide the peg under its centre of mass and you get the middle letter: <b>P</b>.',
  },
  {
    label: '5 Laser',
    slots: { ...pictureAt, ...camAt, 3: { letter: 'P' } },
    definition: true,
    text: 'Bounce the beam off both mirrors onto the plant and it lights up the <b>definition</b>, shown under the tray.',
  },
  {
    label: 'Solve',
    slots: { ...camAt, 3: { letter: 'P' }, ...Object.fromEntries(FIRE.map((i) => [i, { letter: ANSWER[i], typed: true }])) },
    definition: true,
    text: 'CAMP plus a flame, somewhere marshmallows get toasted. Type <b>FIRE</b> into the open slots: <b>CAMPFIRE</b>.',
  },
]

function flameIcon() {
  const points = symbols.find((symbol) => symbol.name === 'flame')?.points ?? []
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
        tile.append(flameIcon())
        tile.classList.add('pic')
        spoken.push('picture')
      } else {
        spoken.push('blank')
      }
      return tile
    }),
  )
  trayEl.setAttribute('aria-label', `Example tray: ${spoken.join(', ')}`)
  defnEl.textContent = step.definition ? `${DEFINITION} (8)` : 'Definition not earned yet (8)'
  defnEl.classList.toggle('none', !step.definition)
  textEl.innerHTML = step.text
  for (const [i, button] of [...stepsEl.children].entries()) button.setAttribute('aria-pressed', String(i === at))
}

const SEEN_KEY = 'cozy-eye-help-seen'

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

  // Show the rules once, on a player's first visit.
  try {
    if (!localStorage.getItem(SEEN_KEY)) {
      localStorage.setItem(SEEN_KEY, '1')
      open()
    }
  } catch {
    // Storage blocked: skip the first-visit popup; the toggle still works.
  }
}
