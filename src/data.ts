export type MethodId = 'espresso' | 'v60' | 'switch' | 'aeropress'
export type GrinderId = 'comandante' | 'sculptor'

export const METHODS: Record<MethodId, { name: string; gear: string; grinder: GrinderId }> = {
  espresso: { name: 'Espresso', gear: 'Profitec Move', grinder: 'sculptor' },
  v60: { name: 'V60', gear: 'Hario V60', grinder: 'comandante' },
  switch: { name: 'Switch', gear: 'Hario Switch', grinder: 'comandante' },
  aeropress: { name: 'AeroPress', gear: 'AeroPress', grinder: 'comandante' },
}

export const GRINDERS: Record<GrinderId, { name: string; unit: string; step: number }> = {
  comandante: { name: 'Comandante C40 Nitro Blade', unit: 'clicks', step: 1 },
  sculptor: { name: 'Timemore Sculptor 064S', unit: 'dial', step: 0.5 },
}

// Rough Comandante starting points to dial in from. Guesses, not facts. No 064S guess: dial it in once and it is saved.
export const START_CLICKS: Partial<Record<MethodId, [number, number]>> = {
  v60: [22, 28], switch: [22, 27], aeropress: [16, 22],
}

// steps: [seconds, cumulative fraction of total water, label]
export interface Recipe {
  id: string; method: MethodId; name: string; by: string; src: 'sample' | 'starter' | 'scrubbed'
  dose: number; ratio: number; temp: number; steps: [number, number, string][]; note: string; url?: string
}

export const BUILTIN_RECIPES: Recipe[] = [
  { id: 'r-v60-hoff', method: 'v60', name: 'Ultimate V60', by: 'James Hoffmann', src: 'sample', dose: 15, ratio: 16.7, temp: 100,
    steps: [[0, .12, 'Bloom, then swirl'], [45, .6, 'Pour gently to 60%'], [75, 1, 'Pour to full, stir once, swirl'], [210, 1, 'Drawdown done']],
    note: 'Medium-fine. Aim to finish drawdown around 3:30.' },
  { id: 'r-v60-46', method: 'v60', name: '4:6 Method', by: 'Tetsu Kasuya', src: 'sample', dose: 20, ratio: 15, temp: 92,
    steps: [[0, .2, 'Pour 1 (sweetness)'], [45, .4, 'Pour 2 (acidity)'], [90, .6, 'Pour 3'], [135, .8, 'Pour 4'], [180, 1, 'Pour 5'], [225, 1, 'Drawdown done']],
    note: 'First two pours shape the balance, the rest set strength. Coarser grind.' },
  { id: 'r-sw-hybrid', method: 'switch', name: 'Switch Hybrid', by: 'Community starter', src: 'starter', dose: 15, ratio: 16, temp: 96,
    steps: [[0, .2, 'Valve closed. Bloom'], [30, 1, 'Pour to full, steep'], [150, 1, 'Open valve, drain'], [210, 1, 'Done']],
    note: 'Steep closed, then release. Starter recipe to tweak.' },
  { id: 'r-ap-hoff', method: 'aeropress', name: 'Better AeroPress', by: 'James Hoffmann', src: 'sample', dose: 11, ratio: 18, temp: 100,
    steps: [[0, 1, 'Inverted. Pour all, stir'], [120, 1, 'Flip and press slowly'], [170, 1, 'Done']],
    note: 'Medium-fine. Stop at the hiss.' },
  { id: 'r-es-move', method: 'espresso', name: 'Move Classic 1:2', by: 'Starter', src: 'starter', dose: 18, ratio: 2, temp: 93,
    steps: [[0, 1, 'Start shot'], [28, 1, 'Stop at about 28s']],
    note: 'Ratio is yield / dose. Adjust grind until it lands near 25 to 32s.' },
]

export interface Bean {
  id: string; name: string; roaster: string; origin: string; process: string
  roast: string; grams: number; left: number; example?: boolean
  /** key: `${grinderId}:${method}` */
  grind: Record<string, number>
}
export interface Brew {
  id: string; at: string; beanId: string; method: MethodId; grinder: GrinderId; recipe: string
  dose: number; water: number; setting: number | null; secs: number; rating: number; notes: string; example?: boolean
}
export interface State { beans: Bean[]; brews: Brew[]; ui: { tab: string; method: MethodId; beanId?: string } }

export const SEED: State = {
  beans: [
    { id: 'b1', example: true, name: 'Guji Natural', roaster: 'Example Roasters', origin: 'Ethiopia', process: 'Natural', roast: '2026-11-22', grams: 250, left: 180, grind: { 'comandante:v60': 26, 'comandante:aeropress': 19 } },
    { id: 'b2', example: true, name: 'Huila Washed', roaster: 'Example Roasters', origin: 'Colombia', process: 'Washed', roast: '2026-11-27', grams: 340, left: 300, grind: {} },
  ],
  brews: [
    { id: 'l1', example: true, at: '2026-12-01T08:10', beanId: 'b1', method: 'v60', grinder: 'comandante', recipe: 'Ultimate V60', dose: 15, water: 250, setting: 26, secs: 205, rating: 4, notes: 'Bright, a touch sharp' },
  ],
  ui: { tab: 'brew', method: 'v60' },
}

export const RECIPES: Recipe[] = [...BUILTIN_RECIPES]

const words = (s: string) => s.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 3)
/** Score how well a recipe fits a bean from the bean's name, origin and process against the recipe text. */
export function matchScore(b: Bean, r: Recipe & { beanHint?: string | null }): number {
  const hay = ` ${[r.name, r.note, r.beanHint ?? ''].join(' ').toLowerCase()} `
  let s = 0
  for (const w of words(b.origin)) if (hay.includes(w)) s += 3
  for (const w of words(b.process)) if (hay.includes(w)) s += 2
  for (const w of words(b.name + ' ' + b.roaster)) if (hay.includes(w)) s += 2
  return s
}
export const restLabel = (days: number) => days < 5 ? 'Resting' : days <= 28 ? 'Peak window' : 'Aging'
