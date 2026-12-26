import { UI } from '../config'
import { CAPTIONS, type CaptionId } from './captions'

/** Une phrase à la fois, dans l'ordre des phénomènes. Celles qui arrivent trop tard sont rangées sans être affichées. */
export class CaptionQueue {
  current = $state<CaptionId | null>(null)
  seen = $state<CaptionId[]>([])
  private waiting: { id: CaptionId; until: number }[] = []
  private left = 0
  private clock = 0

  has = (id: CaptionId) => this.seen.includes(id) || this.waiting.some((w) => w.id === id)

  push(id: CaptionId, patience = 22) {
    if (this.has(id)) return
    this.waiting.push({ id, until: this.clock + patience })
  }

  /** Priorité : remplace la phrase affichée si elle a déjà pu être lue. */
  now(id: CaptionId) {
    if (this.has(id)) return
    this.waiting = this.waiting.filter((w) => w.id !== id)
    this.waiting.unshift({ id, until: this.clock + 22 })
    if (this.current) this.left = Math.min(this.left, 2.2)
  }

  tick(dt: number, view: 'espace' | 'sol') {
    this.clock += dt
    this.left -= dt
    const fits = (id: CaptionId) => CAPTIONS[id].view === 'tout' || CAPTIONS[id].view === view
    if (this.current) {
      if (this.left <= 0 || !fits(this.current)) {
        this.current = null
        this.left = UI.captionGap
      }
      return
    }
    if (this.left > 0) return
    // Une phrase périmée n'est pas perdue : elle pourra revenir à la prochaine occasion.
    this.waiting = this.waiting.filter((w) => w.until > this.clock && fits(w.id))
    const next = this.waiting.shift()
    if (!next) return
    this.current = next.id
    this.seen.push(next.id)
    this.left = UI.captionDuration
  }
}
