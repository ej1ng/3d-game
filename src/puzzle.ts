export type RoundName = 'align' | 'turntable' | 'cut' | 'balance' | 'laser'
export const ORDER: RoundName[] = ['align', 'turntable', 'cut', 'balance', 'laser']

export type Puzzle = {
  answer: string
  definition: string
  /** The fairy lights draw this picture; its word sits in the answer at `at`. */
  align: { picture: string; at: number }
  /** `word` sits on the turntable. Read from behind it gives the fragment, which `def` defines. */
  turntable: { word: string; def: string; decoys: [string, string]; at: number }
  /** Cut the labelled shape; the painted piece keeps `keep` letters of the label. */
  cut: { shape: string; label: string; keep: number; from: 'start' | 'end'; at: number }
  /** Letter blocks on the tray; the middle `take` letters are the fragment. */
  balance: { word: string; take: number; at: number }
}

export type Reveal = { at: number; letters: string; picture?: string; trick: string }

/** What each picture in src/symbols.ts is called in an answer. */
export const PICTURE_WORDS: Record<string, string> = {
  star: 'STAR',
  heart: 'HEART',
  flower: 'FLOWER',
  house: 'HOUSE',
  flame: 'FIRE',
  cup: 'CUP',
  fish: 'FISH',
  sun: 'SUN',
}

export const CUT_TARGETS = [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90]

export const reverse = (word: string) => [...word].reverse().join('')

export function centre(word: string, take: number) {
  const from = (word.length - take) / 2
  return word.slice(from, from + take)
}

export const cutTarget = (cut: Puzzle['cut']) => (cut.keep / cut.label.length) * 100
export const cutPiece = (cut: Puzzle['cut']) =>
  cut.from === 'start' ? cut.label.slice(0, cut.keep) : cut.label.slice(-cut.keep)

const share = (cut: Puzzle['cut']) => {
  const percent = cutTarget(cut)
  return percent === 50 ? 'half' : `${percent}%`
}

export function reveals(puzzle: Puzzle): Record<Exclude<RoundName, 'laser'>, Reveal> {
  const { align, turntable, cut, balance } = puzzle
  return {
    align: {
      at: align.at,
      letters: PICTURE_WORDS[align.picture],
      picture: align.picture,
      trick: `the picture, a ${align.picture}`,
    },
    turntable: { at: turntable.at, letters: reverse(turntable.word), trick: `${turntable.word} backwards` },
    cut: { at: cut.at, letters: cutPiece(cut), trick: `the ${cut.from === 'start' ? 'first' : 'last'} ${share(cut)} of ${cut.label}` },
    balance: { at: balance.at, letters: centre(balance.word, balance.take), trick: `the heart of ${balance.word}` },
  }
}

/** How the answer comes apart, for the end screen. */
export const parse = (puzzle: Puzzle) =>
  Object.values(reveals(puzzle))
    .sort((a, b) => a.at - b.at)
    .map((r) => `<b>${r.letters}</b> is ${r.trick}`)
    .join('; ')

/** Blank out every second word, for a definition that was only half earned. */
export const maskDefinition = (definition: string) =>
  definition
    .split(' ')
    .map((word, i) => (i % 2 ? word.replace(/[a-z]/gi, '·') : word))
    .join(' ')

/** Every rule a puzzle has to keep. Returns the problems found, none if it is sound. */
export function check(puzzle: Puzzle, pictures: string[], shapes: string[]) {
  const problems: string[] = []
  const { answer, align, turntable, cut, balance } = puzzle
  if (!/^[A-Z]+$/.test(answer)) problems.push('answer must be capital letters only')
  if (!pictures.includes(align.picture) || !PICTURE_WORDS[align.picture]) problems.push(`no picture called ${align.picture}`)
  if (!shapes.includes(cut.shape)) problems.push(`no shape called ${cut.shape}`)
  if (!CUT_TARGETS.includes(cutTarget(cut))) problems.push(`cutting ${cut.keep} of ${cut.label} is not an allowed target`)
  if ((balance.word.length - balance.take) % 2 || balance.take < 1 || balance.take >= balance.word.length)
    problems.push(`${balance.word} has no middle ${balance.take}`)
  const rows = [turntable.word, ...turntable.decoys]
  if (new Set(rows).size !== 3 || rows.some((word) => word.length !== turntable.word.length))
    problems.push('turntable needs three different words of one length')
  if (PICTURE_WORDS[align.picture]) {
    const covered = new Set<number>()
    for (const [round, reveal] of Object.entries(reveals(puzzle))) {
      if (answer.slice(reveal.at, reveal.at + reveal.letters.length) !== reveal.letters)
        problems.push(`${round} gives ${reveal.letters}, which is not in ${answer} at ${reveal.at}`)
      for (let i = 0; i < reveal.letters.length; i++) covered.add(reveal.at + i)
    }
    if (covered.size !== answer.length) problems.push('some letters of the answer come from no round')
  }
  return problems
}

export const PUZZLES: Puzzle[] = [
  {
    answer: 'CAMPFIRE',
    definition: 'where marshmallows get toasted',
    align: { picture: 'flame', at: 4 },
    turntable: { word: 'MAC', def: 'a turning part in an engine', decoys: ['NAP', 'GUM'], at: 0 },
    cut: { shape: 'camera', label: 'CAMERA', keep: 3, from: 'start', at: 0 },
    balance: { word: 'APPLE', take: 1, at: 3 },
  },
  {
    answer: 'BUTTERCUP',
    definition: 'a small yellow meadow flower',
    align: { picture: 'cup', at: 6 },
    turntable: { word: 'TUB', def: 'however', decoys: ['DEW', 'NIB'], at: 0 },
    cut: { shape: 'cushions', label: 'CUSHIONS', keep: 2, from: 'start', at: 6 },
    balance: { word: 'WATERED', take: 3, at: 3 },
  },
  {
    answer: 'STARFISH',
    definition: 'a sea creature with five arms',
    align: { picture: 'fish', at: 4 },
    turntable: { word: 'RATS', def: 'a point of light in the night sky', decoys: ['LOOP', 'KEEP'], at: 0 },
    cut: { shape: 'honey pot', label: 'HONEY', keep: 1, from: 'start', at: 7 },
    balance: { word: 'WISH', take: 2, at: 5 },
  },
  {
    answer: 'FLOWERPOT',
    definition: 'a home for a geranium',
    align: { picture: 'flower', at: 0 },
    turntable: { word: 'TOP', def: 'a deep pan for cooking', decoys: ['GUM', 'NIB'], at: 6 },
    cut: { shape: 'loaf', label: 'LOAF', keep: 2, from: 'start', at: 1 },
    balance: { word: 'POWERED', take: 3, at: 3 },
  },
  {
    answer: 'SUNDIAL',
    definition: 'it tells the time with a shadow',
    align: { picture: 'sun', at: 0 },
    turntable: { word: 'LAID', def: 'the face of a clock', decoys: ['REED', 'PAWS'], at: 3 },
    cut: { shape: 'book stack', label: 'BOOKS', keep: 1, from: 'end', at: 0 },
    balance: { word: 'CANDLE', take: 2, at: 2 },
  },
]
