import { GESTURE } from '../config'
import { clamp } from './geo'

/**
 * Force d'une bouffée.
 * @param hold durée du maintien, en secondes
 * @param travel chemin parcouru vers la Terre, en fraction de l'écran
 * @param speed vitesse vers la Terre au relâchement, en écrans par seconde
 */
export function gustStrength(hold: number, travel: number, speed: number): number {
  if (travel < GESTURE.minTravel) return 0
  const h = clamp(hold / GESTURE.fullHold)
  const v = clamp(speed / GESTURE.fullSpeed)
  const s = GESTURE.holdShare * h + (1 - GESTURE.holdShare) * v
  return clamp(Math.max(GESTURE.minStrength, s))
}
