export class Input {
  readonly keys = new Set<string>()
  moveX = 0
  moveY = 0
  pointerDown = false
  usingTouch = false
  private dashQueued = false
  private ultQueued = false

  private stickId: number | null = null
  private originX = 0
  private originY = 0
  private readonly stick: HTMLElement
  private readonly knob: HTMLElement
  private readonly radius = 46

  constructor(stick: HTMLElement, knob: HTMLElement) {
    this.stick = stick
    this.knob = knob

    window.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase()
      this.keys.add(key)
      if (key === ' ' || key === 'shift') this.dashQueued = true
      if (key === 'e' || key === 'q') this.ultQueued = true
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault()
    })
    document.getElementById('btn-dash')?.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      e.stopPropagation()
      this.dashQueued = true
    })
    document.getElementById('btn-ult')?.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      e.stopPropagation()
      this.ultQueued = true
    })
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()))
    window.addEventListener('blur', () => this.keys.clear())

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      const target = e.target as HTMLElement | null
      if (target?.closest('button, .screen:not(.hidden), #hud')) return
      this.usingTouch = e.pointerType !== 'mouse' || this.usingTouch
      if (e.pointerType === 'mouse' && !this.usingTouch) return
      if (e.clientX > window.innerWidth * 0.55) return
      this.pointerDown = true
      this.stickId = e.pointerId
      this.originX = e.clientX
      this.originY = e.clientY
      try { (e.target as HTMLElement | null)?.setPointerCapture?.(e.pointerId) } catch { /* ignore */ }
      this.stick.classList.remove('hidden')
      this.stick.style.left = `${e.clientX}px`
      this.stick.style.top = `${e.clientY}px`
      this.knob.style.transform = 'translate(0px, 0px)'
      this.moveX = 0
      this.moveY = 0
    }

    const onMove = (e: PointerEvent) => {
      if (this.stickId !== e.pointerId) return
      let dx = e.clientX - this.originX
      let dy = e.clientY - this.originY
      const len = Math.hypot(dx, dy)
      if (len > this.radius) {
        dx = (dx / len) * this.radius
        dy = (dy / len) * this.radius
      }
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`
      const mag = Math.min(1, Math.max(0, (len - 4) / (this.radius - 4)))
      if (len < 4) {
        this.moveX = 0
        this.moveY = 0
      } else {
        this.moveX = (dx / (len || 1)) * mag
        this.moveY = (dy / (len || 1)) * mag
      }
    }

    const onUp = (e: PointerEvent) => {
      if (this.stickId !== e.pointerId) return
      this.stickId = null
      this.pointerDown = false
      this.moveX = 0
      this.moveY = 0
      this.stick.classList.add('hidden')
    }

    window.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  axis(): { x: number; y: number } {
    let x = 0
    let y = 0
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1
    if (this.keys.has('w') || this.keys.has('arrowup')) y -= 1
    if (this.keys.has('s') || this.keys.has('arrowdown')) y += 1
    if (x || y) {
      const len = Math.hypot(x, y)
      return { x: x / len, y: y / len }
    }
    const mag = Math.hypot(this.moveX, this.moveY)
    if (mag > 1) return { x: this.moveX / mag, y: this.moveY / mag }
    return { x: this.moveX, y: this.moveY }
  }

  pressed(key: string): boolean {
    return this.keys.has(key)
  }

  consumeDash(): boolean {
    const queued = this.dashQueued
    this.dashQueued = false
    return queued
  }

  consumeUlt(): boolean {
    const queued = this.ultQueued
    this.ultQueued = false
    return queued
  }
}
