import { COLORS } from '../config'

const v3 = (c: readonly number[]) => `vec3(${c.map((x) => x.toFixed(4)).join(',')})`

export const NOISE = /* glsl */ `
float hash21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y);
}
`

/**
 * Couleur de l'aurore selon l'altitude. C'est le cœur physique du rendu,
 * commun aux deux vues.
 *   h     altitude en km
 *   tall  0 à 1, rayon plus ou moins haut
 *   green, red  intensités rapide et lente
 *   storm 0 à 1, force de la tempête (azote)
 *   fringe 0 à 1, précipitation énergique (frange rose)
 */
export const EMISSION = /* glsl */ `
const vec3 C_GREEN=${v3(COLORS.green)};
const vec3 C_RED=${v3(COLORS.red)};
const vec3 C_BLUE=${v3(COLORS.blue)};
const vec3 C_PINK=${v3(COLORS.pink)};
vec3 emission(float h,float tall,float green,float red,float storm,float fringe){
  // Vert : bord inférieur net vers 100 km, puis long fondu vers le haut.
  float up=max(h-108.,0.);
  float g=smoothstep(98.,106.,h)*(.8*exp(-up/(9.+12.*tall))+.3*tall*exp(-up/(22.+40.*tall))+.03*exp(-up/50.));
  // Rouge : seulement là où l'air est assez rare, au-dessus de 200 km environ.
  float r=smoothstep(150.,265.,h)*exp(-max(h-250.,0.)/(60.+60.*tall));
  // Azote ionisé : bleu et violet, vers 100 km, en forte tempête.
  float b=smoothstep(90.,99.,h)*exp(-max(h-100.,0.)/(10.+12.*tall))*storm;
  // Azote moléculaire : frange rose, juste sous 100 km.
  float p=smoothstep(87.,93.,h)*(1.-smoothstep(97.,106.,h))*fringe;
  return C_GREEN*g*green+C_RED*r*red+C_BLUE*b*.24*green+C_PINK*p*.5*green;
}
`

/** Bruit le long d'un rideau : rayons fins, groupes, grandes plages. */
export const RAYS = /* glsl */ `
float octave(float x,float t,float w){ // s'efface quand le détail devient plus fin que le pixel
  return mix(.5,vnoise(vec2(x,t)),1.-smoothstep(.35,1.1,w));
}
// s : position le long du rideau, en km ; w : km par pixel
vec2 rays(float s,float t,float w,float act){
  float drift=t*(.5+1.1*act);
  float patch_=octave(s/95.,t*.045,w/95.);
  float group=octave(s/21.+drift*.04,t*.11,w/21.);
  float ray=octave(s/5.2+drift*.13,t*.2,w/5.2);
  float fine=octave(s/1.7-drift*.1,t*.26,w/1.7);
  float comb=ray*.6+fine*.4;
  float body=.16+1.1*smoothstep(.22,.8,patch_);
  float bright=body*(.35+1.1*smoothstep(.2,.85,group))*(.42+1.25*pow(comb,1.7));
  float tall=clamp(.12+.75*group*ray+.55*(patch_-.4)+.25*act*comb,0.,1.);
  return vec2(bright,tall);
}
`

/** Dipôle déformé : comprimé côté Soleil (-x), étiré côté nuit (+x). */
export const FIELD = /* glsl */ `
uniform float uNose,uTailR,uStretch,uHeld,uRest,uSince,uPinch,uSweep,uReconX,uReturn,uFreq,uOvershoot;
float lamMax(float L){ return acos(sqrt(1./L)); }
vec3 dipole(float L,float phi,float lam){
  float c=cos(lam); float r=L*c*c;
  return vec3(r*c*cos(phi),r*sin(lam),r*c*sin(phi));
}
// tail : 0 à 1, ligne concernée par la reconnexion
vec3 warp(vec3 p,float tail,float L);
// Ligne ouverte : du pôle vers un lobe de la queue. t vaut 1 au pied nord, -1 au pied sud.
vec3 lobe(float phi,float t){
  float s=1.-abs(t), hemi=t<0.?-1.:1., th=.33;
  vec3 foot=vec3(sin(th)*cos(phi),cos(th),sin(th)*sin(phi));
  float rise=1.-exp(-s*4.5);
  vec3 p=foot;
  p.x+=13.*pow(s,1.9)+rise*.5; p.y+=(uTailR*(cos(phi)<0.?1.12:.9)-foot.y)*rise;
  p.z*=1.+rise*2.2;
  p.y*=hemi;
  return p;
}
vec3 fieldLine(float L,float phi,float lam,float tail){
  return L>20.?lobe(phi,lam/lamMax(L)):warp(dipole(L,phi,lam),tail,L);
}
vec3 warp(vec3 p,float tail,float L){
  float r=length(p);
  float far=smoothstep(1.25,4.,r);
  vec3 q=p;
  if(p.x<0.) q.x=-uNose*tanh(-p.x/uNose);
  q.y=mix(p.y,uTailR*tanh(p.y/uTailR),far);
  float flank=mix(uNose*1.35,uTailR*1.35,smoothstep(-2.,3.,p.x));
  q.z=mix(p.z,flank*tanh(p.z/flank),far);
  float night=max(p.x,0.);
  float g=night*night/(night+2.2);
  float st=uStretch;
  // Élastique : la ligne part du point de reconnexion et revient en oscillant.
  float t=uSince-(6.5-L)*.12;
  float apex=uReconX/max(L,.1);
  float gL=L/(L+2.2);
  float snapSt=(apex-1.)/gL;
  float back=uRest+(min(snapSt,uHeld)-uRest)*exp(-t/uReturn)*mix(1.,cos(uFreq*t),uOvershoot);
  float snapped=t<0.?uHeld:back;
  st=mix(st,mix(snapped,uStretch,smoothstep(2.6,5.,uSince)),tail);
  q.x+=st*g;
  q.x+=uSweep*p.y*p.y/(1.+.09*p.y*p.y)*far*(1.-.45*smoothstep(0.,5.,p.x));
  float dx=(q.x-uReconX)/1.25;
  q.y*=1.-tail*uPinch*.94*exp(-dx*dx);
  return q;
}
`

export const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }
`
