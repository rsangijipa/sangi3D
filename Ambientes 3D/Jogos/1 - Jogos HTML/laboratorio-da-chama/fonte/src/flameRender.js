import * as THREE from 'three';
import { SPINE_N, FLAME } from './config.js';
import { NOISE, SHAPE, THERMAL } from './glsl.js';

export function makeFlameUniforms() {
  return {
    uSpine: { value: Array.from({ length: SPINE_N }, () => new THREE.Vector2()) },
    uH: { value: FLAME.height }, uW: { value: FLAME.radius }, uTime: { value: 0 }, uTurb: { value: 0.1 }, uBaseY: { value: FLAME.baseY },
    uPuff: { value: 0 }, uPuffPhase: { value: 0 }, uLit: { value: 1 }, uGain: { value: 1 },
    uDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
    uMode: { value: 0 },
  };
}
const OCCLUDE = /* glsl */`
uniform sampler2D uDepth; uniform vec2 uRes; uniform mat4 uInvProj, uCamWorld;
float sceneDistance(vec3 ro){
  vec2 uv = gl_FragCoord.xy / uRes;
  float d = texture2D(uDepth, uv).x;
  if(d >= 0.99999) return 1e6;
  vec4 v = uInvProj * vec4(uv*2.0-1.0, d*2.0-1.0, 1.0); v /= v.w;
  return length((uCamWorld*v).xyz - ro);
}`;
const BOX_VERT = /* glsl */`varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;

function flameFrag(useDepth) {
  return /* glsl */`
precision highp float;
varying vec3 vW;
uniform float uLit, uGain; uniform vec3 uBoxMin, uBoxMax;
${NOISE}
${SHAPE}
${useDepth ? OCCLUDE : ''}
void sampleFlame(vec3 p, out vec3 e, out float sigma){
  e = vec3(0.0); sigma = 0.0;
  float u = (p.y - uBaseY)/uH;
  if(u < -0.09 || u > 1.5) return;
  vec2 q = p.xz - spineAt(u);
  // turbulência advectada para cima: a forma só existe enquanto o campo se move
  vec3 np = vec3(q.x*2.1, (p.y-uBaseY)*0.95 - uTime*11.0, q.y*2.1);
  float n = fbm(np) - 0.5;
  float n2 = vnoise(np*2.3 + 11.0) - 0.5;
  float amp = uTurb*smoothstep(0.18,1.0,u);
  q += vec2(n, n2)*amp*0.55;
  float uu = u + n*amp*0.34 + n2*0.016*smoothstep(0.6,1.0,u);
  float pr = profileR(uu)*uW;
  // oscilação de feixe: um estrangulamento sobe e destaca uma "bolha" luminosa
  float bubble = 0.0;
  if(uPuff > 0.001){
    float neckU = mix(0.32, 1.12, uPuffPhase);
    pr *= 1.0 - uPuff*0.82*smoothstep(0.1,0.65,uPuffPhase)*exp(-pow((uu-neckU)/0.09,2.0));
    pr *= 1.0 + uPuff*0.2*exp(-pow((uu-neckU+0.2)/0.14,2.0));
    float bu = mix(0.9, 1.4, uPuffPhase);
    float bd = length(vec2(length(q)/(uW*0.42), (u-bu)/0.12));
    bubble = uPuff*smoothstep(1.0,0.3,bd+n*0.9)*smoothstep(0.25,0.6,uPuffPhase)*(1.0-smoothstep(0.75,1.0,uPuffPhase));
  }
  float r = length(q);
  float rho = pr > 0.015 ? r/pr : 9.0;
  float body = 1.0 - smoothstep(0.68, 1.04, rho);
  // zona escura em torno do pavio
  float dz = 1.0 - smoothstep(0.65,1.25, length(vec2(rho/0.74, (u-0.1)/0.3)));
  float lum = body * smoothstep(0.12,0.38,uu) * (1.0-dz*0.94);
  float core = (1.0-smoothstep(0.15,0.88,rho)) * smoothstep(0.25,0.5,uu) * (1.0-smoothstep(0.62,0.96,uu));
  vec3 cLow = vec3(0.72,0.17,0.018), cMid = vec3(1.0,0.43,0.065), cHot = vec3(1.0,0.76,0.34);
  vec3 col = mix(cLow, cMid, smoothstep(0.14,0.43,uu));
  col = mix(col, cHot, core);
  col = mix(col, vec3(0.95,0.24,0.025), smoothstep(0.76,1.04,uu));
  float streak = 0.93 + 0.14*vnoise(vec3(q.x*5.5, uu*5.0-uTime*13.0, q.y*5.5));
  e += col * lum * (2.7 + 7.2*core) * streak;
  e += vec3(1.0,0.34,0.04)*bubble*3.6;
  // base azul: casca fina na parte inferior
  float shell = exp(-pow((rho-0.93)/0.095,2.0));
  float blue = shell * smoothstep(-0.065,-0.005,u) * (1.0-smoothstep(0.04,0.25,u));
  e += vec3(0.025,0.17,1.0)*blue*2.1;
  // véu externo quase invisível
  float veil = exp(-pow((rho-1.12)/0.07,2.0)) * smoothstep(0.24,0.5,u) * (1.0-smoothstep(0.75,0.98,u));
  e += vec3(0.16,0.12,0.34)*veil*0.2;
  sigma = lum*0.8 + dz*body*0.2;
}
void main(){
  vec3 ro = cameraPosition, rd = normalize(vW - cameraPosition);
  vec3 inv = 1.0/rd, a=(uBoxMin-ro)*inv, b=(uBoxMax-ro)*inv, mn=min(a,b), mx=max(a,b);
  float t0 = max(max(max(mn.x,mn.y),mn.z), 0.0), t1 = min(min(mx.x,mx.y),mx.z);
  ${useDepth ? 't1 = min(t1, sceneDistance(ro));' : ''}
  if(t1 <= t0) discard;
  float dt = (t1-t0)/float(STEPS);
  float jit = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715))));
  vec3 acc = vec3(0.0); float tr = 1.0;
  for(int i=0;i<STEPS;i++){
    vec3 p = ro + rd*(t0 + (float(i)+jit)*dt);
    vec3 e; float s; sampleFlame(p, e, s);
    acc += tr*e*dt; tr *= exp(-s*dt);
    if(tr < 0.03) break;
  }
  gl_FragColor = vec4(acc*uLit*uGain, (1.0-tr)*uLit);
}`;
}

export function makeFlameMesh(uniforms, steps, useDepth) {
  const uni = { ...uniforms, uBoxMin: { value: new THREE.Vector3() }, uBoxMax: { value: new THREE.Vector3() } };
  const mat = new THREE.ShaderMaterial({
    uniforms: uni, vertexShader: BOX_VERT, fragmentShader: flameFrag(useDepth), defines: { STEPS: steps },
    transparent: true, depthWrite: false, depthTest: false, side: THREE.BackSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  mesh.frustumCulled = false;
  if (!useDepth) { mat.depthTest = true; mat.side = THREE.FrontSide; mesh.layers.set(2); }
  mesh.userData.fit = (sim) => {
    let x0 = 0, x1 = 0, z0 = 0, z1 = 0;
    for (let i = 0; i < SPINE_N; i++) { x0 = Math.min(x0, sim.pos[i * 2]); x1 = Math.max(x1, sim.pos[i * 2]); z0 = Math.min(z0, sim.pos[i * 2 + 1]); z1 = Math.max(z1, sim.pos[i * 2 + 1]); }
    const pad = sim.W * 1.4 + sim.turb * 0.5, y0 = FLAME.baseY - 0.5, y1 = FLAME.baseY + sim.H * 1.52;
    const mn = uni.uBoxMin.value.set(x0 - pad, y0, z0 - pad), mx = uni.uBoxMax.value.set(x1 + pad, y1, z1 + pad);
    mesh.scale.subVectors(mx, mn); mesh.position.addVectors(mx, mn).multiplyScalar(0.5);
  };
  return mesh;
}

// Plano de observação: corte vertical que passa pelo eixo, sempre voltado para a câmera.
export function makeSlice(uniforms) {
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`uniform float uBaseY,uH; uniform int uMode; varying vec3 vW; varying vec2 vP;
    void main(){
      vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
      float wide = uMode==3 ? 15.0 : 9.0;
      float h = uMode==3 ? 25.0 : 14.0;
      float x = position.x*wide, y = uBaseY - 1.6 + (position.y+0.5)*h;
      vW = right*x + vec3(0.0,y,0.0); vP = vec2(x,y);
      gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.0);
    }`,
    fragmentShader: /* glsl */`
    precision highp float; varying vec3 vW; varying vec2 vP; uniform int uMode; uniform float uLit;
    ${NOISE}
    ${SHAPE}
    ${THERMAL}
    ${OCCLUDE}
    // distorção da pluma: laminar perto da ponta, cada vez mais agitada acima
    float fieldAt(float x, float y){
      float u = (y-uBaseY)/uH;
      vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
      vec2 ax = spineAt(u);
      float axisX = dot(vec3(ax.x,0.0,ax.y), right);
      float turbAmt = smoothstep(0.9,2.6,u)*(0.55+uTurb);
      float wob = (fbm(vec3(x*0.8, (y-uTime*13.0)*0.55, 1.7))-0.5)*turbAmt*1.5;
      float extra = u > 1.5 ? (axisX)*(u-1.5)*0.7 : 0.0;
      float r = abs(x - axisX - extra + wob);
      float R = profileR(u)*uW;
      float t = tempField(u, r, R);
      return 25.0 + (t-25.0)*uLit;
    }
    vec3 ramp(float k){
      vec3 c0=vec3(0.03,0.02,0.16), c1=vec3(0.34,0.03,0.46), c2=vec3(0.82,0.12,0.28), c3=vec3(1.0,0.47,0.04), c4=vec3(1.0,0.84,0.18), c5=vec3(1.0,0.99,0.86);
      k = clamp(k,0.0,1.0)*5.0;
      if(k<1.0) return mix(c0,c1,k); if(k<2.0) return mix(c1,c2,k-1.0); if(k<3.0) return mix(c2,c3,k-2.0); if(k<4.0) return mix(c3,c4,k-3.0); return mix(c4,c5,k-4.0);
    }
    void main(){
      if(length(vW-cameraPosition) > sceneDistance(cameraPosition)+0.25) discard;
      float u = (vP.y-uBaseY)/uH;
      float t = fieldAt(vP.x, vP.y);
      if(uMode == 1){
        float k = (t-25.0)/1400.0;
        float a = smoothstep(0.035,0.2,k)*0.96;
        vec3 c = ramp(k);
        float iso = abs(fract(t/200.0-0.5)-0.5)*200.0;
        float line = (1.0-smoothstep(0.0, max(fwidth(t)*1.3, 0.5), iso))*step(190.0,t);
        c = mix(c, vec3(1.0), line*0.3);
        gl_FragColor = vec4(pow(c, vec3(2.2))*a*0.95, a);
      } else if(uMode == 2){
        float R = profileR(u)*uW;
        vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
        vec2 ax = spineAt(u);
        float r = abs(vP.x - dot(vec3(ax.x,0.0,ax.y), right));
        float rn = R > 0.02 ? r/R : 9.0;
        vec3 c = vec3(0.0); float a = 0.0;
        float dz = length(vec2(rn/0.7, (u-0.12)/0.26));
        if(rn < 1.0 && u > -0.07 && u < 1.0){ c = vec3(0.95,0.56,0.09); a = 0.82;
          if(u < 0.1) { c = vec3(0.12,0.4,0.9); } if(dz < 1.0){ c = vec3(0.32,0.2,0.7); }
          if(rn > 0.8 && u < 0.27) c = vec3(0.12,0.45,1.0); }
        else if(rn < 1.3 && u > 0.18 && u < 1.0){ c = vec3(0.85,0.22,0.2); a = 0.62; }
        float edge = 1.0 - smoothstep(0.0, fwidth(rn)*2.0+0.001, abs(rn-1.0));
        if(u>-0.06 && u<1.0){ c = mix(c, vec3(1.0), edge*0.8); a = max(a, edge*0.8); }
        gl_FragColor = vec4(pow(c, vec3(1.8))*a*uLit*0.9, a*uLit);
      } else {
        // schlieren ilustrativo: gradiente horizontal do índice de refração (∝ densidade ∝ 1/T)
        float e = 0.045;
        float g = (298.0/(fieldAt(vP.x+e,vP.y)+273.0) - 298.0/(fieldAt(vP.x-e,vP.y)+273.0))/(2.0*e);
        float v = clamp(0.2 + g*0.34, 0.0, 0.82);
        float edgeFade = (1.0-smoothstep(5.2,7.4,abs(vP.x))) * (1.0-smoothstep(19.0,23.0,vP.y-uBaseY)) * smoothstep(-1.6,-0.6,vP.y-uBaseY);
        float grain = (hash13(vec3(gl_FragCoord.xy,1.0))-0.5)*0.015;
        gl_FragColor = vec4(vec3(v+grain)*edgeFade*0.9, edgeFade*0.9);
      }
    }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false;
  return mesh;
}
