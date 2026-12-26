import { SOUND } from './config'
import { clamp, lerp } from './storm/geo'
import type { StormState } from './storm/storm'

/** Son génératif : nappe grave, souffle du vent, notes cristallines. Coupé par défaut. */
export class Sound {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private send!: GainNode
  private windGain!: GainNode
  private windFilter!: BiquadFilterNode
  private droneFilter!: BiquadFilterNode
  private droneGain!: GainNode
  private wait = 2
  private gustEnv = 0
  on = false

  toggle(): boolean {
    this.on = !this.on
    if (this.on && !this.ctx) this.build()
    const c = this.ctx
    if (c) {
      if (this.on) void c.resume()
      this.master.gain.cancelScheduledValues(c.currentTime)
      this.master.gain.setTargetAtTime(this.on ? SOUND.master : 0, c.currentTime, this.on ? 0.9 : 0.25)
      if (!this.on) setTimeout(() => !this.on && void c.suspend(), 1500)
    }
    return this.on
  }

  gust(strength: number) {
    this.gustEnv = Math.max(this.gustEnv, strength)
  }

  private build() {
    const c = (this.ctx = new AudioContext())
    this.master = c.createGain()
    this.master.gain.value = 0
    const limiter = c.createDynamicsCompressor()
    this.master.connect(limiter).connect(c.destination)

    // Réverbération : un bruit qui s'éteint sur cinq secondes.
    const len = c.sampleRate * 5
    const ir = c.createBuffer(2, len, c.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch)
      let low = 0
      for (let i = 0; i < len; i++) {
        const t = i / len
        low += ((Math.random() * 2 - 1) - low) * lerp(0.65, 0.12, t)
        d[i] = low * Math.pow(1 - t, 2.6)
      }
    }
    const reverb = c.createConvolver()
    reverb.buffer = ir
    this.send = c.createGain()
    this.send.gain.value = 0.9
    this.send.connect(reverb).connect(this.master)

    // Nappe : la grave, sa quinte et son octave, légèrement désaccordées.
    this.droneFilter = c.createBiquadFilter()
    this.droneFilter.type = 'lowpass'
    this.droneFilter.frequency.value = 220
    this.droneGain = c.createGain()
    this.droneGain.gain.value = SOUND.drone
    this.droneFilter.connect(this.droneGain)
    this.droneGain.connect(this.master)
    this.droneGain.connect(this.send)
    for (const [f, g, type] of [[55, 0.5, 'triangle'], [55.18, 0.4, 'sawtooth'], [82.4, 0.24, 'triangle'], [110.3, 0.16, 'sawtooth'], [164.6, 0.06, 'triangle']] as const) {
      const o = c.createOscillator()
      o.type = type
      o.frequency.value = f
      const a = c.createGain()
      a.gain.value = g
      const lfo = c.createOscillator()
      lfo.frequency.value = 0.03 + Math.random() * 0.05
      const depth = c.createGain()
      depth.gain.value = g * 0.4
      lfo.connect(depth).connect(a.gain)
      o.connect(a).connect(this.droneFilter)
      o.start()
      lfo.start()
    }

    // Souffle : bruit filtré.
    const noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate)
    const n = noise.getChannelData(0)
    let b = 0
    for (let i = 0; i < n.length; i++) {
      b = 0.97 * b + 0.03 * (Math.random() * 2 - 1)
      n[i] = b * 5
    }
    // Raccord sans clic entre la fin et le début.
    const fade = 4000
    for (let i = 0; i < fade; i++) n[n.length - fade + i] = lerp(n[n.length - fade + i], n[i], i / fade)
    const src = c.createBufferSource()
    src.buffer = noise
    src.loop = true
    src.loopStart = fade / c.sampleRate
    this.windFilter = c.createBiquadFilter()
    this.windFilter.type = 'bandpass'
    this.windFilter.Q.value = 0.8
    this.windFilter.frequency.value = 350
    this.windGain = c.createGain()
    this.windGain.gain.value = 0
    src.connect(this.windFilter).connect(this.windGain)
    this.windGain.connect(this.master)
    this.windGain.connect(this.send)
    src.start()
  }

  private bell(intensity: number) {
    const c = this.ctx!
    const t = c.currentTime + 0.02
    const step = SOUND.scale[Math.floor(Math.random() * SOUND.scale.length)]
    const oct = 12 * (3 + Math.floor(Math.random() * (1.4 + 1.2 * intensity)))
    const f = 55 * Math.pow(2, (step + oct) / 12)
    const pan = c.createStereoPanner()
    pan.pan.value = Math.random() * 1.4 - 0.7
    pan.connect(this.send)
    const dry = c.createGain()
    dry.gain.value = 0.3
    pan.connect(dry).connect(this.master)
    // Partiels légèrement inharmoniques : un timbre de verre.
    for (const [k, g, d] of [[1, 1, 3.6], [2.76, 0.28, 1.7], [5.4, 0.1, 0.8]]) {
      const o = c.createOscillator()
      o.frequency.value = f * k
      const e = c.createGain()
      const peak = SOUND.bells * g * lerp(0.35, 0.9, intensity) * (0.6 + 0.4 * Math.random())
      e.gain.setValueAtTime(0, t)
      e.gain.linearRampToValueAtTime(peak, t + 0.012)
      e.gain.exponentialRampToValueAtTime(1e-4, t + d)
      o.connect(e).connect(pan)
      o.start(t)
      o.stop(t + d + 0.1)
    }
  }

  /** @param heard part de l'aurore audible : à Bruxelles par temps calme, presque rien */
  update(s: StormState, dt: number, heard: number) {
    const c = this.ctx
    if (!c || !this.on) return
    this.gustEnv *= Math.exp(-dt / 1.9)
    const t = c.currentTime
    const wind = clamp(0.06 + 0.35 * (s.kp / 9) + 0.9 * this.gustEnv)
    this.windGain.gain.setTargetAtTime(SOUND.wind * wind, t, 0.25)
    this.windFilter.frequency.setTargetAtTime(260 + 900 * wind, t, 0.3)
    this.droneFilter.frequency.setTargetAtTime(170 + 260 * s.green + 120 * s.tail, t, 0.8)
    this.wait -= dt
    if (this.wait <= 0) {
      const k = clamp((s.green - 0.1) / 0.9) * heard
      if (Math.random() < 0.25 + heard) this.bell(k)
      this.wait = lerp(SOUND.bellSlow, SOUND.bellFast, Math.sqrt(k)) * (0.5 + Math.random())
    }
  }
}
