const TAU = Math.PI * 2

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const node = document.createElement('canvas')
  node.width = w
  node.height = h
  const ctx = node.getContext('2d')
  if (!ctx) throw new Error('Canvas unsupported')
  ctx.imageSmoothingEnabled = true
  return [node, ctx]
}

function hash(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453
  return x - Math.floor(x)
}

function shade(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, inner: string, outer: string): void {
  const g = ctx.createRadialGradient(x, y, 1, x, y, r)
  g.addColorStop(0, inner)
  g.addColorStop(1, outer)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fill()
}

function speckles(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  count: number,
  color: string,
  size: number,
  seed: number,
  wrap = false,
): void {
  ctx.fillStyle = color
  for (let i = 0; i < count; i++) {
    const x = hash(seed + i * 1.7) * w
    const y = hash(seed + i * 2.3 + 9) * h
    const s = size * (0.4 + hash(seed + i * 3.1) * 1.2)
    ctx.fillRect(x, y, s, s)
    if (!wrap) continue
    if (x + s > w) ctx.fillRect(x - w, y, s, s)
    if (y + s > h) ctx.fillRect(x, y - h, s, s)
    if (x + s > w && y + s > h) ctx.fillRect(x - w, y - h, s, s)
  }
}

function wrapBlob(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot: number,
): void {
  for (const ox of [-w, 0, w]) {
    for (const oy of [-h, 0, h]) {
      ctx.beginPath()
      ctx.ellipse(x + ox, y + oy, rx, ry, rot, 0, TAU)
      ctx.fill()
    }
  }
}

function ink(ctx: CanvasRenderingContext2D, color = 'rgba(8, 12, 10, 0.86)', width = 2.2): void {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.stroke()
}

function grain(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, alpha: number): void {
  speckles(ctx, w, h, Math.floor((w * h) / 90), `rgba(255,255,255,${alpha})`, 1.1, seed)
  speckles(ctx, w, h, Math.floor((w * h) / 120), `rgba(0,0,0,${alpha * 1.4})`, 1.3, seed + 19)
}

function clipGrain(
  ctx: CanvasRenderingContext2D,
  path: () => void,
  w: number,
  h: number,
  seed: number,
  alpha: number,
): void {
  ctx.save()
  path()
  ctx.clip()
  grain(ctx, w, h, seed, alpha)
  ctx.restore()
}

export class BayouArt {
  readonly water: HTMLCanvasElement
  readonly waterMoon: HTMLCanvasElement
  readonly waterDeep: HTMLCanvasElement
  readonly mud: HTMLCanvasElement
  readonly plank: HTMLCanvasElement
  readonly lily: HTMLCanvasElement
  readonly lilyB: HTMLCanvasElement
  readonly reed: HTMLCanvasElement
  readonly shrine: HTMLCanvasElement
  readonly totem: HTMLCanvasElement
  readonly cypress: HTMLCanvasElement
  readonly cypressB: HTMLCanvasElement
  readonly crate: HTMLCanvasElement
  readonly oil: HTMLCanvasElement
  readonly chest: HTMLCanvasElement
  readonly boat: HTMLCanvasElement
  readonly hunter: HTMLCanvasElement[]
  readonly lantern: HTMLCanvasElement
  readonly gun: HTMLCanvasElement
  readonly enemies: Record<string, HTMLCanvasElement[]>

  constructor() {
    this.water = this.bakeWater(false)
    this.waterMoon = this.bakeWater(true)
    this.waterDeep = this.bakeDeep()
    this.mud = this.bakeMud()
    this.plank = this.bakePlank()
    this.lily = this.bakeLily(0)
    this.lilyB = this.bakeLily(1)
    this.reed = this.bakeReed()
    this.shrine = this.bakeShrine()
    this.totem = this.bakeTotem()
    this.cypress = this.bakeCypress(0)
    this.cypressB = this.bakeCypress(1)
    this.crate = this.bakeCrate()
    this.oil = this.bakeOil()
    this.chest = this.bakeChest()
    this.boat = this.bakeBoat()
    this.hunter = [0, 1, 2, 3, 4, 5].map((frame) => this.bakeHunter(frame))
    this.lantern = this.bakeLantern()
    this.gun = this.bakeGun()
    this.enemies = {
      gator: [0, 1, 2, 3].map((f) => this.bakeGator(false, f)),
      maw: [0, 1, 2, 3].map((f) => this.bakeGator(true, f)),
      wraith: [0, 1, 2, 3].map((f) => this.bakeWraith(false, f)),
      widow: [0, 1, 2, 3].map((f) => this.bakeWraith(true, f)),
      moth: [0, 1, 2, 3].map((f) => this.bakeMoth(f)),
      brute: [0, 1, 2, 3].map((f) => this.bakeBrute(false, f)),
      colossus: [0, 1, 2, 3].map((f) => this.bakeBrute(true, f)),
    }
  }

  private bakeWater(moon: boolean): HTMLCanvasElement {
    const size = 512
    const [node, ctx] = canvas(size, size)
    ctx.fillStyle = moon ? '#2a1016' : '#071f1c'
    ctx.fillRect(0, 0, size, size)

    ctx.fillStyle = moon ? 'rgba(78, 18, 26, 0.42)' : 'rgba(10, 48, 42, 0.46)'
    for (let i = 0; i < 34; i++) {
      wrapBlob(ctx, size, size, hash(i + 2) * size, hash(i + 11) * size, 42 + hash(i) * 78, 20 + hash(i + 4) * 32, hash(i + 7) * TAU)
    }
    ctx.fillStyle = moon ? 'rgba(130, 34, 42, 0.2)' : 'rgba(22, 86, 72, 0.24)'
    for (let i = 0; i < 26; i++) {
      wrapBlob(ctx, size, size, hash(i + 40) * size, hash(i + 51) * size, 24 + hash(i + 3) * 46, 11 + hash(i + 6) * 18, hash(i + 9))
    }
    ctx.fillStyle = moon ? 'rgba(255, 140, 100, 0.08)' : 'rgba(168, 220, 196, 0.1)'
    for (let i = 0; i < 40; i++) {
      wrapBlob(ctx, size, size, hash(i + 70) * size, hash(i + 81) * size, 12 + hash(i + 2) * 20, 2.4 + hash(i + 5) * 3.6, hash(i + 8) * 0.8)
    }

    ctx.strokeStyle = moon ? 'rgba(255, 160, 120, 0.1)' : 'rgba(186, 226, 206, 0.11)'
    ctx.lineWidth = 1.15
    for (let i = 0; i < 18; i++) {
      const y = hash(i + 90) * size
      const x0 = hash(i + 100) * size
      const dx = 28 + hash(i + 3) * 52
      const dy = (hash(i + 4) - 0.5) * 12
      for (const ox of [-size, 0, size]) {
        ctx.beginPath()
        ctx.moveTo(x0 + ox, y)
        ctx.quadraticCurveTo(x0 + ox + dx * 0.5, y + dy, x0 + ox + dx, y + dy * 0.35)
        ctx.stroke()
      }
    }

    ctx.fillStyle = moon ? 'rgba(255, 190, 140, 0.07)' : 'rgba(230, 246, 232, 0.08)'
    for (let i = 0; i < 16; i++) {
      wrapBlob(ctx, size, size, hash(i + 120) * size, hash(i + 133) * size, 8 + hash(i) * 14, 1.6, hash(i + 2) * 0.4)
    }

    speckles(ctx, size, size, 520, moon ? 'rgba(255, 170, 130, 0.09)' : 'rgba(210, 240, 220, 0.07)', 1.25, moon ? 40 : 12, true)
    speckles(ctx, size, size, 180, moon ? 'rgba(16, 4, 8, 0.32)' : 'rgba(2, 10, 8, 0.3)', 2.2, 77, true)
    return node
  }

  private bakeDeep(): HTMLCanvasElement {
    const size = 512
    const [node, ctx] = canvas(size, size)
    ctx.clearRect(0, 0, size, size)
    ctx.fillStyle = 'rgba(3, 12, 11, 0.34)'
    for (let i = 0; i < 18; i++) {
      wrapBlob(ctx, size, size, hash(i + 3) * size, hash(i + 17) * size, 54 + hash(i) * 86, 30 + hash(i + 5) * 38, hash(i + 8))
    }
    ctx.fillStyle = 'rgba(255, 220, 150, 0.055)'
    for (let i = 0; i < 14; i++) {
      wrapBlob(ctx, size, size, hash(i + 30) * size, hash(i + 44) * size, 20 + hash(i) * 26, 6 + hash(i + 2) * 8, hash(i + 6))
    }
    return node
  }

  private bakeMud(): HTMLCanvasElement {
    const [node, ctx] = canvas(188, 124)
    ctx.fillStyle = 'rgba(0,0,0,0.42)'
    ctx.beginPath()
    ctx.ellipse(94, 96, 78, 16, 0, 0, TAU)
    ctx.fill()
    const g = ctx.createRadialGradient(78, 48, 8, 94, 58, 82)
    g.addColorStop(0, '#6d7c42')
    g.addColorStop(0.38, '#3c4e2c')
    g.addColorStop(0.72, '#243420')
    g.addColorStop(1, '#121c14')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(14, 64)
    ctx.quadraticCurveTo(18, 22, 64, 14)
    ctx.quadraticCurveTo(118, 8, 162, 34)
    ctx.quadraticCurveTo(182, 62, 154, 86)
    ctx.quadraticCurveTo(92, 108, 26, 84)
    ctx.closePath()
    ctx.fill()
    ink(ctx, 'rgba(10, 16, 10, 0.62)', 2.1)
    ctx.fillStyle = 'rgba(86, 62, 30, 0.55)'
    ctx.beginPath()
    ctx.ellipse(90, 62, 48, 18, 0.1, 0, TAU)
    ctx.fill()
    ctx.fillStyle = 'rgba(28, 18, 10, 0.28)'
    ctx.beginPath()
    ctx.ellipse(102, 70, 22, 8, -0.2, 0, TAU)
    ctx.fill()
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(14, 64)
    ctx.quadraticCurveTo(18, 22, 64, 14)
    ctx.quadraticCurveTo(118, 8, 162, 34)
    ctx.quadraticCurveTo(182, 62, 154, 86)
    ctx.quadraticCurveTo(92, 108, 26, 84)
    ctx.closePath()
    ctx.clip()
    speckles(ctx, 188, 124, 110, 'rgba(196, 164, 82, 0.22)', 1.6, 5)
    grain(ctx, 188, 124, 8, 0.05)
    ctx.fillStyle = '#7eaa4c'
    for (let i = 0; i < 20; i++) {
      ctx.beginPath()
      ctx.ellipse(24 + hash(i) * 130, 28 + hash(i + 3) * 42, 8, 3, hash(i + 6), 0, TAU)
      ctx.fill()
    }
    ctx.restore()
    ctx.strokeStyle = '#3a5828'
    ctx.lineWidth = 1.8
    for (let i = 0; i < 12; i++) {
      const x = 22 + i * 12
      ctx.beginPath()
      ctx.moveTo(x, 88)
      ctx.quadraticCurveTo(x - 6, 54, x + 3, 20 + (i % 3) * 5)
      ctx.stroke()
    }
    ctx.fillStyle = 'rgba(16, 28, 20, 0.42)'
    ctx.beginPath()
    ctx.ellipse(94, 78, 60, 11, 0, 0, TAU)
    ctx.fill()
    return node
  }

  private bakePlank(): HTMLCanvasElement {
    const [node, ctx] = canvas(204, 80)
    ctx.fillStyle = 'rgba(0,0,0,0.4)'
    ctx.beginPath()
    ctx.ellipse(102, 64, 90, 12, 0, 0, TAU)
    ctx.fill()
    for (let i = 0; i < 10; i++) {
      const x = 8 + i * 19
      const g = ctx.createLinearGradient(x, 8, x + 16, 50)
      g.addColorStop(0, i % 2 ? '#c0864c' : '#946038')
      g.addColorStop(0.45, i % 2 ? '#744828' : '#5a381e')
      g.addColorStop(1, '#2a180e')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(x, 10)
      ctx.lineTo(x + 17, 8)
      ctx.lineTo(x + 16, 50)
      ctx.lineTo(x - 1, 52)
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = 'rgba(20, 10, 6, 0.6)'
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.strokeStyle = 'rgba(40, 22, 10, 0.45)'
      ctx.beginPath()
      ctx.moveTo(x + 3, 16)
      ctx.quadraticCurveTo(x + 9, 28, x + 4, 44)
      ctx.stroke()
      ctx.fillStyle = '#1a100a'
      ctx.fillRect(x + 7, 16, 2.8, 2.8)
      ctx.fillRect(x + 8, 38, 2.8, 2.8)
      if (i % 3 === 0) {
        ctx.fillStyle = 'rgba(62, 104, 44, 0.55)'
        ctx.fillRect(x + 2, 44, 14, 6)
      }
    }
    ctx.fillStyle = '#24160e'
    ctx.fillRect(20, 50, 9, 22)
    ctx.fillRect(174, 50, 9, 22)
    ctx.fillStyle = 'rgba(255, 224, 168, 0.18)'
    ctx.fillRect(10, 10, 184, 3)
    ctx.save()
    ctx.beginPath()
    ctx.rect(6, 6, 192, 50)
    ctx.clip()
    grain(ctx, 204, 80, 3, 0.05)
    ctx.restore()
    return node
  }

  private bakeLily(variant: number): HTMLCanvasElement {
    const [node, ctx] = canvas(92, 68)
    ctx.fillStyle = 'rgba(0,0,0,0.28)'
    ctx.beginPath()
    ctx.ellipse(46, 52, 34, 9, 0, 0, TAU)
    ctx.fill()
    const pad = (cx: number, cy: number, r: number, rot: number, light: string, dark: string) => {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(rot)
      const g = ctx.createRadialGradient(-r * 0.2, -r * 0.15, 2, 0, 0, r)
      g.addColorStop(0, light)
      g.addColorStop(0.62, '#3a7a44')
      g.addColorStop(1, dark)
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, r, 0.38, TAU - 0.16)
      ctx.closePath()
      ctx.fill()
      ink(ctx, 'rgba(10, 26, 14, 0.72)', 1.5)
      ctx.strokeStyle = 'rgba(18, 48, 26, 0.65)'
      ctx.lineWidth = 1.1
      for (let i = 0; i < 8; i++) {
        const a = 0.5 + i * 0.64
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.lineTo(Math.cos(a) * (r - 4), Math.sin(a) * (r - 6))
        ctx.stroke()
      }
      ctx.fillStyle = 'rgba(230, 255, 220, 0.18)'
      ctx.beginPath()
      ctx.ellipse(-r * 0.22, -r * 0.18, r * 0.28, r * 0.12, -0.4, 0, TAU)
      ctx.fill()
      ctx.restore()
    }
    pad(40, 34, 26, variant ? 0.2 : -0.15, '#a6e484', '#1a4428')
    pad(62, 40, 16, 0.5, '#8fd070', '#163c24')
    if (variant === 0) {
      ctx.fillStyle = '#f8deee'
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU
        ctx.beginPath()
        ctx.ellipse(38 + Math.cos(a) * 5, 26 + Math.sin(a) * 3.6, 4.1, 2.5, a, 0, TAU)
        ctx.fill()
      }
      ctx.fillStyle = '#ffe08a'
      ctx.beginPath()
      ctx.arc(38, 26, 2.6, 0, TAU)
      ctx.fill()
    } else {
      ctx.fillStyle = 'rgba(255, 255, 230, 0.55)'
      ctx.beginPath()
      ctx.arc(34, 24, 1.6, 0, TAU)
      ctx.arc(50, 30, 1.2, 0, TAU)
      ctx.fill()
    }
    return node
  }

  private bakeReed(): HTMLCanvasElement {
    const [node, ctx] = canvas(56, 104)
    for (let i = 0; i < 7; i++) {
      const x = 8 + i * 6.4
      const lean = i % 2 ? 9 : -8
      ctx.strokeStyle = i % 2 ? '#4a7840' : '#2f5a34'
      ctx.lineWidth = 2.1
      ctx.beginPath()
      ctx.moveTo(x, 100)
      ctx.quadraticCurveTo(x + lean, 54, x + lean * 0.4, 12 + (i % 3) * 7)
      ctx.stroke()
      ctx.fillStyle = i % 3 === 0 ? '#8a6a32' : '#6e8e3c'
      ctx.beginPath()
      ctx.ellipse(x + lean * 0.45, 14 + (i % 3) * 7, 3.2, 9, 0.28, 0, TAU)
      ctx.fill()
    }
    return node
  }

  private bakeShrine(): HTMLCanvasElement {
    const [node, ctx] = canvas(108, 152)
    shade(ctx, 54, 44, 54, 'rgba(255, 214, 120, 0.82)', 'rgba(255, 170, 50, 0)')
    ctx.fillStyle = 'rgba(0,0,0,0.38)'
    ctx.beginPath()
    ctx.ellipse(54, 140, 30, 8, 0, 0, TAU)
    ctx.fill()
    const post = ctx.createLinearGradient(40, 58, 68, 132)
    post.addColorStop(0, '#9a6840')
    post.addColorStop(0.5, '#5a3820')
    post.addColorStop(1, '#1c100a')
    ctx.fillStyle = post
    ctx.beginPath()
    ctx.moveTo(44, 62)
    ctx.lineTo(64, 62)
    ctx.lineTo(68, 130)
    ctx.lineTo(40, 130)
    ctx.closePath()
    ctx.fill()
    ink(ctx, 'rgba(16, 10, 6, 0.75)', 1.8)
    ctx.strokeStyle = 'rgba(30, 16, 8, 0.45)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(50, 68)
    ctx.quadraticCurveTo(48, 98, 52, 124)
    ctx.moveTo(58, 68)
    ctx.quadraticCurveTo(60, 100, 56, 124)
    ctx.stroke()
    ctx.fillStyle = '#3a2818'
    ctx.beginPath()
    ctx.ellipse(54, 132, 20, 6, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#5a3a22'
    ctx.beginPath()
    ctx.moveTo(28, 24)
    ctx.lineTo(54, 10)
    ctx.lineTo(80, 24)
    ctx.lineTo(76, 30)
    ctx.lineTo(32, 30)
    ctx.closePath()
    ctx.fill()
    ink(ctx, 'rgba(20, 10, 6, 0.7)', 1.6)
    const glass = ctx.createLinearGradient(32, 28, 76, 64)
    glass.addColorStop(0, '#fff8d8')
    glass.addColorStop(0.45, '#f0c05a')
    glass.addColorStop(1, '#b86a1c')
    ctx.fillStyle = glass
    ctx.beginPath()
    ctx.moveTo(32, 30)
    ctx.lineTo(76, 30)
    ctx.lineTo(72, 64)
    ctx.lineTo(36, 64)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#6b4420'
    ctx.lineWidth = 2.4
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(54, 28)
    ctx.lineTo(54, 62)
    ctx.moveTo(32, 45)
    ctx.lineTo(76, 45)
    ctx.stroke()
    ctx.fillStyle = '#fff8dc'
    ctx.beginPath()
    ctx.arc(54, 45, 8, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#e8b84a'
    ctx.fillRect(50, 12, 8, 8)
    ctx.strokeStyle = 'rgba(232, 184, 74, 0.8)'
    ctx.beginPath()
    ctx.moveTo(54, 12)
    ctx.quadraticCurveTo(72, 8, 80, 24)
    ctx.stroke()
    ctx.fillStyle = 'rgba(70, 110, 48, 0.45)'
    ctx.fillRect(46, 96, 16, 8)
    return node
  }

  private bakeTotem(): HTMLCanvasElement {
    const [node, ctx] = canvas(80, 140)
    ctx.fillStyle = 'rgba(0,0,0,0.38)'
    ctx.beginPath()
    ctx.ellipse(40, 128, 22, 7, 0, 0, TAU)
    ctx.fill()
    const post = ctx.createLinearGradient(28, 46, 52, 122)
    post.addColorStop(0, '#74523a')
    post.addColorStop(1, '#20140e')
    ctx.fillStyle = post
    ctx.fillRect(30, 50, 20, 72)
    ink(ctx, 'rgba(16, 10, 8, 0.7)', 1.8)
    ctx.strokeRect(30, 50, 20, 72)
    ctx.fillStyle = '#f0e2c0'
    ctx.beginPath()
    ctx.ellipse(40, 34, 20, 22, 0, 0, TAU)
    ctx.fill()
    ink(ctx, 'rgba(40, 24, 16, 0.72)', 1.8)
    ctx.fillStyle = '#e0ccaa'
    ctx.beginPath()
    ctx.ellipse(40, 72, 16, 14, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#1a120c'
    ctx.beginPath()
    ctx.ellipse(32, 32, 3.8, 4.8, 0, 0, TAU)
    ctx.ellipse(48, 32, 3.8, 4.8, 0, 0, TAU)
    ctx.fill()
    ctx.fillRect(33, 45, 14, 2.4)
    ctx.beginPath()
    ctx.arc(34, 70, 2.6, 0, TAU)
    ctx.arc(46, 70, 2.6, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = '#8a6a3a'
    ctx.lineWidth = 2.4
    ctx.beginPath()
    ctx.moveTo(16, 56)
    ctx.lineTo(64, 56)
    ctx.stroke()
    ctx.fillStyle = '#7a1c18'
    ctx.fillRect(35, 86, 10, 18)
    ctx.fillStyle = '#c9a36a'
    ctx.beginPath()
    ctx.arc(24, 58, 2.8, 0, TAU)
    ctx.arc(56, 58, 2.8, 0, TAU)
    ctx.fill()
    ctx.fillStyle = 'rgba(70, 110, 48, 0.58)'
    ctx.fillRect(30, 100, 20, 8)
    ctx.strokeStyle = 'rgba(168, 196, 130, 0.55)'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(28, 108)
    ctx.quadraticCurveTo(22, 122, 30, 132)
    ctx.moveTo(52, 108)
    ctx.quadraticCurveTo(60, 122, 50, 132)
    ctx.stroke()
    return node
  }

  private bakeCypress(variant: number): HTMLCanvasElement {
    const [node, ctx] = canvas(210, 280)
    const lean = variant ? 12 : -8
    ctx.fillStyle = 'rgba(0,0,0,0.42)'
    ctx.beginPath()
    ctx.ellipse(105, 262, 58, 13, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#101c16'
    ctx.beginPath()
    ctx.moveTo(58, 248)
    ctx.quadraticCurveTo(46, 268, 72, 258)
    ctx.quadraticCurveTo(78, 236, 70, 228)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(148, 250)
    ctx.quadraticCurveTo(168, 270, 140, 258)
    ctx.quadraticCurveTo(132, 234, 142, 226)
    ctx.fill()
    const trunk = ctx.createLinearGradient(78, 86, 132, 252)
    trunk.addColorStop(0, '#8a6240')
    trunk.addColorStop(0.35, '#5a3a24')
    trunk.addColorStop(0.7, '#2c1c12')
    trunk.addColorStop(1, '#100a08')
    ctx.fillStyle = trunk
    ctx.beginPath()
    ctx.moveTo(88 + lean, 96)
    ctx.quadraticCurveTo(68, 150, 74, 196)
    ctx.quadraticCurveTo(70, 228, 78, 254)
    ctx.lineTo(128, 254)
    ctx.quadraticCurveTo(136, 220, 128, 188)
    ctx.quadraticCurveTo(138, 146, 116 + lean, 96)
    ctx.closePath()
    ctx.fill()
    ink(ctx, 'rgba(8, 6, 4, 0.78)', 2.2)
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(88 + lean, 96)
    ctx.quadraticCurveTo(68, 150, 74, 196)
    ctx.quadraticCurveTo(70, 228, 78, 254)
    ctx.lineTo(128, 254)
    ctx.quadraticCurveTo(136, 220, 128, 188)
    ctx.quadraticCurveTo(138, 146, 116 + lean, 96)
    ctx.closePath()
    ctx.clip()
    grain(ctx, 210, 280, variant ? 17 : 6, 0.07)
    ctx.strokeStyle = 'rgba(18, 10, 6, 0.55)'
    ctx.lineWidth = 1.5
    for (let i = 0; i < 8; i++) {
      ctx.beginPath()
      ctx.moveTo(86 + i * 5, 108)
      ctx.quadraticCurveTo(78 + i * 5, 170, 90 + i * 4, 246)
      ctx.stroke()
    }
    ctx.fillStyle = 'rgba(255, 214, 150, 0.12)'
    ctx.fillRect(92, 110, 8, 120)
    ctx.restore()
    ctx.strokeStyle = '#3a2818'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.moveTo(96 + lean, 120)
    ctx.quadraticCurveTo(62, 108, 48, 86)
    ctx.moveTo(112 + lean, 128)
    ctx.quadraticCurveTo(150, 112, 168, 92)
    ctx.stroke()

    const canopy = (ox: number, oy: number, rx: number, ry: number, color: string) => {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.ellipse(105 + lean + ox, oy, rx, ry, ox * 0.01, 0, TAU)
      ctx.fill()
    }
    canopy(0, 58, 78, 46, '#0a1612')
    canopy(-28, 70, 42, 28, '#143028')
    canopy(30, 74, 40, 26, '#163428')
    canopy(-8, 42, 36, 24, '#1d4636')
    canopy(18, 48, 28, 18, '#2a5c46')
    canopy(-16, 50, 16, 10, '#3d7356')
    ctx.save()
    ctx.beginPath()
    ctx.ellipse(105 + lean, 62, 80, 50, 0, 0, TAU)
    ctx.clip()
    grain(ctx, 210, 280, 21, 0.05)
    ctx.restore()

    const moss = (x: number, y: number, len: number, sway: number) => {
      ctx.strokeStyle = 'rgba(186, 214, 146, 0.88)'
      ctx.lineWidth = 2.4
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.quadraticCurveTo(x + sway, y + len * 0.42, x + sway * 0.35, y + len)
      ctx.stroke()
      ctx.strokeStyle = 'rgba(92, 128, 70, 0.55)'
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.moveTo(x + 3, y + 6)
      ctx.quadraticCurveTo(x + sway + 5, y + len * 0.5, x + sway * 0.15, y + len - 8)
      ctx.stroke()
      ctx.fillStyle = 'rgba(168, 196, 120, 0.55)'
      ctx.beginPath()
      ctx.ellipse(x + sway * 0.35, y + len, 2.2, 3.4, 0.2, 0, TAU)
      ctx.fill()
    }
    for (let i = 0; i < 13; i++) moss(46 + i * 10, 78 + (i % 3) * 4, 86 + (i % 4) * 14, i % 2 ? 12 : -11)
    return node
  }

  private bakeCrate(): HTMLCanvasElement {
    const [node, ctx] = canvas(88, 84)
    shade(ctx, 44, 38, 40, 'rgba(255, 214, 110, 0.55)', 'rgba(255, 170, 50, 0)')
    ctx.fillStyle = 'rgba(0,0,0,0.36)'
    ctx.beginPath()
    ctx.ellipse(44, 74, 28, 8, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#4e3018'
    ctx.beginPath()
    ctx.moveTo(12, 26)
    ctx.lineTo(44, 12)
    ctx.lineTo(76, 26)
    ctx.lineTo(76, 62)
    ctx.lineTo(44, 76)
    ctx.lineTo(12, 62)
    ctx.closePath()
    ctx.fill()
    const face = ctx.createLinearGradient(14, 26, 70, 68)
    face.addColorStop(0, '#e8ba70')
    face.addColorStop(0.5, '#b0783c')
    face.addColorStop(1, '#6e421e')
    ctx.fillStyle = face
    ctx.fillRect(14, 26, 56, 40)
    ctx.fillStyle = '#d4a45c'
    ctx.beginPath()
    ctx.moveTo(14, 26)
    ctx.lineTo(44, 12)
    ctx.lineTo(72, 26)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#2a180c'
    ctx.lineWidth = 2.3
    ctx.strokeRect(14, 26, 56, 40)
    ctx.beginPath()
    ctx.moveTo(14, 26)
    ctx.lineTo(44, 12)
    ctx.lineTo(72, 26)
    ctx.stroke()
    ctx.fillStyle = '#8a5a28'
    ctx.fillRect(14, 42, 56, 7)
    ctx.fillStyle = '#e8b84a'
    ctx.fillRect(38, 38, 12, 14)
    ctx.fillStyle = '#fff1c2'
    ctx.fillRect(42, 42, 4, 6)
    ctx.fillStyle = '#2a1a10'
    ctx.fillRect(18, 30, 3.2, 3.2)
    ctx.fillRect(64, 30, 3.2, 3.2)
    ctx.fillRect(18, 58, 3.2, 3.2)
    ctx.fillRect(64, 58, 3.2, 3.2)
    clipGrain(ctx, () => {
      ctx.beginPath()
      ctx.moveTo(12, 26)
      ctx.lineTo(44, 12)
      ctx.lineTo(76, 26)
      ctx.lineTo(76, 62)
      ctx.lineTo(44, 76)
      ctx.lineTo(12, 62)
      ctx.closePath()
    }, 88, 84, 11, 0.06)
    return node
  }

  private bakeOil(): HTMLCanvasElement {
    const [node, ctx] = canvas(68, 98)
    shade(ctx, 34, 34, 32, 'rgba(255, 150, 50, 0.78)', 'rgba(255, 70, 20, 0)')
    ctx.fillStyle = 'rgba(0,0,0,0.32)'
    ctx.beginPath()
    ctx.ellipse(34, 88, 16, 5.5, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#3a2414'
    ctx.fillRect(31, 50, 6, 34)
    const jug = ctx.createRadialGradient(30, 38, 3, 34, 46, 18)
    jug.addColorStop(0, '#c45a22')
    jug.addColorStop(1, '#5a2410')
    ctx.fillStyle = jug
    ctx.beginPath()
    ctx.ellipse(34, 46, 16, 18, 0, 0, TAU)
    ctx.fill()
    ink(ctx, 'rgba(30, 12, 8, 0.74)', 1.8)
    const oil = ctx.createRadialGradient(30, 38, 2, 34, 46, 14)
    oil.addColorStop(0, '#ffe09a')
    oil.addColorStop(1, '#c45a18')
    ctx.fillStyle = oil
    ctx.beginPath()
    ctx.ellipse(34, 46, 12, 14, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#fff1c2'
    ctx.beginPath()
    ctx.moveTo(34, 18)
    ctx.quadraticCurveTo(42, 32, 34, 40)
    ctx.quadraticCurveTo(26, 32, 34, 18)
    ctx.fill()
    ctx.fillStyle = '#ffb347'
    ctx.beginPath()
    ctx.arc(34, 32, 3.6, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#8a5a22'
    ctx.fillRect(26, 26, 16, 4)
    return node
  }

  private bakeChest(): HTMLCanvasElement {
    const [node, ctx] = canvas(72, 60)
    shade(ctx, 36, 28, 32, 'rgba(255, 214, 110, 0.64)', 'rgba(255, 170, 50, 0)')
    ctx.fillStyle = '#5a3418'
    ctx.fillRect(8, 24, 56, 28)
    const lid = ctx.createLinearGradient(8, 6, 64, 26)
    lid.addColorStop(0, '#c4843c')
    lid.addColorStop(1, '#7a4a20')
    ctx.fillStyle = lid
    ctx.beginPath()
    ctx.moveTo(8, 24)
    ctx.quadraticCurveTo(36, 2, 64, 24)
    ctx.fill()
    ctx.fillStyle = '#e8b84a'
    ctx.fillRect(8, 34, 56, 7)
    ctx.fillRect(30, 28, 12, 14)
    ctx.fillStyle = '#fff1c2'
    ctx.fillRect(34, 33, 4, 5)
    ctx.strokeStyle = '#2a180c'
    ctx.lineWidth = 2.3
    ctx.strokeRect(8, 24, 56, 28)
    ctx.beginPath()
    ctx.moveTo(8, 24)
    ctx.quadraticCurveTo(36, 2, 64, 24)
    ctx.stroke()
    return node
  }

  private bakeBoat(): HTMLCanvasElement {
    const [node, ctx] = canvas(168, 100)
    ctx.fillStyle = 'rgba(0,0,0,0.38)'
    ctx.beginPath()
    ctx.ellipse(84, 82, 64, 10, 0, 0, TAU)
    ctx.fill()
    const hull = ctx.createLinearGradient(18, 40, 150, 76)
    hull.addColorStop(0, '#b07440')
    hull.addColorStop(0.5, '#7a4a28')
    hull.addColorStop(1, '#3a2414')
    ctx.fillStyle = hull
    ctx.beginPath()
    ctx.moveTo(12, 54)
    ctx.quadraticCurveTo(24, 82, 84, 84)
    ctx.quadraticCurveTo(148, 80, 158, 52)
    ctx.lineTo(136, 42)
    ctx.lineTo(30, 42)
    ctx.closePath()
    ctx.fill()
    ink(ctx, 'rgba(20, 10, 6, 0.74)', 2.1)
    ctx.fillStyle = '#5a3a22'
    ctx.fillRect(46, 34, 54, 14)
    ctx.fillStyle = '#2a1a10'
    ctx.fillRect(50, 38, 18, 8)
    ctx.fillStyle = '#c9842a'
    ctx.fillRect(80, 12, 8, 24)
    shade(ctx, 84, 12, 22, 'rgba(255, 230, 150, 0.9)', 'rgba(255, 170, 50, 0)')
    ctx.strokeStyle = '#d4b06a'
    ctx.lineWidth = 2.4
    ctx.beginPath()
    ctx.arc(130, 36, 18, 0, TAU)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(130, 18)
    ctx.lineTo(130, 54)
    ctx.moveTo(112, 36)
    ctx.lineTo(148, 36)
    ctx.stroke()
    ctx.fillStyle = 'rgba(255, 220, 140, 0.2)'
    ctx.fillRect(34, 48, 90, 3)
    return node
  }

  private bakeHunter(frame: number): HTMLCanvasElement {
    const [node, ctx] = canvas(210, 260)
    const t = (frame / 6) * TAU
    const stride = Math.sin(t)
    const coatSway = stride * 10
    const bob = Math.abs(Math.sin(t)) * 2.4
    ctx.fillStyle = 'rgba(0,0,0,0.4)'
    ctx.beginPath()
    ctx.ellipse(105, 246, 42, 9, 0, 0, TAU)
    ctx.fill()

    const leg = (x: number, dir: number) => {
      const foot = x + dir * stride * 10
      ctx.fillStyle = '#24180f'
      ctx.beginPath()
      ctx.moveTo(x - 8, 186)
      ctx.quadraticCurveTo(foot - 10, 214, foot - 8, 230)
      ctx.lineTo(foot + 12, 230)
      ctx.quadraticCurveTo(x + 10, 210, x + 8, 186)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#4a301c'
      ctx.beginPath()
      ctx.moveTo(foot - 12, 226)
      ctx.quadraticCurveTo(foot + 2, 222, foot + 16, 228)
      ctx.lineTo(foot + 14, 238)
      ctx.quadraticCurveTo(foot, 242, foot - 14, 236)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#d4b06a'
      ctx.fillRect(foot - 4, 228, 12, 2.4)
      ctx.fillStyle = 'rgba(255, 220, 160, 0.18)'
      ctx.fillRect(foot - 8, 230, 6, 6)
    }
    leg(92, 1)
    leg(118, -1)

    ctx.fillStyle = '#123028'
    ctx.beginPath()
    ctx.moveTo(76, 148)
    ctx.quadraticCurveTo(54 + coatSway, 176, 62 + coatSway, 214)
    ctx.quadraticCurveTo(78, 206, 90, 188)
    ctx.lineTo(96, 150)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(134, 148)
    ctx.quadraticCurveTo(158 - coatSway, 178, 148 - coatSway, 216)
    ctx.quadraticCurveTo(130, 206, 118, 188)
    ctx.lineTo(114, 150)
    ctx.closePath()
    ctx.fill()

    const coat = ctx.createLinearGradient(64, 90, 150, 196)
    coat.addColorStop(0, '#8ad4ae')
    coat.addColorStop(0.28, '#3d8a6c')
    coat.addColorStop(0.62, '#1f5a48')
    coat.addColorStop(1, '#0e241e')
    ctx.fillStyle = coat
    ctx.beginPath()
    ctx.moveTo(74, 98 + bob)
    ctx.quadraticCurveTo(68, 92 + bob, 82, 90 + bob)
    ctx.lineTo(128, 90 + bob)
    ctx.quadraticCurveTo(146, 94 + bob, 140, 112)
    ctx.quadraticCurveTo(154, 140, 146, 172)
    ctx.quadraticCurveTo(140, 198, 126, 200)
    ctx.lineTo(84, 200)
    ctx.quadraticCurveTo(68, 196, 64, 170)
    ctx.quadraticCurveTo(58, 136, 74, 98 + bob)
    ctx.closePath()
    ctx.fill()
    ink(ctx, 'rgba(6, 14, 10, 0.88)', 2.5)
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(74, 98 + bob)
    ctx.quadraticCurveTo(68, 92 + bob, 82, 90 + bob)
    ctx.lineTo(128, 90 + bob)
    ctx.quadraticCurveTo(146, 94 + bob, 140, 112)
    ctx.quadraticCurveTo(154, 140, 146, 172)
    ctx.quadraticCurveTo(140, 198, 126, 200)
    ctx.lineTo(84, 200)
    ctx.quadraticCurveTo(68, 196, 64, 170)
    ctx.quadraticCurveTo(58, 136, 74, 98 + bob)
    ctx.closePath()
    ctx.clip()
    grain(ctx, 210, 260, 4 + frame, 0.045)
    ctx.fillStyle = 'rgba(8, 24, 18, 0.28)'
    ctx.beginPath()
    ctx.moveTo(104, 108)
    ctx.quadraticCurveTo(96, 150, 100, 196)
    ctx.lineTo(112, 196)
    ctx.quadraticCurveTo(116, 148, 108, 108)
    ctx.fill()
    ctx.strokeStyle = 'rgba(180, 230, 200, 0.18)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(78, 120)
    ctx.quadraticCurveTo(74, 156, 80, 188)
    ctx.moveTo(132, 122)
    ctx.quadraticCurveTo(138, 158, 130, 188)
    ctx.stroke()
    ctx.restore()

    ctx.fillStyle = '#2a6a54'
    ctx.beginPath()
    ctx.moveTo(76, 108)
    ctx.quadraticCurveTo(42, 124, 46, 162)
    ctx.quadraticCurveTo(50, 176, 62, 168)
    ctx.lineTo(74, 148)
    ctx.lineTo(82, 118)
    ctx.closePath()
    ctx.fill()
    ink(ctx, 'rgba(8, 16, 12, 0.74)', 1.8)
    ctx.fillStyle = '#1c4a3c'
    ctx.beginPath()
    ctx.moveTo(134, 108)
    ctx.quadraticCurveTo(170, 122, 164, 160)
    ctx.quadraticCurveTo(160, 174, 148, 166)
    ctx.lineTo(136, 146)
    ctx.lineTo(128, 118)
    ctx.closePath()
    ctx.fill()
    ink(ctx, 'rgba(8, 16, 12, 0.74)', 1.8)

    ctx.fillStyle = '#c4a06a'
    ctx.beginPath()
    ctx.moveTo(72, 146)
    ctx.quadraticCurveTo(105, 154, 138, 146)
    ctx.lineTo(136, 156)
    ctx.quadraticCurveTo(105, 164, 74, 156)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#e8b84a'
    ctx.beginPath()
    ctx.moveTo(96, 144)
    ctx.lineTo(114, 144)
    ctx.lineTo(112, 160)
    ctx.lineTo(98, 160)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#fff4cc'
    ctx.fillRect(102, 148, 6, 6)

    ctx.fillStyle = '#e6d2b0'
    ctx.beginPath()
    ctx.moveTo(90, 94 + bob)
    ctx.lineTo(120, 94 + bob)
    ctx.lineTo(114, 112 + bob)
    ctx.lineTo(96, 112 + bob)
    ctx.closePath()
    ctx.fill()

    const face = ctx.createRadialGradient(100, 70 + bob, 4, 105, 76 + bob, 20)
    face.addColorStop(0, '#f6e4c8')
    face.addColorStop(1, '#d2b08a')
    ctx.fillStyle = face
    ctx.beginPath()
    ctx.ellipse(105, 74 + bob, 17, 19, 0, 0, TAU)
    ctx.fill()
    ink(ctx, 'rgba(40, 24, 16, 0.4)', 1.3)
    ctx.fillStyle = 'rgba(90, 48, 28, 0.28)'
    ctx.beginPath()
    ctx.ellipse(105, 86 + bob, 12, 7, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#1a120c'
    ctx.beginPath()
    ctx.ellipse(98.5, 72 + bob, 2.4, 3, 0, 0, TAU)
    ctx.ellipse(112, 72 + bob, 2.4, 3, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#fff8ec'
    ctx.fillRect(97.8, 70.6 + bob, 1.2, 1.2)
    ctx.fillRect(111.2, 70.6 + bob, 1.2, 1.2)
    ctx.strokeStyle = '#6a3e24'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(95, 66 + bob)
    ctx.quadraticCurveTo(99, 64.5 + bob, 103, 66.5 + bob)
    ctx.moveTo(108, 66.5 + bob)
    ctx.quadraticCurveTo(112, 64.5 + bob, 116, 66 + bob)
    ctx.stroke()
    ctx.strokeStyle = '#8a5a38'
    ctx.beginPath()
    ctx.moveTo(104, 76 + bob)
    ctx.quadraticCurveTo(106, 80 + bob, 103, 82 + bob)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(99, 84 + bob)
    ctx.quadraticCurveTo(105, 88 + bob, 112, 84 + bob)
    ctx.stroke()

    ctx.fillStyle = '#140e0a'
    ctx.beginPath()
    ctx.ellipse(105, 58 + bob, 58, 12, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#2a1c12'
    ctx.beginPath()
    ctx.ellipse(105, 56 + bob, 54, 8, 0, 0, TAU)
    ctx.fill()
    const hat = ctx.createLinearGradient(76, 12, 136, 54)
    hat.addColorStop(0, '#a87444')
    hat.addColorStop(0.45, '#6a4428')
    hat.addColorStop(1, '#24160e')
    ctx.fillStyle = hat
    ctx.beginPath()
    ctx.moveTo(78, 54 + bob)
    ctx.quadraticCurveTo(80, 28 + bob, 90, 18 + bob)
    ctx.quadraticCurveTo(105, 8 + bob, 122, 18 + bob)
    ctx.quadraticCurveTo(132, 30 + bob, 132, 54 + bob)
    ctx.closePath()
    ctx.fill()
    ink(ctx, 'rgba(16, 10, 6, 0.82)', 2.1)
    ctx.fillStyle = '#e8b84a'
    ctx.beginPath()
    ctx.moveTo(80, 46 + bob)
    ctx.quadraticCurveTo(105, 52 + bob, 130, 46 + bob)
    ctx.lineTo(130, 52 + bob)
    ctx.quadraticCurveTo(105, 58 + bob, 80, 52 + bob)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = 'rgba(255, 230, 170, 0.28)'
    ctx.beginPath()
    ctx.ellipse(94, 28 + bob, 6, 10, -0.3, 0, TAU)
    ctx.fill()
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(78, 54 + bob)
    ctx.quadraticCurveTo(80, 28 + bob, 90, 18 + bob)
    ctx.quadraticCurveTo(105, 8 + bob, 122, 18 + bob)
    ctx.quadraticCurveTo(132, 30 + bob, 132, 54 + bob)
    ctx.closePath()
    ctx.clip()
    grain(ctx, 210, 260, 12, 0.04)
    ctx.restore()

    ctx.fillStyle = '#f0dcc0'
    ctx.beginPath()
    ctx.ellipse(48, 170, 7, 6.2, -0.3, 0, TAU)
    ctx.fill()
    ctx.beginPath()
    ctx.ellipse(162, 164, 7.2, 6.4, 0.25, 0, TAU)
    ctx.fill()
    return node
  }

  private bakeLantern(): HTMLCanvasElement {
    const [node, ctx] = canvas(64, 80)
    shade(ctx, 32, 38, 30, 'rgba(255, 230, 150, 0.98)', 'rgba(255, 160, 40, 0)')
    ctx.fillStyle = '#6b4420'
    ctx.fillRect(29, 4, 6, 14)
    ctx.strokeStyle = '#c9a36a'
    ctx.lineWidth = 2.3
    ctx.beginPath()
    ctx.arc(32, 8, 8, Math.PI, 0)
    ctx.stroke()
    const glass = ctx.createLinearGradient(14, 20, 50, 58)
    glass.addColorStop(0, '#fff4c4')
    glass.addColorStop(1, '#c9842a')
    ctx.fillStyle = glass
    ctx.fillRect(14, 20, 36, 36)
    ctx.strokeStyle = '#6b4420'
    ctx.lineWidth = 2.1
    ctx.strokeRect(14, 20, 36, 36)
    ctx.beginPath()
    ctx.moveTo(32, 20)
    ctx.lineTo(32, 56)
    ctx.moveTo(14, 38)
    ctx.lineTo(50, 38)
    ctx.stroke()
    ctx.fillStyle = '#fff8dc'
    ctx.beginPath()
    ctx.arc(32, 38, 8, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#3a2414'
    ctx.fillRect(12, 18, 40, 4)
    ctx.fillRect(12, 54, 40, 6)
    return node
  }

  private bakeGun(): HTMLCanvasElement {
    const [node, ctx] = canvas(96, 36)
    ctx.fillStyle = '#6b4420'
    ctx.beginPath()
    ctx.moveTo(8, 20)
    ctx.lineTo(22, 20)
    ctx.lineTo(20, 34)
    ctx.lineTo(6, 34)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#d8b46e'
    ctx.fillRect(18, 12, 48, 10)
    ctx.fillStyle = '#8a6a3a'
    ctx.beginPath()
    ctx.arc(36, 18, 9, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#e8b84a'
    ctx.fillRect(64, 11, 20, 12)
    ctx.fillStyle = '#fff1c2'
    ctx.fillRect(82, 14, 10, 6)
    ctx.fillStyle = '#3a2414'
    ctx.fillRect(34, 14, 5, 6)
    ink(ctx, 'rgba(20, 12, 6, 0.72)', 1.5)
    ctx.strokeRect(18, 12, 48, 10)
    ctx.fillStyle = 'rgba(255, 230, 170, 0.28)'
    ctx.fillRect(20, 13, 18, 2)
    return node
  }

  private bakeGator(boss: boolean, frame: number): HTMLCanvasElement {
    const w = boss ? 300 : 196
    const h = boss ? 168 : 116
    const [node, ctx] = canvas(w, h)
    const cx = boss ? 146 : 96
    const cy = boss ? 86 : 60
    const jawOpen = [0.06, 0.38, 0.82, 0.24][frame]
    const tailSwing = Math.sin((frame / 4) * TAU) * (boss ? 12 : 8)
    ctx.fillStyle = 'rgba(0,0,0,0.42)'
    ctx.beginPath()
    ctx.ellipse(cx, cy + 34, boss ? 100 : 66, 13, 0, 0, TAU)
    ctx.fill()

    ctx.fillStyle = boss ? '#5a2c1c' : '#16382a'
    ctx.beginPath()
    ctx.moveTo(cx - 24, cy + 4)
    ctx.quadraticCurveTo(cx - 70, cy - 16 + tailSwing, cx - (boss ? 128 : 90), cy + tailSwing)
    ctx.quadraticCurveTo(cx - 78, cy + 22, cx - 22, cy + 16)
    ctx.closePath()
    ctx.fill()
    ink(ctx, 'rgba(8, 12, 8, 0.8)', 2.1)
    ctx.fillStyle = boss ? '#8a4630' : '#2a6244'
    ctx.beginPath()
    ctx.moveTo(cx - (boss ? 112 : 78), cy - 2 + tailSwing)
    ctx.quadraticCurveTo(cx - (boss ? 148 : 104), cy - 18 + tailSwing, cx - (boss ? 136 : 96), cy + 8 + tailSwing)
    ctx.quadraticCurveTo(cx - (boss ? 120 : 82), cy + 10 + tailSwing, cx - (boss ? 108 : 74), cy + tailSwing)
    ctx.fill()

    const body = ctx.createLinearGradient(cx - 50, cy - 28, cx + 36, cy + 26)
    body.addColorStop(0, boss ? '#e08a52' : '#5aa56c')
    body.addColorStop(0.4, boss ? '#b85a34' : '#2f7048')
    body.addColorStop(1, boss ? '#4a2218' : '#12281e')
    ctx.fillStyle = body
    ctx.beginPath()
    ctx.moveTo(cx - (boss ? 62 : 42), cy + 6)
    ctx.quadraticCurveTo(cx - 28, cy - (boss ? 32 : 22), cx + (boss ? 18 : 12), cy - (boss ? 24 : 16))
    ctx.quadraticCurveTo(cx + (boss ? 52 : 34), cy - 10, cx + (boss ? 40 : 26), cy + (boss ? 16 : 12))
    ctx.quadraticCurveTo(cx - 4, cy + (boss ? 28 : 20), cx - (boss ? 62 : 42), cy + 6)
    ctx.closePath()
    ctx.fill()
    ink(ctx, 'rgba(8, 12, 8, 0.84)', 2.4)
    ctx.save()
    ctx.beginPath()
    ctx.ellipse(cx - 4, cy, boss ? 62 : 42, boss ? 26 : 18, 0, 0, TAU)
    ctx.clip()
    speckles(ctx, w, h, boss ? 90 : 48, boss ? 'rgba(40, 16, 10, 0.3)' : 'rgba(8, 24, 16, 0.28)', 1.7, boss ? 21 : 9)
    grain(ctx, w, h, boss ? 28 : 11, 0.04)
    ctx.restore()

    ctx.fillStyle = boss ? '#f0c878' : '#b7d98a'
    ctx.beginPath()
    ctx.ellipse(cx + 4, cy + 10, boss ? 36 : 24, 8, 0.05, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = boss ? 'rgba(90, 40, 20, 0.45)' : 'rgba(20, 50, 30, 0.4)'
    ctx.lineWidth = 1.1
    for (let i = 0; i < 5; i++) {
      ctx.beginPath()
      ctx.moveTo(cx - 16 + i * 8, cy + 6)
      ctx.quadraticCurveTo(cx - 12 + i * 8, cy + 12, cx - 16 + i * 8, cy + 16)
      ctx.stroke()
    }

    for (let i = 0; i < 8; i++) {
      const sx = cx - 40 + i * (boss ? 11 : 8)
      const peak = cy - (boss ? 34 : 26) - (i % 2) * 3
      ctx.fillStyle = boss ? (i % 2 ? '#f0b45a' : '#c9842a') : (i % 2 ? '#3f8a58' : '#2a6844')
      ctx.beginPath()
      ctx.moveTo(sx, cy - 12)
      ctx.lineTo(sx + 5, peak)
      ctx.lineTo(sx + 11, cy - 12)
      ctx.closePath()
      ctx.fill()
    }

    ctx.fillStyle = boss ? '#6a3a28' : '#1c4632'
    ctx.beginPath()
    ctx.ellipse(cx - 24, cy + 22, 12, 6, 0.35, 0, TAU)
    ctx.ellipse(cx + 16, cy + 22, 12, 6, -0.28, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#1a120c'
    ctx.fillRect(cx - 30, cy + 24, 3.4, 7)
    ctx.fillRect(cx - 24, cy + 25, 3.4, 6)
    ctx.fillRect(cx + 10, cy + 24, 3.4, 7)
    ctx.fillRect(cx + 16, cy + 25, 3.4, 6)

    const snoutX = cx + (boss ? 64 : 44)
    ctx.fillStyle = boss ? '#e0b060' : '#62b074'
    ctx.beginPath()
    ctx.ellipse(snoutX, cy - 6, boss ? 40 : 26, boss ? 15 : 12, 0.02, 0, TAU)
    ctx.fill()
    ink(ctx, 'rgba(8, 12, 8, 0.78)', 2)
    ctx.fillStyle = boss ? '#c9842a' : '#3d7a50'
    ctx.beginPath()
    ctx.ellipse(snoutX + 16, cy - 8, 5, 3.2, 0, 0, TAU)
    ctx.fill()

    ctx.save()
    ctx.translate(snoutX - 6, cy + 2)
    ctx.rotate(0.12 + jawOpen * 0.62)
    ctx.fillStyle = boss ? '#d4924a' : '#45885a'
    ctx.beginPath()
    ctx.ellipse(12, 8, boss ? 32 : 22, 8, 0.06, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#f7efe0'
    for (let i = 0; i < 6; i++) {
      ctx.beginPath()
      ctx.moveTo(-10 + i * 7, 1)
      ctx.lineTo(-7 + i * 7, 10)
      ctx.lineTo(-3 + i * 7, 1)
      ctx.fill()
    }
    if (jawOpen > 0.3) {
      ctx.fillStyle = '#a33a3a'
      ctx.beginPath()
      ctx.ellipse(8, 6, 10, 3.4, 0.1, 0, TAU)
      ctx.fill()
    }
    ctx.restore()

    ctx.fillStyle = '#f7efe0'
    for (let i = 0; i < 6; i++) {
      ctx.beginPath()
      ctx.moveTo(snoutX - 16 + i * 7, cy)
      ctx.lineTo(snoutX - 13 + i * 7, cy + 8)
      ctx.lineTo(snoutX - 9 + i * 7, cy)
      ctx.fill()
    }

    ctx.fillStyle = boss ? '#3a1810' : '#1a3024'
    ctx.beginPath()
    ctx.ellipse(snoutX - 16, cy - 14, boss ? 7 : 5, boss ? 5 : 3.6, 0, 0, TAU)
    ctx.ellipse(snoutX + 2, cy - 14, boss ? 7 : 5, boss ? 5 : 3.6, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = boss ? '#ff6a4a' : '#ffe08a'
    ctx.beginPath()
    ctx.arc(snoutX - 16, cy - 13, boss ? 3.4 : 2.5, 0, TAU)
    ctx.arc(snoutX + 2, cy - 13, boss ? 3.4 : 2.5, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#1a120c'
    ctx.beginPath()
    ctx.arc(snoutX - 15.4, cy - 13, 1.2, 0, TAU)
    ctx.arc(snoutX + 2.6, cy - 13, 1.2, 0, TAU)
    ctx.fill()
    ctx.fillStyle = 'rgba(255, 250, 220, 0.7)'
    ctx.beginPath()
    ctx.arc(snoutX - 17, cy - 14.2, 0.9, 0, TAU)
    ctx.fill()

    if (boss) {
      ctx.strokeStyle = 'rgba(255, 214, 120, 0.95)'
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.ellipse(cx - 4, cy + 2, 78, 52, 0, 0, TAU)
      ctx.stroke()
      ctx.strokeStyle = 'rgba(255, 120, 70, 0.55)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.ellipse(cx - 4, cy + 2, 86, 58, 0, 0, TAU)
      ctx.stroke()
      ctx.fillStyle = '#f0c86a'
      ctx.beginPath()
      ctx.moveTo(cx - 24, cy - 36)
      ctx.lineTo(cx - 16, cy - 62)
      ctx.lineTo(cx - 4, cy - 40)
      ctx.lineTo(cx + 8, cy - 66)
      ctx.lineTo(cx + 16, cy - 40)
      ctx.lineTo(cx + 26, cy - 58)
      ctx.lineTo(cx + 24, cy - 34)
      ctx.closePath()
      ctx.fill()
      ink(ctx, 'rgba(80, 40, 10, 0.7)', 1.6)
      ctx.fillStyle = '#7a1c18'
      ctx.beginPath()
      ctx.moveTo(cx - 26, cy - 6)
      ctx.quadraticCurveTo(cx, cy + 4, cx + 26, cy - 6)
      ctx.lineTo(cx + 24, cy + 4)
      ctx.quadraticCurveTo(cx, cy + 12, cx - 24, cy + 4)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#e8b84a'
      ctx.beginPath()
      ctx.arc(cx, cy + 2, 4, 0, TAU)
      ctx.fill()
    }
    return node
  }

  private bakeWraith(boss: boolean, frame: number): HTMLCanvasElement {
    const w = boss ? 190 : 132
    const h = boss ? 224 : 164
    const [node, ctx] = canvas(w, h)
    const cx = boss ? 95 : 66
    const sway = Math.sin((frame / 4) * TAU) * (boss ? 7 : 5)
    shade(ctx, cx, boss ? 112 : 82, boss ? 82 : 56, boss ? 'rgba(192,132,252,0.55)' : 'rgba(90, 180, 160, 0.4)', 'rgba(0,0,0,0)')

    const cloak = ctx.createLinearGradient(cx, 12, cx, h - 6)
    cloak.addColorStop(0, boss ? '#b57ad4' : '#5a8f84')
    cloak.addColorStop(0.35, boss ? '#5a3480' : '#245850')
    cloak.addColorStop(0.75, boss ? '#2a1844' : '#102824')
    cloak.addColorStop(1, boss ? 'rgba(40, 16, 60, 0.05)' : 'rgba(8, 20, 18, 0.04)')
    ctx.fillStyle = cloak
    ctx.beginPath()
    ctx.moveTo(cx, 8)
    ctx.quadraticCurveTo(cx + (boss ? 28 : 20), 22, cx + (boss ? 36 : 26), 42)
    ctx.quadraticCurveTo(cx + (boss ? 48 : 34), 86, cx + 30 + sway, 124)
    ctx.quadraticCurveTo(cx + 22, h - 28, cx + 16 + sway * 0.4, h - 10)
    ctx.lineTo(cx + 6, h - 36)
    ctx.lineTo(cx - 2 + sway * 0.2, h - 8)
    ctx.lineTo(cx - 12, h - 34)
    ctx.quadraticCurveTo(cx - 24, h - 16, cx - 28 - sway, h - 12)
    ctx.quadraticCurveTo(cx - (boss ? 46 : 32), 84, cx - (boss ? 34 : 24), 40)
    ctx.quadraticCurveTo(cx - 18, 18, cx, 8)
    ctx.closePath()
    ctx.fill()
    ink(ctx, boss ? 'rgba(20, 8, 28, 0.8)' : 'rgba(6, 14, 12, 0.8)', 2.3)
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(cx, 8)
    ctx.quadraticCurveTo(cx + 36, 42, cx + 30 + sway, 124)
    ctx.lineTo(cx - 2, h - 8)
    ctx.quadraticCurveTo(cx - 40, 84, cx, 8)
    ctx.clip()
    grain(ctx, w, h, boss ? 19 : 7, 0.04)
    ctx.fillStyle = boss ? 'rgba(20, 8, 28, 0.32)' : 'rgba(6, 16, 14, 0.32)'
    ctx.beginPath()
    ctx.ellipse(cx - 10, 78, 9, 16, 0.3, 0, TAU)
    ctx.ellipse(cx + 14, 96, 8, 14, -0.25, 0, TAU)
    ctx.fill()
    ctx.restore()

    ctx.fillStyle = boss ? '#1a0e28' : '#081614'
    ctx.beginPath()
    ctx.moveTo(cx, 14)
    ctx.quadraticCurveTo(cx + 30, 36, cx + 22, 72)
    ctx.quadraticCurveTo(cx, 58, cx - 22, 72)
    ctx.quadraticCurveTo(cx - 30, 36, cx, 14)
    ctx.fill()
    ctx.fillStyle = boss ? 'rgba(243, 232, 255, 0.18)' : 'rgba(216, 255, 240, 0.16)'
    ctx.beginPath()
    ctx.ellipse(cx - 8, 40, 8, 12, -0.2, 0, TAU)
    ctx.fill()
    ctx.fillStyle = boss ? '#f6eeff' : '#e7fff4'
    ctx.beginPath()
    ctx.ellipse(cx - 9, boss ? 58 : 50, 4.4, 5.2, 0, 0, TAU)
    ctx.ellipse(cx + 9, boss ? 58 : 50, 4.4, 5.2, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = boss ? '#c084fc' : '#7dcea0'
    ctx.beginPath()
    ctx.arc(cx - 9, boss ? 58 : 50, 2, 0, TAU)
    ctx.arc(cx + 9, boss ? 58 : 50, 2, 0, TAU)
    ctx.fill()

    ctx.strokeStyle = boss ? 'rgba(230, 200, 255, 0.9)' : 'rgba(160, 220, 200, 0.88)'
    ctx.lineWidth = 3.2
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(cx - 24, 88)
    ctx.quadraticCurveTo(cx - 54, 108 + sway, cx - 40, 136)
    ctx.moveTo(cx + 22, 90)
    ctx.quadraticCurveTo(cx + 52, 110 - sway, cx + 38, 138)
    ctx.stroke()
    ctx.fillStyle = boss ? '#f3e8ff' : '#e5f6ee'
    ctx.beginPath()
    ctx.ellipse(cx - 40, 138, 5, 4, 0.3, 0, TAU)
    ctx.ellipse(cx + 38, 140, 5, 4, -0.3, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = boss ? 'rgba(216,180,254,0.7)' : 'rgba(140, 210, 190, 0.6)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(cx - 40, 140)
    ctx.lineTo(cx - 48, 150)
    ctx.moveTo(cx - 40, 140)
    ctx.lineTo(cx - 34, 151)
    ctx.moveTo(cx + 38, 142)
    ctx.lineTo(cx + 30, 152)
    ctx.moveTo(cx + 38, 142)
    ctx.lineTo(cx + 46, 152)
    ctx.stroke()

    if (boss) {
      ctx.strokeStyle = 'rgba(232, 184, 74, 0.9)'
      ctx.lineWidth = 2.6
      ctx.beginPath()
      ctx.ellipse(cx, 78, 62, 70, 0, 0, TAU)
      ctx.stroke()
      ctx.fillStyle = '#f0c86a'
      ctx.beginPath()
      ctx.moveTo(cx - 24, 28)
      ctx.lineTo(cx - 14, 2)
      ctx.lineTo(cx - 2, 24)
      ctx.lineTo(cx + 10, 0)
      ctx.lineTo(cx + 18, 24)
      ctx.lineTo(cx + 28, 6)
      ctx.lineTo(cx + 24, 30)
      ctx.closePath()
      ctx.fill()
    }
    return node
  }

  private bakeMoth(frame: number): HTMLCanvasElement {
    const [node, ctx] = canvas(116, 86)
    const flap = [1, 0.84, 0.64, 0.88][frame]
    shade(ctx, 58, 42, 40, 'rgba(255, 220, 120, 0.72)', 'rgba(255, 160, 40, 0)')
    const wing = (dir: number) => {
      ctx.save()
      ctx.translate(58, 42)
      ctx.scale(1, flap)
      const g = ctx.createRadialGradient(dir * 8, -4, 2, dir * 22, -6, 42)
      g.addColorStop(0, '#fff1c2')
      g.addColorStop(0.4, '#f0b24a')
      g.addColorStop(0.78, '#c47828')
      g.addColorStop(1, '#7a4014')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(0, 2)
      ctx.quadraticCurveTo(dir * 18, -42, dir * 50, -16)
      ctx.quadraticCurveTo(dir * 46, 8, dir * 28, 18)
      ctx.quadraticCurveTo(dir * 12, 16, 0, 8)
      ctx.closePath()
      ctx.fill()
      ink(ctx, 'rgba(80, 40, 12, 0.62)', 1.6)
      ctx.save()
      ctx.clip()
      grain(ctx, 116, 86, 15, 0.04)
      ctx.restore()
      ctx.strokeStyle = 'rgba(90, 40, 12, 0.45)'
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.moveTo(2, 0)
      ctx.quadraticCurveTo(dir * 22, -16, dir * 42, -10)
      ctx.moveTo(2, 4)
      ctx.quadraticCurveTo(dir * 18, 8, dir * 30, 12)
      ctx.stroke()
      ctx.fillStyle = 'rgba(90, 28, 16, 0.62)'
      ctx.beginPath()
      ctx.ellipse(dir * 28, -8, 9, 11, dir * 0.25, 0, TAU)
      ctx.fill()
      ctx.fillStyle = '#fff6d0'
      ctx.beginPath()
      ctx.arc(dir * 28, -8, 3, 0, TAU)
      ctx.fill()
      ctx.fillStyle = 'rgba(255, 230, 160, 0.35)'
      ctx.beginPath()
      ctx.ellipse(dir * 16, -16, 6, 3, dir * 0.4, 0, TAU)
      ctx.fill()
      ctx.restore()
    }
    wing(-1)
    wing(1)
    const body = ctx.createLinearGradient(58, 24, 58, 62)
    body.addColorStop(0, '#fff8e4')
    body.addColorStop(1, '#e0c48a')
    ctx.fillStyle = body
    ctx.beginPath()
    ctx.ellipse(58, 42, 7.5, 18, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#8a6230'
    ctx.beginPath()
    ctx.ellipse(58, 28, 4.4, 5.2, 0, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = '#c9a36a'
    ctx.lineWidth = 1.7
    ctx.beginPath()
    ctx.moveTo(55, 26)
    ctx.quadraticCurveTo(42, 8, 34, 6)
    ctx.moveTo(61, 26)
    ctx.quadraticCurveTo(74, 8, 82, 6)
    ctx.stroke()
    ctx.fillStyle = '#ffe7a0'
    ctx.beginPath()
    ctx.arc(34, 6, 1.8, 0, TAU)
    ctx.arc(82, 6, 1.8, 0, TAU)
    ctx.fill()
    return node
  }

  private bakeBrute(boss: boolean, frame: number): HTMLCanvasElement {
    const w = boss ? 220 : 156
    const h = boss ? 240 : 176
    const [node, ctx] = canvas(w, h)
    const cx = boss ? 110 : 78
    const stride = Math.sin((frame / 4) * TAU) * (boss ? 7 : 5)
    ctx.fillStyle = 'rgba(0,0,0,0.44)'
    ctx.beginPath()
    ctx.ellipse(cx, h - 12, boss ? 64 : 44, 12, 0, 0, TAU)
    ctx.fill()

    const leg = (x: number, dir: number) => {
      ctx.fillStyle = boss ? '#4a2c22' : '#1c3028'
      ctx.beginPath()
      ctx.moveTo(x - 12, h - 62)
      ctx.quadraticCurveTo(x - 16 + dir * stride, h - 36, x - 14 + dir * stride, h - 20)
      ctx.lineTo(x + 12 + dir * stride, h - 20)
      ctx.quadraticCurveTo(x + 14, h - 40, x + 12, h - 62)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#120c08'
      ctx.beginPath()
      ctx.ellipse(x + dir * stride, h - 16, boss ? 16 : 12, 6, 0, 0, TAU)
      ctx.fill()
    }
    leg(cx - (boss ? 24 : 16), 1)
    leg(cx + (boss ? 24 : 16), -1)

    const body = ctx.createRadialGradient(cx - 12, h * 0.46, 8, cx, h * 0.52, boss ? 70 : 48)
    body.addColorStop(0, boss ? '#c49262' : '#7a9a84')
    body.addColorStop(0.4, boss ? '#7a4a34' : '#345848')
    body.addColorStop(1, boss ? '#2a1610' : '#101c18')
    ctx.fillStyle = body
    ctx.beginPath()
    ctx.moveTo(cx - (boss ? 40 : 28), h * 0.34)
    ctx.quadraticCurveTo(cx - (boss ? 70 : 50), h * 0.42, cx - (boss ? 62 : 44), h * 0.62)
    ctx.quadraticCurveTo(cx - (boss ? 48 : 34), h * 0.76, cx, h * 0.74)
    ctx.quadraticCurveTo(cx + (boss ? 50 : 36), h * 0.76, cx + (boss ? 64 : 46), h * 0.6)
    ctx.quadraticCurveTo(cx + (boss ? 72 : 52), h * 0.4, cx + (boss ? 38 : 26), h * 0.32)
    ctx.quadraticCurveTo(cx, h * 0.24, cx - (boss ? 40 : 28), h * 0.34)
    ctx.closePath()
    ctx.fill()
    ink(ctx, 'rgba(8, 12, 10, 0.84)', 2.5)
    ctx.save()
    ctx.beginPath()
    ctx.ellipse(cx, h * 0.52, boss ? 62 : 44, boss ? 48 : 34, 0, 0, TAU)
    ctx.clip()
    speckles(ctx, w, h, boss ? 90 : 54, 'rgba(20, 28, 18, 0.28)', 1.8, boss ? 33 : 14)
    grain(ctx, w, h, boss ? 41 : 18, 0.045)
    ctx.fillStyle = 'rgba(70, 110, 52, 0.35)'
    ctx.beginPath()
    ctx.ellipse(cx - 16, h * 0.46, 16, 8, -0.4, 0, TAU)
    ctx.ellipse(cx + 18, h * 0.58, 14, 7, 0.3, 0, TAU)
    ctx.fill()
    ctx.restore()

    ctx.fillStyle = boss ? '#5a3428' : '#24382e'
    ctx.beginPath()
    ctx.ellipse(cx - (boss ? 62 : 44), h * 0.54, boss ? 16 : 12, boss ? 28 : 20, 0.15, 0, TAU)
    ctx.ellipse(cx + (boss ? 62 : 44), h * 0.54, boss ? 16 : 12, boss ? 28 : 20, -0.15, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#1a120c'
    ctx.beginPath()
    ctx.ellipse(cx - (boss ? 64 : 46), h * 0.68, boss ? 14 : 10, 7, 0, 0, TAU)
    ctx.ellipse(cx + (boss ? 64 : 46), h * 0.68, boss ? 14 : 10, 7, 0, 0, TAU)
    ctx.fill()

    ctx.strokeStyle = '#d4b06a'
    ctx.lineWidth = boss ? 3.4 : 2.6
    ctx.beginPath()
    ctx.moveTo(cx - 28, h * 0.46)
    ctx.quadraticCurveTo(cx - 8, h * 0.7, cx + 10, h * 0.5)
    ctx.quadraticCurveTo(cx + 22, h * 0.66, cx + 30, h * 0.48)
    ctx.stroke()
    ctx.strokeStyle = '#8a6a3a'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(cx - 24, h * 0.54)
    ctx.quadraticCurveTo(cx, h * 0.76, cx + 26, h * 0.52)
    ctx.stroke()
    ctx.fillStyle = '#e8b84a'
    for (let i = 0; i < 6; i++) {
      ctx.beginPath()
      ctx.arc(cx - 22 + i * 9, h * 0.58 + Math.sin(i * 1.2) * 5, 2.4, 0, TAU)
      ctx.fill()
    }

    ctx.fillStyle = boss ? '#2a1c16' : '#14241e'
    ctx.beginPath()
    ctx.ellipse(cx, h * 0.28, boss ? 28 : 20, boss ? 24 : 18, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = boss ? '#6a4030' : '#2c4036'
    ctx.beginPath()
    ctx.moveTo(cx - 24, h * 0.24)
    ctx.quadraticCurveTo(cx, h * 0.16, cx + 24, h * 0.24)
    ctx.lineTo(cx + 20, h * 0.3)
    ctx.quadraticCurveTo(cx, h * 0.26, cx - 20, h * 0.3)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = boss ? '#ffb347' : '#ff6a4a'
    ctx.beginPath()
    ctx.ellipse(cx - 9, h * 0.29, 4.2, 3.4, 0, 0, TAU)
    ctx.ellipse(cx + 9, h * 0.29, 4.2, 3.4, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#1a0806'
    ctx.beginPath()
    ctx.arc(cx - 8, h * 0.295, 1.5, 0, TAU)
    ctx.arc(cx + 10, h * 0.295, 1.5, 0, TAU)
    ctx.fill()
    ctx.fillStyle = 'rgba(20, 8, 6, 0.7)'
    ctx.fillRect(cx - 8, h * 0.34, 16, 3)

    const lx = cx + (boss ? 54 : 38)
    const ly = h * 0.5
    shade(ctx, lx, ly, 24, 'rgba(255, 210, 100, 0.95)', 'rgba(255, 140, 40, 0)')
    ctx.strokeStyle = '#c9a36a'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(lx, ly - 16)
    ctx.quadraticCurveTo(lx + 4, ly - 8, lx, ly - 2)
    ctx.stroke()
    ctx.fillStyle = '#6b4420'
    ctx.fillRect(lx - 9, ly - 2, 18, 20)
    const glass = ctx.createLinearGradient(lx - 7, ly, lx + 7, ly + 16)
    glass.addColorStop(0, '#fff4c4')
    glass.addColorStop(1, '#e0a040')
    ctx.fillStyle = glass
    ctx.fillRect(lx - 7, ly + 1, 14, 14)
    ctx.fillStyle = '#fff8dc'
    ctx.beginPath()
    ctx.arc(lx, ly + 8, 3.2, 0, TAU)
    ctx.fill()

    if (boss) {
      ctx.strokeStyle = 'rgba(255, 130, 70, 0.9)'
      ctx.lineWidth = 3.6
      ctx.beginPath()
      ctx.ellipse(cx, h * 0.5, 90, 86, 0, 0, TAU)
      ctx.stroke()
      ctx.fillStyle = '#7a1c18'
      ctx.beginPath()
      ctx.moveTo(cx - 26, h * 0.16)
      ctx.lineTo(cx + 26, h * 0.16)
      ctx.lineTo(cx + 22, h * 0.22)
      ctx.lineTo(cx - 22, h * 0.22)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#e8b84a'
      ctx.fillRect(cx - 4, h * 0.17, 8, 4)
    }
    return node
  }
}
