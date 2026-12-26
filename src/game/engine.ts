import { BayouArt } from './art.ts'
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
  elite: boolean
  telegraph: number
  telegraphKind: 'lane' | 'ring' | 'volley' | 'slam'
  telegraphAng: number
  telegraphX: number
  telegraphY: number
  attackCd: number
  phase: number
  touchCd: number
  burnCd: number
  novaHit: number
  face: number
  dashing: number
}

interface Prop {
  alive: boolean
  kind: 'crate' | 'oil'
  x: number
  y: number
  hp: number
  r: number
}

interface Hazard {
  alive: boolean
  x: number
  y: number
  vx: number
  vy: number
  life: number
  r: number
  dmg: number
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
  private readonly art = new BayouArt()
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
  private dashT = 0
  private dashCd = 0
  private dashX = 1
  private dashY = 0
  private dashHits = new Set<number>()
  private ult = 0
  private ultWave = 0
  private aimAng = 0
  private slowMo = 0
  private muzzle = 0
  private muzzleAng = 0
  private walk = 0
  private readonly trails: { x: number; y: number; life: number }[] = []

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
  private props: Prop[] = []
  private hazards: Hazard[] = []
  private fireflies: { x: number; y: number; p: number; s: number }[] = []
  private propAcc = 0

  private nextId = 1
  private runTime = 0
  private kills = 0
  private runGold = 0
  private multiplier = 1
  private bloodMoon = 0
  private spawnAcc = 0
  private bossAt = 52
  private evoHold = 0
  private trailAcc = 0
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
    for (let i = 0; i < 72; i++) {
      this.fireflies.push({ x: Math.random(), y: Math.random(), p: Math.random() * TAU, s: 0.4 + Math.random() })
    }
    this.ui.show('title')
    this.last = performance.now()
    ;(window as unknown as { lastLight?: Game }).lastLight = this
    requestAnimationFrame((t) => this.frame(t))
  }

  debugState(): {
    px: number
    py: number
    boatLive: boolean
    boatX: number
    boatY: number
    ult: number
    runTime: number
    screen: Screen
    hp: number
    boss: boolean
    telegraph: boolean
  } {
    return {
      px: this.px,
      py: this.py,
      boatLive: this.boatLive,
      boatX: this.boatX,
      boatY: this.boatY,
      ult: this.ult,
      runTime: this.runTime,
      screen: this.screen,
      hp: this.hp,
      boss: Boolean(this.liveBoss()),
      telegraph: this.enemies.some((e) => e.alive && e.telegraph > 0.12),
    }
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
      if (this.screen === 'title' && k === 'enter') this.openCamp()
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
    this.evoHold = 0
    this.trailAcc = 0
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
    this.dashT = 0
    this.dashCd = 0
    this.dashHits.clear()
    this.ult = 18
    this.ultWave = 0
    this.slowMo = 0
    this.timeScale = 1
    this.muzzle = 0
    this.walk = 0
    this.trails.length = 0
    this.props.length = 0
    this.hazards.length = 0
    this.propAcc = 0
    for (let i = 0; i < 18; i++) this.spawnEnemy(this.rollKind(), true)
    for (let i = 0; i < 7; i++) this.spawnProp(i % 3 === 0 ? 'oil' : 'crate', true)
    this.ui.banner('THE FLOOD RISES')
    this.spawnProp('crate', true)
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
    this.props.length = 0
    this.hazards.length = 0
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

    this.dashCd = Math.max(0, this.dashCd - dt)
    this.muzzle = Math.max(0, this.muzzle - dt)
    this.ultWave = Math.max(0, this.ultWave - dt)
    if (this.evoHold > 0) {
      this.evoHold = Math.max(0, this.evoHold - dt)
      if (this.evoHold <= 0 && this.levelQueue > 0 && this.screen === 'run') this.openDraft()
    }
    if (this.slowMo > 0) {
      this.slowMo -= dt
      this.timeScale = this.slowMo > 0 ? 0.32 : 1
    } else this.timeScale = 1
    this.tryDash()
    this.tryUlt()
    this.movePlayer(dt)
    this.tickProps(dt)
    this.updateHazards(dt)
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
      boss: this.liveBoss(),
      dashReady: this.dashCd <= 0,
      ult: this.ult,
    })
  }

  private liveBoss(): { name: string; hp: number; maxHp: number } | null {
    let best: Enemy | null = null
    for (const e of this.enemies) {
      if (e.alive && e.boss && (!best || e.hp > best.hp)) best = e
    }
    if (!best) return null
    return { name: this.bossTitle(best.kind), hp: best.hp, maxHp: best.maxHp }
  }

  private tryDash(): void {
    if (!this.input.consumeDash() || this.dashCd > 0) return
    const axis = this.input.axis()
    let dx = axis.x
    let dy = axis.y
    if (!dx && !dy) dx = this.facing
    const len = Math.hypot(dx, dy) || 1
    this.dashX = dx / len
    this.dashY = dy / len
    this.dashT = 0.18
    this.dashCd = 0.95
    this.trailAcc = 0.028
    this.invuln = Math.max(this.invuln, 0.32)
    this.dashHits.clear()
    this.trails.push({ x: this.px, y: this.py, life: 0.42 })
    this.audio.dash()
    this.burst(this.px, this.py, 14, 'rgba(186, 230, 214, 0.85)', 80)
  }

  private tryUlt(): void {
    if (!this.input.consumeUlt() || this.ult < 100) return
    this.ult = 0
    this.ultWave = 0.55
    this.invuln = Math.max(this.invuln, 0.7)
    this.slowMo = 0.42
    this.timeScale = 0.32
    this.shake = 0.85
    this.hitstop = 0.08
    this.audio.ult()
    this.ui.banner('BAYOU SOLAR FLARE')
    const radius = 230 * this.areaMul
    this.near(this.px, this.py, radius, (e) => {
      this.damageEnemy(e, 42 * this.dmgMul, 140, e.x - this.px, e.y - this.py, true)
    })
    this.smashProps(this.px, this.py, radius, 99)
    this.burst(this.px, this.py, 36, '#ffe7a3', 160)
    this.burst(this.px, this.py, 24, '#fff6d0', 90)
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
    if (this.dashT > 0) {
      this.dashT -= dt
      this.pvx = this.dashX * 560
      this.pvy = this.dashY * 560
      this.trailAcc += dt
      if (this.trailAcc >= 0.028) {
        this.trailAcc = 0
        this.trails.push({ x: this.px, y: this.py, life: 0.42 })
      }
      this.near(this.px, this.py, 28, (e) => {
        if (this.dashHits.has(e.id)) return
        this.dashHits.add(e.id)
        this.damageEnemy(e, 18 * this.dmgMul, 90, this.dashX, this.dashY)
      })
      this.smashProps(this.px, this.py, 26, 2)
    } else {
      this.pvx = lerp(this.pvx, axis.x * spd, 1 - Math.pow(0.00002, dt))
      this.pvy = lerp(this.pvy, axis.y * spd, 1 - Math.pow(0.00002, dt))
    }
    this.px += this.pvx * dt
    this.py += this.pvy * dt
    const aim = this.nearest(this.px, this.py, 520)
    if (aim) this.aimAng = Math.atan2(aim.y - this.py, aim.x - this.px)
    else if (Math.abs(this.pvx) > 8) this.aimAng = this.pvx < 0 ? Math.PI : 0
    if (Math.abs(this.pvx) > 8) this.facing = this.pvx < 0 ? -1 : 1
    else if (aim) this.facing = aim.x < this.px ? -1 : 1
    if (Math.hypot(this.pvx, this.pvy) > 16) this.walk += dt * 10
    for (let i = this.trails.length - 1; i >= 0; i--) {
      this.trails[i].life -= dt
      if (this.trails[i].life <= 0) this.trails.splice(i, 1)
    }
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
    const ramp = this.runTime < 5 ? 0.28 : clamp(0.4 - this.runTime * 0.0024, 0.08, 0.4)
    const pace = ramp * (this.bloodMoon ? 0.7 : 1)
    this.spawnAcc += dt
    const cap = this.bloodMoon ? 160 : 120
    while (this.spawnAcc >= pace && this.aliveEnemies() < cap) {
      this.spawnAcc -= pace
      const pack = this.runTime < 5 ? 3 : this.runTime < 16 ? 2 : this.runTime > 40 && Math.random() < 0.4 ? 4 : 2
      const near = this.runTime < 5
      for (let i = 0; i < pack; i++) this.spawnEnemy(this.rollKind(), near)
      if (this.runTime > 12 && Math.random() < 0.1) this.spawnFormation()
    }
    if (this.runTime >= this.bossAt) {
      const cycle: EnemyKind[] = ['maw', 'widow', 'colossus']
      const bossKind = cycle[Math.floor((this.bossAt - 52) / 52) % 3]
      this.bossAt += 52
      this.spawnEnemy(bossKind, false, true)
      this.ui.banner(this.bossTitle(bossKind))
      this.audio.boss()
      this.shake = 0.5
    }
  }

  private bossTitle(kind: EnemyKind): string {
    if (kind === 'maw') return 'THE GATOR KING'
    if (kind === 'widow') return 'WRAITH MATRIARCH'
    return 'MIRE COLOSSUS'
  }

  private rollKind(): EnemyKind {
    const t = this.runTime
    const r = Math.random()
    if (t < 18) return r < 0.55 ? 'gator' : r < 0.85 ? 'moth' : 'wraith'
    if (t < 50) return r < 0.34 ? 'gator' : r < 0.58 ? 'moth' : r < 0.82 ? 'wraith' : 'brute'
    return r < 0.26 ? 'gator' : r < 0.48 ? 'moth' : r < 0.7 ? 'wraith' : 'brute'
  }

  private spawnFormation(): void {
    const ang = Math.random() * TAU
    const dist = Math.max(this.w, this.h) * 0.46
    const cx = this.px + Math.cos(ang) * dist
    const cy = this.py + Math.sin(ang) * dist
    for (let i = 0; i < 6; i++) {
      const e = this.spawnEnemy(i % 2 === 0 ? 'moth' : 'wraith', false)
      e.x = cx + Math.cos(ang + Math.PI / 2) * (i - 2.5) * 22
      e.y = cy + Math.sin(ang + Math.PI / 2) * (i - 2.5) * 22
    }
  }

  private aliveEnemies(): number {
    let n = 0
    for (const e of this.enemies) if (e.alive) n++
    return n
  }

  private spawnEnemy(kind: EnemyKind, near: boolean, boss = false): Enemy {
    const ang = Math.random() * TAU
    const dist = boss
      ? Math.max(this.w, this.h) * 0.36
      : near ? 150 + Math.random() * 90 : Math.max(this.w, this.h) * 0.48 + Math.random() * 70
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
    e.elite = !e.boss && this.runTime > 16 && Math.random() < 0.11
    e.telegraph = 0
    e.telegraphKind = 'ring'
    e.telegraphAng = 0
    e.telegraphX = 0
    e.telegraphY = 0
    e.attackCd = 1.2 + Math.random()
    e.phase = Math.random() * TAU
    e.touchCd = 0
    e.burnCd = 0
    e.novaHit = 0
    e.face = 1
    e.dashing = 0
    if (e.elite) {
      e.hp *= 2.3
      e.maxHp = e.hp
      e.r *= 1.18
      e.dmg *= 1.15
    }
    if (!this.enemies.includes(e)) this.enemies.push(e)
    return e
  }

  private makeEnemy(): Enemy {
    return {
      alive: false, id: 0, kind: 'gator', x: 0, y: 0, vx: 0, vy: 0, hp: 1, maxHp: 1,
      r: 12, speed: 40, dmg: 8, flash: 0, stun: 0, boss: false, elite: false, telegraph: 0, telegraphKind: 'ring', telegraphAng: 0, telegraphX: 0, telegraphY: 0, attackCd: 1, phase: 0, touchCd: 0, burnCd: 0, novaHit: 0, face: 1, dashing: 0,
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
      e.telegraph = Math.max(0, e.telegraph - dt)
      e.attackCd = Math.max(0, e.attackCd - dt)
      e.dashing = Math.max(0, e.dashing - dt)
      if (e.stun > 0) continue
      const dx = this.px - e.x
      const dy = this.py - e.y
      const dist = Math.hypot(dx, dy) || 1
      let sx = dx / dist
      let sy = dy / dist
      e.face = sx < 0 ? -1 : 1
      if (e.kind === 'wraith') {
        sx += Math.cos(e.phase * 3) * 0.55
        sy += Math.sin(e.phase * 3) * 0.55
      }
      if (e.kind === 'moth') {
        sx += Math.cos(e.phase * 5 + e.id) * 0.8
        sy += Math.sin(e.phase * 4.2) * 0.8
      }
      this.tickSpecialAttack(e, dist, sx, sy)
      if (e.dashing > 0) {
        sx = Math.cos(e.telegraphAng) * 3.2
        sy = Math.sin(e.telegraphAng) * 3.2
      }
      const sl = Math.hypot(sx, sy) || 1
      const rooted = e.telegraph > 0.05 && e.dashing <= 0
      e.vx = (sx / sl) * e.speed * (rooted ? 0.12 : 1)
      e.vy = (sy / sl) * e.speed * (rooted ? 0.12 : 1)
      // light separation
      this.near(e.x, e.y, e.r + 10, (o) => {
        if (o.id === e.id) return
        const ox = e.x - o.x
        const oy = e.y - o.y
        const d = Math.hypot(ox, oy) || 1
        e.vx += (ox / d) * 34
        e.vy += (oy / d) * 34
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
    this.muzzle = 0.08
    this.muzzleAng = baseAng
    this.burst(this.px + Math.cos(baseAng) * 18, this.py + Math.sin(baseAng) * 18, w.evolved ? 10 : 6, '#ffe7a3', 70)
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
    this.shake = Math.max(this.shake, 0.28)
    this.burst(this.px + Math.cos(ang) * 22, this.py + Math.sin(ang) * 22, 12, '#ffb347', 90)
    this.burst(this.px, this.py + 8, 6, 'rgba(180,160,120,0.7)', 40)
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
    if ((w.evolved || w.level >= 6) && pts.length > 1) {
      const last = pts[pts.length - 1]
      const blast = w.evolved ? 64 : 42
      this.near(last.x, last.y, blast, (e) => this.damageEnemy(e, 18 * this.weaponPower(w), 60, e.x - last.x, e.y - last.y))
      this.burst(last.x, last.y, w.evolved ? 20 : 12, '#d8b4fe', 90)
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
      this.smashProps(x, y, 16, 1)
      this.near(x, y, 16, (e) => {
        if (e.burnCd > 0) return
        e.burnCd = 0.18
        this.damageEnemy(e, dmg, 10, e.x - x, e.y - y)
        this.burst(e.x, e.y, w.evolved || w.level >= 5 ? 4 : 1, w.evolved ? '#ffd27a' : '#ffb347', w.evolved ? 32 : 18)
        if (w.evolved && this.fields.length < 18) this.fields.push({ x, y, r: 22, life: 0.45, dmg: 4 * this.weaponPower(w), tick: 0 })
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
      this.smashProps(s.x, s.y, s.r + 8, 1)
      this.near(s.x, s.y, s.r, (e) => {
        if (!s.alive || s.hit.includes(e.id)) return
        s.hit.push(e.id)
        const crit = Math.random() < this.crit + (s.gold ? 0.15 : 0)
        this.damageEnemy(e, s.dmg * (crit ? 2 : 1), s.knock, s.vx, s.vy, crit)
        this.smashProps(s.x, s.y, s.r + 10, 1)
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
        this.smashProps(this.px, this.py, n.r, 1)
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
    e.x += (kx / len) * knock * 0.14
    e.y += (ky / len) * knock * 0.14
    if (crit || e.boss || e.elite || Math.random() < 0.34) {
      this.floater(e.x, e.y - e.r, crit ? `${Math.round(dmg)}!` : String(Math.round(dmg)), crit ? '#fff1c2' : '#f4ead2', crit ? 18 : 12)
    }
    if (crit) this.audio.crit()
    else this.audio.hit()
    if (crit) this.burst(e.x, e.y, 5, '#fff1c2', 50)
    if (e.hp <= 0) this.killEnemy(e)
  }

  private killEnemy(e: Enemy): void {
    e.alive = false
    this.kills++
    this.combo++
    this.comboT = 1.5
    if (this.combo >= 8) this.ui.combo(`${this.combo} CHAIN`)
    this.audio.kill()
    this.ult = Math.min(100, this.ult + (e.boss ? 22 : e.elite ? 10 : 3))
    this.burst(e.x, e.y, e.boss ? 40 : e.elite ? 20 : 14, '#ffffff', e.boss ? 110 : 70)
    this.burst(e.x, e.y, e.boss ? 32 : 12, e.boss ? '#e8b84a' : '#c45a3a', e.boss ? 140 : 60)
    this.burst(e.x, e.y, e.boss ? 18 : 8, '#7dcea0', 50)
    const xp = e.boss ? 18 : e.kind === 'brute' ? 4 : e.kind === 'moth' ? 1 : 2
    this.drop(e.x, e.y, 'xp', xp)
    const goldBase = e.boss ? 28 : e.kind === 'brute' ? 4 : e.kind === 'moth' ? 1 : 2
    if (e.boss || e.kind === 'gator' || e.kind === 'brute' || Math.random() < 0.62) {
      this.drop(e.x + 8, e.y, 'gold', Math.max(1, Math.round(goldBase * this.goldMul * (1 + this.relics.tooth * 0.12))))
    }
    if (e.boss || e.elite) {
      this.drop(e.x, e.y - 10, 'chest', e.boss ? 2 : 1)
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
      if (this.levelQueue > 0 && this.screen === 'run' && this.evoHold <= 0) this.openDraft()
    } else if (p.kind === 'gold') {
      this.runGold += p.value
      this.audio.gold()
    } else {
      this.runGold += Math.round((p.value > 1 ? 36 : 18) * this.goldMul)
      this.hp = Math.min(this.maxHp, this.hp + 22)
      this.audio.gold()
      this.ui.banner(p.value > 1 ? 'TREASURE BURST!' : 'ELITE CHEST')
      this.burst(this.px, this.py, 28, '#ffe7a3', 120)
      this.shake = 0.45
      this.hitstop = 0.06
      this.audio.chest()
      for (let i = 0; i < (p.value > 1 ? 8 : 5); i++) {
        this.drop(this.px + (Math.random() - 0.5) * 50, this.py + (Math.random() - 0.5) * 50, i % 2 ? 'gold' : 'xp', 2)
      }
      this.levelQueue += p.value > 1 ? 3 : 2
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
        hint: this.relics[def.relic] > 0 && w.level >= WEAPON_MAX - 1
          ? `Evolution ready: max ${def.name} with ${RELICS[def.relic].name} to unlock ${def.evolveName}.`
          : `Synergy: ${RELICS[def.relic].name} evolves this into ${def.evolveName}.`,
      })
    }
    if (this.weaponSlots < MAX_WEAPONS) {
      for (const id of WEAPON_IDS) {
        if (this.weapons.some((w) => w.id === id)) continue
        const def = WEAPONS[id]
        pool.push({ kind: 'weapon', id, title: def.name, body: def.blurb, tag: 'NEW WEAPON', hint: `Synergy: ${RELICS[def.relic].name} → ${def.evolveName}.` })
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
        hint: this.weapons.some((w) => WEAPONS[w.id].relic === id)
          ? `Pairs with ${WEAPONS[this.weapons.find((w) => WEAPONS[w.id].relic === id)!.id].name} for its final form.`
          : 'Pairs with a maxed weapon to unlock its final form.',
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
    const evolved = this.tryEvolve()
    this.audio.ui()
    if (evolved) {
      this.evoHold = 1.25
      this.screen = 'run'
      this.ui.show('run')
    } else if (this.levelQueue > 0) this.openDraft()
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

  private tickSpecialAttack(e: Enemy, dist: number, sx: number, sy: number): void {
    const special = e.boss || e.elite
    if (!special) return
    if (e.telegraph > 0 && e.telegraph <= 0.04) {
      if (e.telegraphKind === 'lane') {
        e.dashing = 0.28
        if (this.laneHitsPlayer(e, 38)) this.hurtPlayer(e.dmg)
      } else if (e.telegraphKind === 'ring' || e.telegraphKind === 'slam') {
        const radius = e.telegraphKind === 'slam' ? 96 : 64
        const hit = e.telegraphKind === 'slam'
          ? Math.hypot(this.px - e.telegraphX, this.py - e.telegraphY) < radius
          : dist < radius
        if (hit) this.hurtPlayer(e.dmg * 0.85)
        this.burst(e.x, e.y, 16, e.kind === 'widow' ? '#c084fc' : '#ff8a4a', 80)
        this.shake = Math.max(this.shake, 0.28)
      } else if (e.telegraphKind === 'volley') {
        for (let i = -2; i <= 2; i++) {
          const ang = e.telegraphAng + i * 0.18
          this.spawnHazard(e.x, e.y, Math.cos(ang) * 180, Math.sin(ang) * 180, e.dmg * 0.7)
        }
      }
      e.attackCd = e.boss ? 2.4 : 3.4
      if (e.kind === 'widow') this.spawnEnemy('moth', true)
    }
    if (e.attackCd > 0 || e.telegraph > 0) return
    e.telegraphAng = Math.atan2(this.py - e.y, this.px - e.x)
    e.telegraphX = this.px
    e.telegraphY = this.py
    if (e.kind === 'maw' || (e.elite && e.kind === 'gator')) e.telegraphKind = 'lane'
    else if (e.kind === 'widow' || (e.elite && e.kind === 'wraith')) e.telegraphKind = Math.random() < 0.5 ? 'volley' : 'ring'
    else if (e.kind === 'colossus' || e.kind === 'brute') e.telegraphKind = 'slam'
    else e.telegraphKind = 'ring'
    e.telegraph = e.boss ? 1.12 : 0.92
    void sx
    void sy
  }

  private laneHitsPlayer(e: Enemy, width: number): boolean {
    const dx = this.px - e.x
    const dy = this.py - e.y
    const along = dx * Math.cos(e.telegraphAng) + dy * Math.sin(e.telegraphAng)
    const side = Math.abs(-dx * Math.sin(e.telegraphAng) + dy * Math.cos(e.telegraphAng))
    return along > 0 && along < 268 && side < width
  }

  private spawnHazard(x: number, y: number, vx: number, vy: number, dmg: number): void {
    const h = this.hazards.find((q) => !q.alive) ?? { alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, r: 6, dmg: 0 }
    h.alive = true
    h.x = x
    h.y = y
    h.vx = vx
    h.vy = vy
    h.life = 1.6
    h.r = 6
    h.dmg = dmg
    if (!this.hazards.includes(h)) this.hazards.push(h)
  }

  private updateHazards(dt: number): void {
    for (const h of this.hazards) {
      if (!h.alive) continue
      h.x += h.vx * dt
      h.y += h.vy * dt
      h.life -= dt
      if (h.life <= 0) {
        h.alive = false
        continue
      }
      if (Math.hypot(h.x - this.px, h.y - this.py) < h.r + 12) {
        this.hurtPlayer(h.dmg)
        h.alive = false
      }
    }
  }

  private spawnProp(kind: Prop['kind'], near: boolean): void {
    const ang = Math.random() * TAU
    const dist = near ? 70 + Math.random() * 160 : 180 + Math.random() * 220
    const p = this.props.find((q) => !q.alive) ?? { alive: false, kind: 'crate', x: 0, y: 0, hp: 1, r: 16 }
    p.alive = true
    p.kind = kind
    p.x = this.px + Math.cos(ang) * dist
    p.y = this.py + Math.sin(ang) * dist
    p.hp = kind === 'oil' ? 1 : 2
    p.r = kind === 'oil' ? 14 : 18
    if (!this.props.includes(p)) this.props.push(p)
  }

  private tickProps(dt: number): void {
    this.propAcc += dt
    const live = this.props.filter((p) => p.alive).length
    if (this.propAcc > 2.4 && live < 10) {
      this.propAcc = 0
      this.spawnProp(Math.random() < 0.35 ? 'oil' : 'crate', false)
    }
    this.smashProps(this.px, this.py, 18, 2)
  }

  private smashProps(x: number, y: number, r: number, dmg: number): void {
    for (const p of this.props) {
      if (!p.alive) continue
      if (Math.hypot(p.x - x, p.y - y) > r + p.r) continue
      p.hp -= dmg
      if (p.hp > 0) {
        this.burst(p.x, p.y, 4, '#c4924a', 30)
        continue
      }
      p.alive = false
      this.audio.smash()
      if (p.kind === 'oil') {
        this.burst(p.x, p.y, 22, '#ffb347', 110)
        this.near(p.x, p.y, 78, (e) => this.damageEnemy(e, 28 * this.dmgMul, 80, e.x - p.x, e.y - p.y))
        this.shake = Math.max(this.shake, 0.3)
        this.floater(p.x, p.y - 16, 'FIRE BOMB', '#ffb347', 14)
        if (this.ultWave <= 0) this.ui.banner('FIRE BOMB')
      } else {
        const roll = Math.random()
        if (roll < 0.28) {
          this.hp = Math.min(this.maxHp, this.hp + 28)
          this.floater(p.x, p.y - 16, 'GUMBO', '#9be7c4', 14)
          if (this.ultWave <= 0) this.ui.banner('HEALING GUMBO')
        } else if (roll < 0.55) {
          this.runGold += Math.round(22 * this.goldMul)
          this.floater(p.x, p.y - 16, 'JACKPOT', '#ffe7a3', 14)
          this.audio.gold()
          if (this.ultWave <= 0) this.ui.banner('GOLD JACKPOT')
        } else if (roll < 0.8) {
          this.vacuum = 2.6
          this.floater(p.x, p.y - 16, 'MAGNET', '#d8b4fe', 14)
          if (this.ultWave <= 0) this.ui.banner('XP MAGNET VORTEX')
        } else {
          this.near(p.x, p.y, 160, (e) => this.damageEnemy(e, 36 * this.dmgMul, 100, e.x - p.x, e.y - p.y))
          this.burst(p.x, p.y, 26, '#ff8a4a', 130)
          this.floater(p.x, p.y - 16, 'FIRE BOMB', '#ffb347', 14)
          if (this.ultWave <= 0) this.ui.banner('FIRE BOMB')
          this.shake = 0.4
        }
        this.burst(p.x, p.y, 12, '#c4924a', 70)
      }
    }
  }

  private tryEvolve(): boolean {
    let evolved = false
    for (const w of this.weapons) {
      if (w.evolved || w.level < WEAPON_MAX) continue
      const relic = WEAPONS[w.id].relic
      if (this.relics[relic] <= 0) continue
      w.evolved = true
      evolved = true
      this.ui.banner(`EVOLUTION UNLOCKED! ${WEAPONS[w.id].evolveName.toUpperCase()}`)
      this.audio.evolve()
      this.shake = 0.55
      this.burst(this.px, this.py, 30, '#f3e8ff', 120)
      this.slowMo = 0.28
    }
    return evolved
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
      this.drawProps()
      this.drawPickups()
      this.drawHazards()
      this.drawEnemies()
      this.drawTelegraphs()
      this.drawDashTrails()
      this.drawPlayer()
      this.drawMuzzle()
      this.drawWeapons()
      this.drawShots()
      this.drawNovas()
      this.drawUlt()
      this.drawBolts()
      if (this.boatLive) this.drawBoat()
    } else {
      this.drawAttractLantern()
    }
    this.drawParticles()
    this.drawMist()
    this.drawFireflies()
    this.drawFloaters()
    ctx.restore()
    this.drawLight()
    if (this.screen === 'run') this.drawBossArrow()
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
    const moon = this.bloodMoon > 0
    const water = moon ? this.art.waterMoon : this.art.water
    const tile = 512
    const x0 = Math.floor((this.camX - this.w / 2) / tile) - 1
    const y0 = Math.floor((this.camY - this.h / 2) / tile) - 1
    const x1 = x0 + Math.ceil(this.w / tile) + 3
    const y1 = y0 + Math.ceil(this.h / tile) + 3
    const t = this.attract + this.runTime
    ctx.fillStyle = moon ? '#2a1218' : '#08241f'
    ctx.fillRect(0, 0, this.w, this.h)
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const px = this.sx(tx * tile)
        const py = this.sy(ty * tile)
        ctx.drawImage(water, px - 0.5, py - 0.5, tile + 1, tile + 1)
      }
    }
    ctx.globalAlpha = 0.38
    const driftX = Math.sin(t * 0.18) * 18
    const driftY = Math.cos(t * 0.14) * 14
    for (let ty = y0 - 1; ty <= y1; ty++) {
      for (let tx = x0 - 1; tx <= x1; tx++) {
        ctx.drawImage(this.art.waterDeep, this.sx(tx * tile + 173 + driftX) - 0.5, this.sy(ty * tile + 91 + driftY) - 0.5, tile + 1, tile + 1)
      }
    }
    ctx.globalAlpha = 1
    const pool = 340
    const p0x = Math.floor((this.camX - this.w / 2) / pool) - 1
    const p0y = Math.floor((this.camY - this.h / 2) / pool) - 1
    const p1x = p0x + Math.ceil(this.w / pool) + 3
    const p1y = p0y + Math.ceil(this.h / pool) + 3
    for (let pyi = p0y; pyi <= p1y; pyi++) {
      for (let pxi = p0x; pxi <= p1x; pxi++) {
        const h = hash2(pxi, pyi)
        if (h < 0.42) continue
        const px = this.sx(pxi * pool + (hash2(pxi + 3, pyi) - 0.5) * 80)
        const py = this.sy(pyi * pool + (hash2(pxi, pyi + 5) - 0.5) * 60)
        ctx.fillStyle = moon ? 'rgba(80, 16, 22, 0.16)' : 'rgba(4, 22, 20, 0.18)'
        ctx.beginPath()
        ctx.ellipse(px, py, 90 + h * 50, 36 + h * 18, h, 0, TAU)
        ctx.fill()
      }
    }

    const mx = this.w * 0.84
    const my = 58
    const moonGlow = ctx.createRadialGradient(mx, my, 2, mx, my, 110)
    moonGlow.addColorStop(0, moon ? 'rgba(255, 92, 70, 0.55)' : 'rgba(226, 236, 214, 0.46)')
    moonGlow.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = moonGlow
    ctx.beginPath()
    ctx.arc(mx, my, 110, 0, TAU)
    ctx.fill()
    ctx.fillStyle = moon ? '#ff8d74' : '#e7f0e2'
    ctx.beginPath()
    ctx.arc(mx, my, 16, 0, TAU)
    ctx.fill()
    ctx.fillStyle = moon ? 'rgba(255, 140, 110, 0.18)' : 'rgba(230, 236, 210, 0.16)'
    ctx.beginPath()
    ctx.ellipse(mx, my + 90, 18, 54, 0, 0, TAU)
    ctx.fill()

    ctx.strokeStyle = moon ? 'rgba(255, 170, 120, 0.05)' : 'rgba(230, 236, 210, 0.055)'
    ctx.lineWidth = 1.2
    for (let i = 0; i < 5; i++) {
      const y = ((this.camY * 0.12 + i * 148 + Math.sin(t * 0.35 + i) * 18) % (this.h + 90)) - 24
      ctx.beginPath()
      ctx.moveTo(0, y)
      for (let x = 0; x <= this.w; x += 36) ctx.lineTo(x, y + Math.sin(x * 0.016 + t * 0.8 + i) * 3.2)
      ctx.stroke()
    }

    const cell = 196
    const c0x = Math.floor((this.camX - this.w / 2) / cell) - 1
    const c0y = Math.floor((this.camY - this.h / 2) / cell) - 1
    const c1x = c0x + Math.ceil(this.w / cell) + 3
    const c1y = c0y + Math.ceil(this.h / cell) + 3
    for (let cy = c0y; cy <= c1y; cy++) {
      for (let cx = c0x; cx <= c1x; cx++) {
        const h = hash2(cx, cy)
        const h2 = hash2(cx + 19, cy - 7)
        const h3 = hash2(cx - 11, cy + 5)
        const ox = (h2 - 0.5) * 70
        const oy = (h3 - 0.5) * 54
        const px = this.sx(cx * cell + ox)
        const py = this.sy(cy * cell + oy)
        if (h > 0.46) {
          ctx.save()
          ctx.translate(px, py)
          ctx.rotate((h3 - 0.5) * 0.5)
          ctx.drawImage(this.art.mud, -84, -54)
          ctx.restore()
        }
        if (h2 > 0.58 && h2 < 0.8) {
          ctx.drawImage(h3 > 0.5 ? this.art.lilyB : this.art.lily, px + 18, py + 8)
          if (h3 > 0.55) ctx.drawImage(this.art.lily, px - 26, py + 26, 58, 42)
        }
        if (h > 0.22 && h < 0.36) {
          ctx.save()
          ctx.translate(px, py + 8)
          ctx.rotate((h - 0.29) * 1.4)
          ctx.drawImage(this.art.plank, -92, -32)
          ctx.restore()
        }
        if (h > 0.36 && h < 0.46) {
          const sway = Math.sin(t * 1.4 + cx) * 3
          ctx.drawImage(this.art.reed, px + sway - 20, py - 70, 48, 90)
        }
        if (h < 0.12) {
          const sway = Math.sin(t * 1.15 + cx * 0.7) * 6
          const tree = h2 > 0.5 ? this.art.cypressB : this.art.cypress
          ctx.drawImage(tree, px + sway - 96, py - 214, 192, 256)
          ctx.strokeStyle = 'rgba(176, 204, 138, 0.62)'
          ctx.lineWidth = 1.7
          for (let m = 0; m < 6; m++) {
            const mx = px + sway - 32 + m * 13
            ctx.beginPath()
            ctx.moveTo(mx, py - 128)
            ctx.quadraticCurveTo(mx + Math.sin(t * 1.6 + m) * 12, py - 74, mx + Math.sin(t * 1.2 + m) * 9, py - 26)
            ctx.stroke()
          }
        }
        if (h > 0.88) {
          const glow = ctx.createRadialGradient(px, py - 20, 4, px, py - 20, 78)
          glow.addColorStop(0, moon ? 'rgba(255, 120, 70, 0.32)' : 'rgba(255, 200, 90, 0.32)')
          glow.addColorStop(1, 'rgba(255, 180, 60, 0)')
          ctx.fillStyle = glow
          ctx.beginPath()
          ctx.arc(px, py - 20, 78, 0, TAU)
          ctx.fill()
          ctx.drawImage(this.art.shrine, px - 50, py - 108)
        }
        if (h > 0.8 && h < 0.88) ctx.drawImage(this.art.totem, px - 36, py - 96)
      }
    }

    const rx = this.sx(this.px)
    const ry = this.sy(this.py)
    ctx.fillStyle = moon ? 'rgba(255, 140, 100, 0.1)' : 'rgba(255, 210, 120, 0.1)'
    ctx.beginPath()
    ctx.ellipse(rx, ry + 36, 46, 12, 0, 0, TAU)
    ctx.fill()
  }

  private drawProps(): void {
    const ctx = this.ctx
    const pulse = 0.55 + Math.sin((this.attract + this.runTime) * 4) * 0.2
    for (const p of this.props) {
      if (!p.alive) continue
      const img = p.kind === 'oil' ? this.art.oil : this.art.crate
      const x = this.sx(p.x)
      const y = this.sy(p.y)
      const glow = ctx.createRadialGradient(x, y, 4, x, y, p.kind === 'oil' ? 42 : 36)
      glow.addColorStop(0, p.kind === 'oil' ? `rgba(255, 140, 50, ${0.35 + pulse * 0.2})` : `rgba(255, 210, 110, ${0.28 + pulse * 0.18})`)
      glow.addColorStop(1, 'rgba(255, 160, 50, 0)')
      ctx.fillStyle = glow
      ctx.beginPath()
      ctx.arc(x, y, p.kind === 'oil' ? 42 : 36, 0, TAU)
      ctx.fill()
      ctx.drawImage(img, x - img.width / 2, y - img.height / 2)
    }
  }

  private drawHazards(): void {
    const ctx = this.ctx
    for (const h of this.hazards) {
      if (!h.alive) continue
      const x = this.sx(h.x)
      const y = this.sy(h.y)
      const glow = ctx.createRadialGradient(x, y, 1, x, y, 12)
      glow.addColorStop(0, 'rgba(255, 180, 220, 0.95)')
      glow.addColorStop(1, 'rgba(192, 80, 180, 0)')
      ctx.fillStyle = glow
      ctx.beginPath()
      ctx.arc(x, y, 12, 0, TAU)
      ctx.fill()
    }
  }

  private drawUlt(): void {
    if (this.ultWave <= 0) return
    const ctx = this.ctx
    const t = 1 - this.ultWave / 0.55
    const r = 40 + t * 230 * this.areaMul
    ctx.strokeStyle = `rgba(255, 231, 163, ${0.95 - t * 0.7})`
    ctx.lineWidth = 10
    ctx.beginPath()
    ctx.arc(this.sx(this.px), this.sy(this.py), r, 0, TAU)
    ctx.stroke()
    ctx.strokeStyle = `rgba(255, 250, 220, ${0.7 - t * 0.55})`
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(this.sx(this.px), this.sy(this.py), Math.max(8, r - 16), 0, TAU)
    ctx.stroke()
    ctx.fillStyle = `rgba(255, 210, 90, ${0.2 - t * 0.14})`
    ctx.fill()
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

  private drawDashTrails(): void {
    const ctx = this.ctx
    const frame = this.art.hunter[Math.floor(this.walk) % this.art.hunter.length]
    for (const trail of this.trails) {
      ctx.globalAlpha = clamp(trail.life / 0.42, 0, 1) * 0.62
      ctx.save()
      ctx.translate(this.sx(trail.x), this.sy(trail.y))
      ctx.scale(this.facing * 1.16, 1.16)
      ctx.filter = 'hue-rotate(165deg) brightness(1.7) saturate(0.55)'
      ctx.drawImage(frame, -frame.width / 2, -frame.height / 2 - 38)
      ctx.restore()
    }
    ctx.globalAlpha = 1
    ctx.filter = 'none'
  }

  private drawPlayer(): void {
    const ctx = this.ctx
    const x = this.sx(this.px)
    const y = this.sy(this.py)
    const bob = Math.sin(this.walk) * 2.4
    const squash = 1 + Math.sin(this.walk * 2) * 0.05
    ctx.fillStyle = 'rgba(0,0,0,0.5)'
    ctx.beginPath()
    ctx.ellipse(x, y + 42, 38, 12, 0, 0, TAU)
    ctx.fill()
    const glow = ctx.createRadialGradient(x, y, 8, x, y, 198)
    glow.addColorStop(0, this.bloodMoon ? 'rgba(255, 120, 80, 0.52)' : 'rgba(255, 210, 120, 0.64)')
    glow.addColorStop(0.45, this.bloodMoon ? 'rgba(180, 40, 40, 0.22)' : 'rgba(255, 176, 70, 0.22)')
    glow.addColorStop(1, 'rgba(255, 196, 90, 0)')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(x, y, 198, 0, TAU)
    ctx.fill()
    const frame = this.art.hunter[Math.floor(this.walk) % this.art.hunter.length]
    const flash = this.invuln > 0 && Math.floor(this.invuln * 18) % 2 === 0
    ctx.save()
    ctx.translate(x, y + bob)
    ctx.scale(this.facing * 1.2, 1.2 * squash)
    ctx.shadowColor = 'rgba(255, 220, 140, 0.55)'
    ctx.shadowBlur = 14
    if (flash) ctx.globalAlpha = 0.55
    ctx.drawImage(frame, -frame.width / 2, -frame.height / 2 - 38)
    ctx.restore()
    const lx = x - this.facing * 46
    const ly = y + 12 + Math.sin(this.walk * 1.4) * 2
    ctx.drawImage(this.art.lantern, lx - 32, ly - 42)
    ctx.save()
    ctx.translate(x + this.facing * 14, y - 2)
    ctx.rotate(this.aimAng)
    ctx.scale(1.08, 1.08)
    ctx.drawImage(this.art.gun, 8, -16)
    ctx.restore()
  }

  private drawMuzzle(): void {
    if (this.muzzle <= 0) return
    const ctx = this.ctx
    const x = this.sx(this.px + Math.cos(this.muzzleAng) * 22)
    const y = this.sy(this.py + Math.sin(this.muzzleAng) * 22)
    const glow = ctx.createRadialGradient(x, y, 1, x, y, 28)
    glow.addColorStop(0, 'rgba(255, 250, 220, 1)')
    glow.addColorStop(0.35, 'rgba(255, 196, 70, 0.85)')
    glow.addColorStop(1, 'rgba(255, 140, 40, 0)')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(x, y, 28, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255, 236, 170, 0.9)'
    ctx.lineWidth = 2
    for (let i = 0; i < 6; i++) {
      const a = this.muzzleAng + (i - 2.5) * 0.28
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + Math.cos(a) * (14 + (i % 2) * 8), y + Math.sin(a) * (14 + (i % 2) * 8))
      ctx.stroke()
    }
  }

  private drawEnemies(): void {
    const list = this.enemies.filter((e) => e.alive).sort((a, b) => a.y - b.y)
    for (const e of list) {
      const x = this.sx(e.x)
      const y = this.sy(e.y)
      if (x < -70 || y < -70 || x > this.w + 70 || y > this.h + 70) continue
      const ctx = this.ctx
      const frames = this.art.enemies[e.kind]
      const img = frames[Math.floor(e.phase * (e.kind === 'moth' ? 14 : 8)) % frames.length]
      const bob = Math.sin(e.phase * 8) * (e.kind === 'moth' ? 5 : e.kind === 'wraith' || e.kind === 'widow' ? 3.2 : 1.6)
      const tail = e.kind === 'gator' || e.kind === 'maw' ? Math.sin(e.phase * 6) * 0.06 : 0
      const scale = e.boss ? 1.38 : e.elite ? 1.12 : 1
      if (e.boss) {
        const aura = ctx.createRadialGradient(x, y, 8, x, y, 92)
        aura.addColorStop(0, 'rgba(255, 196, 90, 0.34)')
        aura.addColorStop(0.55, 'rgba(255, 90, 50, 0.16)')
        aura.addColorStop(1, 'rgba(255, 80, 40, 0)')
        ctx.fillStyle = aura
        ctx.beginPath()
        ctx.arc(x, y, 92, 0, TAU)
        ctx.fill()
      }
      ctx.save()
      ctx.translate(x, y + bob)
      ctx.rotate(tail)
      ctx.scale(e.face * scale, scale)
      ctx.shadowColor = e.boss ? 'rgba(255, 214, 120, 0.95)' : e.elite ? 'rgba(255, 196, 80, 0.7)' : 'rgba(4, 10, 8, 0.85)'
      ctx.shadowBlur = e.boss ? 26 : e.elite ? 12 : 4
      ctx.drawImage(img, -img.width / 2, -img.height / 2)
      if (e.flash > 0) {
        ctx.filter = 'brightness(3.2) saturate(0.15)'
        ctx.globalAlpha = 0.92
        ctx.drawImage(img, -img.width / 2, -img.height / 2)
        ctx.filter = 'none'
        ctx.globalAlpha = 1
      }
      ctx.restore()
      if (!e.boss && (e.elite || e.hp < e.maxHp)) {
        ctx.fillStyle = 'rgba(0,0,0,0.45)'
        ctx.fillRect(x - 16, y - e.r * 1.7 - 16, 32, 4)
        ctx.fillStyle = e.elite ? '#e8b84a' : '#ff6a4a'
        ctx.fillRect(x - 16, y - e.r * 1.7 - 16, 32 * clamp(e.hp / e.maxHp, 0, 1), 4)
      }
    }
  }

  private drawTelegraphs(): void {
    const ctx = this.ctx
    for (const e of this.enemies) {
      if (!e.alive || e.telegraph <= 0) continue
      const pulse = 0.35 + e.telegraph
      if (e.telegraphKind === 'lane') {
        const x = this.sx(e.x)
        const y = this.sy(e.y)
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(e.telegraphAng)
        ctx.fillStyle = `rgba(255, 36, 28, ${0.46 + e.telegraph * 0.24})`
        ctx.fillRect(0, -38, 268, 76)
        ctx.strokeStyle = `rgba(255, 120, 80, ${Math.min(1, pulse + 0.45)})`
        ctx.lineWidth = 5
        ctx.strokeRect(0, -38, 268, 76)
        ctx.fillStyle = `rgba(255, 230, 170, ${0.7 + e.telegraph * 0.22})`
        for (let i = 0; i < 5; i++) {
          const cx = 36 + i * 44
          ctx.beginPath()
          ctx.moveTo(cx + 18, 0)
          ctx.lineTo(cx - 10, -14)
          ctx.lineTo(cx - 10, 14)
          ctx.closePath()
          ctx.fill()
        }
        ctx.restore()
      } else {
        const slam = e.telegraphKind === 'slam'
        const x = this.sx(slam ? e.telegraphX : e.x)
        const y = this.sy(slam ? e.telegraphY : e.y)
        const r = slam ? 96 : e.telegraphKind === 'volley' ? 42 : 64
        const fill = 1.08 - e.telegraph * 0.42
        ctx.fillStyle = `rgba(255, 36, 28, ${0.34 + e.telegraph * 0.18})`
        ctx.beginPath()
        ctx.arc(x, y, r, 0, TAU)
        ctx.fill()
        ctx.strokeStyle = `rgba(255, 110, 70, ${Math.min(1, pulse + 0.45)})`
        ctx.lineWidth = 6
        ctx.beginPath()
        ctx.arc(x, y, r, 0, TAU)
        ctx.stroke()
        ctx.fillStyle = 'rgba(255, 70, 50, 0.28)'
        ctx.beginPath()
        ctx.arc(x, y, r * fill, 0, TAU)
        ctx.fill()
        ctx.strokeStyle = 'rgba(255, 210, 150, 0.7)'
        ctx.lineWidth = 2.4
        ctx.beginPath()
        ctx.arc(x, y, r * 0.72, 0, TAU)
        ctx.stroke()
      }
    }
  }

  private drawWeapons(): void {
    const lantern = this.weapons.find((w) => w.id === 'lantern')
    if (!lantern) return
    const count = lantern.evolved ? 5 : 2 + Math.floor((lantern.level - 1) / 2)
    const radius = (48 + lantern.level * 3) * this.areaMul
    for (let i = 0; i < count; i++) {
      const ang = this.runTime * (lantern.evolved ? 2.6 : 2.1) + (i * TAU) / count
      const wx = this.px + Math.cos(ang) * radius
      const wy = this.py + Math.sin(ang) * radius
      const x = this.sx(wx)
      const y = this.sy(wy)
      const ctx = this.ctx
      ctx.strokeStyle = lantern.evolved ? 'rgba(255, 170, 60, 0.35)' : 'rgba(255, 190, 90, 0.22)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(this.sx(wx - Math.cos(ang - 0.4) * 10), this.sy(wy - Math.sin(ang - 0.4) * 10))
      ctx.stroke()
      const glow = ctx.createRadialGradient(x, y, 1, x, y, lantern.evolved ? 26 : 18)
      glow.addColorStop(0, 'rgba(255, 244, 200, 0.98)')
      glow.addColorStop(0.4, 'rgba(255, 150, 50, 0.78)')
      glow.addColorStop(1, 'rgba(255, 120, 30, 0)')
      ctx.fillStyle = glow
      ctx.beginPath()
      ctx.arc(x, y, lantern.evolved ? 26 : 18, 0, TAU)
      ctx.fill()
      ctx.fillStyle = '#fff4c8'
      ctx.beginPath()
      ctx.arc(x, y, lantern.evolved ? 5 : 3.6, 0, TAU)
      ctx.fill()
      if (lantern.evolved) {
        ctx.strokeStyle = 'rgba(255, 180, 70, 0.45)'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(this.sx(this.px), this.sy(this.py), radius, 0, TAU)
        ctx.stroke()
      }
    }
  }

  private drawShots(): void {
    const ctx = this.ctx
    for (const s of this.shots) {
      if (!s.alive) continue
      const x = this.sx(s.x)
      const y = this.sy(s.y)
      if (s.kind === 'drone') {
        ctx.strokeStyle = 'rgba(120, 255, 210, 0.55)'
        ctx.lineWidth = 2.4
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x - s.vx * 0.12, y - s.vy * 0.12)
        ctx.stroke()
        ctx.strokeStyle = 'rgba(232, 184, 74, 0.55)'
        ctx.beginPath()
        ctx.arc(x, y, 11, 0, TAU)
        ctx.stroke()
        ctx.fillStyle = '#9be7c4'
        ctx.beginPath()
        ctx.ellipse(x, y, 10, 5, Math.atan2(s.vy, s.vx), 0, TAU)
        ctx.fill()
        ctx.fillStyle = '#e8b84a'
        ctx.beginPath()
        ctx.arc(x + Math.cos(Math.atan2(s.vy, s.vx)) * 4, y + Math.sin(Math.atan2(s.vy, s.vx)) * 4, 2.2, 0, TAU)
        ctx.fill()
      } else if (s.kind === 'pellet') {
        ctx.strokeStyle = 'rgba(255, 140, 50, 0.7)'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x - s.vx * 0.03, y - s.vy * 0.03)
        ctx.stroke()
        ctx.fillStyle = '#ffb347'
        ctx.beginPath()
        ctx.arc(x, y, 3.2, 0, TAU)
        ctx.fill()
        ctx.fillStyle = 'rgba(255, 240, 190, 0.9)'
        ctx.beginPath()
        ctx.arc(x, y, 1.5, 0, TAU)
        ctx.fill()
      } else {
        ctx.strokeStyle = s.gold ? '#ffe7a3' : '#f6e7b0'
        ctx.lineWidth = s.gold ? 5.2 : 3.2
        ctx.shadowColor = 'rgba(255, 210, 100, 0.9)'
        ctx.shadowBlur = 14
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x - s.vx * (s.gold ? 0.1 : 0.07), y - s.vy * (s.gold ? 0.1 : 0.07))
        ctx.stroke()
        ctx.shadowBlur = 0
        ctx.fillStyle = '#fff6d0'
        ctx.beginPath()
        ctx.arc(x, y, s.gold ? 3.6 : 2.6, 0, TAU)
        ctx.fill()
      }
    }
  }

  private drawNovas(): void {
    const ctx = this.ctx
    for (const n of this.novas) {
      const x = this.sx(this.px)
      const y = this.sy(this.py)
      ctx.strokeStyle = 'rgba(255, 241, 194, 0.95)'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.arc(x, y, n.r, 0, TAU)
      ctx.stroke()
      ctx.strokeStyle = 'rgba(232, 184, 74, 0.55)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(x, y, Math.max(4, n.r - 10), 0, TAU)
      ctx.stroke()
      ctx.fillStyle = 'rgba(255, 241, 194, 0.08)'
      ctx.beginPath()
      ctx.arc(x, y, n.r, 0, TAU)
      ctx.fill()
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + n.r * 0.03
        const rx = x + Math.cos(a) * n.r
        const ry = y + Math.sin(a) * n.r
        ctx.save()
        ctx.translate(rx, ry)
        ctx.rotate(a)
        ctx.strokeStyle = 'rgba(255, 241, 194, 0.9)'
        ctx.lineWidth = 1.4
        ctx.beginPath()
        ctx.moveTo(-4, 0)
        ctx.lineTo(4, 0)
        ctx.moveTo(0, -4)
        ctx.lineTo(0, 4)
        ctx.stroke()
        ctx.restore()
      }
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
      ctx.strokeStyle = `rgba(232, 200, 255, ${clamp(b.life * 7, 0, 1)})`
      ctx.lineWidth = 3.2
      ctx.shadowColor = 'rgba(192, 132, 252, 0.95)'
      ctx.shadowBlur = 14
      ctx.beginPath()
      b.pts.forEach((p, i) => {
        const x = this.sx(p.x) + (Math.random() - 0.5) * 6
        const y = this.sy(p.y) + (Math.random() - 0.5) * 6
        if (i === 0) ctx.moveTo(x, y)
        else {
          ctx.lineTo((this.sx(b.pts[i - 1].x) + x) / 2 + (Math.random() - 0.5) * 10, (this.sy(b.pts[i - 1].y) + y) / 2)
          ctx.lineTo(x, y)
        }
      })
      ctx.stroke()
      ctx.shadowBlur = 0
    }
  }

  private drawPickups(): void {
    const ctx = this.ctx
    for (const p of this.pickups) {
      if (!p.alive) continue
      const x = this.sx(p.x)
      const y = this.sy(p.y)
      if (p.kind === 'xp') {
        if (p.pulled) {
          ctx.strokeStyle = 'rgba(255, 210, 110, 0.55)'
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.moveTo(x, y)
          const swirl = Math.atan2(p.vy, p.vx) + 0.8
          ctx.quadraticCurveTo(x - p.vx * 0.03 + Math.cos(swirl) * 10, y - p.vy * 0.03 + Math.sin(swirl) * 10, x - p.vx * 0.06, y - p.vy * 0.06)
          ctx.stroke()
        }
        ctx.fillStyle = '#ffd36a'
        ctx.shadowColor = 'rgba(255, 196, 80, 0.9)'
        ctx.shadowBlur = 10
        ctx.beginPath()
        ctx.moveTo(x, y - 8)
        ctx.lineTo(x + 6, y)
        ctx.lineTo(x, y + 8)
        ctx.lineTo(x - 6, y)
        ctx.closePath()
        ctx.fill()
        ctx.fillStyle = '#fff6d0'
        ctx.beginPath()
        ctx.arc(x, y, 1.8, 0, TAU)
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
        const chestGlow = ctx.createRadialGradient(x, y, 2, x, y, 28)
        chestGlow.addColorStop(0, 'rgba(255, 210, 110, 0.55)')
        chestGlow.addColorStop(1, 'rgba(255, 180, 60, 0)')
        ctx.fillStyle = chestGlow
        ctx.beginPath()
        ctx.arc(x, y, 28, 0, TAU)
        ctx.fill()
        ctx.drawImage(this.art.chest, x - 28, y - 24)
      }
      ctx.shadowBlur = 0
    }
  }

  private drawBoat(): void {
    const ctx = this.ctx
    const x = this.sx(this.boatX)
    const y = this.sy(this.boatY)
    const sweep = Math.sin(this.runTime * 1.6) * 0.55
    ctx.save()
    ctx.translate(x, y - 18)
    ctx.rotate(sweep)
    const beam = ctx.createLinearGradient(0, 0, 0, -260)
    beam.addColorStop(0, 'rgba(255, 236, 170, 0.55)')
    beam.addColorStop(1, 'rgba(255, 220, 120, 0)')
    ctx.fillStyle = beam
    ctx.beginPath()
    ctx.moveTo(-10, 0)
    ctx.lineTo(10, 0)
    ctx.lineTo(62, -260)
    ctx.lineTo(-62, -260)
    ctx.fill()
    ctx.restore()
    for (let i = 0; i < 8; i++) {
      const puff = (this.runTime * 34 + i * 16) % 120
      ctx.fillStyle = `rgba(255, 150, 60, ${0.34 - puff / 420})`
      ctx.beginPath()
      ctx.arc(x + Math.sin(this.runTime * 3 + i) * 8, y - 30 - puff, 9 + puff * 0.1, 0, TAU)
      ctx.fill()
      ctx.fillStyle = `rgba(80, 70, 60, ${0.18 - puff / 800})`
      ctx.beginPath()
      ctx.arc(x + Math.cos(this.runTime * 2 + i) * 10, y - 48 - puff * 0.8, 12 + puff * 0.08, 0, TAU)
      ctx.fill()
    }
    ctx.drawImage(this.art.boat, x - 74, y - 48)
  }

  private drawExtractArrow(): void {
    this.drawEdgeArrow(this.boatX, this.boatY, '#e8b84a')
  }

  private drawBossArrow(): void {
    let boss: Enemy | null = null
    for (const e of this.enemies) {
      if (e.alive && e.boss) {
        boss = e
        break
      }
    }
    if (!boss) return
    const x = this.sx(boss.x)
    const y = this.sy(boss.y)
    if (x > 40 && y > 70 && x < this.w - 40 && y < this.h - 40) return
    this.drawEdgeArrow(boss.x, boss.y, '#ff6a4a')
  }

  private drawEdgeArrow(tx: number, ty: number, color: string): void {
    const dx = tx - this.px
    const dy = ty - this.py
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
    ctx.fillStyle = 'rgba(8, 18, 14, 0.72)'
    ctx.beginPath()
    ctx.arc(0, 0, 16, 0, TAU)
    ctx.fill()
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(12, 0)
    ctx.lineTo(-8, 7)
    ctx.lineTo(-8, -7)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }

  private drawMist(): void {
    const ctx = this.ctx
    const t = this.attract + this.runTime
    for (let i = 0; i < 7; i++) {
      const x = ((t * (14 + i * 3) + i * 170) % (this.w + 180)) - 90
      const y = this.h * (0.28 + (i % 4) * 0.16) + Math.sin(t * 0.45 + i) * 14
      const mist = ctx.createRadialGradient(x, y, 10, x, y, 130)
      mist.addColorStop(0, this.bloodMoon ? 'rgba(140, 40, 50, 0.16)' : 'rgba(186, 220, 200, 0.14)')
      mist.addColorStop(1, 'rgba(170, 210, 190, 0)')
      ctx.fillStyle = mist
      ctx.beginPath()
      ctx.ellipse(x, y, 150, 40, 0, 0, TAU)
      ctx.fill()
    }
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
      const wx = f.x * 1800 + Math.sin((this.attract + this.runTime) * f.s + f.p) * 36
      const wy = f.y * 1400 + Math.cos((this.attract + this.runTime) * f.s * 0.8 + f.p) * 28
      const x = ((this.sx(wx) % (this.w + 40)) + this.w + 40) % (this.w + 40) - 20
      const y = ((this.sy(wy) % (this.h + 40)) + this.h + 40) % (this.h + 40) - 20
      const a = 0.4 + Math.sin(this.attract * 3 + f.p) * 0.32
      const glow = ctx.createRadialGradient(x, y, 0.4, x, y, 9)
      glow.addColorStop(0, `rgba(255, 236, 150, ${Math.max(0.12, a)})`)
      glow.addColorStop(1, 'rgba(255, 210, 100, 0)')
      ctx.fillStyle = glow
      ctx.beginPath()
      ctx.arc(x, y, 9, 0, TAU)
      ctx.fill()
      ctx.fillStyle = `rgba(255, 248, 210, ${Math.max(0.2, a)})`
      ctx.beginPath()
      ctx.arc(x, y, 1.4, 0, TAU)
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
    const warm = ctx.createRadialGradient(x, y, 16, x, y, 190)
    warm.addColorStop(0, this.bloodMoon > 0 ? 'rgba(255, 80, 50, 0.2)' : 'rgba(255, 200, 100, 0.16)')
    warm.addColorStop(1, 'rgba(255, 196, 90, 0)')
    ctx.fillStyle = warm
    ctx.fillRect(0, 0, this.w, this.h)
    if (this.bloodMoon > 0) {
      ctx.fillStyle = 'rgba(120, 12, 24, 0.16)'
      ctx.fillRect(0, 0, this.w, this.h)
    }
    const g = ctx.createRadialGradient(x, y, 92, x, y, Math.max(this.w, this.h) * 0.74)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, this.bloodMoon > 0 ? 'rgba(48, 4, 12, 0.62)' : 'rgba(2, 10, 8, 0.52)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, this.w, this.h)
  }
}
