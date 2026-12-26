export type Screen = 'title' | 'camp' | 'run' | 'levelup' | 'pause' | 'extract' | 'results'

export type WeaponId = 'revolver' | 'lantern' | 'scatter' | 'voodoo' | 'salt' | 'drone'
export type RelicId = 'haste' | 'magnet' | 'tooth' | 'hollow' | 'iron'
export type CharId = 'mara' | 'luz' | 'remy' | 'hex'
export type MetaId = 'hp' | 'damage' | 'speed' | 'greed' | 'revival'
export type EnemyKind = 'gator' | 'wraith' | 'moth' | 'brute' | 'maw' | 'widow' | 'colossus'

export interface SaveData {
  gold: number
  upgrades: Record<MetaId, number>
  unlocked: CharId[]
  selected: CharId
  muted: boolean
  bestTime: number
  bestGold: number
  runs: number
  extracts: number
}

export interface WeaponDef {
  id: WeaponId
  name: string
  evolveName: string
  relic: RelicId
  blurb: string
  evolveBlurb: string
}

export interface RelicDef {
  id: RelicId
  name: string
  blurb: string
}

export interface CharDef {
  id: CharId
  name: string
  title: string
  weapon: WeaponId
  cost: number
  perk: string
}

export interface MetaDef {
  id: MetaId
  name: string
  blurb: string
  max: number
  baseCost: number
}

export interface DraftCard {
  kind: 'weapon' | 'relic' | 'heal' | 'gold'
  id: string
  title: string
  body: string
  tag: string
  hint?: string
}

export interface RunResult {
  extracted: boolean
  time: number
  kills: number
  level: number
  gold: number
  banked: number
  multiplier: number
}
