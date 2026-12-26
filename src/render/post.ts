import * as THREE from 'three'
import { IMAGE } from '../config'
import { FULLSCREEN_VERT, NOISE } from './glsl'
import { LAND } from './landscape'

/** Assemble les deux vues, le paysage, le halo et le grain. */
export function createPost() {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  const scene = new THREE.Scene()
  scene.add(quad)

  const hdr = (samples = 0) =>
    new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples, depthBuffer: samples > 0 })
  const rt = { space: hdr(4), sky: hdr(4), mix: hdr(), a1: hdr(), a2: hdr(), b1: hdr(), b2: hdr() }

  const mat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
    new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false })

  const combine = mat(
    /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D tSpace,tSky,tLand,tGlow;
    uniform float uGround,uLand,uTime,uWater,uUrban,uAspect,uTan,uRise;
    uniform vec3 uRight,uUp,uFwd;
    ${NOISE}
    const float DEG=57.29578;
    vec4 land(float az,float el){
      vec2 uv=vec2(az/${LAND.azSpan.toFixed(1)}+.5,(el-(${LAND.elMin.toFixed(1)}))/${(LAND.elMax - LAND.elMin).toFixed(1)});
      if(uv.y>.998) return vec4(0.);
      return texture2D(tLand,vec2(uv.x,max(uv.y,.002)));
    }
    vec2 project(vec3 d){ // direction vers position à l'écran
      float z=max(dot(d,uFwd),.05);
      return vec2(dot(d,uRight)/(z*uTan*uAspect),dot(d,uUp)/(z*uTan))*.5+.5;
    }
    vec3 dirOf(float az,float el){ az/=DEG; el/=DEG; return vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el)); }
    vec3 ground(){
      vec2 p=(vUv*2.-1.)*uTan*vec2(uAspect,1.);
      vec3 d=normalize(uFwd+uRight*p.x+uUp*p.y);
      float el=asin(clamp(d.y,-1.,1.))*DEG, az=atan(d.x,-d.z)*DEG;
      // Ciel : aurore et étoiles, sur un fond de nuit à peine bleuté.
      float hz=exp(-max(el,0.)/11.);
      vec3 night=mix(vec3(.0009,.0015,.0042),vec3(.0030,.0046,.0098),hz);
      night+=vec3(.026,.0165,.0095)*uUrban*exp(-max(el,0.)/6.5)*(.75+.5*vnoise(vec2(az*.05,2.)));
      vec3 sky=texture2D(tSky,vUv).rgb+night;
      vec3 amb=texture2D(tGlow,project(dirOf(az*.75,16.))).rgb+night*1.4;
      float elL=el+uRise;
      vec4 l=land(az,elL);
      vec3 c=sky;
      if(uWater>.5 && el<.15){
        // Fjord : le ciel renversé, brisé par de petites vagues.
        float dist=1./max(-elL+.25,.05);
        float wy=vnoise(vec2(az*2.2+uTime*.12,dist*26.-uTime*.35))-.5;
        float wx=vnoise(vec2(az*3.1-uTime*.1,dist*19.+uTime*.22))-.5;
        float eR=max(-elL,0.)*1.05+abs(wy)*3.2*smoothstep(0.,5.,-elL)+.05;
        float aR=az+wx*1.6*smoothstep(0.,6.,-elL);
        vec4 m=land(aR,eR);
        vec3 refl=texture2D(tSky,project(dirOf(aR,eR))).rgb*.7+texture2D(tGlow,project(dirOf(aR,eR+3.))).rgb*.3+night;
        refl=mix(refl,(amb*.35)*m.r+vec3(1.,.62,.3)*m.b*.35,m.a);
        float fres=mix(.75,.34,smoothstep(0.,13.,-elL));
        c=refl*fres+vec3(.0008,.0014,.003);
      }
      vec3 lit=amb*(l.r*.42)+vec3(1.,.6,.28)*l.b*.62*l.b+vec3(.0012,.0016,.0032)*l.a;
      // Un voile de brume sépare les plans éloignés.
      c=c*(1.-l.a)+lit;
      return c;
    }
    void main(){
      vec3 c=vec3(0.);
      if(uGround<1.) c+=texture2D(tSpace,vUv).rgb*(1.-uGround);
      if(uGround>0.) c+=ground()*uGround*uLand;
      gl_FragColor=vec4(c,1.);
    }`,
    {
      tSpace: { value: rt.space.texture },
      tSky: { value: rt.sky.texture },
      tLand: { value: null },
      tGlow: { value: rt.b1.texture },
      uGround: { value: 0 },
      uLand: { value: 1 },
      uRise: { value: 0 },
      uTime: { value: 0 },
      uWater: { value: 0 },
      uUrban: { value: 0 },
      uAspect: { value: 1 },
      uTan: { value: 1 },
      uRight: { value: new THREE.Vector3() },
      uUp: { value: new THREE.Vector3() },
      uFwd: { value: new THREE.Vector3() },
    },
  )

  const down = mat(
    /* glsl */ `
    varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uStep;
    void main(){
      vec3 c=texture2D(tSrc,vUv+uStep*vec2(-1,-1)).rgb+texture2D(tSrc,vUv+uStep*vec2(1,-1)).rgb
            +texture2D(tSrc,vUv+uStep*vec2(-1,1)).rgb+texture2D(tSrc,vUv+uStep*vec2(1,1)).rgb;
      gl_FragColor=vec4(min(c*.25,vec3(4.)),1.);
    }`,
    { tSrc: { value: null }, uStep: { value: new THREE.Vector2() } },
  )
  const blur = mat(
    /* glsl */ `
    varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uStep;
    void main(){
      vec3 c=texture2D(tSrc,vUv).rgb*.196;
      c+=(texture2D(tSrc,vUv+uStep*1.41).rgb+texture2D(tSrc,vUv-uStep*1.41).rgb)*.297;
      c+=(texture2D(tSrc,vUv+uStep*3.29).rgb+texture2D(tSrc,vUv-uStep*3.29).rgb)*.0945;
      c+=(texture2D(tSrc,vUv+uStep*5.18).rgb+texture2D(tSrc,vUv-uStep*5.18).rgb)*.0105;
      gl_FragColor=vec4(c,1.);
    }`,
    { tSrc: { value: null }, uStep: { value: new THREE.Vector2() } },
  )
  const final = mat(
    /* glsl */ `
    varying vec2 vUv; uniform sampler2D tMix,tA,tB; uniform float uTime; uniform vec2 uRes;
    ${NOISE}
    void main(){
      vec3 c=texture2D(tMix,vUv).rgb;
      c+=texture2D(tA,vUv).rgb*${IMAGE.bloomNear.toFixed(3)}+texture2D(tB,vUv).rgb*${IMAGE.bloomFar.toFixed(3)};
      vec2 q=vUv-.5; c*=1.-dot(q,q)*${(IMAGE.vignette * 2).toFixed(3)};
      c*=${IMAGE.exposure.toFixed(3)};
      // Compression douce : les zones intenses pâlissent un peu au lieu de saturer.
      float l=max(c.r,max(c.g,c.b));
      c=mix(c,vec3(dot(c,vec3(.25,.6,.15))),smoothstep(1.1,5.,l)*.4);
      c=1.-exp(-c*1.25);
      c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
      float n=hash21(vUv*uRes+fract(uTime)*61.)+hash21(vUv*uRes+17.+fract(uTime)*37.)-1.;
      gl_FragColor=vec4(c+n*${IMAGE.grain.toFixed(4)},1.);
    }`,
    {
      tMix: { value: rt.mix.texture },
      tA: { value: rt.a1.texture },
      tB: { value: rt.b1.texture },
      uTime: { value: 0 },
      uRes: { value: new THREE.Vector2() },
    },
  )

  function resize(w: number, h: number, samples: number) {
    for (const k of ['space', 'sky'] as const)
      if (rt[k].samples !== samples) {
        rt[k].dispose()
        rt[k].samples = samples
      }
    for (const k of ['space', 'sky', 'mix'] as const) rt[k].setSize(w, h)
    const s = (k: number) => [Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k))] as const
    // Taille du halo stable quelle que soit la finesse de rendu.
    const q = Math.max(1, h / 900)
    rt.a1.setSize(...s(4 * q)); rt.a2.setSize(...s(4 * q))
    rt.b1.setSize(...s(16 * q)); rt.b2.setSize(...s(16 * q))
    final.uniforms.uRes.value.set(w, h)
  }

  function pass(renderer: THREE.WebGLRenderer, m: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    quad.material = m
    renderer.setRenderTarget(target)
    renderer.render(scene, cam)
  }

  function filter(renderer: THREE.WebGLRenderer, m: THREE.ShaderMaterial, src: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget, x: number, y: number) {
    m.uniforms.tSrc.value = src.texture
    m.uniforms.uStep.value.set(x / src.width, y / src.height)
    pass(renderer, m, dst)
  }

  function render(renderer: THREE.WebGLRenderer, time: number) {
    combine.uniforms.uTime.value = time
    final.uniforms.uTime.value = time
    pass(renderer, combine, rt.mix)
    filter(renderer, down, rt.mix, rt.a1, 1, 1)
    filter(renderer, blur, rt.a1, rt.a2, 1, 0)
    filter(renderer, blur, rt.a2, rt.a1, 0, 1)
    filter(renderer, down, rt.a1, rt.b1, 1, 1)
    for (let i = 0; i < 2; i++) {
      filter(renderer, blur, rt.b1, rt.b2, 1 + i, 0)
      filter(renderer, blur, rt.b2, rt.b1, 0, 1 + i)
    }
    pass(renderer, final, null)
  }

  return { rt, combine: combine.uniforms, resize, render }
}
