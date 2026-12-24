import * as THREE from 'three';
import { NOISE } from './glsl.js';
import { FLAME } from './config.js';

const MAX = 4000, STRIDE = 6; // x,y,z,idade,vida,tipo (0 fuligem, 1 vapor de cera)
export class Smoke {
  constructor(uniforms) {
    this.data = new Float32Array(MAX * STRIDE); this.n = 0; this.cap = MAX; this.acc = 0; this.tmp = new THREE.Vector3(); this.seed = 1;
    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aInfo = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos); g.setAttribute('info', this.aInfo);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uDepth: uniforms.uDepth, uRes: uniforms.uRes, uScale: { value: 600 }, uLightPos: { value: new THREE.Vector3() }, uLight: { value: 1 }, uSchl: { value: 0 }, uFine: { value: 1 }, uDens: { value: 1 } },
      transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */`attribute vec3 info; varying vec3 vInfo; varying vec3 vW; uniform float uScale, uFine;
      void main(){ vInfo=info; vW=position; vec4 mv = viewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv;
        float k = info.x/max(info.y,0.01);
        float size = info.z > 0.5 ? 0.1 + info.x*0.34 + k*0.55 : 0.18 + info.x*0.85;
        gl_PointSize = clamp(size*uFine*uScale/max(-mv.z,0.1), 1.0, 150.0); }`,
      fragmentShader: /* glsl */`varying vec3 vInfo; varying vec3 vW; uniform sampler2D uDepth; uniform vec2 uRes; uniform vec3 uLightPos; uniform float uLight, uSchl, uDens;
      ${NOISE}
      void main(){
        if(texture2D(uDepth, gl_FragCoord.xy/uRes).x < gl_FragCoord.z) discard;
        vec2 c = gl_PointCoord-0.5; float d = length(c)*2.0; if(d>1.0) discard;
        float k = vInfo.x/max(vInfo.y,0.01);
        float soft = pow(1.0-d,1.6) * (0.55+0.9*vnoise(vec3(c*4.0, vInfo.x*1.7+vInfo.y*9.0)));
        float fade = smoothstep(0.0,0.06,k)*(1.0-smoothstep(0.35,1.0,k));
        float vapor = step(0.5,vInfo.z);
        float a = soft*fade*mix(0.055, 0.15*(1.0-0.55*smoothstep(0.1,2.5,vInfo.x)), vapor)*uDens;
        float dist = distance(vW,uLightPos);
        vec3 warm = vec3(1.0,0.5,0.18)*uLight*2.2/(1.0+dist*dist*0.09);
        vec3 albedo = mix(vec3(0.07,0.065,0.06), vec3(0.62,0.66,0.72), vapor);
        vec3 col = albedo*(warm + vec3(0.30,0.36,0.46)*mix(0.35,1.0,vapor));
        gl_FragColor = vec4(col*a, a*(1.0-uSchl));
      }`,
    });
    this.points = new THREE.Points(g, mat); this.points.frustumCulled = false; this.points.renderOrder = 8; this.mat = mat;
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  clear() { this.n = 0; this.acc = 0; this.sync(); }
  spawn(x, y, z, life, type) {
    let i = this.n;
    if (i >= this.cap) i = Math.floor(this.rnd() * this.cap); else this.n++;
    const d = this.data, o = i * STRIDE; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = 0; d[o + 4] = life; d[o + 5] = type;
  }
  step(dt, sim, air) {
    const w = air.w, p = this.tmp;
    let rate = 0, type = 0;
    if (sim.alive) rate = Math.max(0, sim.turb - 0.24) * 130 + (sim.bundle ? 16 : 0);
    else if (sim.outAge < 14) { type = 1; rate = 210 * Math.exp(-sim.outAge / 6); }
    this.acc += rate * dt * (this.cap / 1600 * 0.6 + 0.4);
    while (this.acc >= 1) {
      this.acc -= 1;
      if (type === 0) { sim.axis(1.02 + this.rnd() * 0.1, p); this.spawn(p.x + (this.rnd() - .5) * .18, p.y, p.z + (this.rnd() - .5) * .18, 1.7 + this.rnd() * 1.3, 0); }
      else this.spawn(0.18 + (this.rnd() - .5) * .07, FLAME.baseY + 0.66, (this.rnd() - .5) * .07, 3.2 + this.rnd() * 1.4, 1);
    }
    const d = this.data;
    for (let i = 0; i < this.n; i++) {
      let o = i * STRIDE;
      d[o + 3] += dt;
      if (d[o + 3] > d[o + 4]) { this.n--; d.copyWithin(o, this.n * STRIDE, this.n * STRIDE + STRIDE); i--; continue; }
      const age = d[o + 3], x = d[o], y = d[o + 1], z = d[o + 2], vapor = d[o + 5] > .5;
      // campo rotacional simples: fio laminar enquanto jovem, enrolado depois
      const k = Math.min(1, Math.max(0, age - (vapor ? 0.45 : 0.1)) * 0.9) * (vapor ? 1.7 : 2.4);
      const t = air.t;
      const sx = Math.sin(y * 0.92 - t * 2.1) + 0.6 * Math.sin(y * 2.2 + z * 1.4 - t * 3.7);
      const sz = Math.cos(y * 0.81 - t * 1.7 + x) + 0.6 * Math.cos(y * 1.9 + x * 1.6 - t * 3.1);
      const drag = Math.min(1, 0.25 + age);
      d[o] += (w.x * 7 * drag + sx * k) * dt;
      d[o + 1] += (vapor ? 4.2 + 1.4 * Math.min(age, 2) : 11) * dt * (1 - Math.min(.5, w.mag * .3));
      d[o + 2] += (w.z * 7 * drag + sz * k) * dt;
    }
  }
  sync() {
    const d = this.data, p = this.aPos.array, q = this.aInfo.array;
    for (let i = 0; i < this.n; i++) { const o = i * STRIDE, j = i * 3; p[j] = d[o]; p[j + 1] = d[o + 1]; p[j + 2] = d[o + 2]; q[j] = d[o + 3]; q[j + 1] = d[o + 4]; q[j + 2] = d[o + 5]; }
    this.points.geometry.setDrawRange(0, this.n); this.aPos.needsUpdate = true; this.aInfo.needsUpdate = true;
  }
  snapshot() { return { d: this.data.slice(0, this.n * STRIDE), acc: this.acc, seed: this.seed }; }
  restore(s) { this.data.set(s.d); this.n = s.d.length / STRIDE; this.acc = s.acc; this.seed = s.seed; }
  dispose() { this.points.geometry.dispose(); this.mat.dispose(); }
}
