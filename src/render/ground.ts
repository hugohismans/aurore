import * as THREE from 'three'
import { CITIES, GROUND, PHYSICS, type CityId } from '../config'
import { clamp, lerp, mainArc, polewardEdge, redEdge, smoothstep } from '../storm/geo'
import type { StormState } from '../storm/storm'
import { EMISSION, NOISE, RAYS } from './glsl'
import { createStars } from './stars'

/** Calque réservé à l'aurore : il sert à savoir quelle couleur a été touchée. */
export const AURORA_LAYER = 1

const ARCS = 5
const KM = 0.01 // une unité vaut 100 km
const DEG_KM = (Math.PI * PHYSICS.earthRadiusKm) / 180

/** Inclinaison du champ magnétique : décalage vers le sud par km de hauteur. */
const TILT: Record<CityId, number> = { tromso: 0.2, edimbourg: 0.36, bruxelles: 0.45 }

const HEAD = /* glsl */ `
uniform float uTime,uAct,uTilt,uMotion;
uniform float uDist[${ARCS}];
const float R=${PHYSICS.earthRadiusKm.toFixed(1)};
const float KM=${KM};
${NOISE}
// Tracé au sol du rideau : grands méandres, plis, puis boucles qui se recouvrent.
float gFold=1.; // plis plus discrets pour les arcs lointains, vus par la tranche
vec2 foot(float x,float seed,float soft){
  float t=uTime*uMotion;
  float a=(vnoise(vec2(x/900.+seed*7.3,t*.010))-.5)*170.;
  // Grands plis en S : la courbe se replie sur elle-même là où le rideau est actif.
  float m=vnoise(vec2(x/380.-t*.008+seed*11.,t*.016));
  float A=mix(8.,44.,smoothstep(.3,.7,m))*(.62+.6*uAct)*gFold;
  float ph=x/23.+3.5*vnoise(vec2(x/260.+seed*2.,t*.022))+t*.045;
  // Petites volutes portées par les grandes.
  float k=smoothstep(.4,.8,vnoise(vec2(x/90.+seed*5.,t*.04)))*(1.8+5.*uAct)*(1.-soft*.7);
  float ps=x/6.4+4.*vnoise(vec2(x/40.+seed,t*.06))-t*.13;
  vec2 q=vec2(x,a);
  q+=A*vec2(1.05*sin(ph),1.35*cos(ph+.35*sin(ph*.5)));
  q+=k*vec2(1.1*sin(ps),cos(ps));
  return q;
}
// Pied du rideau et altitude, vers la position vue par l'observateur (courbure comprise).
vec3 place(vec2 f,float h){
  f.y-=(h-100.)*uTilt;
  float d=max(length(f),.001), psi=d/R;
  vec2 dir=f/d; float k=(R+h)*sin(psi);
  return vec3(dir.x*k,(R+h)*cos(psi)-R,-dir.y*k)*KM;
}
`

function ribbonGeometry(arcs: number, layers: { off: number; soft: number; w: number }[], segs: number, rows: number) {
  const pos: number[] = []
  const a: number[] = []
  const idx: number[] = []
  let base = 0
  for (let i = 0; i < arcs; i++)
    for (const l of layers) {
      for (let s = 0; s <= segs; s++) {
        const u = (s / segs) * 2 - 1
        const x = Math.sinh(4 * u) / Math.sinh(4)
        for (let r = 0; r <= rows; r++) {
          pos.push(x, r / rows, i)
          a.push(l.off, l.soft, l.w)
        }
      }
      const n = rows + 1
      for (let s = 0; s < segs; s++)
        for (let r = 0; r < rows; r++) {
          const p = base + s * n + r
          idx.push(p, p + 1, p + n, p + 1, p + n + 1, p + n)
        }
      base += (segs + 1) * n
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aLayer', new THREE.Float32BufferAttribute(a, 3))
  g.setIndex(idx)
  return g
}

export function createGround() {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 200)
  camera.layers.enable(AURORA_LAYER)
  const stars = createStars()
  scene.add(stars.points)

  const uniforms = {
    uTime: { value: 0 },
    uMotion: { value: 1 },
    uAct: { value: 0 },
    uTilt: { value: 0.2 },
    uDist: { value: new Array(ARCS).fill(500) },
    uGain: { value: new Array(ARCS).fill(0) },
    uGreen: { value: 0 },
    uRed: { value: 0 },
    uStorm: { value: 0 },
    uFringe: { value: 0 },
    uExt: { value: GROUND.extinction },
  }

  const FRAG_HEAD = /* glsl */ `
    uniform float uGain[${ARCS}]; uniform float uGreen,uRed,uStorm,uFringe,uExt;
    varying float vH,vS,vSoft,vW,vSeed,vGain; varying vec3 vP,vN;
    float sight(){ // extinction par l'air, et lumière plus dense quand on voit le rideau par la tranche
      vec3 v=normalize(vP);
      return exp(-uExt/(max(v.y,0.)+.03))*smoothstep(-.02,.02,v.y);
    }`

  const curtains = new THREE.Mesh(
    ribbonGeometry(
      ARCS,
      [
        // Épaisseur du rideau : un cœur net entouré de couches de plus en plus douces.
        { off: 0, soft: 0, w: 0.36 },
        { off: -1.3, soft: 0.25, w: 0.22 },
        { off: 1.5, soft: 0.3, w: 0.22 },
        { off: -3.6, soft: 0.6, w: 0.13 },
        { off: 4, soft: 0.65, w: 0.13 },
        { off: -7.5, soft: 1, w: 0.06 },
        { off: 8.2, soft: 1, w: 0.06 },
      ],
      820,
      2,
    ),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aLayer; uniform float uGain[${ARCS}];
        varying float vH,vS,vSoft,vW,vSeed,vGain; varying vec3 vP,vN;
        ${HEAD}
        void main(){
          int i=int(position.z+.5); float seed=position.z+1.;
          float x=position.x*2400.;
          gFold=mix(1.,.42,smoothstep(350.,850.,abs(uDist[i])));
          vec2 f=foot(x,seed,aLayer.y), g=foot(x+1.,seed,aLayer.y);
          vec2 tan_=normalize(g-f+1e-5); vec2 nor=vec2(-tan_.y,tan_.x);
          // Loin sur les côtés, l'arc suit le cercle de latitude.
          float bend=x*x/(2.*R)*1.1;
          vec2 q=f+nor*aLayer.x+vec2(0.,uDist[i]+bend);
          float h=86.+(position.y*position.y)*330.;
          vH=h; vS=x+seed*937.; vSoft=aLayer.y; vW=aLayer.z; vSeed=seed; vGain=uGain[i];
          vec3 p=place(q,h); vP=p; vN=normalize(vec3(nor.x,0.,-nor.y));
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader: /* glsl */ `
        ${HEAD}${EMISSION}${RAYS}${FRAG_HEAD}
        void main(){
          if(vGain<.004) discard;
          float w=fwidth(vS);
          vec2 r=rays(vS,uTime*uMotion,max(w,vSoft*6.),uAct);
          float edge=1./max(abs(dot(normalize(vP),normalize(vN))),mix(.2,.42,vSoft));
          edge=pow(edge,.72);
          // Le bord inférieur ondule un peu : les électrons n'ont pas tous la même énergie.
          float h=vH-(vnoise(vec2(vS/34.,uTime*uMotion*.09))-.5)*9.*(1.-uFringe*.4)+vSoft*3.;
          vec3 c=emission(h,r.y,uGreen,uRed*.1,uStorm,uFringe*smoothstep(.45,1.2,r.x));
          gl_FragColor=vec4(c*r.x*edge*vW*vGain*sight()*smoothstep(414.,250.,vH),1.);
        }`,
    }),
  )

  // Rouge diffus : nappes larges et douces, sans rayons fins, au bord sud de l'ovale.
  // Elles s'étendent loin vers le nord : la lueur descend ainsi jusqu'à l'horizon.
  const redOffsets = [-90, -45, 0, 50, 110, 180, 260, 350, 450, 560]
  const redUniforms = { ...uniforms, uRedDist: { value: 0 }, uRedGain: { value: 0 }, uExtRed: { value: GROUND.extinctionRed } }
  const red = new THREE.Mesh(
    ribbonGeometry(1, redOffsets.map((off, i) => ({ off, soft: i * 0.37, w: off < 0 ? 0.05 + (off + 90) / 900 : 0.11 })), 160, 6),
    new THREE.ShaderMaterial({
      uniforms: redUniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aLayer; uniform float uRedDist;
        varying float vH,vS,vSoft,vW; varying vec3 vP;
        ${HEAD}
        void main(){
          float x=position.x*2600.; float t=uTime*uMotion;
          float y=uRedDist+aLayer.x+x*x/(2.*R)*1.1+(vnoise(vec2(x/700.+aLayer.y,t*.008))-.5)*130.;
          float h=150.+position.y*430.;
          vH=h; vS=x; vSoft=aLayer.y; vW=aLayer.z;
          vec3 p=place(vec2(x,y),h); vP=p;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime,uMotion,uRed,uRedGain,uExtRed;
        varying float vH,vS,vSoft,vW; varying vec3 vP;
        ${NOISE}${EMISSION}
        void main(){
          float t=uTime*uMotion;
          float wide=vnoise(vec2(vS/330.+vSoft*2.,t*.016));
          float pillar=vnoise(vec2(vS/58.+vSoft*5.+t*.012,t*.03));
          float a=(.25+1.1*wide*wide*1.6)*(.5+.8*pillar);
          float prof=smoothstep(155.,270.,vH)*exp(-max(vH-255.,0.)/(65.+70.*pillar))*smoothstep(580.,430.,vH);
          float y=normalize(vP).y;
          float ext=exp(-uExtRed/(max(y,0.)+.03))*smoothstep(-.02,.03,y);
          gl_FragColor=vec4(C_RED*prof*a*vW*uRed*uRedGain*ext,1.);
        }`,
    }),
  )
  for (const m of [curtains, red]) {
    m.frustumCulled = false
    m.layers.set(AURORA_LAYER)
    scene.add(m)
  }

  function update(s: StormState, time: number, city: CityId, motion: number) {
    const u = uniforms
    const magLat = CITIES[city].magLat
    // La limite lissée de l'ovale redonne un niveau effectif, lui aussi lissé.
    const kp = clamp((PHYSICS.zenithLimitAtKp0 - s.limit) / PHYSICS.degreesPerKp, 0, 9)
    u.uTime.value = time
    u.uMotion.value = motion
    u.uAct.value = clamp(s.substorm * 0.85 + s.kp / 22)
    u.uTilt.value = TILT[city]
    u.uGreen.value = s.green * GROUND.greenGain * (1 - 0.34 * smoothstep(5, 9, s.kp))
    u.uRed.value = s.red * GROUND.redGain
    u.uStorm.value = smoothstep(4, 8.5, s.kp)
    u.uFringe.value = clamp(smoothstep(0.35, 0.9, s.green) * (0.4 + 0.8 * s.substorm))
    const south = mainArc(kp)
    const north = Math.max(polewardEdge(kp), south + 3)
    for (let i = 0; i < ARCS; i++) {
      const f = i / (ARCS - 1)
      const lat = lerp(south, north, Math.pow(f, 1.25))
      u.uDist.value[i] = (lat - magLat) * DEG_KM
      // Par temps calme un seul arc, puis d'autres apparaissent avec la tempête.
      const shown = i === 0 ? 1 : smoothstep(i * 0.8 - 1.4, i * 0.9 + 1.4, s.kp + 4 * s.substorm)
      u.uGain.value[i] = shown * [1, 0.85, 0.6, 0.42, 0.35][i] * (0.55 + 0.45 * smoothstep(80, 520, Math.abs(u.uDist.value[i])))
    }
    // Vu de l'intérieur de l'ovale, le rouge reste au-dessus des rideaux.
    const edge = redEdge(kp)
    const redLat = Math.max(edge, Math.min(magLat + 2.2, north))
    redUniforms.uRedDist.value = (redLat - magLat) * DEG_KM
    // De loin, on regarde le rouge par la tranche ; sous l'ovale, il n'est qu'un voile.
    const far = smoothstep(1.5, 6, edge - magLat)
    redUniforms.uRedGain.value = lerp(0.03 + 0.07 * smoothstep(3, 9, s.kp), 0.04 + 0.62 * smoothstep(4.4, 8.6, s.kp), far)
    stars.uniforms.uGain.value = GROUND.stars[city]
    stars.uniforms.uHaze.value = 1
    stars.uniforms.uTime.value = time * motion
  }

  return { scene, camera, update, stars, curtains, red }
}
