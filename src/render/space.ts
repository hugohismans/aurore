import * as THREE from 'three'
import { CITIES, COLORS, PHYSICS, SPACE, STORM, type CityId } from '../config'
import { clamp, lerp, smoothstep } from '../storm/geo'
import type { StormState } from '../storm/storm'
import { EMISSION, FIELD, NOISE, RAYS } from './glsl'
import { AURORA_LAYER } from './ground'
import { createStars } from './stars'

const RAD = Math.PI / 180
const ADD = {
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
} as const

const geo = (lat: number, lon: number) =>
  new THREE.Vector3(Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.sin(lat * RAD), -Math.cos(lat * RAD) * Math.sin(lon * RAD))

/** Oriente la Terre : pôle de l'ovale vers le haut, Europe côté soirée. */
function earthOrientation() {
  const q = new THREE.Quaternion().setFromUnitVectors(geo(SPACE.poleLat, SPACE.poleLon), new THREE.Vector3(0, 1, 0))
  const e = geo(54, 8).applyQuaternion(q)
  const az = Math.atan2(-e.z, e.x)
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -SPACE.europeBeforeMidnight * RAD - az)
  return turn.multiply(q)
}

const SUN = new THREE.Vector3(-1, 0.08, -0.42).normalize()

export function createSpace() {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(32, 1, 0.004, 150)
  camera.layers.enable(AURORA_LAYER)
  const stars = createStars()
  scene.add(stars.points)

  const shared = {
    uTime: { value: 0 },
    uMotion: { value: 1 },
    uFade: { value: 1 },
    uPx: { value: new THREE.Vector2(1, 1) },
    uWidth: { value: 1.2 },
  }
  const field = {
    uNose: { value: 3 },
    uTailR: { value: SPACE.tailRadius },
    uStretch: { value: 1 },
    uHeld: { value: 1 },
    uRest: { value: SPACE.stretchSnapped },
    uSince: { value: 100 },
    uPinch: { value: 0 },
    uSweep: { value: SPACE.sweep },
    uReconX: { value: SPACE.reconnectionX },
    uReturn: { value: SPACE.snapReturn },
    uFreq: { value: SPACE.snapFrequency },
    uOvershoot: { value: 1 },
  }
  const aur = {
    uLimit: { value: 64 },
    uGreen: { value: 0.2 },
    uRed: { value: 0.2 },
    uStorm: { value: 0 },
    uFringe: { value: 0 },
    uAct: { value: 0 },
    uHeight: { value: SPACE.curtainHeight as number },
    uShift: { value: SPACE.ovalNightShift * RAD },
  }

  // ─── Terre ────────────────────────────────────────────────────────────────
  const orientation = earthOrientation()
  const tex = new THREE.TextureLoader().load('terre.webp')
  tex.colorSpace = THREE.NoColorSpace
  tex.anisotropy = 8
  const RING = /* glsl */ `
    uniform float uLimit,uGreen,uRed,uAct,uShift,uTime,uMotion;
    // Lueur de l'ovale vue du dessus : latitude magnétique, plus large côté nuit.
    vec3 ring(vec3 n){
      float mlat=asin(clamp(abs(n.y),0.,1.));
      float ca=n.x/max(length(n.xz),1e-4);
      float edge=radians(uLimit)+uShift*(1.-ca);
      float d=degrees(mlat-edge);
      float night=.3+.7*smoothstep(-.8,.8,ca);
      float az=atan(n.z,n.x);
      float pat=.55+.9*vnoise(vec2(az*7.,d*.35+uTime*uMotion*.05));
      float g=exp(-pow((d-5.6)/3.1,2.))*pat;
      float r=exp(-pow((d-3.4)/3.6,2.));
      return (C_GREEN*g*uGreen*.36+C_RED*r*uRed*smoothstep(.25,.9,uRed)*.2)*night;
    }`
  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(1, 128, 96),
    new THREE.ShaderMaterial({
      uniforms: { ...shared, ...aur, tMap: { value: tex }, uSun: { value: SUN }, uReady: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vN,vP;
        void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vN,vP; uniform sampler2D tMap; uniform vec3 uSun; uniform float uReady;
        ${NOISE}${EMISSION}${RING}
        void main(){
          vec3 n=normalize(vN), v=normalize(cameraPosition-vP);
          vec3 m=texture2D(tMap,vUv).rgb*uReady;
          float sun=dot(n,uSun);
          float day=smoothstep(-.06,.32,sun);
          float rim=pow(1.-max(dot(n,v),0.),3.2);
          vec3 sea=vec3(.0012,.0024,.0056), soil=vec3(.0036,.0062,.0108)*(1.+m.b*2.);
          vec3 c=mix(sea,soil,m.g);
          c+=vec3(1.,.66,.34)*pow(m.r,1.1)*1.15*(1.-smoothstep(-.18,.04,sun));
          vec3 lit=mix(vec3(.03,.075,.15),vec3(.15,.165,.15)*(1.+m.b),m.g);
          c+=lit*day*.62;
          c+=vec3(.10,.2,.42)*rim*(.07+.95*smoothstep(-.3,.5,sun));
          vec3 g=ring(n);
          c+=g+g*m.g*.4;
          gl_FragColor=vec4(c,1.);
        }`,
    }),
  )
  const earthUniforms = (earth.material as THREE.ShaderMaterial).uniforms
  // Sans texture, la Terre reste une sphère sombre : rien ne casse.
  tex.onUpdate = () => (earthUniforms.uReady.value = 1)
  earth.quaternion.copy(orientation)
  scene.add(earth)

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(1.055, 96, 64),
    new THREE.ShaderMaterial({
      ...ADD,
      side: THREE.BackSide,
      uniforms: { uSun: { value: SUN } },
      vertexShader: `varying vec3 vP; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vP; uniform vec3 uSun;
        void main(){
          vec3 d=normalize(vP-cameraPosition);
          float b=length(cross(cameraPosition,d)); // distance du rayon au centre de la Terre
          float a=exp(-max(b-1.,0.)/.011)*smoothstep(1.055,1.03,b);
          vec3 q=normalize(cameraPosition+d*dot(-cameraPosition,d));
          float s=smoothstep(-.4,.6,dot(q,uSun));
          gl_FragColor=vec4(vec3(.13,.3,.62)*a*(.1+1.5*s),1.);
        }`,
    }),
  )
  scene.add(atmosphere)

  // ─── Rideaux des deux ovales ──────────────────────────────────────────────
  const oval = (() => {
    const pos: number[] = []
    const lay: number[] = []
    const idx: number[] = []
    const SEG = 1000
    const arcs: [number, number, number][] = [
      [3.4, 1, 0.5], [5.4, 0, 1], [5.9, 0.6, 0.5], [8, 0, 0.6], [11, 0.2, 0.4],
    ]
    let base = 0
    for (const hemi of [1, -1])
      for (const [off, soft, w] of arcs) {
        for (let s = 0; s <= SEG; s++)
          for (const v of [0, 0.5, 1]) {
            pos.push((s / SEG) * 2 - 1, v, hemi)
            lay.push(off, soft, w)
          }
        for (let s = 0; s < SEG; s++)
          for (let r = 0; r < 2; r++) {
            const p = base + s * 3 + r
            idx.push(p, p + 1, p + 3, p + 1, p + 4, p + 3)
          }
        base += (SEG + 1) * 3
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('aLayer', new THREE.Float32BufferAttribute(lay, 3))
    g.setIndex(idx)
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        ...ADD,
        uniforms: { ...shared, ...aur },
        vertexShader: /* glsl */ `
          attribute vec3 aLayer; uniform float uLimit,uShift,uHeight,uAct,uTime,uMotion;
          varying float vH,vS,vNight; varying vec3 vP,vN,vL;
          ${NOISE}
          vec3 at(float a,float h){
            float t=uTime*uMotion; float sd=aLayer.x*3.7+position.z*9.;
            // Le bruit suit un cercle : pas de couture à midi.
            vec2 c=vec2(cos(a),sin(a));
            float w=(vnoise(c*2.6+sd+t*.012)-.5)*3.4+(vnoise(c*11.+sd-t*.03)-.5)*(1.5+1.6*uAct);
            float ph=a*64.+6.*vnoise(c*7.+sd+t*.03);
            float k=smoothstep(.35,.8,vnoise(c*5.+sd*2.+t*.02))*(.35+.5*uAct);
            float mlat=radians(uLimit+aLayer.x+w+k*cos(ph))+uShift*(1.-cos(a));
            float b=a+radians(k*1.5*sin(ph))/max(cos(mlat),.2);
            float r=1.+h/${PHYSICS.earthRadiusKm.toFixed(1)}*uHeight;
            return r*vec3(cos(mlat)*cos(b),sin(mlat)*position.z,cos(mlat)*sin(b));
          }
          void main(){
            float a=position.x*3.14159265;
            float h=86.+position.y*position.y*400.;
            vec3 p=at(a,h), q=at(a+.0015,h);
            vH=h; vS=a*2600.+aLayer.x*400.; vL=aLayer; vP=p;
            vN=normalize(cross(q-p,p));
            vNight=(.22+.78*smoothstep(-.7,.75,cos(a)))*smoothstep(1.,.985,abs(position.x));
            gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
          }`,
        fragmentShader: /* glsl */ `
          uniform float uGreen,uRed,uStorm,uFringe,uAct,uTime,uMotion;
          varying float vH,vS,vNight; varying vec3 vP,vN,vL;
          ${NOISE}${EMISSION}${RAYS}
          void main(){
            float w=fwidth(vS);
            vec2 r=rays(vS,uTime*uMotion,max(w,vL.y*9.),uAct);
            vec3 v=normalize(vP-cameraPosition);
            float edge=pow(1./max(abs(dot(v,normalize(vN))),.3),.7);
            float up=smoothstep(2.5,8.,vL.x);
            float shown=vL.x>7.?smoothstep(.2,.75,uGreen):1.;
            vec3 c=emission(vH,r.y,uGreen,uRed*(.07+.36*uStorm)*(1.4-up),uStorm,uFringe*.8);
            gl_FragColor=vec4(c*r.x*edge*vNight*vL.z*shown*1.7,1.);
          }`,
      }),
    )
    m.layers.set(AURORA_LAYER)
    m.frustumCulled = false
    return m
  })()
  scene.add(oval)

  // ─── Lignes de champ ──────────────────────────────────────────────────────
  // Chaque ligne est un fin ruban de largeur constante à l'écran.
  const STRIP = /* glsl */ `
    uniform vec2 uPx; uniform float uWidth;
    vec4 strip(vec3 p,vec3 q,float side,float width,out float w){
      vec4 a=projectionMatrix*viewMatrix*vec4(p,1.), b=projectionMatrix*viewMatrix*vec4(q,1.);
      w=a.w;
      vec2 d=(b.xy/max(b.w,.01)-a.xy/max(a.w,.01))*uPx;
      d=length(d)>1e-5?normalize(d):vec2(1.,0.);
      a.xy+=vec2(-d.y,d.x)/uPx*side*width*a.w;
      return a;
    }`
  const lines = (() => {
    const pos: number[] = []
    const inf: number[] = []
    const idx: number[] = []
    let base = 0
    const N = 120
    const add = (L: number, phi: number, tail: number, alpha: number) => {
      for (let i = 0; i <= N; i++) {
        // Plus de points près de l'équateur, là où la ligne se plie.
        const u = (i / N) * 2 - 1
        const t = Math.sign(u) * (1 - Math.pow(1 - Math.abs(u), 1.0))
        for (const side of [-1, 1]) {
          pos.push(L, phi, t)
          inf.push(side, tail, alpha)
        }
      }
      for (let i = 0; i < N; i++) {
        const p = base + i * 2
        idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2)
      }
      base += (N + 1) * 2
    }
    const M = 10
    for (let k = 0; k < M; k++) {
      const phi = ((k + 0.5) / M) * 2 * Math.PI
      const c = Math.cos(phi)
      // Les lignes proches du plan Soleil-Terre portent le dessin, les autres s'effacent.
      const plane = lerp(0.14, 1, c * c)
      for (const [L, a] of [[1.7, 0.45], [2.6, 0.6], [3.8, 0.9], [5, 1]] as const)
        if ((k % 2 || L > 3) && (L < 5 || c < 0.75)) add(L, phi, 0, a * plane)
          }
    // Faisceau central de la queue : celui qui claque.
    for (const deg of [-34, -17, 0, 17, 34])
      for (const L of [4.7, 6]) add(L, (deg + (L > 5 ? 6 : 0)) * RAD, Math.cos(deg * RAD * 1.1), 1)
    // Lobes : lignes presque droites, au-dessus et au-dessous de la queue.
    for (const deg of [-165, -60, -10, 40, 165]) add(24, deg * RAD, 0, 0.6)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('aInfo', new THREE.Float32BufferAttribute(inf, 3))
    g.setIndex(idx)
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        ...ADD,
        uniforms: {
          ...shared,
          ...field,
          uTension: { value: 0 },
          uPress: { value: 0 },
          uCol: { value: new THREE.Vector3(...COLORS.field) },
        },
        vertexShader: /* glsl */ `
          attribute vec3 aInfo; uniform float uTension,uPress,uFade,uTime,uMotion; varying float vA,vSide,vHot;
          ${FIELD}${STRIP}
          void main(){
            float L=position.x, lm=lamMax(L);
            float lam=position.z*lm, e=lm*.004;
            vec3 p=fieldLine(L,position.y,lam,aInfo.y);
            vec3 q=fieldLine(L,position.y,lam+e,aInfo.y);
            float w; gl_Position=strip(p,q,aInfo.x,uWidth*(1.+.5*aInfo.y*uTension)+.7,w);
            vSide=aInfo.x;
            float a=mix(${SPACE.lineAlpha.toFixed(3)},${SPACE.tailLineAlpha.toFixed(3)}*(.55+uTension),aInfo.y)*aInfo.z;
            // Le nez du bouclier s'éclaire quand le vent appuie.
            a*=1.+1.3*uPress*smoothstep(-.9,-3.,p.x+.4*abs(p.y));
            a*=smoothstep(12.5,4.5,p.x)*smoothstep(1.,1.25,length(p));
            // Une onde lente parcourt chaque ligne.
            a*=.8+.35*sin(position.z*5.-uTime*uMotion*.5+position.y*3.+L);
            a*=mix(.5,1.,smoothstep(20.,8.,w));
            vA=a*uFade; vHot=aInfo.y*uTension;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uCol; varying float vA,vSide,vHot;
          void main(){ float k=1.-abs(vSide); gl_FragColor=vec4(mix(uCol,vec3(.86,.93,1.),vHot*.7)*vA*smoothstep(0.,.75,k),1.); }`,
      }),
    )
    m.frustumCulled = false
    return m
  })()
  scene.add(lines)
  const lineU = (lines.material as THREE.ShaderMaterial).uniforms

  // ─── Bulle de champ éjectée au claquement ─────────────────────────────────
  const plasmoid = (() => {
    const pos: number[] = []
    const inf: number[] = []
    const idx: number[] = []
    let base = 0
    const N = 72
    for (const z of [-0.6, 0, 0.6])
      for (const s of [0.4, 0.7, 1]) {
        for (let i = 0; i <= N; i++)
          for (const side of [-1, 1]) {
            pos.push((i / N) * Math.PI * 2, s * (1 - 0.25 * Math.abs(z)), z)
            inf.push(side)
          }
        for (let i = 0; i < N; i++) {
          const p = base + i * 2
          idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2)
        }
        base += (N + 1) * 2
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('aSide', new THREE.Float32BufferAttribute(inf, 1))
    g.setIndex(idx)
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        ...ADD,
        uniforms: { ...shared, uSince: field.uSince, uReconX: field.uReconX, uCol: { value: new THREE.Vector3(...COLORS.field) } },
        vertexShader: /* glsl */ `
          attribute float aSide; uniform float uSince,uReconX,uFade; varying float vA,vSide;
          ${STRIP}
          vec3 loop_(float a){
            float t=uSince; float grow=1.-exp(-t*2.2);
            float cx=uReconX+.35+position.y*1.7*grow+t*1.1+t*t*.5;
            return vec3(cx+cos(a)*position.y*(.5+1.7*grow),sin(a)*position.y*(.3+.42*grow),position.z*(1.+.12*t));
          }
          void main(){
            float w; gl_Position=strip(loop_(position.x),loop_(position.x+.03),aSide,uWidth+.8,w);
            vSide=aSide; vA=smoothstep(0.,.25,uSince)*exp(-uSince*.95)*.17*uFade;
          }`,
        fragmentShader: `uniform vec3 uCol; varying float vA,vSide; void main(){ gl_FragColor=vec4(mix(uCol,vec3(1.),.5)*vA*smoothstep(0.,.75,1.-abs(vSide)),1.); }`,
      }),
    )
    m.frustumCulled = false
    return m
  })()
  scene.add(plasmoid)

  // Lueur brève au point de reconnexion.
  const spark = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      ...ADD,
      depthTest: false,
      uniforms: { ...shared, uSince: field.uSince, uReconX: field.uReconX },
      vertexShader: `varying vec2 vU; uniform float uReconX,uSince; void main(){ vU=uv*2.-1.; vec4 c=viewMatrix*vec4(uReconX,0.,0.,1.); c.xy+=position.xy*(1.5+uSince*1.3); gl_Position=projectionMatrix*c; }`,
      fragmentShader: `varying vec2 vU; uniform float uSince,uFade; void main(){ float d=length(vU); float a=(pow(max(1.-d,0.),4.)*.5+.7*exp(-d*d*160.))*smoothstep(0.,.22,uSince)*exp(-uSince*2.1); gl_FragColor=vec4(vec3(.62,.8,1.)*a*.42*uFade,1.); }`,
    }),
  )
  spark.frustumCulled = false
  scene.add(spark)

  // ─── Électrons ────────────────────────────────────────────────────────────
  const electrons = (() => {
    const n = SPACE.electronCount
    const pos = new Float32Array(n * 3)
    const inf = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      const L = 4.5 + Math.random() * 1.8
      const phi = (Math.random() + Math.random() - 1) * 58 * RAD
      pos.set([L, phi, Math.random() < 0.5 ? 1 : -1], i * 3)
      inf.set([Math.random(), Math.cos(phi * 1.1), i < n * 0.16 ? 1 : 0, Math.random()], i * 4)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aInfo', new THREE.BufferAttribute(inf, 4))
    const m = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        ...ADD,
        uniforms: { ...shared, ...field, uGreen: aur.uGreen, uDpr: { value: 1 } },
        vertexShader: /* glsl */ `
          attribute vec4 aInfo; uniform float uTime,uMotion,uFade,uGreen,uDpr; varying float vA;
          ${FIELD}
          void main(){
            float L=position.x; float p,a;
            if(aInfo.z>.5){ // pluie fine permanente
              p=fract(uTime*uMotion*.085*(.7+.6*aInfo.w)+aInfo.x); a=.3*(.4+uGreen);
            } else { // salve lancée par le claquement
              p=(uSince-aInfo.x*1.5-.08)/(${STORM.electronTravel.toFixed(2)}*(.75+.35*aInfo.w)); a=.95;
              a*=step(0.,p)*step(p,1.);
            }
            float k=pow(clamp(p,0.,1.),1.7);
            float lam=mix(.02+.1*aInfo.w,lamMax(L),k)*position.z;
            vec3 q=warp(dipole(L,position.y,lam),aInfo.y,L);
            gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
            vA=a*uFade*smoothstep(0.,.08,p)*smoothstep(1.,.95,p)*smoothstep(1.,1.03,length(q));
            gl_PointSize=uDpr*clamp(30./gl_Position.w,1.2,2.7)*(.75+.6*aInfo.w);
            if(vA<=0.) gl_Position=vec4(2.,2.,2.,1.);
          }`,
        fragmentShader: `varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(${COLORS.electrons.join(',')})*vA*smoothstep(1.,.0,d),1.); }`,
      }),
    )
    m.frustumCulled = false
    return m
  })()
  scene.add(electrons)
  const electronU = (electrons.material as THREE.ShaderMaterial).uniforms

  // ─── Vent solaire ─────────────────────────────────────────────────────────
  const wind = createWind(shared, STRIP)
  scene.add(wind.mesh)

  // ─── État vers rendu ──────────────────────────────────────────────────────
  function update(s: StormState, time: number, dt: number, motion: number, fade: number) {
    shared.uTime.value = time
    shared.uMotion.value = motion
    shared.uFade.value = fade
    const press = clamp(s.pressure)
    field.uNose.value = lerp(SPACE.noseCalm, SPACE.noseStorm, smoothstep(0, 1, press))
    const energy = smoothstep(0.1, 1, s.tail)
    field.uStretch.value = lerp(SPACE.stretchCalm, SPACE.stretchFull, energy)
    field.uHeld.value = lerp(SPACE.stretchCalm, SPACE.stretchFull, smoothstep(0.1, 1, s.snapEnergy))
    field.uSince.value = s.sinceSnap
    // Pincement : il se forme quand la queue est pleine, puis se relâche.
    const before = smoothstep(0.7, 1, s.tail)
    const after = s.snaps ? Math.exp(-s.sinceSnap / 0.35) : 0
    field.uPinch.value = Math.max(before * 0.9, after)
    field.uOvershoot.value = motion < 1 ? 0 : 1
    lineU.uTension.value = Math.max(energy * 0.75, s.snaps ? Math.exp(-s.sinceSnap / 1.1) : 0)
    lineU.uPress.value = press

    aur.uLimit.value = s.limit
    aur.uGreen.value = s.green
    aur.uRed.value = s.red
    aur.uStorm.value = smoothstep(4, 8.5, s.kp)
    aur.uFringe.value = smoothstep(0.4, 1, s.green)
    aur.uAct.value = clamp(s.substorm * 0.8 + s.kp / 22)
    const live = s.snaps > 0 && s.sinceSnap < 6
    plasmoid.visible = spark.visible = live && fade > 0.01
    lines.visible = electrons.visible = wind.mesh.visible = fade > 0.01
    if (fade > 0.01) wind.update(s, dt, motion, field.uNose.value)
  }

  /** Position d'une ville sur le globe, dans le repère de la scène. */
  const cityDirection = (city: CityId) => geo(CITIES[city].lat, CITIES[city].lon).applyQuaternion(orientation)

  return { scene, camera, update, stars, shared, aur, electronU, oval, wind, cityDirection }
}

export type Space = ReturnType<typeof createSpace>

function createWind(shared: Record<string, THREE.IUniform>, STRIP: string) {
  const N = SPACE.windCount + SPACE.gustParticles
  const p = new Float32Array(N * 3)
  const v = new Float32Array(N * 3)
  const a = new Float32Array(N)
  /** 0 : éteinte, 1 : brise, 2 : retenue sous le doigt, 3 : bouffée. */
  const kind = new Uint8Array(N)
  const seed = new Float32Array(N).map(() => Math.random())
  const X0 = -9
  let share = 1
  let nextGust = 0

  const quad = new THREE.InstancedBufferGeometry()
  quad.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3))
  quad.setIndex([0, 1, 2, 1, 3, 2])
  const iPos = new THREE.InstancedBufferAttribute(p, 3).setUsage(THREE.DynamicDrawUsage)
  const iVel = new THREE.InstancedBufferAttribute(v, 3).setUsage(THREE.DynamicDrawUsage)
  const iA = new THREE.InstancedBufferAttribute(a, 1).setUsage(THREE.DynamicDrawUsage)
  quad.setAttribute('iPos', iPos)
  quad.setAttribute('iVel', iVel)
  quad.setAttribute('iA', iA)
  quad.instanceCount = N
  const mesh = new THREE.Mesh(
    quad,
    new THREE.ShaderMaterial({
      ...ADD,
      uniforms: shared,
      vertexShader: /* glsl */ `
        attribute vec3 iPos,iVel; attribute float iA; varying float vA,vSide,vT; uniform float uFade;
        ${STRIP}
        void main(){
          vec3 tail=iPos-iVel*.15-normalize(iVel+vec3(1e-4,0.,0.))*.015;
          vec3 at=mix(tail,iPos,position.x);
          float w; vec4 c=strip(at,at+(iPos-tail)*.2,position.y,uWidth*.5+.55,w);
          gl_Position=iA>.002?c:vec4(2.,2.,2.,1.);
          // Devant la Terre et la queue, le vent s'efface pour laisser voir l'aurore.
          float front=smoothstep(-.5,2.,dot(iPos,normalize(cameraPosition)))*smoothstep(-3.2,-1.,iPos.x);
          vA=iA*uFade*smoothstep(4.,9.,w)*(1.-.88*front); vSide=position.y; vT=position.x;
        }`,
      fragmentShader: `varying float vA,vSide,vT; void main(){ gl_FragColor=vec4(vec3(${COLORS.wind.map((x) => x.toFixed(2)).join(',')})*vA*vT*vT*smoothstep(0.,.8,1.-abs(vSide)),1.); }`,
    }),
  )
  mesh.frustumCulled = false

  function breeze(i: number, speed: number, anywhere: boolean) {
    const r = Math.sqrt(Math.random()) * 5
    const t = Math.random() * Math.PI * 2
    p[i * 3] = anywhere ? X0 + Math.random() * 20 : X0 - Math.random() * speed * 0.4
    p[i * 3 + 1] = Math.sin(t) * r
    p[i * 3 + 2] = Math.cos(t) * r
    v[i * 3] = speed * (0.8 + 0.4 * seed[i])
    v[i * 3 + 1] = v[i * 3 + 2] = 0
    kind[i] = 1
    a[i] = 0
    // Au départ, le vent occupe déjà tout le trajet : pas de vagues ni de vide côté Soleil.
    if (anywhere && p[i * 3] > -3) {
      const k = 3.4 / Math.max(r, 0.2)
      if (k > 1) {
        p[i * 3 + 1] *= k
        p[i * 3 + 2] *= k
      }
    }
  }
  for (let i = 0; i < SPACE.windCount; i++) breeze(i, SPACE.windSpeed, true)

  const hold = { active: false, at: new THREE.Vector3(), charge: 0, budget: 0 }

  /** Retient des particules autour du doigt. */
  function gather(at: THREE.Vector3, charge: number) {
    hold.active = true
    hold.at.copy(at)
    hold.charge = charge
  }

  /** Relâche : la bouffée part vers la Terre et l'atteint après `windTravel`. */
  function release(strength: number) {
    hold.active = false
    for (let i = 0; i < N; i++) {
      if (kind[i] !== 2) continue
      const dist = Math.max(1.5, -p[i * 3] - 2.6)
      const speed = strength > 0 ? Math.max(2.4, dist / STORM.windTravel) * (0.82 + 0.36 * seed[i]) : SPACE.windSpeed * 0.8
      kind[i] = 3
      v[i * 3] = speed
      v[i * 3 + 1] = (Math.random() - 0.5) * 1.3 * strength
      v[i * 3 + 2] = (Math.random() - 0.5) * 1.3 * strength
    }
    if (strength > 0) burst(Math.round(SPACE.gustParticles * 0.45 * strength * share), hold.at, strength)
  }

  function spawn(at: THREE.Vector3, spread: number, k: number) {
    const i = SPACE.windCount + (nextGust = (nextGust + 1) % SPACE.gustParticles)
    const r = Math.pow(Math.random(), 0.6) * spread
    const t = Math.random() * Math.PI * 2
    const z = Math.random() * 2 - 1
    const h = Math.sqrt(1 - z * z)
    p[i * 3] = at.x + r * h * Math.cos(t)
    p[i * 3 + 1] = at.y + r * z
    p[i * 3 + 2] = at.z + r * h * Math.sin(t)
    v[i * 3] = v[i * 3 + 1] = v[i * 3 + 2] = 0
    kind[i] = k
    a[i] = 0
    return i
  }

  function burst(n: number, at: THREE.Vector3, strength: number) {
    for (let j = 0; j < n; j++) {
      const i = spawn(at, 0.7 + 1.1 * strength, 3)
      const dist = Math.max(1.5, -p[i * 3] - 2.6)
      v[i * 3] = Math.max(2.4, dist / STORM.windTravel) * (0.72 + 0.4 * Math.random())
    }
  }

  function update(s: StormState, dt: number, motion: number, nose: number) {
    const speed = lerp(SPACE.windSpeed, SPACE.windStormSpeed, s.kp / 9) * (motion < 1 ? 0.5 : 1)
    const active = Math.floor(SPACE.windCount * share * lerp(0.4, 0.85, s.kp / 9))
    const alpha = SPACE.windAlpha * lerp(0.6, 0.8, s.kp / 9)
    const T = SPACE.tailRadius * 1.42
    const h = Math.min(dt, 0.05)

    if (hold.active) {
      hold.budget += dt * 230 * share * (0.35 + hold.charge)
      while (hold.budget > 1) {
        hold.budget--
        spawn(hold.at, 0.25 + 0.75 * hold.charge, 2)
      }
    }

    for (let i = 0; i < N; i++) {
      const k = kind[i]
      const j = i * 3
      if (!k) continue
      if (k === 2) {
        // Tourbillon lent autour du doigt.
        const dx = hold.at.x - p[j], dy = hold.at.y - p[j + 1], dz = hold.at.z - p[j + 2]
        const R = 0.18 + 0.7 * seed[i] * (0.4 + hold.charge)
        const d = Math.hypot(dx, dy, dz) + 1e-3
        const pull = (d - R) * 7
        v[j] += ((dx / d) * pull - dy * 2.6 - v[j] * 2.2) * h
        v[j + 1] += ((dy / d) * pull + dx * 2.6 - v[j + 1] * 2.2) * h
        v[j + 2] += ((dz / d) * pull - v[j + 2] * 2.2) * h
        a[i] += (0.75 - a[i]) * Math.min(1, dt * 4)
        if (!hold.active) kind[i] = 3
      } else {
        const gust = k === 3
        let vx = v[j], vy = v[j + 1], vz = v[j + 2]
        const x = p[j], y = p[j + 1], z = p[j + 2]
        const rho = Math.hypot(y, z) + 1e-3
        const xs = x + nose + 0.35
        // Contour du bouclier : arrondi au nez, évasé vers la queue.
        const wall = xs > 0 ? T * Math.sqrt(Math.tanh(xs / 4.6)) : 0
        const gap = xs > 0 ? rho - wall : Math.hypot(rho, xs)
        const base = gust ? Math.max(Math.hypot(vx, vy, vz), speed * 0.9) : speed * (0.8 + 0.4 * seed[i])
        if (gap < 1.5 && x < 9) {
          const near = clamp(1 - gap / 1.5)
          const nx = xs < 0 ? 1 - near * 0.75 : 1
          const out = near * near * base * 6.5 * (xs < 0.6 ? 1.3 : 0.55)
          const ry = rho > 0.05 ? y / rho : Math.cos(seed[i] * 6.28)
          const rz = rho > 0.05 ? z / rho : Math.sin(seed[i] * 6.28)
          vy += ry * out * h
          vz += rz * out * h
          vx += (base * nx - vx) * Math.min(1, 5 * h)
          if (xs > 0 && gap < 0) {
            p[j + 1] = ry * wall
            p[j + 2] = rz * wall
          }
        } else vx += (base - vx) * Math.min(1, 2 * h)
        // Une fois l'obstacle passé, le vent reprend sa route.
        const calm = Math.exp(-h * (x > 0 ? 1.7 : 0.7))
        vy *= calm
        vz *= calm
        v[j] = vx
        v[j + 1] = vy
        v[j + 2] = vz
        const fadeIn = gust ? 1 : clamp((x - X0) / 2.5)
        const target = (gust ? 0.8 : alpha * (0.45 + 0.9 * seed[i])) * fadeIn * clamp((10 - x) / 9) * (x > -1 ? 0.6 : 1)
        a[i] += (target - a[i]) * Math.min(1, dt * 5)
        if (p[j] > 11) {
          if (gust) {
            kind[i] = 0
            a[i] = 0
            continue
          }
          if (i < active) breeze(i, speed, false)
          else kind[i] = 0
          continue
        }
      }
      p[j] += v[j] * h
      p[j + 1] += v[j + 1] * h
      p[j + 2] += v[j + 2] * h
    }
    // Rallume la brise quand le niveau remonte.
    let wake = Math.ceil(dt * 420)
    for (let i = 0; i < active && wake > 0; i++)
      if (!kind[i]) {
        breeze(i, speed, false)
        wake--
      }
    iPos.needsUpdate = iVel.needsUpdate = iA.needsUpdate = true
  }

  return { mesh, update, gather, release, burst, setShare: (x: number) => (share = x) }
}
