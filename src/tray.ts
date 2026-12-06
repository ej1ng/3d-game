import type { Reveal } from './puzzle'
import { GOOD, CLOSE } from './score'

export type Slot = {
  /** A letter that is certain and locked in. */
  letter: string | null
  /** Three candidates, one of them right. */
  options: string[] | null
  /** The name of a picture whose word covers this slot. */
  picture: string | null
  /** A round has pointed at this slot, even if it revealed nothing. */
  touched: boolean
}

export const emptyTray = (length: number): Slot[] =>
  Array.from({ length }, () => ({ letter: null, options: null, picture: null, touched: false }))

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** Put what a round earned into the tray. Good or better shows it all, Close shows part, less shows only where it goes. */
export function applyReveal(tray: Slot[], reveal: Reveal, accuracy: number, rand: () => number = Math.random) {
  const slots = [...reveal.letters].map((letter, i) => ({ letter, slot: tray[reveal.at + i] }))
  for (const { slot } of slots) slot.touched = true
  if (accuracy < CLOSE) return

  if (reveal.picture) {
    if (accuracy >= GOOD) for (const { slot } of slots) slot.picture = reveal.picture
    return
  }
  if (accuracy < GOOD && slots.length === 1) {
    const { letter, slot } = slots[0]
    if (slot.letter) return
    const others = [...ALPHABET].filter((ch) => ch !== letter)
    const options = [letter]
    while (options.length < 3) options.push(others.splice(Math.floor(rand() * others.length), 1)[0])
    slot.options = options.sort()
    return
  }
  const covered = accuracy < GOOD ? Math.floor(rand() * slots.length) : -1
  slots.forEach(({ letter, slot }, i) => {
    if (i === covered) return
    slot.letter = letter
    slot.options = null
  })
}

export const openSlots = (tray: Slot[]) => tray.filter((slot) => !slot.letter).length

/** The tray read as a word, with typed letters filling the open slots left to right. */
export function fill(tray: Slot[], typed: string) {
  let next = 0
  return tray.map((slot) => slot.letter ?? typed[next++] ?? ' ').join('')
}
