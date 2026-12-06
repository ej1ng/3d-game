import type * as THREE from 'three'
import type { Puzzle } from '../puzzle'

export type Result = { accuracy: number; detail: string }
export type Tool = { label: string; select: () => void }

export type Round = {
  prompt: string
  hint: string
  action: string | null
  /** Makes the action button press-and-hold. `level` is how full its meter is, 0 to 1. */
  hold?: { start: () => void; release: () => void; level: () => number }
  limit: number
  warn: number
  tools?: Tool[]
  pickTools?: boolean
  key?: (e: KeyboardEvent) => boolean
  update?: (playing: boolean, dt: number) => void
  submit: () => Result
}

export type Ctx = {
  root: THREE.Group
  onCleanup: (fn: () => void) => void
  finish: () => void
}

export type RoundFactory = (ctx: Ctx, puzzle: Puzzle) => Round
