import type { CharDef, MetaDef, RelicDef, WeaponDef } from './types.ts'

export const WEAPONS: Record<WeaponDef['id'], WeaponDef> = {
  revolver: {
    id: 'revolver',
    name: 'Brass Revolver',
    evolveName: 'Last Chamber',
    relic: 'hollow',
    blurb: 'Piercing brass shots hunt the nearest threat.',
    evolveBlurb: 'Every round punches through the whole flood. Crits ring gold.',
  },
  lantern: {
    id: 'lantern',
    name: 'Bayou Lantern',
    evolveName: 'Midnight Halo',
    relic: 'magnet',
    blurb: 'Orbiting fire wisps burn anything that crowds the light.',
    evolveBlurb: 'A halo of hungry flame. Wisps leave a burning wake.',
  },
  scatter: {
    id: 'scatter',
    name: 'Sawed-Off Scatter',
    evolveName: 'Gravebreaker',
    relic: 'haste',
    blurb: 'A cone of shot that knocks the swamp back.',
    evolveBlurb: 'Twin blasts, wider cone, and a stunning crack.',
  },
  voodoo: {
    id: 'voodoo',
    name: 'Voodoo Chain',
    evolveName: 'Hexstorm',
    relic: 'tooth',
    blurb: 'Purple lightning arcs from body to body.',
    evolveBlurb: 'The chain leaps farther and detonates on the last soul.',
  },
  salt: {
    id: 'salt',
    name: 'Salt Circle',
    evolveName: 'Consecrated Ground',
    relic: 'iron',
    blurb: 'An expanding nova of blessed salt.',
    evolveBlurb: 'The circle lingers, searing anything that steps inside.',
  },
  drone: {
    id: 'drone',
    name: 'Gator Drone',
    evolveName: 'Leviathan Pack',
    relic: 'magnet',
    blurb: 'A clockwork hunter that homes on live prey.',
    evolveBlurb: 'Three iron gators. Every bite splashes the pack.',
  },
}

export const RELICS: Record<RelicDef['id'], RelicDef> = {
  haste: { id: 'haste', name: 'Haste Boots', blurb: '+8% move speed. Pairs with Sawed-Off Scatter.' },
  magnet: { id: 'magnet', name: 'Magnet Charm', blurb: '+28% pickup reach. Evolves Lantern and Gator Drone.' },
  tooth: { id: 'tooth', name: 'Gold Tooth', blurb: '+12% Bayou Gold. Pairs with Voodoo Chain.' },
  hollow: { id: 'hollow', name: 'Hollow Points', blurb: '+10% damage. Pairs with Brass Revolver.' },
  iron: { id: 'iron', name: 'Iron Skin', blurb: '+14 max HP. Pairs with Salt Circle.' },
}

export const CHARS: CharDef[] = [
  { id: 'mara', name: 'Mara Voss', title: 'Lantern Marshal', weapon: 'revolver', cost: 0, perk: '+12% fire rate' },
  { id: 'luz', name: 'Sister Luz', title: 'Keeper of Wicks', weapon: 'lantern', cost: 120, perk: '+24 pickup reach' },
  { id: 'remy', name: 'Remy Broussard', title: 'Salt Deacon', weapon: 'salt', cost: 280, perk: '+15% area' },
  { id: 'hex', name: 'Hex Calhoun', title: 'Voodoo Gun', weapon: 'voodoo', cost: 480, perk: '+10% crit chance' },
]

export const META: MetaDef[] = [
  { id: 'hp', name: 'Max HP', blurb: '+15 starting health', max: 5, baseCost: 40 },
  { id: 'damage', name: 'Damage', blurb: '+8% weapon damage', max: 5, baseCost: 50 },
  { id: 'speed', name: 'Move Speed', blurb: '+5% stride', max: 5, baseCost: 45 },
  { id: 'greed', name: 'Greed', blurb: '+10% gold found', max: 5, baseCost: 55 },
  { id: 'revival', name: 'Revival', blurb: 'Rise once more each run', max: 2, baseCost: 160 },
]

export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponDef['id'][]
export const RELIC_IDS = Object.keys(RELICS) as RelicDef['id'][]

export const EXTRACT_EVERY = 90
export const EXTRACT_WINDOW = 22
export const MAX_WEAPONS = 4
export const WEAPON_MAX = 8
export const RELIC_MAX = 5

export function metaCost(def: MetaDef, level: number): number {
  return Math.round(def.baseCost * Math.pow(1.55, level))
}

export function xpForLevel(level: number): number {
  return Math.round(7 + level * 5 + level * level * 0.55)
}
