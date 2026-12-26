import { STORM } from '../config'
import { clamp, zenithLimit } from './geo'

/**
 * État unique de la tempête. Il pilote les deux vues, le son et les textes.
 * Aucune dépendance au rendu : tout est testable.
 */
export interface StormState {
  time: number
  /** Niveau maintenu par le curseur. */
  baseKp: number
  /** Surplus temporaire apporté par les gestes. */
  boost: number
  /** Niveau affiché, lissé, de 0 à 9. */
  kp: number
  /** Pression du vent sur le bouclier, de 0 à 1. */
  pressure: number
  /** Énergie accumulée dans la queue, de 0 à 1. */
  tail: number
  /** Activité due aux claquements, de 0 à 1. */
  substorm: number
  /** Intensité rapide (vert) et lente (rouge). */
  green: number
  red: number
  /** Limite sud de l'aurore au zénith, latitude magnétique, lissée. */
  limit: number
  /** Temps écoulé depuis le dernier claquement. */
  sinceSnap: number
  /** Énergie de la queue juste avant le dernier claquement. */
  snapEnergy: number
  snaps: number
}

export type StormEvent = 'souffle' | 'impact' | 'tension' | 'claquement' | 'embrasement'

interface Gust {
  at: number
  strength: number
}

const approach = (x: number, target: number, tau: number, dt: number) =>
  target + (x - target) * Math.exp(-dt / tau)

export class Storm {
  state: StormState
  private gusts: Gust[] = []
  /** Énergie encore en train d'entrer dans la queue. */
  private inflow = 0
  /** Arrivées d'électrons prévues. */
  private arrivals: Gust[] = []
  private tense = false
  private listeners = new Set<(e: StormEvent, strength: number) => void>()

  constructor(kp: number = STORM.initialKp) {
    const steady = Storm.steadyAurora(kp)
    this.state = {
      time: 0,
      baseKp: kp,
      boost: 0,
      kp,
      pressure: Storm.steadyPressure(kp),
      tail: 0.2,
      substorm: 0,
      green: steady,
      red: steady,
      limit: zenithLimit(kp),
      sinceSnap: 1e3,
      snapEnergy: 0,
      snaps: 0,
    }
  }

  static steadyAurora = (kp: number) => STORM.quietAurora + STORM.auroraPerKp * kp
  static steadyPressure = (kp: number) => 0.62 * (kp / 9)

  on(fn: (e: StormEvent, strength: number) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private emit(e: StormEvent, strength: number) {
    for (const fn of this.listeners) fn(e, strength)
  }

  /** Niveau maintenu par le curseur. */
  setBase(kp: number) {
    this.state.baseKp = clamp(kp, 0, 9)
  }

  /** Envoie une bouffée de force 0 à 1. Elle met `windTravel` secondes à arriver. */
  gust(strength: number) {
    const s = clamp(strength)
    if (s <= 0) return
    this.gusts.push({ at: this.state.time + STORM.windTravel, strength: s })
    this.emit('souffle', s)
  }

  /** Avance le temps. Les grands pas sont découpés pour rester stables. */
  update(dt: number) {
    let left = Math.min(dt, 60)
    while (left > 1e-9) {
      const h = Math.min(left, 1 / 30)
      this.step(h)
      left -= h
    }
  }

  private step(dt: number) {
    const s = this.state
    s.time += dt
    s.sinceSnap += dt

    this.gusts = this.gusts.filter((g) => {
      if (g.at > s.time) return true
      this.impact(g.strength)
      return false
    })

    // Niveau : le curseur tient la base, les gestes s'y ajoutent puis s'effacent.
    s.boost *= Math.pow(0.5, dt / STORM.boostHalfLife)
    const target = clamp(s.baseKp + s.boost, 0, 9)
    s.kp = approach(s.kp, target, target > s.kp ? STORM.levelRise : STORM.sliderFollow, dt)
    s.pressure = approach(s.pressure, Storm.steadyPressure(s.kp), STORM.pressureFall, dt)

    // Queue : le vent la remplit, elle fuit doucement, et claque quand elle est pleine.
    const flow = Math.min(this.inflow, (dt / STORM.tailGustSpread) * (this.inflow + 0.25))
    this.inflow -= flow
    const fill = STORM.tailFillAtKp9 * Math.pow(s.kp / 9, STORM.tailFillPower)
    s.tail = clamp(s.tail + flow + fill * dt - (s.tail / STORM.tailLeak) * dt, 0, 1)
    if (!this.tense && s.tail > 0.62) {
      this.tense = true
      this.emit('tension', s.tail)
    } else if (s.tail < 0.4) this.tense = false
    if (s.tail >= 0.999 && s.sinceSnap > STORM.snapCooldown) this.snap()

    // Aurore : elle suit l'arrivée des électrons, pas celle du vent.
    this.arrivals = this.arrivals.filter((a) => {
      if (a.at > s.time) return true
      s.substorm = clamp(s.substorm + a.strength * (1 - 0.4 * s.substorm))
      this.emit('embrasement', a.strength)
      return false
    })
    s.substorm *= Math.exp(-dt / STORM.substormDecay)
    const aurora = clamp(Storm.steadyAurora(s.kp) + STORM.substormGain * s.substorm, 0, 1.25)
    s.green = approach(s.green, aurora, STORM.greenResponse, dt)
    s.red = approach(s.red, aurora, STORM.redResponse, dt)
    s.limit = approach(s.limit, zenithLimit(s.kp), STORM.ovalFollow, dt)
  }

  private impact(strength: number) {
    const s = this.state
    const room = 1 - clamp((s.baseKp + s.boost) / 9)
    s.boost += STORM.gustMaxBoost * strength * Math.pow(room, STORM.gustSoftness)
    s.boost = Math.min(s.boost, 9 - s.baseKp)
    s.pressure = clamp(s.pressure + 0.75 * strength)
    this.inflow += STORM.tailPerGust * strength
    this.emit('impact', strength)
  }

  private snap() {
    const s = this.state
    const strength = clamp(0.55 + 0.05 * s.kp)
    s.snapEnergy = s.tail
    s.tail = STORM.tailAfterSnap
    this.inflow *= 0.1
    this.tense = false
    s.sinceSnap = 0
    s.snaps++
    this.arrivals.push({ at: s.time + STORM.electronTravel, strength })
    this.emit('claquement', strength)
  }
}
