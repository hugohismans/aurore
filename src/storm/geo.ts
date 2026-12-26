import { CITIES, PHYSICS, VISIBILITY, type CityId } from '../config'

const RAD = Math.PI / 180

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Latitude magnétique la plus basse où l'aurore passe au zénith. */
export function zenithLimit(kp: number): number {
  return PHYSICS.zenithLimitAtKp0 - PHYSICS.degreesPerKp * clamp(kp, 0, 9)
}

/** Latitude magnétique de l'arc vert principal. */
export const mainArc = (kp: number) => zenithLimit(kp) + VISIBILITY.mainArcOffset

/** Latitude magnétique du halo rouge diffus. */
export const redEdge = (kp: number) => zenithLimit(kp) + VISIBILITY.redEdgeOffset

/** Bord nord de l'ovale. */
export const polewardEdge = (kp: number) =>
  lerp(VISIBILITY.polewardQuiet, VISIBILITY.polewardStorm, clamp(kp / 9))

/**
 * Hauteur apparente (degrés) d'une lumière située à `altitudeKm`, à
 * `distanceDeg` degrés de latitude. Négative : cachée par la courbure de la Terre.
 */
export function elevation(distanceDeg: number, altitudeKm: number): number {
  const psi = Math.abs(distanceDeg) * RAD
  const r = PHYSICS.earthRadiusKm
  if (psi < 1e-6) return 90
  return Math.atan2(Math.cos(psi) - r / (r + altitudeKm), Math.sin(psi)) / RAD
}

export type SkyKind = 'rien' | 'lueur' | 'horizon' | 'zenith'

export interface CitySky {
  /** Hauteur apparente de l'arc vert et du haut de la lueur rouge. */
  greenElevation: number
  redElevation: number
  /** Part de chaque couleur qui passe au-dessus de l'horizon, de 0 à 1. */
  green: number
  red: number
  kind: SkyKind
}

/** Ce qu'on peut voir depuis une ville, pour un niveau donné. */
export function citySky(city: CityId, kp: number): CitySky {
  const lat = CITIES[city].magLat
  // Distance jusqu'à l'arc le plus proche : 0 si la ville est sous l'ovale.
  const distance = (south: number) => Math.max(0, south - lat, lat - polewardEdge(kp))
  const greenElevation = elevation(distance(mainArc(kp)), PHYSICS.greenAltitudeKm)
  const redElevation = elevation(distance(redEdge(kp)), PHYSICS.redAltitudeKm)
  const h = VISIBILITY.hazeElevation
  const green = smoothstep(h * 0.5, h * 3, greenElevation)
  const red = smoothstep(h, h * 4.5, redElevation)
  const kind: SkyKind =
    greenElevation > 45 ? 'zenith' : green > 0.25 ? 'horizon' : red > 0.12 ? 'lueur' : 'rien'
  return { greenElevation, redElevation, green, red, kind }
}
