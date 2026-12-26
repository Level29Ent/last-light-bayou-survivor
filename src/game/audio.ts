export class AudioBus {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private ambient: { stop: () => void } | null = null
  muted = false

  unlock(): void {
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new Ctx()
      this.master = this.ctx.createGain()
      this.master.gain.value = this.muted ? 0 : 0.22
      this.master.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.22, this.ctx.currentTime, 0.02)
    }
  }

  startAmbient(): void {
    this.unlock()
    if (!this.ctx || !this.master || this.ambient) return
    const ctx = this.ctx
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const src = ctx.createBufferSource()
    src.buffer = noise
    src.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 280
    const gain = ctx.createGain()
    gain.gain.value = 0.18
    src.connect(filter)
    filter.connect(gain)
    gain.connect(this.master)
    src.start()

    const drone = ctx.createOscillator()
    drone.type = 'sine'
    drone.frequency.value = 55
    const dg = ctx.createGain()
    dg.gain.value = 0.05
    drone.connect(dg)
    dg.connect(this.master)
    drone.start()

    let chirpTimer = 0
    const chirp = () => {
      if (!this.ctx) return
      this.tone(1800 + Math.random() * 900, 0.05, 'sine', 0.03)
      chirpTimer = window.setTimeout(chirp, 700 + Math.random() * 1600)
    }
    chirp()

    this.ambient = {
      stop: () => {
        window.clearTimeout(chirpTimer)
        try { src.stop() } catch { /* already stopped */ }
        try { drone.stop() } catch { /* already stopped */ }
      },
    }
  }

  stopAmbient(): void {
    this.ambient?.stop()
    this.ambient = null
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, slide = 0): void {
    if (!this.ctx || !this.master || this.muted) return
    const t = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur)
    g.gain.setValueAtTime(gain, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(g)
    g.connect(this.master)
    osc.start(t)
    osc.stop(t + dur + 0.02)
  }

  private noiseBurst(dur: number, gain: number, freq: number): void {
    if (!this.ctx || !this.master || this.muted) return
    const ctx = this.ctx
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length)
    const src = ctx.createBufferSource()
    src.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = freq
    const g = ctx.createGain()
    g.gain.value = gain
    src.connect(filter)
    filter.connect(g)
    g.connect(this.master)
    src.start()
  }

  shoot(): void {
    this.noiseBurst(0.035, 0.09, 2200)
    this.tone(520, 0.06, 'square', 0.07, -240)
    this.tone(180, 0.08, 'triangle', 0.05, -80)
  }
  scatter(): void {
    this.noiseBurst(0.16, 0.22, 520)
    this.noiseBurst(0.08, 0.12, 1400)
    this.tone(90, 0.16, 'sawtooth', 0.1, -40)
  }
  zap(): void {
    this.noiseBurst(0.08, 0.08, 2400)
    this.tone(980, 0.08, 'sawtooth', 0.07, 520)
    this.tone(1480, 0.05, 'square', 0.04, -200)
  }
  nova(): void {
    this.tone(140, 0.28, 'sine', 0.11, 260)
    this.tone(420, 0.16, 'triangle', 0.05, 80)
    this.noiseBurst(0.18, 0.09, 900)
  }
  drone(): void {
    this.tone(240, 0.06, 'triangle', 0.05, 60)
    this.tone(480, 0.04, 'sine', 0.03, 40)
  }
  hit(): void {
    this.tone(140, 0.06, 'triangle', 0.07, -80)
    this.tone(90, 0.05, 'sine', 0.05, -30)
    this.noiseBurst(0.05, 0.07, 380)
  }
  crit(): void {
    this.tone(660, 0.06, 'triangle', 0.06, 180)
    this.tone(990, 0.08, 'sine', 0.04)
  }
  kill(): void {
    this.tone(150, 0.09, 'triangle', 0.06, -100)
    this.noiseBurst(0.07, 0.06, 380)
  }
  private pickupStep = 0
  pickup(): void {
    const step = this.pickupStep
    this.pickupStep = (this.pickupStep + 1) % 8
    this.tone(660 + step * 55, 0.05, 'sine', 0.045, 80)
    this.tone(880 + step * 60, 0.06, 'sine', 0.04, 60)
    this.tone(1180 + step * 70, 0.08, 'triangle', 0.035)
  }
  gold(): void {
    this.tone(980, 0.06, 'triangle', 0.055, 160)
    this.tone(1310, 0.08, 'sine', 0.04)
  }
  level(): void {
    this.tone(392, 0.14, 'sine', 0.08)
    this.tone(523, 0.16, 'sine', 0.07)
    this.tone(659, 0.2, 'sine', 0.065)
    this.tone(784, 0.28, 'triangle', 0.05)
  }
  hurt(): void { this.tone(110, 0.14, 'sawtooth', 0.1, -40); this.noiseBurst(0.08, 0.05, 220) }
  boss(): void {
    this.tone(62, 0.55, 'sawtooth', 0.13, -16)
    this.tone(93, 0.4, 'square', 0.05, -10)
    this.noiseBurst(0.35, 0.12, 160)
  }
  extract(): void {
    this.noiseBurst(0.28, 0.1, 700)
    this.tone(220, 0.22, 'triangle', 0.07, 180)
    this.tone(440, 0.3, 'sine', 0.06, 80)
  }
  dash(): void {
    this.noiseBurst(0.12, 0.08, 1200)
    this.tone(280, 0.1, 'sine', 0.05, 220)
  }
  ult(): void {
    this.noiseBurst(0.32, 0.16, 280)
    this.tone(90, 0.4, 'sawtooth', 0.12, 180)
    this.tone(220, 0.35, 'triangle', 0.08, 240)
    this.tone(660, 0.28, 'sine', 0.06, 120)
  }
  smash(): void {
    this.noiseBurst(0.12, 0.14, 380)
    this.tone(140, 0.1, 'square', 0.06, -50)
  }
  chest(): void {
    this.tone(523, 0.1, 'sine', 0.07)
    this.tone(659, 0.12, 'sine', 0.06)
    this.tone(784, 0.16, 'triangle', 0.06)
    this.tone(1046, 0.22, 'sine', 0.05)
  }
  ui(): void { this.tone(520, 0.05, 'sine', 0.04) }
  evolve(): void {
    this.tone(440, 0.12, 'sine', 0.07)
    this.tone(660, 0.18, 'sine', 0.07)
    this.tone(880, 0.24, 'triangle', 0.06)
    this.tone(1174, 0.3, 'sine', 0.04)
  }
  revive(): void { this.tone(300, 0.2, 'sine', 0.08, 200); this.tone(600, 0.25, 'triangle', 0.06) }
}
