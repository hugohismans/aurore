import * as THREE from 'three'
import type { CityId } from '../config'

/**
 * Silhouettes dessinées en azimut et hauteur, vers le nord.
 * Rouge : clarté (neige, façades). Bleu : lumières allumées. Alpha : présence.
 */
export const LAND = { azSpan: 200, elMin: -14, elMax: 16 } as const
const W = 4096
const H = Math.round((W * (LAND.elMax - LAND.elMin)) / LAND.azSpan)
const PX = W / LAND.azSpan

type Ctx = CanvasRenderingContext2D
const X = (az: number) => (az + LAND.azSpan / 2) * PX
const Y = (el: number) => (LAND.elMax - el) * PX
const shade = (v: number, light = 0) => `rgb(${Math.round(v * 255)},0,${Math.round(light * 255)})`

function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
}

function poly(c: Ctx, pts: [number, number][], fill: string) {
  c.fillStyle = fill
  c.beginPath()
  pts.forEach(([a, e], i) => (i ? c.lineTo(X(a), Y(e)) : c.moveTo(X(a), Y(e))))
  c.closePath()
  c.fill()
}

const box = (c: Ctx, a: number, e: number, w: number, h: number, fill: string) =>
  poly(c, [[a, e], [a + w, e], [a + w, e + h], [a, e + h]], fill)

const light = (c: Ctx, a: number, e: number, r: number, v: number) => {
  c.fillStyle = shade(0.1, v)
  c.beginPath()
  c.arc(X(a), Y(e), r * PX, 0, 7)
  c.fill()
}

/** Ligne de crête par déplacement du point milieu, entre des sommets imposés. */
function ridge(peaks: [number, number][], rough: number, rnd: () => number): [number, number][] {
  let pts = peaks
  let amp = rough
  while (pts.length < 1400) {
    const next: [number, number][] = []
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]]
      next.push(a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + (rnd() - 0.5) * amp * Math.min(1, Math.abs(b[0] - a[0]))])
    }
    next.push(pts[pts.length - 1])
    pts = next
    amp *= 0.92
  }
  return pts
}

/** Plan de montagne en silhouette : neige pâle vers les sommets, noyée d'ombre en bas. */
function mountain(c: Ctx, peaks: [number, number][], snow: number, rough: number, rnd: () => number) {
  const top = ridge(peaks, rough, rnd)
  const high = Math.max(...peaks.map((p) => p[1]))
  const g = c.createLinearGradient(0, Y(high), 0, Y(0))
  g.addColorStop(0, shade(snow))
  g.addColorStop(0.45, shade(snow * 0.42))
  g.addColorStop(1, shade(snow * 0.1))
  c.save()
  c.beginPath()
  c.moveTo(X(top[0][0]), Y(-0.1))
  for (const [a, e] of top) c.lineTo(X(a), Y(e))
  c.lineTo(X(top[top.length - 1][0]), Y(-0.1))
  c.closePath()
  c.fillStyle = g
  c.fill()
  c.clip()
  // Versants à l'ombre : de grands triangles qui descendent en oblique depuis les sommets.
  for (let i = 1; i < peaks.length - 1; i++) {
    const [a, e] = peaks[i]
    if (e < peaks[i - 1][1] || e < peaks[i + 1][1]) continue
    const pts: [number, number][] = [[a, e + 0.5]]
    let x = a
    for (let k = 1; k <= 26; k++) {
      x += (rnd() - 0.36) * e * 0.055
      pts.push([x, e * (1 - k / 26) + (rnd() - 0.5) * e * 0.03])
    }
    pts.push([a + e * 3.4, -0.2], [a + e * 3, e * 0.4], [a + 0.6, e + 0.5])
    c.globalAlpha = 0.5
    poly(c, pts, shade(snow * 0.08))
  }
  c.restore()
}

function tromso(c: Ctx) {
  const r = rng(41)
  const far = ridge([[-100, 3.4], [-84, 5.2], [-68, 3], [-54, 4.7], [-40, 2.5], [-24, 3.5], [-10, 1.6], [2, 2.5], [14, 1.4], [30, 3.4], [48, 2.4], [66, 4.8], [82, 3], [100, 4.4]], 0.9, r)
  mountain(c, far.filter((_, i) => i % 110 === 0 || i === far.length - 1), 0.2, 0.9, r)
  mountain(c, [[-100, 4], [-88, 7.6], [-79, 5.4], [-70, 6.6], [-58, 3.4], [-49, 4.2], [-38, 1.5], [-30, 0.7], [-24, -0.1]], 0.42, 1.0, r)
  // Tromsdalstinden, reconnaissable à son sommet en pyramide, à l'est du détroit.
  mountain(c, [[8, -0.1], [16, 1.3], [23, 3.4], [27, 5.2], [31.5, 8.9], [36.5, 5.4], [42, 4.4], [50, 5.4], [60, 3], [72, 3.8], [86, 1.6], [100, 2.4]], 0.5, 0.95, r)
  // Rive : bande sombre, puis les lumières de Tromsdalen.
  poly(c, [[-100, 0.5], [-60, 0.35], [-30, 0.18], [0, 0.12], [30, 0.3], [70, 0.45], [100, 0.5], [100, -0.12], [-100, -0.12]], shade(0.02))
  for (let i = 0; i < 70; i++) {
    const a = 8 + Math.pow(r(), 0.8) * 42
    light(c, a, 0.12 + r() * r() * 0.75, 0.035 + r() * 0.04, 0.3 + r() * 0.6)
  }
  for (let i = 0; i < 16; i++) light(c, -70 + r() * 38, 0.12 + r() * 0.3, 0.04, 0.25 + r() * 0.4)
  // Cathédrale arctique : une suite de triangles clairs.
  for (let i = 5; i >= 0; i--)
    poly(c, [[14.2 + i * 0.22, 0.1], [15.0 + i * 0.22, 1.35 - i * 0.11], [15.8 + i * 0.22, 0.1]], i ? shade(0.22 + i * 0.05, 0.12) : shade(0.3, 0.5))
}

/** Rangée de toits en silhouette, avec cheminées et quelques fenêtres. */
function roofs(c: Ctx, r: () => number, o: { from: number; to: number; base: number; min: number; max: number; w: number; tone: number; gable: number; windows: number; stepped?: boolean }) {
  let a = o.from
  while (a < o.to) {
    const w = o.w * (0.6 + r() * 0.9)
    const e = o.min + r() * (o.max - o.min)
    const tone = o.tone * (0.7 + r() * 0.6)
    box(c, a, o.base, w + 0.03, e - o.base, shade(tone))
    const pitch = Math.min(w * 0.5, o.gable * (0.7 + r() * 0.6))
    if (o.stepped && r() > 0.55) {
      const n = 4
      for (let i = 0; i < n; i++) {
        const k = (i / n) * 0.5 * w
        box(c, a + k, e - 0.02, w - 2 * k, ((i + 1) * pitch * 1.35) / n, shade(tone))
      }
    } else if (r() > 0.35) poly(c, [[a - 0.05, e], [a + w / 2, e + pitch], [a + w + 0.05, e]], shade(tone * 1.5))
    else poly(c, [[a - 0.04, e], [a + w * 0.14, e + pitch * 0.75], [a + w * 0.86, e + pitch * 0.75], [a + w + 0.04, e]], shade(tone * 1.5))
    if (r() > 0.45) {
      const cw = o.w * 0.09
      const ca = a + w * (0.15 + r() * 0.6)
      box(c, ca, e, cw, pitch * 0.9 + o.w * 0.12, shade(tone * 0.8))
    }
    const n = Math.floor(w / (o.w * 0.2))
    for (let i = 0; i < n; i++)
      for (let k = 1; k < 4; k++)
        if (r() < o.windows) box(c, a + (i + 0.35) * (w / n), e - k * o.w * 0.27, o.w * 0.065, o.w * 0.11, shade(0.1, 0.3 + r() * 0.6))
    a += w
  }
}

function spire(c: Ctx, a: number, e0: number, w: number, tower: number, tip: number, tone: number) {
  box(c, a - w / 2, e0, w, tower - e0, shade(tone))
  poly(c, [[a - w * 0.42, tower], [a, tip], [a + w * 0.42, tower]], shade(tone))
  for (const s of [-1, 1]) poly(c, [[a + s * w * 0.5 - w * 0.09, tower], [a + s * w * 0.5, tower + (tip - tower) * 0.24], [a + s * w * 0.5 + w * 0.09, tower]], shade(tone))
}

function edimbourg(c: Ctx) {
  const r = rng(97)
  // Au loin, le Fife de l'autre côté du Firth of Forth.
  poly(c, ridge([[-100, 1.6], [-60, 1.1], [-20, 1.5], [15, 0.9], [40, 1.6], [100, 1]], 0.5, r).concat([[100, -1], [-100, -1]]), shade(0.05))
  for (let i = 0; i < 46; i++) light(c, -70 + r() * 140, 0.25 + r() * 0.5, 0.03, 0.2 + r() * 0.3)
  roofs(c, r, { from: -100, to: 100, base: -14, min: -0.6, max: 0.7, w: 1.6, tone: 0.035, gable: 0.55, windows: 0.05 })
  // Rocher et château, à l'ouest de la vieille ville.
  const rock = ridge([[-33, -1], [-30, 1.4], [-27.5, 3.6], [-25.8, 4.7], [-20, 4.9], [-13.5, 4.6], [-10.5, 3], [-7, 1.8], [-2, 0.6]], 0.75, r)
  poly(c, rock.concat([[-2, -3], [-33, -3]]), shade(0.045))
  box(c, -26, 4.2, 12.6, 0.95, shade(0.05))
  box(c, -25, 4.8, 3.6, 1.7, shade(0.055))
  poly(c, [[-25.2, 6.45], [-24.7, 7], [-21.8, 7], [-21.2, 6.45]], shade(0.06))
  box(c, -20.8, 4.8, 2.2, 1.25, shade(0.05))
  box(c, -18.3, 4.8, 2.9, 2.1, shade(0.055))
  poly(c, [[-18.4, 6.85], [-17.9, 7.45], [-15.9, 7.45], [-15.3, 6.85]], shade(0.06))
  box(c, -16.4, 6.8, 0.7, 1.15, shade(0.055))
  // La batterie en demi-lune et ses créneaux.
  box(c, -15.6, 3.9, 3.1, 1.75, shade(0.06))
  for (let i = 0; i < 9; i++) box(c, -15.6 + i * 0.35, 5.6, 0.19, 0.17, shade(0.06))
  for (let i = 0; i < 26; i++) box(c, -26 + i * 0.42, 5.1, 0.2, 0.14, shade(0.05))
  for (let i = 0; i < 15; i++) box(c, -24.6 + r() * 9.6, 5.1 + r() * 0.9, 0.1, 0.17, shade(0.1, 0.35 + r() * 0.5))
  // Le Royal Mile descend vers l'est : The Hub, la couronne de Saint-Gilles, Balmoral.
  roofs(c, r, { from: -11, to: 26, base: -3, min: 0.9, max: 2.1, w: 1.15, tone: 0.04, gable: 0.7, windows: 0.12 })
  spire(c, -6.6, 0, 0.95, 3, 6.9, 0.045)
  box(c, 0.6, 0, 1.7, 3.5, shade(0.045))
  for (const s of [-1, -0.33, 0.33, 1]) {
    c.strokeStyle = shade(0.05)
    c.lineWidth = 0.13 * PX
    c.beginPath()
    c.moveTo(X(1.45 + s * 0.8), Y(3.4))
    c.quadraticCurveTo(X(1.45 + s * 0.75), Y(4.5), X(1.45), Y(4.75))
    c.stroke()
  }
  poly(c, [[1.28, 4.6], [1.45, 5.6], [1.62, 4.6]], shade(0.05))
  box(c, 12, 0, 1.25, 4.1, shade(0.045))
  poly(c, [[11.9, 4.1], [12.2, 4.75], [12.62, 5.1], [13.05, 4.75], [13.35, 4.1]], shade(0.05))
  light(c, 12.62, 3.5, 0.2, 0.75)
  // Scott Monument, puis Arthur's Seat au loin à l'est.
  spire(c, 7.6, 0, 1.05, 2.6, 6, 0.04)
  poly(c, ridge([[27, -1], [34, 1.4], [41, 2.6], [46, 3.4], [51, 5.6], [54, 6.5], [57, 5.3], [63, 3.2], [72, 2.2], [86, -1]], 0.8, r), shade(0.035))
  // Premier plan : toits proches et arbres.
  roofs(c, r, { from: -100, to: 100, base: -14, min: -5.6, max: -3.4, w: 4.6, tone: 0.02, gable: 1.7, windows: 0.09 })
  trees(c, r, -100, -52, -3.2, 3.2, 0.014)
  trees(c, r, 58, 100, -3.4, 2.8, 0.014)
}

function trees(c: Ctx, r: () => number, from: number, to: number, base: number, h: number, tone: number) {
  c.fillStyle = shade(tone)
  for (let a = from; a < to; a += 0.7) {
    const e = base + h * (0.35 + 0.65 * Math.abs(Math.sin(a * 0.34) * Math.cos(a * 0.13)))
    for (let i = 0; i < 9; i++) {
      c.beginPath()
      c.arc(X(a + (r() - 0.5) * 1.7), Y(e - r() * 1.7), (0.2 + r() * 0.5) * PX, 0, 7)
      c.fill()
    }
    box(c, a - 0.5, -14, 1.4, e + 13, shade(tone))
  }
}

function bruxelles(c: Ctx) {
  const r = rng(1312)
  // Horizon nord : la ville basse, presque plate.
  roofs(c, r, { from: -100, to: 100, base: -14, min: 0, max: 0.55, w: 1.1, tone: 0.05, gable: 0.2, windows: 0.07 })
  // Quelques tours du quartier Nord.
  for (const [a, w, e] of [[21, 1.1, 2.5], [22.5, 0.9, 3.1], [25, 1.3, 2.2], [27.4, 0.8, 2.8], [19, 0.9, 1.7]] as const) {
    box(c, a, -1, w, e + 1, shade(0.055))
    for (let i = 0; i < 26; i++) if (r() > 0.5) box(c, a + 0.08 + Math.floor(r() * 6) * (w / 6.6), r() * (e - 0.2), 0.07, 0.07, shade(0.1, 0.2 + r() * 0.35))
  }
  // Basilique de Koekelberg, au nord-ouest.
  box(c, -38, -1, 6.4, 1.9, shade(0.05))
  c.fillStyle = shade(0.055)
  c.beginPath()
  c.ellipse(X(-34.8), Y(1.35), 1.35 * PX, 1.45 * PX, 0, Math.PI, 0)
  c.fill()
  box(c, -36.15, 0.7, 2.7, 0.7, shade(0.055))
  box(c, -34.9, 2.7, 0.2, 0.7, shade(0.055))
  for (const a of [-37.6, -32.6]) spire(c, a, 0, 0.55, 1.9, 2.5, 0.055)
  // Atomium : le cube posé sur sa pointe, neuf sphères et leurs tubes.
  atomium(c, -12.5, 0.1, 4.7)
  // Hôtel de Ville, sa flèche de dentelle.
  roofs(c, r, { from: -100, to: 100, base: -14, min: -1.6, max: -0.35, w: 2.1, tone: 0.034, gable: 0.85, windows: 0.1, stepped: true })
  const a = 5.6
  box(c, a - 4, -3, 8.6, 3.5, shade(0.04))
  poly(c, [[a - 4.1, 0.45], [a - 3.7, 1.7], [a + 4.3, 1.7], [a + 4.7, 0.45]], shade(0.045))
  box(c, a - 0.75, 0, 1.5, 4.1, shade(0.05))
  for (const s of [-0.75, 0.75]) poly(c, [[a + s - 0.13, 4], [a + s, 5.1], [a + s + 0.13, 4]], shade(0.05))
  box(c, a - 0.5, 4, 1, 1.75, shade(0.05))
  for (const s of [-0.5, 0.5]) poly(c, [[a + s - 0.1, 5.7], [a + s, 6.5], [a + s + 0.1, 5.7]], shade(0.05))
  box(c, a - 0.34, 5.7, 0.68, 1.1, shade(0.05))
  poly(c, [[a - 0.34, 6.8], [a, 9.4], [a + 0.34, 6.8]], shade(0.05))
  box(c, a - 0.035, 9.2, 0.07, 0.65, shade(0.05))
  for (let k = 0; k < 4; k++) for (const s of [-0.4, 0.2]) box(c, a + s, 1.1 + k * 0.75, 0.2, 0.42, shade(0.08, 0.32))
  // Toits proches : pignons à gradins et cheminées.
  roofs(c, r, { from: -100, to: 100, base: -14, min: -6.2, max: -3.6, w: 4.2, tone: 0.018, gable: 1.9, windows: 0.08, stepped: true })
}

function atomium(c: Ctx, az: number, base: number, h: number) {
  const s = h / Math.sqrt(3) / 1.18
  const pts: [number, number, number][] = [[0, 0, 0]]
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) pts.push([x, y, z])
  // Une grande diagonale devient verticale.
  const up = new THREE.Vector3(1, 1, 1).normalize()
  const q = new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(0, 1, 0))
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.35)
  const p = pts.map((v) => new THREE.Vector3(...v).applyQuaternion(q).applyQuaternion(turn).multiplyScalar(s / 2))
  const mid = base + h * 0.5
  const at = (v: THREE.Vector3) => [X(az + v.x), Y(mid + v.y)] as const
  const tube = (i: number, j: number) => {
    c.beginPath()
    c.moveTo(...at(p[i]))
    c.lineTo(...at(p[j]))
    c.stroke()
  }
  c.strokeStyle = shade(0.09)
  c.lineWidth = 0.085 * PX
  for (let i = 1; i < 9; i++) {
    tube(0, i)
    for (let j = i + 1; j < 9; j++) if (pts[i].filter((x, k) => x !== pts[j][k]).length === 1) tube(i, j)
  }
  p.forEach((v) => {
    const [x, y] = at(v)
    const g = c.createRadialGradient(x - 3, y - 4, 1, x, y, 0.42 * PX)
    g.addColorStop(0, shade(0.3))
    g.addColorStop(1, shade(0.07))
    c.fillStyle = g
    c.beginPath()
    c.arc(x, y, 0.42 * PX, 0, 7)
    c.fill()
    for (let k = 0; k < 5; k++) light(c, (x / PX) - LAND.azSpan / 2 + Math.cos(k * 1.26 + 1) * 0.36, LAND.elMax - y / PX + Math.sin(k * 1.26 + 1) * 0.36, 0.028, 0.6)
  })
  box(c, az - 0.05, base - 1, 0.1, 1.4, shade(0.07))
}

const PAINT: Record<CityId, (c: Ctx) => void> = { tromso, edimbourg, bruxelles }
const cache = new Map<CityId, THREE.Texture>()

export function landscapeTexture(city: CityId): THREE.Texture {
  const hit = cache.get(city)
  if (hit) return hit
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const c = canvas.getContext('2d')!
  PAINT[city](c)
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.NoColorSpace
  t.premultiplyAlpha = true
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.anisotropy = 4
  cache.set(city, t)
  return t
}
