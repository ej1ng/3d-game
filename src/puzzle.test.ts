import { describe, expect, it } from 'vitest'
import { PICTURE_WORDS, PUZZLES, centre, check, cutPiece, maskDefinition, reveals, reverse } from './puzzle'
import { solveBonus } from './score'
import { shapes } from './shapes'
import { symbols } from './symbols'
import { applyReveal, emptyTray, fill, openSlots } from './tray'

const pictures = symbols.map((symbol) => symbol.name)
const shapeNames = shapes.map((shape) => shape.name)

describe('puzzles', () => {
  it.each(PUZZLES.map((puzzle) => [puzzle.answer, puzzle] as const))('%s is sound', (_answer, puzzle) => {
    expect(check(puzzle, pictures, shapeNames)).toEqual([])
  })

  it('every picture has a word and an outline', () => {
    expect(Object.keys(PICTURE_WORDS).sort()).toEqual([...pictures].sort())
  })

  it('takes fragments the way the rounds do', () => {
    expect(reverse('MAC')).toBe('CAM')
    expect(centre('HEART', 3)).toBe('EAR')
    expect(centre('CANDLE', 2)).toBe('ND')
    expect(cutPiece({ shape: 'x', label: 'MUSHROOM', keep: 4, from: 'end', at: 0 })).toBe('ROOM')
    expect(reveals(PUZZLES[0]).cut.trick).toBe('the first half of CAMERA')
  })

  it('catches a broken puzzle', () => {
    const broken = { ...PUZZLES[0], balance: { word: 'APPLE', take: 2, at: 3 } }
    expect(check(broken, pictures, shapeNames)).not.toEqual([])
    const wrongSpot = { ...PUZZLES[0], cut: { ...PUZZLES[0].cut, at: 1 } }
    expect(check(wrongSpot, pictures, shapeNames)).not.toEqual([])
  })

  it('masks every second word of a definition', () => {
    expect(maskDefinition('where marshmallows get toasted')).toBe('where ············ get ·······')
  })
})

describe('tray', () => {
  const cam = { at: 0, letters: 'CAM', trick: '' }
  const p = { at: 3, letters: 'P', trick: '' }
  const fire = { at: 4, letters: 'FIRE', picture: 'flame', trick: '' }

  it('shows a whole fragment for a good round', () => {
    const tray = emptyTray(8)
    applyReveal(tray, cam, 0.6)
    expect(fill(tray, '')).toBe('CAM     ')
    expect(openSlots(tray)).toBe(5)
  })

  it('covers one letter for a close round', () => {
    const tray = emptyTray(8)
    applyReveal(tray, cam, 0.3, () => 0.5)
    expect(fill(tray, '?')).toBe('C?M     ')
  })

  it('offers three choices for a close single letter', () => {
    const tray = emptyTray(8)
    applyReveal(tray, p, 0.3)
    expect(tray[3].letter).toBeNull()
    expect(tray[3].options).toHaveLength(3)
    expect(tray[3].options).toContain('P')
  })

  it('only marks the slots for a missed round', () => {
    const tray = emptyTray(8)
    applyReveal(tray, cam, 0.1)
    expect(tray.slice(0, 3).every((slot) => slot.touched && !slot.letter)).toBe(true)
    expect(tray[3].touched).toBe(false)
  })

  it('keeps a picture as a picture, and typed letters fill around locked ones', () => {
    const tray = emptyTray(8)
    applyReveal(tray, fire, 0.9)
    applyReveal(tray, cam, 0.9)
    expect(tray[4].picture).toBe('flame')
    expect(tray[4].letter).toBeNull()
    expect(fill(tray, 'PFIRE')).toBe('CAMPFIRE')
  })

  it('pays between one and two rounds for solving', () => {
    expect(solveBonus(0)).toBe(2000)
    expect(solveBonus(70)).toBe(1000)
  })
})
