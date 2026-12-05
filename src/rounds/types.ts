import type * as THREE from 'three'

export type Result = { accuracy: number; detail: string }
export type Tool = { label: string; select: () => void }

export type Round = {
  prompt: string
  hint: string
  action: string | null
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

export type RoundFactory = (ctx: Ctx) => Round
