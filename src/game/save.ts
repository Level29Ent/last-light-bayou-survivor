import type { CharId, MetaId, SaveData } from './types.ts'

const KEY = 'level29.lastlight.v1'

const META_IDS: MetaId[] = ['hp', 'damage', 'speed', 'greed', 'revival']

export function defaultSave(): SaveData {
  return {
    gold: 0,
    upgrades: { hp: 0, damage: 0, speed: 0, greed: 0, revival: 0 },
    unlocked: ['mara'],
    selected: 'mara',
    muted: false,
    bestTime: 0,
    bestGold: 0,
    runs: 0,
    extracts: 0,
  }
}

function clampInt(n: unknown, min: number, max: number): number {
  const v = typeof n === 'number' && Number.isFinite(n) ? Math.floor(n) : min
  return Math.max(min, Math.min(max, v))
}

export function loadSave(): SaveData {
  const base = defaultSave()
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return base
    const parsed = JSON.parse(raw) as Partial<SaveData>
    const upgrades = { ...base.upgrades }
    for (const id of META_IDS) {
      upgrades[id] = clampInt(parsed.upgrades?.[id], 0, id === 'revival' ? 2 : 5)
    }
    const unlocked: CharId[] = Array.isArray(parsed.unlocked)
      ? parsed.unlocked.filter((id): id is CharId => id === 'mara' || id === 'luz' || id === 'remy' || id === 'hex')
      : ['mara']
    if (!unlocked.includes('mara')) unlocked.unshift('mara')
    const selected = unlocked.includes(parsed.selected as CharId) ? (parsed.selected as CharId) : 'mara'
    return {
      gold: clampInt(parsed.gold, 0, 9_999_999),
      upgrades,
      unlocked,
      selected,
      muted: Boolean(parsed.muted),
      bestTime: clampInt(parsed.bestTime, 0, 99_999),
      bestGold: clampInt(parsed.bestGold, 0, 9_999_999),
      runs: clampInt(parsed.runs, 0, 99_999),
      extracts: clampInt(parsed.extracts, 0, 99_999),
    }
  } catch {
    return base
  }
}

export function writeSave(save: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save))
  } catch {
    // Private mode or quota — the run still plays.
  }
}
