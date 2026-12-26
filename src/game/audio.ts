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

  shoot(): void { this.tone(420, 0.07, 'square', 0.08, -180); this.noiseBurst(0.04, 0.05, 1800) }
  scatter(): void { this.noiseBurst(0.12, 0.16, 700); this.tone(140, 0.1, 'sawtooth', 0.08, -60) }
  zap(): void { this.tone(880, 0.09, 'sawtooth', 0.07, 400); this.tone(1320, 0.06, 'square', 0.04) }
  nova(): void { this.tone(180, 0.22, 'sine', 0.1, 220); this.noiseBurst(0.16, 0.08, 900) }
  drone(): void { this.tone(260, 0.05, 'triangle', 0.05, 40) }
  hit(): void { this.tone(220, 0.04, 'square', 0.04, -80) }
  kill(): void { this.tone(160, 0.08, 'triangle', 0.06, -90); this.noiseBurst(0.06, 0.05, 400) }
  pickup(): void { this.tone(740, 0.06, 'sine', 0.05, 180) }
  gold(): void { this.tone(980, 0.07, 'triangle', 0.06, 220) }
  level(): void { this.tone(392, 0.12, 'sine', 0.08); this.tone(523, 0.16, 'sine', 0.07); this.tone(659, 0.2, 'sine', 0.06) }
  hurt(): void { this.tone(110, 0.14, 'sawtooth', 0.1, -40) }
  boss(): void { this.tone(70, 0.4, 'sawtooth', 0.12, -20); this.noiseBurst(0.3, 0.1, 180) }
  extract(): void { this.tone(330, 0.18, 'triangle', 0.08); this.tone(494, 0.28, 'triangle', 0.07) }
  ui(): void { this.tone(520, 0.05, 'sine', 0.04) }
  evolve(): void { this.tone(440, 0.12, 'sine', 0.07); this.tone(660, 0.18, 'sine', 0.07); this.tone(880, 0.24, 'triangle', 0.06) }
  revive(): void { this.tone(300, 0.2, 'sine', 0.08, 200); this.tone(600, 0.25, 'triangle', 0.06) }
}
