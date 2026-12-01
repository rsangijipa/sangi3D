import { SPINE_N, SPINE_TOP } from './config.js';
export const NOISE = /* glsl */`
float hash13(vec3 p){ p = fract(p*0.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vnoise(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),f.x), mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),f.x), mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),f.x),f.y), f.z); }
float fbm(vec3 p){ return 0.57*vnoise(p) + 0.29*vnoise(p*2.13+7.1) + 0.14*vnoise(p*4.31+3.7); }
`;
// Forma da chama: não há malha. Tudo é campo avaliado a cada instante sobre um eixo móvel.
export const SHAPE = /* glsl */`
uniform vec2 uSpine[${SPINE_N}];
uniform float uH, uW, uTime, uTurb, uBaseY, uPuff, uPuffPhase;
vec2 spineAt(float u){
  float f = clamp(u/${SPINE_TOP.toFixed(2)},0.0,1.0)*float(${SPINE_N - 1});
  int i = int(floor(f)); if(i > ${SPINE_N - 2}) i = ${SPINE_N - 2};
  return mix(uSpine[i], uSpine[i+1], clamp(f-float(i),0.0,1.0));
}
float profileR(float u){
  if(u < -0.07 || u > 1.0) return 0.0;
  if(u < 0.27){ float a=(0.27-u)/0.345; return sqrt(max(0.0,1.0-a*a)); }
  float b=(u-0.27)/0.73; return pow(max(0.0,1.0-b*b),0.95)*(1.0-0.22*b);
}
`;
// Campo térmico ILUSTRATIVO (°C). A mesma fórmula existe em JS (thermalModel.js).
export const THERMAL = /* glsl */`
float tempField(float u, float r, float R){
  float rn = r / max(R, 0.05);
  float axial = mix(620.0, 1200.0, smoothstep(0.08,0.55,u));
  float sheath = mix(900.0, 1400.0, smoothstep(0.0,0.25,u)) - 150.0*smoothstep(0.75,1.0,u);
  float inside = mix(axial, sheath, smoothstep(0.35,0.98,rn));
  float outer = 25.0 + (sheath-25.0)*exp(-pow(max(r-R,0.0)/(0.28+0.22*max(u,0.0)),2.0));
  float t = r < R ? inside : outer;
  if(u > 0.9){
    float up = u - 0.9;
    float wid = 0.22 + 0.34*up;
    float plume = 25.0 + 1100.0/(1.0+1.15*up*up+0.5*up)*exp(-pow(r/wid,2.0));
    t = mix(t, plume, smoothstep(0.9,1.06,u));
  }
  if(u < 0.0) t = mix(t, 25.0, smoothstep(0.0,-0.22,u));
  return t;
}
`;
