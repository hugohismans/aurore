import * as THREE from 'three'

/** Champ d'étoiles commun aux deux vues : peu d'étoiles vives, beaucoup de faibles. */
export function createStars(count = 2600, radius = 60) {
  const pos = new Float32Array(count * 3)
  const mag = new Float32Array(count)
  const tint = new Float32Array(count)
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < count; i++) {
    const z = rnd() * 2 - 1
    const a = rnd() * Math.PI * 2
    const r = Math.sqrt(1 - z * z)
    pos.set([Math.cos(a) * r * radius, z * radius, Math.sin(a) * r * radius], i * 3)
    mag[i] = Math.pow(rnd(), 5)
    tint[i] = rnd()
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('aMag', new THREE.BufferAttribute(mag, 1))
  geo.setAttribute('aTint', new THREE.BufferAttribute(tint, 1))
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uPx: { value: 1 }, uGain: { value: 1 }, uHaze: { value: 0 }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aMag,aTint; uniform float uPx,uGain,uHaze,uTime; varying vec3 vC;
      void main(){
        vec4 mv=viewMatrix*vec4(mat3(modelMatrix)*position+cameraPosition,1.);
        gl_Position=projectionMatrix*mv;
        float up=normalize(mat3(modelMatrix)*position).y;
        float haze=mix(1.,smoothstep(.0,.35,up),uHaze);
        float tw=1.-uHaze*.18*(.5+.5*sin(uTime*(.7+aTint)+aTint*40.));
        vC=mix(vec3(1.,.86,.72),vec3(.74,.85,1.),aTint)*(.12+1.5*aMag)*uGain*haze*tw;
        gl_PointSize=uPx*(1.25+1.5*aMag);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC;
      void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*smoothstep(1.,.1,d),1.); }`,
  })
  const points = new THREE.Points(geo, mat)
  points.frustumCulled = false
  points.renderOrder = -10
  return { points, uniforms: mat.uniforms }
}
