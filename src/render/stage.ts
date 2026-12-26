import * as THREE from 'three'
import { GESTURE, GROUND, QUALITY, SPACE, TRANSITION, type CityId } from '../config'
import { clamp, lerp, smoothstep } from '../storm/geo'
import { gustStrength } from '../storm/gesture'
import type { Storm } from '../storm/storm'
import { createGround, AURORA_LAYER } from './ground'
import { landscapeTexture } from './landscape'
import { createPost } from './post'
import { createSpace } from './space'

const RAD = Math.PI / 180
export type View = 'espace' | 'sol'
export type AuroraColor = 'vert' | 'rouge' | 'bleu' | 'rose'

export interface StageEvents {
  /** Une couleur de l'aurore a été touchée. */
  color(c: AuroraColor, x: number, y: number): void
  /** Le regard s'est posé au sol. */
  landed(city: CityId): void
  /** L'utilisateur a envoyé sa première bouffée. */
  gust(strength: number): void
}

const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

export class Stage {
  private renderer: THREE.WebGLRenderer
  private space = createSpace()
  private ground = createGround()
  private post = createPost()
  private pick = new THREE.WebGLRenderTarget(PICK, PICK, { type: THREE.HalfFloatType })
  private raf = 0
  private last = 0
  private time = 0
  private width = 1
  private height = 1
  private dpr = 1

  view: View = 'espace'
  city: CityId = 'tromso'
  /** 0 : espace, 1 : sol. */
  private travel = 0
  private travelFrom = 0
  private travelTime = Infinity
  private landed = true
  private cityFade = 1
  private nextCity: CityId | null = null

  private yaw = 0
  private pitch = 0
  private yawTo = 0
  private pitchTo = 0

  private quality = 0
  private locked = false
  private frames: number[] = []
  private settled = 0
  private raised = new Set<number>()
  private lowered: null | { from: number; ms: number; vain: number } = null

  /** Suspend le rendu (page « Comprendre » ouverte). */
  paused = false
  reduced: boolean

  private drag: null | {
    id: number
    t0: number
    x0: number
    y0: number
    x: number
    y: number
    lastT: number
    speed: number
    moved: number
  } = null

  constructor(
    private canvas: HTMLCanvasElement,
    private storm: Storm,
    private events: StageEvents,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' })
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace
    this.renderer.autoClear = true
    this.renderer.setClearColor(0x000000, 1)
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    this.reduced = mq.matches
    mq.addEventListener('change', () => (this.reduced = mq.matches))
    const forced = new URLSearchParams(location.search).get('qualite')
    if (forced !== null) {
      this.quality = clamp(Math.round(Number(forced)) || 0, 0, QUALITY.pixelRatios.length - 1)
      this.locked = true
    }
    new ResizeObserver(() => this.resize()).observe(canvas)
    this.resize()
    canvas.addEventListener('pointerdown', this.down)
    canvas.addEventListener('pointermove', this.move)
    canvas.addEventListener('pointerup', this.up)
    canvas.addEventListener('pointercancel', this.cancel)
    document.addEventListener('visibilitychange', () => (this.last = 0))
    this.raf = requestAnimationFrame(this.frame)
  }

  destroy() {
    cancelAnimationFrame(this.raf)
    this.renderer.dispose()
  }

  // ─── Commandes ────────────────────────────────────────────────────────────

  goTo(view: View) {
    if (view === this.view) return
    this.view = view
    this.travelFrom = this.travel
    this.travelTime = 0
    this.landed = false
    this.drag = null
    this.space.wind.release(0)
    if (view === 'sol') this.yaw = this.yawTo = this.pitch = this.pitchTo = 0
  }

  setCity(city: CityId) {
    if (city === this.city && !this.nextCity) return
    if (this.travel < 0.02) this.city = city
    else this.nextCity = city
  }

  /** Bouffée au clavier ou par bouton. */
  keyboardGust(strength: number = GESTURE.keyboardStrength) {
    if (this.view === 'espace') this.space.wind.burst(420, new THREE.Vector3(-6.2, 0, 0), strength)
    this.storm.gust(strength)
    this.events.gust(strength)
  }

  look(dx: number, dy: number) {
    this.yawTo = clamp(this.yawTo + dx, -GROUND.maxYaw, GROUND.maxYaw)
    this.pitchTo = clamp(this.pitchTo + dy, 0, GROUND.maxPitchUp)
  }

  // ─── Pointeur ─────────────────────────────────────────────────────────────

  /** Direction Soleil vers Terre à l'écran, et position de la Terre (pixels). */
  sunAxis() {
    const cam = this.space.camera
    const p = (x: number) => {
      const v = new THREE.Vector3(x, 0, 0).project(cam)
      return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height }
    }
    const e = p(0)
    const s = p(-2.5)
    const d = Math.hypot(e.x - s.x, e.y - s.y) || 1
    return { earth: e, dx: (e.x - s.x) / d, dy: (e.y - s.y) / d, unit: d / 2.5 }
  }

  private worldAt(x: number, y: number) {
    const cam = this.space.camera
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2((x / this.width) * 2 - 1, 1 - (y / this.height) * 2), cam)
    // Plan passant par la Terre et contenant l'axe du Soleil, face à la caméra.
    const n = cam.position.clone().normalize()
    n.x = 0
    n.normalize()
    const out = new THREE.Vector3()
    ray.ray.intersectPlane(new THREE.Plane(n, 0), out)
    out.x = clamp(out.x, -9, 6)
    return out
  }

  private scale = () => Math.min(this.width, this.height * 1.2)

  private down = (e: PointerEvent) => {
    if (this.drag || e.button > 0) return
    this.canvas.setPointerCapture(e.pointerId)
    const { x, y } = this.local(e)
    const now = performance.now()
    this.drag = { id: e.pointerId, t0: now, x0: x, y0: y, x, y, lastT: now, speed: 0, moved: 0 }
  }

  private local(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  private move = (e: PointerEvent) => {
    const d = this.drag
    if (!d || d.id !== e.pointerId) return
    const { x, y } = this.local(e)
    const now = performance.now()
    const dt = Math.max(0.004, (now - d.lastT) / 1000)
    d.moved += Math.hypot(x - d.x, y - d.y)
    if (this.view === 'espace') {
      const ax = this.sunAxis()
      const v = ((x - d.x) * ax.dx + (y - d.y) * ax.dy) / this.scale() / dt
      d.speed = lerp(d.speed, v, clamp(dt * 14))
    } else {
      const deg = this.ground.camera.fov / this.height
      this.look(-(x - d.x) * deg, (y - d.y) * deg)
    }
    d.x = x
    d.y = y
    d.lastT = now
  }

  private up = (e: PointerEvent) => {
    const d = this.drag
    if (!d || d.id !== e.pointerId) return
    this.drag = null
    const now = performance.now()
    if (d.moved < 9) {
      this.space.wind.release(0)
      if (now - d.t0 < 700) this.touch(d.x, d.y)
      return
    }
    if (this.view !== 'espace') return
    const ax = this.sunAxis()
    const travel = ((d.x - d.x0) * ax.dx + (d.y - d.y0) * ax.dy) / this.scale()
    // Un temps d'arrêt avant de lâcher fait retomber la vitesse.
    const speed = d.speed * Math.exp(-(now - d.lastT) / 140)
    const s = gustStrength((now - d.t0) / 1000, travel, speed)
    this.space.wind.release(s)
    if (s > 0) {
      this.storm.gust(s)
      this.events.gust(s)
    }
  }

  private cancel = () => {
    this.drag = null
    this.space.wind.release(0)
  }

  /** Quelle couleur d'aurore se trouve sous le doigt ? On redessine quelques pixels de l'aurore seule. */
  private touch(x: number, y: number) {
    if (this.travel > 0.02 && this.travel < 0.98) return
    const ground = this.travel > 0.5
    const { scene, camera } = ground ? this.ground : this.space
    const size = ground ? 12 : 16
    camera.setViewOffset(this.width, this.height, x - size / 2, y - size / 2, size, size)
    camera.layers.set(AURORA_LAYER)
    this.renderer.setRenderTarget(this.pick)
    this.renderer.render(scene, camera)
    camera.layers.enableAll()
    camera.clearViewOffset()
    const buf = new Uint16Array(PICK * PICK * 4)
    this.renderer.readRenderTargetPixels(this.pick, 0, 0, PICK, PICK, buf)
    this.renderer.setRenderTarget(null)
    let [r, g, b] = [0, 0, 0]
    for (let i = 0; i < buf.length; i += 4) {
      r += THREE.DataUtils.fromHalfFloat(buf[i])
      g += THREE.DataUtils.fromHalfFloat(buf[i + 1])
      b += THREE.DataUtils.fromHalfFloat(buf[i + 2])
    }
    const n = PICK * PICK
    const c = classify(r / n, g / n, b / n)
    if (c) this.events.color(c, x, y)
  }

  // ─── Image ────────────────────────────────────────────────────────────────

  private resize() {
    const w = Math.max(1, this.canvas.clientWidth)
    const h = Math.max(1, this.canvas.clientHeight)
    this.width = w
    this.height = h
    this.dpr = Math.min(window.devicePixelRatio || 1, QUALITY.pixelRatios[this.quality])
    this.renderer.setPixelRatio(1)
    const pw = Math.round(w * this.dpr)
    const ph = Math.round(h * this.dpr)
    this.renderer.setSize(pw, ph, false)
    this.post.resize(pw, ph, this.quality < 2 ? 4 : 2)
    this.space.shared.uPx.value.set(pw / 2, ph / 2)
    this.space.shared.uWidth.value = SPACE.lineWidthPx * Math.max(0.8, this.dpr)
    this.space.electronU.uDpr.value = Math.max(0.9, this.dpr)
    for (const s of [this.space.stars, this.ground.stars]) s.uniforms.uPx.value = Math.max(1, this.dpr)
    this.space.wind.setShare(QUALITY.particles[this.quality])
    this.settled = 0
    this.frames.length = 0
  }

  private adapt(ms: number) {
    if (this.locked || document.hidden) return
    if (++this.settled < 20) return
    this.frames.push(ms)
    if (this.frames.length < QUALITY.window) return
    const sorted = [...this.frames].sort((a, b) => a - b)
    const mid = sorted[sorted.length >> 1]
    this.frames.length = 0
    const q = this.quality
    // Certains appareils plafonnent à 30 images par seconde (économie d'énergie) :
    // si baisser la qualité ne change rien, on rend la finesse d'origine et on n'y touche plus.
    if (this.lowered && mid > this.lowered.ms * 0.93 && ++this.lowered.vain >= 2) {
      this.quality = this.lowered.from
      this.locked = true
    } else if (mid > QUALITY.slowFrame && q < QUALITY.pixelRatios.length - 1) {
      this.lowered = { from: this.lowered?.from ?? q, ms: mid, vain: this.lowered?.vain ?? 0 }
      this.quality++
    }
    else if (mid < QUALITY.fastFrame && q > 0 && !this.raised.has(q)) {
      this.raised.add(q)
      this.quality--
    }
    if (q !== this.quality) this.resize()
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame)
    const ms = this.last ? now - this.last : 16
    this.last = now
    if (this.paused) return
    this.adapt(ms)
    this.render(Math.min(ms / 1000, 0.1))
  }

  /** Avance d'un pas et dessine. */
  render(dt: number) {
    const motion = this.reduced ? 0.35 : 1
    this.time += dt
    const s = this.storm.state

    // Maintien : les particules s'amassent sous le doigt.
    if (this.drag && this.view === 'espace' && this.travel < 0.02) {
      const hold = (performance.now() - this.drag.t0) / 1000
      if (hold > 0.09) this.space.wind.gather(this.worldAt(this.drag.x, this.drag.y), clamp(hold / GESTURE.fullHold))
    }

    // Avancée du plongeon.
    const goal = this.view === 'sol' ? 1 : 0
    if (this.travel !== goal) {
      this.travelTime += dt
      const T = this.reduced ? TRANSITION.reducedDuration : TRANSITION.duration
      const k = clamp(this.travelTime / T)
      this.travel = k >= 1 ? goal : lerp(this.travelFrom, goal, this.reduced ? k : ease(k))
      if (k >= 1 && !this.landed) {
        this.landed = true
        if (goal) this.events.landed(this.city)
      }
    }

    // Changement de ville : le ciel s'éteint puis se rallume ailleurs.
    const half = TRANSITION.cityFade / 2
    if (this.nextCity) {
      this.cityFade = Math.max(0, this.cityFade - dt / half)
      if (this.cityFade === 0) {
        this.city = this.nextCity
        this.nextCity = null
        if (this.view === 'sol') this.events.landed(this.city)
      }
    } else this.cityFade = Math.min(1, this.cityFade + dt / half)

    const t = this.travel
    const mix = this.reduced ? t : smoothstep(0.6, 0.97, t)
    const portrait = this.width < this.height

    // ── Espace
    if (mix < 1) {
      const u = this.placeSpaceCamera(t, portrait, motion)
      this.space.aur.uHeight.value = lerp(SPACE.curtainHeight, 1, smoothstep(0.3, 1, u))
      this.space.update(s, this.time, dt, motion, 1 - smoothstep(0.12, 0.45, u))
      this.space.stars.uniforms.uGain.value = 0.9
      this.renderer.setRenderTarget(this.post.rt.space)
      this.renderer.render(this.space.scene, this.space.camera)
    }

    // ── Sol
    const c = this.post.combine
    if (mix > 0) {
      const follow = 1 - Math.exp(-dt * 7)
      this.yaw = lerp(this.yaw, this.yawTo, follow)
      this.pitch = lerp(this.pitch, this.pitchTo, follow)
      const cam = this.ground.camera
      cam.fov = portrait ? GROUND.fovPortrait : GROUND.fovLandscape
      cam.aspect = this.width / this.height
      cam.rotation.set((this.basePitch(portrait) + this.pitch) * RAD, -this.yaw * RAD, 0, 'YXZ')
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
      this.ground.update(s, this.time, this.city, motion)
      this.renderer.setRenderTarget(this.post.rt.sky)
      this.renderer.render(this.ground.scene, cam)
      c.uTan.value = Math.tan((cam.fov * RAD) / 2)
      c.uAspect.value = cam.aspect
      const e = cam.matrixWorld.elements
      c.uRight.value.set(e[0], e[1], e[2])
      c.uUp.value.set(e[4], e[5], e[6])
      c.uFwd.value.set(-e[8], -e[9], -e[10])
      c.tLand.value = landscapeTexture(this.city)
      c.uWater.value = this.city === 'tromso' ? 1 : 0
      c.uUrban.value = { tromso: 0.12, edimbourg: 0.5, bruxelles: 1 }[this.city]
    }
    c.uGround.value = mix
    c.uLand.value = ease(this.cityFade)
    // Le paysage monte du bas de l'écran pendant l'arrivée.
    c.uRise.value = this.reduced ? 0 : 11 * Math.pow(1 - smoothstep(0.62, 1, t), 2)
    this.post.render(this.renderer, this.time)
  }

  private basePitch = (portrait: boolean) => GROUND.pitch[this.city] * (portrait ? GROUND.portraitPitch : 1)

  /** Caméra de la vue espace, et sa descente jusqu'au ras de l'atmosphère. */
  private placeSpaceCamera(t: number, portrait: boolean, motion: number): number {
    const cam = this.space.camera
    const aspect = this.width / this.height
    const u = this.reduced ? 0 : t
    const sway = motion < 1 ? 0 : SPACE.swayDegrees * RAD
    const w = (this.time / SPACE.swayPeriod) * Math.PI * 2
    const az = (portrait ? 70 : 74) * RAD + Math.sin(w) * sway
    const el = (portrait ? 24 : 23) * RAD + Math.cos(w * 0.7) * sway * 0.6
    // On recule quand l'écran est étroit, pour garder le bouclier dans le cadre.
    const dist = portrait ? 16.5 : clamp(11.5 * Math.max(1, 1.5 / aspect), 11.5, 17)
    const dir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el))
    const start = dir.clone().multiplyScalar(dist)
    const look = new THREE.Matrix4()
    const side = new THREE.Vector3(0, 1, 0).cross(dir).normalize()
    const up = new THREE.Vector3().crossVectors(dir, side)
    look.lookAt(start, new THREE.Vector3(), up)
    const q0 = new THREE.Quaternion().setFromRotationMatrix(look)
    q0.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (portrait ? 46 : 11) * RAD))
    // Place de la Terre dans le cadre : un peu à gauche, pour laisser de l'espace à la queue.
    const [sx, sy] = portrait ? [-0.12, 1.15] : [-0.5, 0.2]
    start.addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(q0), -sx)
    start.addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(q0), -sy)

    if (u > 0) {
      const city = this.space.cityDirection(this.city)
      const altitude = 0.045
      const north = new THREE.Vector3(0, 1, 0).addScaledVector(city, -city.y).normalize()
      const dip = Math.acos(1 / (1 + altitude))
      const pitch = this.basePitch(portrait) * RAD - dip
      const fwd = north.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(city, Math.sin(pitch))
      const endUp = city.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(north, -Math.sin(pitch))
      const right = new THREE.Vector3().crossVectors(fwd, endUp)
      const q1 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, endUp, fwd.clone().negate()))

      // La hauteur diminue de façon régulière à l'œil, la direction glisse vers la ville.
      const d0 = start.clone().normalize()
      const h0 = start.length() - 1
      const h = h0 * Math.pow(altitude / h0, u)
      const swing = new THREE.Quaternion().setFromUnitVectors(d0, city)
      const at = d0.applyQuaternion(new THREE.Quaternion().slerp(swing, smoothstep(0, 0.85, u)))
      cam.position.copy(at).multiplyScalar(1 + h)
      // Le regard reste d'abord sur la Terre, puis se relève vers l'horizon.
      const m = new THREE.Matrix4().lookAt(cam.position, new THREE.Vector3(), endUp.clone().lerp(north, 0.5).normalize())
      const qe = new THREE.Quaternion().setFromRotationMatrix(m)
      cam.quaternion.copy(q0).slerp(qe, smoothstep(0, 0.5, u)).slerp(q1, smoothstep(0.3, 1, u))
    } else {
      cam.position.copy(start)
      cam.quaternion.copy(q0)
    }
    cam.fov = lerp(32, portrait ? GROUND.fovPortrait : GROUND.fovLandscape, smoothstep(0.15, 1, u))
    cam.aspect = aspect
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    return u
  }

  /** Position d'une ville à l'écran, ou null si elle est cachée. */
  cityOnScreen(city: CityId): { x: number; y: number } | null {
    if (this.travel > 0.02) return null
    const d = this.space.cityDirection(city)
    const cam = this.space.camera
    if (d.dot(cam.position.clone().sub(d).normalize()) < 0.08) return null
    const v = d.project(cam)
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height }
  }

  /** Outils de mise au point, utilisés seulement en développement. */
  debug = {
    set: (k: 'travel' | 'time', v: number) => (k === 'travel' ? (this.travel = v) : (this.time = v)),
    info: () => ({ q: this.quality, travel: this.travel }),
  }
}

const PICK = 6

/** Couleur dominante d'un échantillon d'aurore (RVB linéaire). */
function classify(r: number, g: number, b: number): AuroraColor | null {
  const max = Math.max(r, g, b)
  if (max < 0.012) return null
  // Le vert pur contient environ 0,3 de bleu, le rouge pur 0,1 : au-delà, c'est l'azote.
  if (b > g * 0.6 && b >= r) return 'bleu'
  if (b > g * 0.6 && b > r * 0.36) return 'rose'
  if (r > g * 0.9) return 'rouge'
  return 'vert'
}
