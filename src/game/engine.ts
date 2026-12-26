import { AudioBus } from './audio.ts'
import {
  CHARS,
  EXTRACT_EVERY,
  EXTRACT_WINDOW,
  MAX_WEAPONS,
  META,
  RELIC_IDS,
  RELIC_MAX,
  RELICS,
  WEAPON_IDS,
  WEAPON_MAX,
  WEAPONS,
  metaCost,
  xpForLevel,
} from './data.ts'
import { Input } from './input.ts'
import { loadSave, writeSave } from './save.ts'
import type { CharId, DraftCard, EnemyKind, MetaId, RelicId, RunResult, SaveData, Screen, WeaponId } from './types.ts'
import { Ui } from './ui.ts'

interface Enemy {
  alive: boolean
  id: number
  kind: EnemyKind
  x: number
  y: number
  vx: number
  vy: number
  hp: number
  maxHp: number
  r: number
  speed: number
  dmg: number
  flash: number
  stun: number
  boss: boolean
  phase: number
  touchCd: number
  burnCd: number
  novaHit: number
}

interface Shot {
  alive: boolean
  x: number
  y: number
  vx: number
  vy: number
  life: number
  dmg: number
  pierce: number
  r: number
  knock: number
  kind: 'brass' | 'pellet' | 'drone'
  hit: number[]
  splash: number
  gold: boolean
}

interface Pickup {
  alive: boolean
  x: number
  y: number
  vx: number
  vy: number
  kind: 'xp' | 'gold' | 'chest'
  value: number
  pulled: boolean
}

interface Particle {
  alive: boolean
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  size: number
  color: string
}

interface Floater {
  alive: boolean
  x: number
  y: number
  life: number
  text: string
  color: string
  size: number
}

interface WeaponInst {
  id: WeaponId
  level: number
  evolved: boolean
  cd: number
}

interface Nova {
  r: number
  max: number
  dmg: number
  hit: Set<number>
}

interface Field {
  x: number
  y: number
  r: number
  life: number
  dmg: number
  tick: number
}

interface Bolt {
  pts: { x: number; y: number }[]
  life: number
}

const TAU = Math.PI * 2
const CELL = 80

function clamp(n: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, n))
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function hash2(x: number, y: number): number {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

export class Game {
  private readonly ui: Ui
  private readonly ctx: CanvasRenderingContext2D
  private readonly input: Input
  private readonly audio = new AudioBus()
  private save: SaveData
  private screen: Screen = 'title'

  private w = 800
  private h = 600
  private dpr = 1
  private last = 0
  private acc = 0
  private timeScale = 1
  private hitstop = 0
  private shake = 0

  private camX = 0
  private camY = 0
  private attract = 0

  private px = 0
  private py = 0
  private pvx = 0
  private pvy = 0
  private facing = 1
  private hp = 100
  private maxHp = 100
  private invuln = 0
  private speed = 150
  private level = 1
  private xp = 0
  private xpNext = 8
  private pickupR = 54
  private dmgMul = 1
  private goldMul = 1
  private areaMul = 1
  private cdMul = 1
  private crit = 0.05
  private revives = 0
  private hurtFlash = 0

  private weapons: WeaponInst[] = []
  private relics: Record<RelicId, number> = { haste: 0, magnet: 0, tooth: 0, hollow: 0, iron: 0 }
  private weaponSlots = 0

  private enemies: Enemy[] = []
  private shots: Shot[] = []
  private pickups: Pickup[] = []
  private particles: Particle[] = []
  private floaters: Floater[] = []
  private novas: Nova[] = []
  private fields: Field[] = []
  private bolts: Bolt[] = []
  private fireflies: { x: number; y: number; p: number; s: number }[] = []

  private nextId = 1
  private runTime = 0
  private kills = 0
  private runGold = 0
  private multiplier = 1
  private bloodMoon = 0
  private spawnAcc = 0
  private bossAt = 48
  private nextExtract = EXTRACT_EVERY
  private extractLeft = 0
  private boatX = 0
  private boatY = 0
  private boatLive = false
  private extractPromptCd = 0
  private combo = 0
  private comboT = 0
  private levelQueue = 0
  private rerolls = 1
  private draft: DraftCard[] = []
  private vacuum = 0
  private lanternTick = 0
  private dronePulse = 0

  private readonly buckets = new Map<string, Enemy[]>()

  constructor(ui: Ui) {
    this.ui = ui
    const ctx = ui.canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas unsupported')
    this.ctx = ctx
    this.input = new Input(ui.stick, ui.knob)
    this.save = loadSave()
    this.audio.muted = this.save.muted
    this.ui.setMuted(this.save.muted)
    this.resize()
    window.addEventListener('resize', () => this.resize())
    this.bindUi()
    for (let i = 0; i < 48; i++) {
      this.fireflies.push({ x: Math.random(), y: Math.random(), p: Math.random() * TAU, s: 0.4 + Math.random() })
    }
    this.ui.show('title')
    this.last = performance.now()
    requestAnimationFrame((t) => this.frame(t))
  }

  private bindUi(): void {
    const unlock = () => {
      this.audio.unlock()
      this.audio.startAmbient()
    }
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })

    document.getElementById('btn-enter')?.addEventListener('click', () => {
      this.audio.ui()
      this.openCamp()
    })
    document.getElementById('btn-run')?.addEventListener('click', () => this.startRun())
    document.getElementById('btn-pause')?.addEventListener('click', () => this.togglePause())
    document.getElementById('btn-resume')?.addEventListener('click', () => this.togglePause())
    document.getElementById('btn-abandon')?.addEventListener('click', () => this.finishRun(false))
    document.getElementById('btn-bank')?.addEventListener('click', () => this.finishRun(true))
    document.getElementById('btn-stay')?.addEventListener('click', () => this.stayAboard())
    document.getElementById('btn-camp')?.addEventListener('click', () => this.openCamp())
    document.getElementById('btn-reroll')?.addEventListener('click', () => this.rerollDraft())
    const mute = () => this.toggleMute()
    document.getElementById('btn-mute')?.addEventListener('click', mute)
    document.getElementById('mute-float')?.addEventListener('click', mute)
    document.getElementById('btn-mute-camp')?.addEventListener('click', mute)

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase()
      if (k === 'escape' || k === 'p') {
        if (this.screen === 'run' || this.screen === 'pause') this.togglePause()
      }
      if (this.screen === 'levelup') {
        if (k === '1' || k === '2' || k === '3') this.pickDraft(Number(k) - 1)
      }
      if (this.screen === 'title' && (k === 'enter' || k === ' ')) this.openCamp()
    })
  }

  private toggleMute(): void {
    this.save.muted = !this.save.muted
    this.audio.setMuted(this.save.muted)
    this.ui.setMuted(this.save.muted)
    writeSave(this.save)
    this.audio.ui()
  }

  private openCamp(): void {
    this.screen = 'camp'
    this.ui.moon(false)
    this.ui.show('camp')
    this.refreshCamp()
  }

  private refreshCamp(): void {
    this.ui.renderCamp(
      this.save,
      (id) => {
        this.save.selected = id
        writeSave(this.save)
        this.audio.ui()
        this.refreshCamp()
      },
      (id) => this.buyChar(id),
      (id) => this.buyMeta(id),
    )
  }

  private buyChar(id: CharId): void {
    const ch = CHARS.find((c) => c.id === id)
    if (!ch) return
    if (this.save.unlocked.includes(id)) return
    if (this.save.gold < ch.cost) {
      this.ui.toast(`Need ${ch.cost} gold to unlock ${ch.name}`)
      this.audio.ui()
      return
    }
    this.save.gold -= ch.cost
    this.save.unlocked.push(id)
    this.save.selected = id
    writeSave(this.save)
    this.audio.gold()
    this.refreshCamp()
  }

  private buyMeta(id: MetaId): void {
    const def = META.find((item) => item.id === id)
    if (!def) return
    const lv = this.save.upgrades[id]
    if (lv >= def.max) {
      this.ui.toast(`${def.name} is already maxed`)
      return
    }
    const cost = metaCost(def, lv)
    if (this.save.gold < cost) {
      this.ui.toast(`Need ${cost} gold for ${def.name}`)
      this.audio.ui()
      return
    }
    this.save.gold -= cost
    this.save.upgrades[id] += 1
    writeSave(this.save)
    this.audio.ui()
    this.refreshCamp()
  }

  private startRun(): void {
    this.audio.ui()
    this.audio.unlock()
    const ch = CHARS.find((c) => c.id === this.save.selected) ?? CHARS[0]
    this.screen = 'run'
    this.ui.show('run')
    this.ui.moon(false)
    this.resetPools()
    this.px = 0
    this.py = 0
    this.pvx = 0
    this.pvy = 0
    this.facing = 1
    this.maxHp = 110 + this.save.upgrades.hp * 15
    this.hp = this.maxHp
    this.invuln = 1
    this.speed = 168 * (1 + this.save.upgrades.speed * 0.05)
    this.level = 1
    this.xp = 0
    this.xpNext = xpForLevel(1)
    this.pickupR = 54 + (ch.id === 'luz' ? 24 : 0)
    this.dmgMul = 1 + this.save.upgrades.damage * 0.08
    this.goldMul = 1 + this.save.upgrades.greed * 0.1
    this.areaMul = ch.id === 'remy' ? 1.15 : 1
    this.cdMul = ch.id === 'mara' ? 0.88 : 1
    this.crit = ch.id === 'hex' ? 0.15 : 0.05
    this.revives = this.save.upgrades.revival
    this.weapons = [{ id: ch.weapon, level: 1, evolved: false, cd: 0.2 }]
    this.weaponSlots = 1
    this.relics = { haste: 0, magnet: 0, tooth: 0, hollow: 0, iron: 0 }
    this.runTime = 0
    this.kills = 0
    this.runGold = 0
    this.multiplier = 1
    this.bloodMoon = 0
    this.spawnAcc = 0
    this.bossAt = 52
    this.nextExtract = EXTRACT_EVERY
    this.extractLeft = 0
    this.boatLive = false
    this.extractPromptCd = 0
    this.combo = 0
    this.levelQueue = 0
    this.vacuum = 0
    this.camX = 0
    this.camY = 0
    this.hitstop = 0
    this.shake = 0
    for (let i = 0; i < 12; i++) this.spawnEnemy(this.rollKind(), true)
    this.ui.banner('THE FLOOD RISES')
  }

  private resetPools(): void {
    this.enemies.length = 0
    this.shots.length = 0
    this.pickups.length = 0
    this.particles.length = 0
    this.floaters.length = 0
    this.novas.length = 0
    this.fields.length = 0
    this.bolts.length = 0
  }

  private togglePause(): void {
    if (this.screen === 'run') {
      this.screen = 'pause'
      this.ui.show('pause')
    } else if (this.screen === 'pause') {
      this.screen = 'run'
      this.ui.show('run')
    }
  }

  private stayAboard(): void {
    this.audio.ui()
    this.screen = 'run'
    this.ui.show('run')
    this.extractPromptCd = 1.4
  }

  private finishRun(extracted: boolean): void {
    const banked = extracted
      ? Math.floor(this.runGold * this.multiplier)
      : Math.floor(this.runGold * this.multiplier * 0.35)
    this.save.gold += banked
    this.save.runs += 1
    if (extracted) this.save.extracts += 1
    this.save.bestTime = Math.max(this.save.bestTime, Math.floor(this.runTime))
    this.save.bestGold = Math.max(this.save.bestGold, banked)
    writeSave(this.save)
    const result: RunResult = {
      extracted,
      time: this.runTime,
      kills: this.kills,
      level: this.level,
      gold: this.runGold,
      banked,
      multiplier: this.multiplier,
    }
    this.screen = 'results'
    this.boatLive = false
    this.extractLeft = 0
    this.ui.moon(false)
    this.ui.results(result)
    this.ui.show('results')
    if (extracted) this.audio.extract()
    else this.audio.hurt()
  }

  private resize(): void {
    this.dpr = Math.min(2, window.devicePixelRatio || 1)
    this.w = window.innerWidth
    this.h = window.innerHeight
    this.ui.canvas.width = Math.floor(this.w * this.dpr)
    this.ui.canvas.height = Math.floor(this.h * this.dpr)
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
  }

  private frame(now: number): void {
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    this.attract += dt
    if (this.screen === 'run') {
      if (this.hitstop > 0) this.hitstop -= dt
      else {
        this.acc += dt * this.timeScale
        const step = 1 / 60
        let guard = 0
        while (this.acc >= step && guard < 4) {
          this.update(step)
          this.acc -= step
          guard++
        }
      }
    } else {
      this.updateAmbient(dt)
    }
    this.render()
    requestAnimationFrame((t) => this.frame(t))
  }

  private updateAmbient(dt: number): void {
    this.camX += Math.cos(this.attract * 0.07) * 18 * dt
    this.camY += Math.sin(this.attract * 0.05) * 14 * dt
    this.updateParticles(dt)
    if (Math.random() < 0.3) {
      this.burst(this.camX + (Math.random() - 0.5) * this.w, this.camY + (Math.random() - 0.5) * this.h, 1, '#e8b84a', 8)
    }
  }

  private update(dt: number): void {
    this.runTime += dt
    this.invuln = Math.max(0, this.invuln - dt)
    this.hurtFlash = Math.max(0, this.hurtFlash - dt)
    this.ui.hurt(this.hurtFlash > 0)
    this.extractPromptCd = Math.max(0, this.extractPromptCd - dt)
    this.vacuum = Math.max(0, this.vacuum - dt)
    this.shake = Math.max(0, this.shake - dt * 8)
    if (this.comboT > 0) {
      this.comboT -= dt
      if (this.comboT <= 0) {
        this.combo = 0
        this.ui.combo('')
      }
    }

    this.movePlayer(dt)
    this.camX = lerp(this.camX, this.px, 1 - Math.pow(0.001, dt))
    this.camY = lerp(this.camY, this.py, 1 - Math.pow(0.001, dt))

    this.tickExtraction(dt)
    this.spawnWave(dt)
    this.updateEnemies(dt)
    this.fireWeapons(dt)
    this.updateShots(dt)
    this.updateNovas(dt)
    this.updateFields(dt)
    this.updatePickups(dt)
    this.updateParticles(dt)
    this.updateFloaters(dt)
    this.updateBolts(dt)
    this.contactDamage()

    if (this.hp <= 0) this.tryReviveOrDie()

    this.ui.hud({
      hp: this.hp,
      maxHp: this.maxHp,
      xp: this.xp,
      xpNext: this.xpNext,
      level: this.level,
      time: this.runTime,
      gold: this.runGold,
      mult: this.multiplier,
      wave: this.waveName(),
      extractLeft: this.extractLeft,
      weapons: this.weapons,
      relics: RELIC_IDS.filter((id) => this.relics[id] > 0).map((id) => ({ id, level: this.relics[id] })),
    })
  }

  private waveName(): string {
    if (this.extractLeft > 0) return 'EXTRACTION WINDOW'
    if (this.bloodMoon >= 2) return 'BLOOD MOON II'
    if (this.bloodMoon >= 1) return 'BLOOD MOON'
    if (this.runTime > 45) return 'RISING TIDE'
    return 'STILL WATER'
  }

  private movePlayer(dt: number): void {
    const axis = this.input.axis()
    const spd = this.speed * (1 + this.relics.haste * 0.08)
    this.pvx = lerp(this.pvx, axis.x * spd, 1 - Math.pow(0.0008, dt))
    this.pvy = lerp(this.pvy, axis.y * spd, 1 - Math.pow(0.0008, dt))
    this.px += this.pvx * dt
    this.py += this.pvy * dt
    if (Math.abs(this.pvx) > 8) this.facing = this.pvx < 0 ? -1 : 1
    if (Math.hypot(this.pvx, this.pvy) > 20 && Math.random() < 0.35) {
      this.burst(this.px, this.py + 10, 1, 'rgba(180,220,200,0.35)', 10)
    }
  }

  private tickExtraction(dt: number): void {
    if (this.boatLive) {
      this.extractLeft -= dt
      const dist = Math.hypot(this.px - this.boatX, this.py - this.boatY)
      if (dist < 46 && this.extractPromptCd <= 0) {
        this.screen = 'extract'
        this.ui.extractCopy(this.runGold, this.multiplier)
        this.ui.show('extract')
        this.audio.extract()
      }
      if (this.extractLeft <= 0) {
        this.boatLive = false
        this.extractLeft = 0
        this.multiplier = Math.min(3, this.multiplier + 1)
        this.bloodMoon += 1
        this.ui.moon(true)
        this.ui.banner(this.bloodMoon > 1 ? 'BLOOD MOON RISES' : 'THE MOON TURNS RED')
        this.audio.boss()
        this.shake = 0.6
        if (this.screen === 'extract') {
          this.screen = 'run'
          this.ui.show('run')
        }
      }
      return
    }
    if (this.runTime >= this.nextExtract) {
      this.nextExtract += EXTRACT_EVERY
      const ang = Math.random() * TAU
      const dist = 260 + Math.random() * 140
      this.boatX = this.px + Math.cos(ang) * dist
      this.boatY = this.py + Math.sin(ang) * dist
      this.boatLive = true
      this.extractLeft = EXTRACT_WINDOW
      this.ui.banner('AIRBOAT FLARE')
      this.audio.extract()
    }
  }

  private spawnWave(dt: number): void {
    const pace = clamp(0.46 - this.runTime * 0.002, 0.09, 0.46) * (this.bloodMoon ? 0.72 : 1)
    this.spawnAcc += dt
    const cap = this.bloodMoon ? 150 : 110
    while (this.spawnAcc >= pace && this.aliveEnemies() < cap) {
      this.spawnAcc -= pace
      const pack = this.runTime < 16 ? 1 : this.runTime > 40 && Math.random() < 0.35 ? 3 : 2
      for (let i = 0; i < pack; i++) this.spawnEnemy(this.rollKind(), false)
    }
    if (this.runTime >= this.bossAt) {
      this.bossAt += 52
      const cycle: EnemyKind[] = ['maw', 'widow', 'colossus']
      this.spawnEnemy(cycle[Math.floor(this.runTime / 52) % 3], false, true)
      this.ui.banner(this.bossTitle(cycle[Math.floor(this.runTime / 52) % 3]))
      this.audio.boss()
      this.shake = 0.5
    }
  }

  private bossTitle(kind: EnemyKind): string {
    if (kind === 'maw') return 'PALE MAW'
    if (kind === 'widow') return 'WIDOW OF THE WILLOW'
    return 'MIRE COLOSSUS'
  }

  private rollKind(): EnemyKind {
    const t = this.runTime
    const r = Math.random()
    if (t < 18) return r < 0.55 ? 'gator' : r < 0.85 ? 'moth' : 'wraith'
    if (t < 50) return r < 0.34 ? 'gator' : r < 0.58 ? 'moth' : r < 0.82 ? 'wraith' : 'brute'
    return r < 0.26 ? 'gator' : r < 0.48 ? 'moth' : r < 0.7 ? 'wraith' : 'brute'
  }

  private aliveEnemies(): number {
    let n = 0
    for (const e of this.enemies) if (e.alive) n++
    return n
  }

  private spawnEnemy(kind: EnemyKind, near: boolean, boss = false): void {
    const ang = Math.random() * TAU
    const dist = near ? 150 + Math.random() * 90 : Math.max(this.w, this.h) * 0.48 + Math.random() * 70
    const scale = 1 + this.runTime / 140 + this.bloodMoon * 0.22
    const stats = this.enemyStats(kind, scale, boss)
    const e = this.enemies.find((x) => !x.alive) ?? this.makeEnemy()
    e.alive = true
    e.id = this.nextId++
    e.kind = kind
    e.x = this.px + Math.cos(ang) * dist
    e.y = this.py + Math.sin(ang) * dist
    e.vx = 0
    e.vy = 0
    e.hp = stats.hp
    e.maxHp = stats.hp
    e.r = stats.r
    e.speed = stats.speed
    e.dmg = stats.dmg
    e.flash = 0
    e.stun = 0
    e.boss = boss || kind === 'maw' || kind === 'widow' || kind === 'colossus'
    e.phase = Math.random() * TAU
    e.touchCd = 0
    e.burnCd = 0
    e.novaHit = 0
    if (!this.enemies.includes(e)) this.enemies.push(e)
  }

  private makeEnemy(): Enemy {
    return {
      alive: false, id: 0, kind: 'gator', x: 0, y: 0, vx: 0, vy: 0, hp: 1, maxHp: 1,
      r: 12, speed: 40, dmg: 8, flash: 0, stun: 0, boss: false, phase: 0, touchCd: 0, burnCd: 0, novaHit: 0,
    }
  }

  private enemyStats(kind: EnemyKind, scale: number, boss: boolean): { hp: number; r: number; speed: number; dmg: number } {
    const table: Record<EnemyKind, { hp: number; r: number; speed: number; dmg: number }> = {
      gator: { hp: 26, r: 18, speed: 48, dmg: 8 },
      wraith: { hp: 15, r: 15, speed: 80, dmg: 7 },
      moth: { hp: 8, r: 10, speed: 94, dmg: 5 },
      brute: { hp: 64, r: 24, speed: 34, dmg: 13 },
      maw: { hp: 340, r: 36, speed: 42, dmg: 15 },
      widow: { hp: 300, r: 30, speed: 54, dmg: 12 },
      colossus: { hp: 460, r: 42, speed: 28, dmg: 18 },
    }
    const s = table[kind]
    const mul = boss ? scale * 1.15 : scale
    return { hp: s.hp * mul, r: s.r, speed: s.speed * (1 + this.bloodMoon * 0.08), dmg: s.dmg * (1 + this.runTime / 180) }
  }

  private rebuildHash(): void {
    this.buckets.clear()
    for (const e of this.enemies) {
      if (!e.alive) continue
      const key = `${Math.floor(e.x / CELL)},${Math.floor(e.y / CELL)}`
      const list = this.buckets.get(key)
      if (list) list.push(e)
      else this.buckets.set(key, [e])
    }
  }

  private near(x: number, y: number, r: number, fn: (e: Enemy) => void): void {
    const minX = Math.floor((x - r) / CELL)
    const maxX = Math.floor((x + r) / CELL)
    const minY = Math.floor((y - r) / CELL)
    const maxY = Math.floor((y + r) / CELL)
    for (let iy = minY; iy <= maxY; iy++) {
      for (let ix = minX; ix <= maxX; ix++) {
        const list = this.buckets.get(`${ix},${iy}`)
        if (!list) continue
        for (const e of list) {
          if (!e.alive) continue
          if (Math.hypot(e.x - x, e.y - y) <= r + e.r) fn(e)
        }
      }
    }
  }

  private nearest(x: number, y: number, max = 520): Enemy | null {
    let best: Enemy | null = null
    let bestD = max
    for (const e of this.enemies) {
      if (!e.alive) continue
      const d = Math.hypot(e.x - x, e.y - y)
      if (d < bestD) {
        bestD = d
        best = e
      }
    }
    return best
  }

  private updateEnemies(dt: number): void {
    this.rebuildHash()
    for (const e of this.enemies) {
      if (!e.alive) continue
      e.flash = Math.max(0, e.flash - dt)
      e.stun = Math.max(0, e.stun - dt)
      e.touchCd = Math.max(0, e.touchCd - dt)
      e.burnCd = Math.max(0, e.burnCd - dt)
      e.phase += dt
      if (e.stun > 0) continue
      const dx = this.px - e.x
      const dy = this.py - e.y
      const dist = Math.hypot(dx, dy) || 1
      let sx = dx / dist
      let sy = dy / dist
      if (e.kind === 'wraith') {
        sx += Math.cos(e.phase * 3) * 0.55
        sy += Math.sin(e.phase * 3) * 0.55
      }
      if (e.kind === 'moth') {
        sx += Math.cos(e.phase * 5 + e.id) * 0.8
        sy += Math.sin(e.phase * 4.2) * 0.8
      }
      if (e.kind === 'maw' && Math.sin(e.phase * 1.4) > 0.72) {
        sx *= 2.1
        sy *= 2.1
      }
      if (e.kind === 'widow' && e.phase % 4 < dt * 2) {
        this.spawnEnemy('moth', true)
      }
      if (e.kind === 'colossus' && Math.sin(e.phase * 0.9) > 0.92 && dist < 90) {
        this.hurtPlayer(e.dmg * 0.7)
        this.shake = 0.4
      }
      const sl = Math.hypot(sx, sy) || 1
      e.vx = (sx / sl) * e.speed
      e.vy = (sy / sl) * e.speed
      // light separation
      this.near(e.x, e.y, e.r + 10, (o) => {
        if (o.id === e.id) return
        const ox = e.x - o.x
        const oy = e.y - o.y
        const d = Math.hypot(ox, oy) || 1
        e.vx += (ox / d) * 18
        e.vy += (oy / d) * 18
      })
      e.x += e.vx * dt
      e.y += e.vy * dt
    }
  }

  private fireWeapons(dt: number): void {
    this.lanternTick -= dt
    this.dronePulse -= dt
    for (const w of this.weapons) {
      w.cd -= dt
      if (w.id === 'lantern') {
        this.tickLantern(w)
        continue
      }
      if (w.cd > 0) continue
      if (w.id === 'revolver') this.fireRevolver(w)
      else if (w.id === 'scatter') this.fireScatter(w)
      else if (w.id === 'voodoo') this.fireVoodoo(w)
      else if (w.id === 'salt') this.fireSalt(w)
      else if (w.id === 'drone') this.fireDrone(w)
    }
  }

  private weaponPower(w: WeaponInst): number {
    return (1 + (w.level - 1) * 0.16) * (w.evolved ? 1.45 : 1) * this.dmgMul * (1 + this.relics.hollow * 0.1)
  }

  private fireRevolver(w: WeaponInst): void {
    const target = this.nearest(this.px, this.py)
    if (!target) {
      w.cd = 0.12
      return
    }
    const count = w.evolved ? 2 : w.level >= 7 ? 2 : 1
    const pierce = w.evolved ? 99 : 2 + Math.floor(w.level / 2)
    const baseAng = Math.atan2(target.y - this.py, target.x - this.px)
    for (let i = 0; i < count; i++) {
      const ang = baseAng + (i - (count - 1) / 2) * 0.08
      this.spawnShot(this.px, this.py, Math.cos(ang) * 460, Math.sin(ang) * 460, 1.1, 16 * this.weaponPower(w), pierce, 4, 40, 'brass', 0, w.evolved)
    }
    w.cd = (w.evolved ? 0.26 : Math.max(0.2, 0.42 - w.level * 0.025)) * this.cdMul
    this.audio.shoot()
    this.burst(this.px + Math.cos(baseAng) * 16, this.py + Math.sin(baseAng) * 16, 4, '#ffe7a3', 40)
  }

  private fireScatter(w: WeaponInst): void {
    const target = this.nearest(this.px, this.py, 280)
    if (!target) {
      w.cd = 0.15
      return
    }
    const pellets = w.evolved ? 10 : 5 + Math.floor(w.level / 2)
    const spread = (w.evolved ? 0.72 : 0.48) * this.areaMul
    const ang = Math.atan2(target.y - this.py, target.x - this.px)
    const shots = w.evolved ? 2 : 1
    for (let s = 0; s < shots; s++) {
      for (let i = 0; i < pellets; i++) {
        const a = ang + (i / (pellets - 1) - 0.5) * spread + (Math.random() - 0.5) * 0.05
        const spd = 340 + Math.random() * 50
        this.spawnShot(this.px, this.py, Math.cos(a) * spd, Math.sin(a) * spd, 0.28, 9 * this.weaponPower(w), 1, 3.5, w.evolved ? 120 : 80, 'pellet', 0, false)
      }
    }
    if (w.evolved) {
      this.near(this.px + Math.cos(ang) * 50, this.py + Math.sin(ang) * 50, 70, (e) => {
        e.stun = Math.max(e.stun, 0.45)
      })
    }
    w.cd = (w.evolved ? 0.62 : Math.max(0.48, 0.92 - w.level * 0.04)) * this.cdMul
    this.audio.scatter()
    this.shake = Math.max(this.shake, 0.22)
  }

  private fireVoodoo(w: WeaponInst): void {
    const first = this.nearest(this.px, this.py, 210 * this.areaMul)
    if (!first) {
      w.cd = 0.12
      return
    }
    const jumps = (w.evolved ? 7 : 2 + Math.floor(w.level / 2))
    const hit = new Set<number>()
    const pts = [{ x: this.px, y: this.py }]
    let current: Enemy | null = first
    let dmg = 16 * this.weaponPower(w)
    for (let i = 0; i < jumps && current; i++) {
      hit.add(current.id)
      pts.push({ x: current.x, y: current.y })
      this.damageEnemy(current, dmg, 20, current.x - this.px, current.y - this.py)
      dmg *= 0.92
      const cx: number = current.x
      const cy: number = current.y
      let next: Enemy | null = null
      let best = 150 * this.areaMul
      for (const e of this.enemies) {
        if (!e.alive || hit.has(e.id)) continue
        const d = Math.hypot(e.x - cx, e.y - cy)
        if (d < best) {
          best = d
          next = e
        }
      }
      current = next
    }
    if (w.evolved && pts.length > 1) {
      const last = pts[pts.length - 1]
      this.near(last.x, last.y, 54, (e) => this.damageEnemy(e, 18 * this.weaponPower(w), 60, e.x - last.x, e.y - last.y))
      this.burst(last.x, last.y, 16, '#d8b4fe', 90)
    }
    this.bolts.push({ pts, life: 0.14 })
    w.cd = (w.evolved ? 0.48 : Math.max(0.42, 0.82 - w.level * 0.04)) * this.cdMul
    this.audio.zap()
  }

  private fireSalt(w: WeaponInst): void {
    const max = (70 + w.level * 8) * this.areaMul * (w.evolved ? 1.25 : 1)
    this.novas.push({ r: 12, max, dmg: 18 * this.weaponPower(w), hit: new Set() })
    if (w.evolved) this.fields.push({ x: this.px, y: this.py, r: max * 0.72, life: 3.2, dmg: 8 * this.weaponPower(w), tick: 0 })
    w.cd = (w.evolved ? 1.5 : Math.max(1.15, 2.15 - w.level * 0.1)) * this.cdMul
    this.audio.nova()
    this.shake = Math.max(this.shake, 0.18)
  }

  private fireDrone(w: WeaponInst): void {
    const count = w.evolved ? 3 : 1 + (w.level >= 5 ? 1 : 0)
    const target = this.nearest(this.px, this.py)
    if (!target) {
      w.cd = 0.2
      return
    }
    for (let i = 0; i < count; i++) {
      const ang = Math.atan2(target.y - this.py, target.x - this.px) + (i - (count - 1) / 2) * 0.4
      this.spawnShot(this.px, this.py, Math.cos(ang) * 180, Math.sin(ang) * 180, 2.4, 12 * this.weaponPower(w), 1, 8, 30, 'drone', w.evolved ? 36 : 0, false)
    }
    w.cd = (w.evolved ? 0.7 : Math.max(0.55, 1.05 - w.level * 0.05)) * this.cdMul
    this.audio.drone()
  }

  private tickLantern(w: WeaponInst): void {
    if (this.lanternTick > 0) return
    this.lanternTick = w.evolved ? 0.16 : 0.22
    const count = w.evolved ? 5 : 2 + Math.floor((w.level - 1) / 2)
    const radius = (48 + w.level * 3) * this.areaMul
    const dmg = 8 * this.weaponPower(w)
    for (let i = 0; i < count; i++) {
      const ang = this.runTime * (w.evolved ? 2.6 : 2.1) + (i * TAU) / count
      const x = this.px + Math.cos(ang) * radius
      const y = this.py + Math.sin(ang) * radius
      this.near(x, y, 16, (e) => {
        if (e.burnCd > 0) return
        e.burnCd = 0.18
        this.damageEnemy(e, dmg, 10, e.x - x, e.y - y)
        if (w.evolved) this.burst(e.x, e.y, 2, '#ffb347', 20)
      })
    }
  }

  private spawnShot(
    x: number, y: number, vx: number, vy: number, life: number, dmg: number, pierce: number,
    r: number, knock: number, kind: Shot['kind'], splash: number, gold: boolean,
  ): void {
    const s = this.shots.find((q) => !q.alive) ?? this.makeShot()
    s.alive = true
    s.x = x
    s.y = y
    s.vx = vx
    s.vy = vy
    s.life = life
    s.dmg = dmg
    s.pierce = pierce
    s.r = r
    s.knock = knock
    s.kind = kind
    s.hit = []
    s.splash = splash
    s.gold = gold
    if (!this.shots.includes(s)) this.shots.push(s)
  }

  private makeShot(): Shot {
    return { alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, dmg: 0, pierce: 0, r: 3, knock: 0, kind: 'brass', hit: [], splash: 0, gold: false }
  }

  private updateShots(dt: number): void {
    for (const s of this.shots) {
      if (!s.alive) continue
      if (s.kind === 'drone') {
        const t = this.nearest(s.x, s.y, 420)
        if (t) {
          const ang = Math.atan2(t.y - s.y, t.x - s.x)
          const spd = 240
          s.vx = lerp(s.vx, Math.cos(ang) * spd, 0.12)
          s.vy = lerp(s.vy, Math.sin(ang) * spd, 0.12)
        }
        if (this.dronePulse <= 0) this.burst(s.x, s.y, 1, '#9be7c4', 8)
      }
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.life -= dt
      if (s.life <= 0) {
        s.alive = false
        continue
      }
      this.near(s.x, s.y, s.r, (e) => {
        if (!s.alive || s.hit.includes(e.id)) return
        s.hit.push(e.id)
        const crit = Math.random() < this.crit + (s.gold ? 0.15 : 0)
        this.damageEnemy(e, s.dmg * (crit ? 2 : 1), s.knock, s.vx, s.vy, crit)
        if (s.splash > 0) {
          this.near(e.x, e.y, s.splash, (o) => {
            if (o.id !== e.id) this.damageEnemy(o, s.dmg * 0.45, 20, o.x - e.x, o.y - e.y)
          })
        }
        s.pierce -= 1
        if (s.pierce <= 0) s.alive = false
      })
    }
    if (this.dronePulse <= 0) this.dronePulse = 0.08
  }

  private updateNovas(dt: number): void {
    for (let i = this.novas.length - 1; i >= 0; i--) {
      const n = this.novas[i]
      n.r += 220 * dt
      this.rebuildHash()
      this.near(this.px, this.py, n.r, (e) => {
        if (n.hit.has(e.id)) return
        if (Math.hypot(e.x - this.px, e.y - this.py) < n.r - 10) return
        n.hit.add(e.id)
        this.damageEnemy(e, n.dmg, 70, e.x - this.px, e.y - this.py)
      })
      if (n.r >= n.max) this.novas.splice(i, 1)
    }
  }

  private updateFields(dt: number): void {
    for (let i = this.fields.length - 1; i >= 0; i--) {
      const f = this.fields[i]
      f.life -= dt
      f.tick -= dt
      if (f.tick <= 0) {
        f.tick = 0.28
        this.near(f.x, f.y, f.r, (e) => this.damageEnemy(e, f.dmg, 8, e.x - f.x, e.y - f.y))
      }
      if (f.life <= 0) this.fields.splice(i, 1)
    }
  }

  private damageEnemy(e: Enemy, dmg: number, knock: number, kx: number, ky: number, crit = false): void {
    if (!e.alive) return
    e.hp -= dmg
    e.flash = 0.08
    const len = Math.hypot(kx, ky) || 1
    e.x += (kx / len) * knock * 0.08
    e.y += (ky / len) * knock * 0.08
    this.floater(e.x, e.y - e.r, String(Math.round(dmg)), crit ? '#fff1c2' : '#f4ead2', crit ? 16 : 12)
    this.audio.hit()
    if (e.hp <= 0) this.killEnemy(e)
  }

  private killEnemy(e: Enemy): void {
    e.alive = false
    this.kills++
    this.combo++
    this.comboT = 1.5
    if (this.combo >= 8) this.ui.combo(`${this.combo} CHAIN`)
    this.audio.kill()
    this.burst(e.x, e.y, e.boss ? 28 : 10, e.boss ? '#e8b84a' : '#7dcea0', e.boss ? 120 : 50)
    const xp = e.boss ? 18 : e.kind === 'brute' ? 4 : e.kind === 'moth' ? 1 : 2
    this.drop(e.x, e.y, 'xp', xp)
    const goldBase = e.boss ? 28 : e.kind === 'brute' ? 4 : e.kind === 'moth' ? 1 : 2
    if (e.boss || e.kind === 'gator' || e.kind === 'brute' || Math.random() < 0.62) {
      this.drop(e.x + 8, e.y, 'gold', Math.max(1, Math.round(goldBase * this.goldMul * (1 + this.relics.tooth * 0.12))))
    }
    if (e.boss) {
      this.drop(e.x, e.y - 10, 'chest', 1)
      this.hitstop = 0.08
      this.shake = 0.55
    } else if (Math.random() < 0.08) {
      this.hitstop = 0.03
    }
  }

  private drop(x: number, y: number, kind: Pickup['kind'], value: number): void {
    const p = this.pickups.find((q) => !q.alive) ?? this.makePickup()
    p.alive = true
    p.x = x
    p.y = y
    p.vx = (Math.random() - 0.5) * 40
    p.vy = (Math.random() - 0.5) * 40
    p.kind = kind
    p.value = value
    p.pulled = false
    if (!this.pickups.includes(p)) this.pickups.push(p)
  }

  private makePickup(): Pickup {
    return { alive: false, x: 0, y: 0, vx: 0, vy: 0, kind: 'xp', value: 1, pulled: false }
  }

  private updatePickups(dt: number): void {
    const reach = this.pickupR * (1 + this.relics.magnet * 0.28)
    for (const p of this.pickups) {
      if (!p.alive) continue
      const dx = this.px - p.x
      const dy = this.py - p.y
      const d = Math.hypot(dx, dy)
      if (d < reach || this.vacuum > 0 || p.kind === 'chest' && d < reach * 1.2) p.pulled = true
      if (p.pulled) {
        const pull = this.vacuum > 0 ? 520 : 280
        p.vx = lerp(p.vx, (dx / (d || 1)) * pull, 0.18)
        p.vy = lerp(p.vy, (dy / (d || 1)) * pull, 0.18)
      } else {
        p.vx *= 0.9
        p.vy *= 0.9
      }
      p.x += p.vx * dt
      p.y += p.vy * dt
      if (d < 16) this.collect(p)
    }
  }

  private collect(p: Pickup): void {
    p.alive = false
    if (p.kind === 'xp') {
      this.xp += p.value
      this.audio.pickup()
      while (this.xp >= this.xpNext) {
        this.xp -= this.xpNext
        this.level++
        this.xpNext = xpForLevel(this.level)
        this.levelQueue++
      }
      if (this.levelQueue > 0 && this.screen === 'run') this.openDraft()
    } else if (p.kind === 'gold') {
      this.runGold += p.value
      this.audio.gold()
    } else {
      this.runGold += Math.round(18 * this.goldMul)
      this.hp = Math.min(this.maxHp, this.hp + 18)
      this.audio.gold()
      this.ui.banner('BOSS CHEST')
      this.levelQueue++
      if (this.screen === 'run') this.openDraft()
    }
  }

  private openDraft(): void {
    this.levelQueue = Math.max(0, this.levelQueue - 1)
    this.rerolls = 1
    this.draft = this.rollDraft()
    this.screen = 'levelup'
    this.vacuum = 0.7
    this.ui.renderDraft(this.draft, this.rerolls, (i) => this.pickDraft(i))
    this.ui.show('levelup')
    this.audio.level()
    this.ui.combo('')
  }

  private rollDraft(): DraftCard[] {
    const pool: DraftCard[] = []
    for (const w of this.weapons) {
      if (w.evolved || w.level >= WEAPON_MAX) continue
      const def = WEAPONS[w.id]
      pool.push({
        kind: 'weapon',
        id: w.id,
        title: def.name,
        body: `${def.blurb} Level ${w.level} → ${w.level + 1}.`,
        tag: 'WEAPON UP',
        hint: w.level + 1 >= WEAPON_MAX ? `Max it, then hold ${RELICS[def.relic].name} to evolve.` : undefined,
      })
    }
    if (this.weaponSlots < MAX_WEAPONS) {
      for (const id of WEAPON_IDS) {
        if (this.weapons.some((w) => w.id === id)) continue
        const def = WEAPONS[id]
        pool.push({ kind: 'weapon', id, title: def.name, body: def.blurb, tag: 'NEW WEAPON', hint: `Evolves with ${RELICS[def.relic].name}.` })
      }
    }
    for (const id of RELIC_IDS) {
      if (this.relics[id] >= RELIC_MAX) continue
      const def = RELICS[id]
      const next = this.relics[id] + 1
      pool.push({
        kind: 'relic',
        id,
        title: def.name,
        body: `${def.blurb} ${this.relics[id] ? `Level ${this.relics[id]} → ${next}.` : 'New relic.'}`,
        tag: this.relics[id] ? 'RELIC UP' : 'NEW RELIC',
      })
    }
    // shuffle
    for (let i = pool.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0
      ;[pool[i], pool[j]] = [pool[j], pool[i]]
    }
    const cards = pool.slice(0, 3)
    while (cards.length < 3) {
      cards.push(cards.length % 2 === 0
        ? { kind: 'heal', id: 'heal', title: 'Bayou Tonic', body: 'Restore 35 health.', tag: 'SUPPLY' }
        : { kind: 'gold', id: 'gold', title: 'Sunken Purse', body: 'Gain 20 Bayou Gold.', tag: 'SUPPLY' })
    }
    return cards
  }

  private rerollDraft(): void {
    if (this.screen !== 'levelup' || this.rerolls <= 0) return
    this.rerolls--
    this.draft = this.rollDraft()
    this.ui.renderDraft(this.draft, this.rerolls, (i) => this.pickDraft(i))
    this.audio.ui()
  }

  private pickDraft(index: number): void {
    if (this.screen !== 'levelup') return
    const card = this.draft[index]
    if (!card) return
    this.applyCard(card)
    this.tryEvolve()
    this.audio.ui()
    if (this.levelQueue > 0) this.openDraft()
    else {
      this.screen = 'run'
      this.ui.show('run')
    }
  }

  private applyCard(card: DraftCard): void {
    if (card.kind === 'weapon') {
      const id = card.id as WeaponId
      const owned = this.weapons.find((w) => w.id === id)
      if (owned) owned.level = Math.min(WEAPON_MAX, owned.level + 1)
      else {
        this.weapons.push({ id, level: 1, evolved: false, cd: 0.2 })
        this.weaponSlots++
      }
    } else if (card.kind === 'relic') {
      const id = card.id as RelicId
      this.relics[id] = Math.min(RELIC_MAX, this.relics[id] + 1)
      if (id === 'iron') {
        this.maxHp += 14
        this.hp += 14
      }
      if (id === 'magnet') this.pickupR += 8
    } else if (card.kind === 'heal') {
      this.hp = Math.min(this.maxHp, this.hp + 35)
    } else {
      this.runGold += 20
    }
  }

  private tryEvolve(): void {
    for (const w of this.weapons) {
      if (w.evolved || w.level < WEAPON_MAX) continue
      const relic = WEAPONS[w.id].relic
      if (this.relics[relic] <= 0) continue
      w.evolved = true
      this.ui.banner(WEAPONS[w.id].evolveName.toUpperCase())
      this.audio.evolve()
      this.shake = 0.4
    }
  }

  private contactDamage(): void {
    if (this.invuln > 0) return
    for (const e of this.enemies) {
      if (!e.alive) continue
      if (Math.hypot(e.x - this.px, e.y - this.py) < e.r + 12) {
        this.hurtPlayer(e.dmg * 0.72)
        const dx = e.x - this.px
        const dy = e.y - this.py
        const len = Math.hypot(dx, dy) || 1
        e.x += (dx / len) * 28
        e.y += (dy / len) * 28
        break
      }
    }
  }

  private hurtPlayer(amount: number): void {
    if (this.invuln > 0) return
    const reduced = amount * (1 - this.relics.iron * 0.04)
    this.hp -= reduced
    this.invuln = 1.05
    this.hurtFlash = 0.18
    this.shake = Math.max(this.shake, 0.28)
    this.audio.hurt()
    this.floater(this.px, this.py - 20, `-${Math.round(reduced)}`, '#ff8a7a', 14)
  }

  private tryReviveOrDie(): void {
    if (this.revives > 0) {
      this.revives--
      this.hp = this.maxHp * 0.5
      this.invuln = 1.6
      this.audio.revive()
      this.ui.banner('RISE AGAIN')
      this.near(this.px, this.py, 120, (e) => {
        e.x += (e.x - this.px) * 0.4
        e.y += (e.y - this.py) * 0.4
        this.damageEnemy(e, 30, 80, e.x - this.px, e.y - this.py)
      })
      return
    }
    this.hp = 0
    this.finishRun(false)
  }

  private burst(x: number, y: number, n: number, color: string, speed: number): void {
    for (let i = 0; i < n; i++) {
      if (this.particles.length > 420 && this.particles.every((p) => p.alive)) break
      const p = this.particles.find((q) => !q.alive) ?? this.makeParticle()
      const ang = Math.random() * TAU
      const spd = Math.random() * speed
      p.alive = true
      p.x = x
      p.y = y
      p.vx = Math.cos(ang) * spd
      p.vy = Math.sin(ang) * spd
      p.life = 0.25 + Math.random() * 0.35
      p.max = p.life
      p.size = 1.5 + Math.random() * 2.5
      p.color = color
      if (!this.particles.includes(p)) this.particles.push(p)
    }
  }

  private makeParticle(): Particle {
    return { alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 2, color: '#fff' }
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (!p.alive) continue
      p.life -= dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vx *= 0.96
      p.vy *= 0.96
      if (p.life <= 0) p.alive = false
    }
  }

  private floater(x: number, y: number, text: string, color: string, size: number): void {
    const f = this.floaters.find((q) => !q.alive) ?? this.makeFloater()
    f.alive = true
    f.x = x
    f.y = y
    f.life = 0.7
    f.text = text
    f.color = color
    f.size = size
    if (!this.floaters.includes(f)) this.floaters.push(f)
  }

  private makeFloater(): Floater {
    return { alive: false, x: 0, y: 0, life: 0, text: '', color: '#fff', size: 12 }
  }

  private updateFloaters(dt: number): void {
    for (const f of this.floaters) {
      if (!f.alive) continue
      f.life -= dt
      f.y -= 28 * dt
      if (f.life <= 0) f.alive = false
    }
  }

  private updateBolts(dt: number): void {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      this.bolts[i].life -= dt
      if (this.bolts[i].life <= 0) this.bolts.splice(i, 1)
    }
  }

  private render(): void {
    const ctx = this.ctx
    ctx.clearRect(0, 0, this.w, this.h)
    const shakeX = this.shake ? (Math.random() - 0.5) * this.shake * 10 : 0
    const shakeY = this.shake ? (Math.random() - 0.5) * this.shake * 10 : 0
    ctx.save()
    ctx.translate(shakeX, shakeY)
    this.drawWorld()
    if (this.screen !== 'title' && this.screen !== 'camp' && this.screen !== 'results') {
      this.drawFields()
      this.drawPickups()
      this.drawEnemies()
      this.drawPlayer()
      this.drawWeapons()
      this.drawShots()
      this.drawNovas()
      this.drawBolts()
      if (this.boatLive) this.drawBoat()
    } else {
      this.drawAttractLantern()
    }
    this.drawParticles()
    this.drawFireflies()
    this.drawFloaters()
    ctx.restore()
    this.drawLight()
    if (this.boatLive && this.screen === 'run') this.drawExtractArrow()
  }

  private sx(x: number): number {
    return x - this.camX + this.w / 2
  }

  private sy(y: number): number {
    return y - this.camY + this.h / 2
  }

  private drawWorld(): void {
    const ctx = this.ctx
    const g = ctx.createLinearGradient(0, 0, 0, this.h)
    g.addColorStop(0, '#0a1c18')
    g.addColorStop(0.55, '#0d2820')
    g.addColorStop(1, '#102e26')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, this.w, this.h)

    const tile = 110
    const x0 = Math.floor((this.camX - this.w / 2) / tile) - 1
    const y0 = Math.floor((this.camY - this.h / 2) / tile) - 1
    const x1 = x0 + Math.ceil(this.w / tile) + 3
    const y1 = y0 + Math.ceil(this.h / tile) + 3
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const h = hash2(tx, ty)
        const wx = tx * tile
        const wy = ty * tile
        const px = this.sx(wx)
        const py = this.sy(wy)
        ctx.fillStyle = `rgba(${18 + h * 16}, ${58 + h * 20}, ${46 + h * 12}, 0.16)`
        ctx.beginPath()
        ctx.ellipse(px + 40 + h * 24, py + 36, 48 + h * 20, 28 + h * 10, h * 2, 0, TAU)
        ctx.fill()
        if (h > 0.62) {
          ctx.fillStyle = '#1a4a38'
          ctx.beginPath()
          ctx.ellipse(px + 28 + h * 30, py + 48, 20, 11, h * 3, 0, TAU)
          ctx.fill()
          ctx.fillStyle = '#2f7a56'
          ctx.beginPath()
          ctx.ellipse(px + 34 + h * 30, py + 45, 8, 5, 0, 0, TAU)
          ctx.fill()
        }
        if (h < 0.1) {
          ctx.fillStyle = '#102018'
          ctx.fillRect(px + 48, py + 8, 10, 62)
          ctx.beginPath()
          ctx.moveTo(px + 53, py + 4)
          ctx.lineTo(px + 18, py + 40)
          ctx.lineTo(px + 88, py + 36)
          ctx.fill()
          ctx.strokeStyle = 'rgba(40, 70, 52, 0.7)'
          ctx.beginPath()
          ctx.moveTo(px + 53, py + 18)
          ctx.quadraticCurveTo(px + 30, py + 40, px + 36, py + 70)
          ctx.stroke()
        }
        if (h > 0.9) {
          const glow = ctx.createRadialGradient(px + 54, py + 32, 2, px + 54, py + 32, 58)
          glow.addColorStop(0, 'rgba(255, 206, 110, 0.42)')
          glow.addColorStop(1, 'rgba(255, 196, 90, 0)')
          ctx.fillStyle = glow
          ctx.beginPath()
          ctx.arc(px + 54, py + 32, 58, 0, TAU)
          ctx.fill()
          ctx.fillStyle = '#6a4320'
          ctx.fillRect(px + 51, py + 34, 6, 22)
          ctx.fillStyle = '#e8b84a'
          ctx.fillRect(px + 48, py + 28, 12, 10)
          ctx.fillStyle = '#fff3c4'
          ctx.beginPath()
          ctx.arc(px + 54, py + 30, 4, 0, TAU)
          ctx.fill()
        }
      }
    }

    ctx.strokeStyle = 'rgba(120, 180, 160, 0.05)'
    ctx.lineWidth = 1
    for (let i = 0; i < 8; i++) {
      const y = ((this.attract * 12 + i * 70) % (this.h + 40)) - 20
      ctx.beginPath()
      ctx.moveTo(0, y)
      for (let x = 0; x <= this.w; x += 24) {
        ctx.lineTo(x, y + Math.sin(x * 0.02 + this.attract + i) * 4)
      }
      ctx.stroke()
    }
  }

  private drawAttractLantern(): void {
    const ctx = this.ctx
    const x = this.w * 0.5
    const y = this.h * 0.62
    const glow = ctx.createRadialGradient(x, y, 4, x, y, 90)
    glow.addColorStop(0, 'rgba(255, 200, 100, 0.35)')
    glow.addColorStop(1, 'rgba(255, 200, 100, 0)')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(x, y, 90, 0, TAU)
    ctx.fill()
  }

  private drawPlayer(): void {
    const ctx = this.ctx
    const x = this.sx(this.px)
    const y = this.sy(this.py)
    ctx.fillStyle = 'rgba(0,0,0,0.35)'
    ctx.beginPath()
    ctx.ellipse(x, y + 16, 18, 7, 0, 0, TAU)
    ctx.fill()
    const glow = ctx.createRadialGradient(x, y, 4, x, y, 72)
    glow.addColorStop(0, 'rgba(255, 206, 110, 0.4)')
    glow.addColorStop(1, 'rgba(255, 196, 90, 0)')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(x, y, 72, 0, TAU)
    ctx.fill()
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(this.facing * 1.25, 1.25)
    ctx.fillStyle = this.invuln > 0 && Math.floor(this.invuln * 20) % 2 === 0 ? '#f4ead2' : '#245244'
    ctx.beginPath()
    ctx.moveTo(0, -16)
    ctx.lineTo(13, 13)
    ctx.lineTo(-13, 13)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#e8b84a'
    ctx.lineWidth = 1.4
    ctx.stroke()
    ctx.fillStyle = '#e7d3b0'
    ctx.beginPath()
    ctx.arc(0, -12, 6.5, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#1a120c'
    ctx.beginPath()
    ctx.arc(0, -16, 7, Math.PI, TAU)
    ctx.fill()
    ctx.fillStyle = '#e8b84a'
    ctx.fillRect(9, -3, 6, 9)
    ctx.fillStyle = '#fff3c4'
    ctx.beginPath()
    ctx.arc(12, -6, 3.4, 0, TAU)
    ctx.fill()
    ctx.restore()
  }

  private drawEnemies(): void {
    const list = this.enemies.filter((e) => e.alive).sort((a, b) => a.y - b.y)
    for (const e of list) {
      const x = this.sx(e.x)
      const y = this.sy(e.y)
      if (x < -50 || y < -50 || x > this.w + 50 || y > this.h + 50) continue
      const ctx = this.ctx
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(1.28, 1.28)
      if (e.flash > 0) ctx.globalAlpha = 0.7
      ctx.shadowColor = e.boss ? 'rgba(232,184,74,0.7)' : 'rgba(120, 220, 170, 0.35)'
      ctx.shadowBlur = e.boss ? 16 : 8
      if (e.kind === 'gator' || e.kind === 'maw') this.drawGator(e)
      else if (e.kind === 'wraith' || e.kind === 'widow') this.drawWraith(e)
      else if (e.kind === 'moth') this.drawMoth(e)
      else this.drawBrute(e)
      ctx.restore()
      if (e.boss || e.hp < e.maxHp) {
        ctx.fillStyle = 'rgba(0,0,0,0.45)'
        ctx.fillRect(x - 16, y - e.r * 1.28 - 12, 32, 4)
        ctx.fillStyle = e.boss ? '#e8b84a' : '#ff6a4a'
        ctx.fillRect(x - 16, y - e.r * 1.28 - 12, 32 * clamp(e.hp / e.maxHp, 0, 1), 4)
      }
    }
  }

  private drawGator(e: Enemy): void {
    const ctx = this.ctx
    const s = e.boss ? 1.7 : 1
    ctx.scale(s, s)
    ctx.fillStyle = e.boss ? '#5a3a28' : '#243028'
    ctx.beginPath()
    ctx.ellipse(0, 2, 18, 8, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = e.boss ? '#e0b56a' : '#3a4a32'
    ctx.beginPath()
    ctx.ellipse(12, 0, 8, 5, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#e8b84a'
    ctx.fillRect(8, -4, 2, 2)
    ctx.fillRect(12, -4, 2, 2)
    if (e.boss) {
      ctx.strokeStyle = 'rgba(232,184,74,0.7)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(0, 0, 22, 0, TAU)
      ctx.stroke()
    }
  }

  private drawWraith(e: Enemy): void {
    const ctx = this.ctx
    const s = e.boss ? 1.6 : 1
    ctx.scale(s, s)
    ctx.fillStyle = e.boss ? 'rgba(216,180,254,0.95)' : 'rgba(186, 230, 214, 0.92)'
    ctx.beginPath()
    ctx.moveTo(0, -14)
    ctx.quadraticCurveTo(12, -2, 8, 12)
    ctx.quadraticCurveTo(0, 8, -8, 12)
    ctx.quadraticCurveTo(-12, -2, 0, -14)
    ctx.fill()
    ctx.fillStyle = '#0b1612'
    ctx.beginPath()
    ctx.arc(-3, -4, 1.6, 0, TAU)
    ctx.arc(3, -4, 1.6, 0, TAU)
    ctx.fill()
  }

  private drawMoth(e: Enemy): void {
    const ctx = this.ctx
    const flap = Math.sin(e.phase * 16) * 0.4
    ctx.fillStyle = 'rgba(232, 184, 74, 0.85)'
    ctx.beginPath()
    ctx.ellipse(-5, 0, 6, 3 + flap * 3, -0.4, 0, TAU)
    ctx.ellipse(5, 0, 6, 3 + flap * 3, 0.4, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#fff3c4'
    ctx.beginPath()
    ctx.arc(0, 0, 2.2, 0, TAU)
    ctx.fill()
  }

  private drawBrute(e: Enemy): void {
    const ctx = this.ctx
    const s = e.boss ? 1.55 : 1
    ctx.scale(s, s)
    ctx.fillStyle = e.boss ? '#6a4030' : '#355044'
    ctx.beginPath()
    ctx.ellipse(0, 2, 16, 14, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#1a2820'
    ctx.beginPath()
    ctx.arc(0, -10, 8, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#ff6a4a'
    ctx.fillRect(-4, -12, 2, 2)
    ctx.fillRect(2, -12, 2, 2)
  }

  private drawWeapons(): void {
    const lantern = this.weapons.find((w) => w.id === 'lantern')
    if (!lantern) return
    const count = lantern.evolved ? 5 : 2 + Math.floor((lantern.level - 1) / 2)
    const radius = (48 + lantern.level * 3) * this.areaMul
    for (let i = 0; i < count; i++) {
      const ang = this.runTime * (lantern.evolved ? 2.6 : 2.1) + (i * TAU) / count
      const x = this.sx(this.px + Math.cos(ang) * radius)
      const y = this.sy(this.py + Math.sin(ang) * radius)
      const ctx = this.ctx
      const glow = ctx.createRadialGradient(x, y, 1, x, y, 16)
      glow.addColorStop(0, 'rgba(255, 210, 120, 0.9)')
      glow.addColorStop(1, 'rgba(255, 140, 40, 0)')
      ctx.fillStyle = glow
      ctx.beginPath()
      ctx.arc(x, y, 16, 0, TAU)
      ctx.fill()
    }
  }

  private drawShots(): void {
    const ctx = this.ctx
    for (const s of this.shots) {
      if (!s.alive) continue
      const x = this.sx(s.x)
      const y = this.sy(s.y)
      if (s.kind === 'drone') {
        ctx.fillStyle = '#9be7c4'
        ctx.beginPath()
        ctx.ellipse(x, y, 8, 4, Math.atan2(s.vy, s.vx), 0, TAU)
        ctx.fill()
        ctx.fillStyle = '#e8b84a'
        ctx.fillRect(x - 1, y - 1, 2, 2)
      } else if (s.kind === 'pellet') {
        ctx.fillStyle = '#f0d7a2'
        ctx.beginPath()
        ctx.arc(x, y, 2.4, 0, TAU)
        ctx.fill()
      } else {
        ctx.strokeStyle = s.gold ? '#ffe7a3' : '#f4ead2'
        ctx.lineWidth = s.gold ? 3 : 2
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x - s.vx * 0.03, y - s.vy * 0.03)
        ctx.stroke()
      }
    }
  }

  private drawNovas(): void {
    const ctx = this.ctx
    for (const n of this.novas) {
      ctx.strokeStyle = 'rgba(244, 234, 210, 0.8)'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(this.sx(this.px), this.sy(this.py), n.r, 0, TAU)
      ctx.stroke()
    }
  }

  private drawFields(): void {
    const ctx = this.ctx
    for (const f of this.fields) {
      ctx.fillStyle = 'rgba(244, 234, 210, 0.08)'
      ctx.strokeStyle = 'rgba(232, 184, 74, 0.45)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(this.sx(f.x), this.sy(f.y), f.r, 0, TAU)
      ctx.fill()
      ctx.stroke()
    }
  }

  private drawBolts(): void {
    const ctx = this.ctx
    for (const b of this.bolts) {
      ctx.strokeStyle = `rgba(216, 180, 254, ${clamp(b.life * 6, 0, 1)})`
      ctx.lineWidth = 2
      ctx.beginPath()
      b.pts.forEach((p, i) => {
        const x = this.sx(p.x) + (Math.random() - 0.5) * 4
        const y = this.sy(p.y) + (Math.random() - 0.5) * 4
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      })
      ctx.stroke()
    }
  }

  private drawPickups(): void {
    const ctx = this.ctx
    for (const p of this.pickups) {
      if (!p.alive) continue
      const x = this.sx(p.x)
      const y = this.sy(p.y)
      if (p.kind === 'xp') {
        ctx.fillStyle = '#ffd36a'
        ctx.shadowColor = 'rgba(255, 196, 80, 0.8)'
        ctx.shadowBlur = 8
        ctx.beginPath()
        ctx.moveTo(x, y - 7)
        ctx.lineTo(x + 5, y)
        ctx.lineTo(x, y + 7)
        ctx.lineTo(x - 5, y)
        ctx.closePath()
        ctx.fill()
      } else if (p.kind === 'gold') {
        ctx.fillStyle = '#f0c86a'
        ctx.shadowColor = 'rgba(232, 184, 74, 0.8)'
        ctx.shadowBlur = 8
        ctx.beginPath()
        ctx.arc(x, y, 5, 0, TAU)
        ctx.fill()
        ctx.shadowBlur = 0
        ctx.fillStyle = '#fff1c2'
        ctx.fillRect(x - 1, y - 2, 2, 4)
      } else {
        ctx.fillStyle = '#8a5a22'
        ctx.fillRect(x - 8, y - 6, 16, 12)
        ctx.fillStyle = '#e8b84a'
        ctx.fillRect(x - 8, y - 2, 16, 3)
      }
      ctx.shadowBlur = 0
    }
  }

  private drawBoat(): void {
    const ctx = this.ctx
    const x = this.sx(this.boatX)
    const y = this.sy(this.boatY)
    const beam = ctx.createLinearGradient(x, y, x, y - 180)
    beam.addColorStop(0, 'rgba(255, 220, 120, 0.55)')
    beam.addColorStop(1, 'rgba(255, 220, 120, 0)')
    ctx.fillStyle = beam
    ctx.beginPath()
    ctx.moveTo(x - 10, y)
    ctx.lineTo(x + 10, y)
    ctx.lineTo(x + 28, y - 180)
    ctx.lineTo(x - 28, y - 180)
    ctx.fill()
    ctx.fillStyle = '#5a3a22'
    ctx.beginPath()
    ctx.ellipse(x, y, 28, 12, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#c9842a'
    ctx.fillRect(x - 3, y - 22, 6, 16)
    ctx.fillStyle = '#fff3c4'
    ctx.beginPath()
    ctx.arc(x, y - 24, 5, 0, TAU)
    ctx.fill()
  }

  private drawExtractArrow(): void {
    const dx = this.boatX - this.px
    const dy = this.boatY - this.py
    const ang = Math.atan2(dy, dx)
    const margin = 36
    const cx = this.w / 2
    const cy = this.h / 2
    const ax = clamp(cx + Math.cos(ang) * (Math.min(this.w, this.h) * 0.38), margin, this.w - margin)
    const ay = clamp(cy + Math.sin(ang) * (Math.min(this.w, this.h) * 0.38), margin + 40, this.h - margin)
    const ctx = this.ctx
    ctx.save()
    ctx.translate(ax, ay)
    ctx.rotate(ang)
    ctx.fillStyle = '#e8b84a'
    ctx.beginPath()
    ctx.moveTo(12, 0)
    ctx.lineTo(-8, 7)
    ctx.lineTo(-8, -7)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }

  private drawParticles(): void {
    const ctx = this.ctx
    for (const p of this.particles) {
      if (!p.alive) continue
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1)
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(this.sx(p.x), this.sy(p.y), p.size, 0, TAU)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  private drawFireflies(): void {
    const ctx = this.ctx
    for (const f of this.fireflies) {
      const x = ((f.x * this.w + Math.sin(this.attract * f.s + f.p) * 30) % this.w + this.w) % this.w
      const y = ((f.y * this.h + Math.cos(this.attract * f.s * 0.8 + f.p) * 24) % this.h + this.h) % this.h
      const a = 0.25 + Math.sin(this.attract * 3 + f.p) * 0.25
      ctx.fillStyle = `rgba(255, 220, 120, ${a})`
      ctx.beginPath()
      ctx.arc(x, y, 1.6, 0, TAU)
      ctx.fill()
    }
  }

  private drawFloaters(): void {
    const ctx = this.ctx
    ctx.textAlign = 'center'
    ctx.font = '700 12px Outfit, sans-serif'
    for (const f of this.floaters) {
      if (!f.alive) continue
      ctx.globalAlpha = clamp(f.life / 0.7, 0, 1)
      ctx.font = `700 ${f.size}px Outfit, sans-serif`
      ctx.lineWidth = 3
      ctx.strokeStyle = 'rgba(0,0,0,0.65)'
      ctx.strokeText(f.text, this.sx(f.x), this.sy(f.y))
      ctx.fillStyle = f.color
      ctx.fillText(f.text, this.sx(f.x), this.sy(f.y))
    }
    ctx.globalAlpha = 1
  }

  private drawLight(): void {
    const ctx = this.ctx
    const x = this.screen === 'run' || this.screen === 'pause' || this.screen === 'levelup' || this.screen === 'extract'
      ? this.sx(this.px)
      : this.w * 0.5
    const y = this.screen === 'run' || this.screen === 'pause' || this.screen === 'levelup' || this.screen === 'extract'
      ? this.sy(this.py)
      : this.h * 0.62
    const g = ctx.createRadialGradient(x, y, 40, x, y, Math.max(this.w, this.h) * 0.72)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, 'rgba(2, 8, 6, 0.26)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, this.w, this.h)
  }
}
