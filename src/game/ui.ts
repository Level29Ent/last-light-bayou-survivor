import { CHARS, META, RELICS, WEAPONS, metaCost } from './data.ts'
import type { CharId, DraftCard, MetaId, RunResult, SaveData, WeaponId } from './types.ts'

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Missing #${id}`)
  return node as T
}

export class Ui {
  readonly canvas = el<HTMLCanvasElement>('game')
  readonly stick = el<HTMLElement>('stick')
  readonly knob = el<HTMLElement>('stick-knob')

  private readonly screens = {
    title: el<HTMLElement>('title'),
    camp: el<HTMLElement>('camp'),
    draft: el<HTMLElement>('draft'),
    extract: el<HTMLElement>('extract'),
    pause: el<HTMLElement>('pause'),
    results: el<HTMLElement>('results'),
  }

  show(name: keyof typeof this.screens | 'run' | 'levelup' | 'none'): void {
    const screen = name === 'levelup' ? 'draft' : name
    for (const [key, node] of Object.entries(this.screens)) {
      node.classList.toggle('hidden', key !== screen)
    }
    const playing = name === 'run' || name === 'pause' || name === 'levelup' || name === 'extract'
    el('hud').classList.toggle('hidden', !playing)
    el('mute-float').classList.toggle('hidden', playing || name === 'camp')
    el('actions').classList.toggle('hidden', name !== 'run')
    if (name !== 'run') {
      el('banner').classList.add('hidden')
      el('combo').classList.add('hidden')
    }
    if (name !== 'camp') el('toast').classList.add('hidden')
  }

  setMuted(muted: boolean): void {
    const label = muted ? '×' : '♪'
    el('btn-mute').textContent = label
    el('mute-float').textContent = label
    el('btn-mute-camp').textContent = label
  }

  toast(text: string): void {
    const node = el('toast')
    node.textContent = text
    node.classList.remove('hidden')
    window.setTimeout(() => node.classList.add('hidden'), 1400)
  }

  banner(text: string): void {
    const node = el('banner')
    node.textContent = text
    node.classList.remove('hidden')
    window.setTimeout(() => node.classList.add('hidden'), 1800)
  }

  combo(text: string): void {
    const node = el('combo')
    node.textContent = text
    node.classList.toggle('hidden', !text)
  }

  hurt(on: boolean): void {
    el('hurt').style.opacity = on ? '1' : '0'
  }

  moon(on: boolean): void {
    el('moon').classList.toggle('on', on)
  }

  hud(state: {
    hp: number
    maxHp: number
    xp: number
    xpNext: number
    level: number
    time: number
    gold: number
    mult: number
    wave: string
    extractLeft: number
    weapons: { id: WeaponId; level: number; evolved: boolean }[]
    relics: { id: string; level: number }[]
    boss: { name: string; hp: number; maxHp: number } | null
    dashReady: boolean
    ult: number
  }): void {
    el('hp-fill').style.width = `${Math.max(0, (state.hp / state.maxHp) * 100)}%`
    el('hp-text').textContent = `${Math.ceil(state.hp)} / ${Math.ceil(state.maxHp)}`
    el('xp-fill').style.width = `${Math.max(0, (state.xp / state.xpNext) * 100)}%`
    el('xp-text').textContent = `LV ${state.level}  ·  XP`
    const m = Math.floor(state.time / 60)
    const s = Math.floor(state.time % 60)
    el('timer').textContent = `${m}:${s.toString().padStart(2, '0')}`
    el('wave-label').textContent = state.wave
    el('run-gold').textContent = String(Math.floor(state.gold))
    el('mult').textContent = `x${state.mult}`
    const banner = el('extract-banner')
    banner.classList.toggle('hidden', state.extractLeft <= 0)
    el('extract-secs').textContent = String(Math.ceil(state.extractLeft))
    const bossBar = el('boss-bar')
    bossBar.classList.toggle('hidden', !state.boss)
    if (state.boss) {
      el('boss-name').textContent = state.boss.name
      el('boss-fill').style.width = `${Math.max(0, (state.boss.hp / state.boss.maxHp) * 100)}%`
    }
    const dash = el<HTMLButtonElement>('btn-dash')
    dash.disabled = !state.dashReady
    el('ult-fill').style.width = `${Math.max(0, Math.min(100, state.ult))}%`
    el('ult-text').textContent = state.ult >= 100 ? 'ULT READY' : `ULT ${Math.floor(state.ult)}%`
    const ult = el<HTMLButtonElement>('btn-ult')
    ult.disabled = state.ult < 100
    ult.classList.toggle('ready', state.ult >= 100)

    const loadout = el('loadout')
    loadout.replaceChildren()
    const shortWeapon: Record<string, string> = {
      revolver: 'REV', lantern: 'LANT', scatter: 'SAW', voodoo: 'HEX', salt: 'SALT', drone: 'DRONE',
    }
    const shortRelic: Record<string, string> = {
      haste: 'BOOT', magnet: 'MAG', tooth: 'GOLD', hollow: 'HPNT', iron: 'SKIN',
    }
    for (const w of state.weapons) {
      const pip = document.createElement('div')
      pip.className = `pip${w.evolved ? ' evo' : ''}`
      pip.title = WEAPONS[w.id].name
      pip.textContent = `${shortWeapon[w.id]} ${w.evolved ? '★' : w.level}`
      loadout.append(pip)
    }
    for (const r of state.relics) {
      const pip = document.createElement('div')
      pip.className = 'pip'
      pip.title = RELICS[r.id as keyof typeof RELICS].name
      pip.textContent = `${shortRelic[r.id] ?? r.id} ${r.level}`
      loadout.append(pip)
    }
  }

  renderCamp(save: SaveData, onSelect: (id: CharId) => void, onBuyChar: (id: CharId) => void, onBuyMeta: (id: MetaId) => void): void {
    el('bank-gold').textContent = String(save.gold)
    const list = el('char-list')
    list.replaceChildren()
    for (const ch of CHARS) {
      const owned = save.unlocked.includes(ch.id)
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = `char${save.selected === ch.id ? ' selected' : ''}${owned ? '' : ' locked'}`
      btn.innerHTML = `<span><b>${ch.name}</b><small>${ch.title} · ${WEAPONS[ch.weapon].name} · ${ch.perk}</small></span>`
      if (owned) {
        btn.addEventListener('click', () => onSelect(ch.id))
      } else {
        const buy = document.createElement('span')
        buy.className = 'buy'
        buy.textContent = `${ch.cost} G`
        btn.append(buy)
        btn.addEventListener('click', () => onBuyChar(ch.id))
      }
      list.append(btn)
    }

    const shop = el('shop-list')
    shop.replaceChildren()
    for (const item of META) {
      const lv = save.upgrades[item.id]
      const row = document.createElement('div')
      row.className = 'shop-item'
      const maxed = lv >= item.max
      const cost = metaCost(item, lv)
      const pips = Array.from({ length: item.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')
      row.innerHTML = `<span><b>${item.name} · ${lv}/${item.max}</b><small>${item.blurb}</small><span class="pips">${pips}</span></span>`
      const buy = document.createElement('button')
      buy.type = 'button'
      buy.className = 'buy'
      buy.textContent = maxed ? 'MAX' : `${cost} G`
      buy.disabled = maxed || save.gold < cost
      buy.addEventListener('click', () => onBuyMeta(item.id))
      row.append(buy)
      shop.append(row)
    }

    const bestM = Math.floor(save.bestTime / 60)
    const bestS = Math.floor(save.bestTime % 60)
    el('records').textContent = `Runs ${save.runs} · Extracts ${save.extracts} · Best ${bestM}:${bestS.toString().padStart(2, '0')} · Best haul ${save.bestGold}`
  }

  renderDraft(cards: DraftCard[], rerolls: number, onPick: (index: number) => void): void {
    const root = el('cards')
    root.replaceChildren()
    cards.forEach((card, i) => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'card'
      const glyphs: Record<string, string> = {
        revolver: 'REV', lantern: 'LNT', scatter: 'SAW', voodoo: 'HEX', salt: 'SLT', drone: 'DRN',
        haste: 'SPD', magnet: 'MAG', tooth: 'GLD', hollow: 'DMG', iron: 'ARM', heal: 'HP', gold: 'BAG',
      }
      const glyph = glyphs[card.id] ?? card.title.slice(0, 3).toUpperCase()
      btn.className = `card ${card.kind} ${card.id}`
      btn.innerHTML = `<div class="kind">${card.tag} · ${i + 1}</div><div class="glyph">${glyph}</div><h3>${card.title}</h3><p>${card.body}</p>${card.hint ? `<div class="evo-hint">${card.hint}</div>` : ''}`
      btn.addEventListener('click', () => onPick(i))
      root.append(btn)
    })
    const reroll = el<HTMLButtonElement>('btn-reroll')
    reroll.textContent = rerolls > 0 ? `Reroll · ${rerolls} left` : 'No rerolls left'
    reroll.disabled = rerolls <= 0
  }

  extractCopy(gold: number, mult: number): void {
    el('extract-copy').textContent = `Bank ${Math.floor(gold * mult)} Bayou Gold at x${mult}, or stay for the Blood Moon and a richer multiplier.`
  }

  results(result: RunResult): void {
    el('result-kicker').textContent = result.extracted ? 'AIRBOAT SECURED' : 'THE LIGHT WENT OUT'
    el('result-title').textContent = result.extracted ? 'Extracted' : 'Washed Ashore'
    const m = Math.floor(result.time / 60)
    const s = Math.floor(result.time % 60)
    el('result-stats').innerHTML = `
      <div><span>TIME</span><b>${m}:${s.toString().padStart(2, '0')}</b></div>
      <div><span>KILLS</span><b>${result.kills}</b></div>
      <div><span>LEVEL</span><b>${result.level}</b></div>
      <div><span>BANKED</span><b>${result.banked}</b></div>
    `
  }
}
