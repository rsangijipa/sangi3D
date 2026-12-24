import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ───────────── Utilidades ───────────── */
const $ = id => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2, Y = V(0, 1, 0), GOLD = Math.PI * (3 - Math.sqrt(5));
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const rgb = (r, g, b) => new THREE.Color().setRGB(r, g, b);
const hex = h => new THREE.Color(h);
const pct = x => Math.round(x * 100) + '%';
const num = (x, d = 1) => x.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
function rngOf(s) { return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y = 0, z = 0) {
  const X = Math.floor(x), Yy = Math.floor(y), Z = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Yy), w = f(z - Z);
  const h = (i, j, k) => hash3(X + i, Yy + j, Z + k);
  return mix(mix(mix(h(0,0,0), h(1,0,0), u), mix(h(0,1,0), h(1,1,0), u), v), mix(mix(h(0,0,1), h(1,0,1), u), mix(h(0,1,1), h(1,1,1), u), v), w);
}
const fbm = (x, y = 0, z = 0) => noise(x, y, z) * .53 + noise(x * 2.1, y * 2.1, z * 2.1) * .27 + noise(x * 4.3, y * 4.3, z * 4.3) * .14 + noise(x * 8.7, y * 8.7, z * 8.7) * .06;
/** Curva suave por pontos [t, valor]. */
function curva(p) {
  return t => {
    if (t <= p[0][0]) return p[0][1];
    const n = p.length - 1; if (t >= p[n][0]) return p[n][1];
    let i = 0; while (t > p[i + 1][0]) i++;
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n, i + 2)], h = c[0] - b[0], k = (t - b[0]) / h;
    const m0 = (c[1] - a[1]) / (c[0] - a[0] || 1) * h, m1 = (d[1] - b[1]) / (d[0] - b[0] || 1) * h, k2 = k * k, k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * b[1] + (k3 - 2 * k2 + k) * m0 + (-2 * k3 + 3 * k2) * c[1] + (k3 - k2) * m1;
  };
}

/* ───────────── Qualidade e renderizador ───────────── */
const QUAL = window.S3D?.quality?.() || 'auto';
const TOQUE = matchMedia('(pointer: coarse)').matches;
const CALMO = matchMedia('(prefers-reduced-motion: reduce)').matches;
// 0 leve: sem pós-processamento nem refração · 1 celular: desfoque, sem refração · 2 completo
const INTEGRADA = (() => { try { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'), n = g.getParameter(e.UNMASKED_RENDERER_WEBGL); g.getExtension('WEBGL_lose_context')?.loseContext(); return /intel|uhd|iris|radeon\(tm\) graphics|vega \d|swiftshader|llvmpipe/i.test(n); } catch { return false; } })();
const NIVEL = QUAL === 'leve' ? 0 : QUAL === 'alta' ? 2 : TOQUE ? 1 : 2;
const denso = n => Math.round(n * [.45, .65, 1][NIVEL]);

/* Sombra de contato: a penumbra cresce com a distância entre quem projeta e quem recebe (PCSS). */
{
  const c = THREE.ShaderChunk.shadowmap_pars_fragment, a = c.indexOf('vec2 texelSize', c.indexOf('defined( SHADOWMAP_TYPE_PCF )')), b = c.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )');
  const NB = NIVEL === 2 && !INTEGRADA ? 12 : 5, NF = NIVEL === 2 && !INTEGRADA ? 22 : 7;
  THREE.ShaderChunk.shadowmap_pars_fragment = c.slice(0, a) + `
    float g0=fract(52.9829189*fract(dot(gl_FragCoord.xy+floor(fract(shadowRadius*64.)*64.+.5)*5.588238,vec2(.06711056,.00583715))))*6.2832,zb=0.,nb=0.,Rb=shadowRadius*.05,zr=shadowCoord.z;
    for(int i=0;i<${NB};i++){float f=sqrt((float(i)+.5)/${NB}.),a=g0+float(i)*2.39996;float d=unpackRGBAToDepth(texture2D(shadowMap,shadowCoord.xy+vec2(cos(a),sin(a))*f*Rb));if(d<zr-.0006*f){zb+=d;nb+=1.;}}
    if(nb>0.){zb/=nb;float r=clamp((zr-zb)*shadowRadius,1.2/shadowMapSize.x,.09);shadow=0.;
    for(int i=0;i<${NF};i++){float f=sqrt((float(i)+.5)/${NF}.),a=g0+1.7+float(i)*2.39996;shadow+=step(zr-.12*f*r/max(shadowRadius,.1)-.00005,unpackRGBAToDepth(texture2D(shadowMap,shadowCoord.xy+vec2(cos(a),sin(a))*f*r)));}
    shadow/=${NF}.;}
    ` + c.slice(b);
}

const canvas = $('cena');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: NIVEL === 0, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;
const camera = new THREE.PerspectiveCamera(30, 1, .1, 140);
const orbit = new OrbitControls(camera, canvas);
orbit.enableDamping = !CALMO; orbit.dampingFactor = .07; orbit.zoomSpeed = .8; orbit.panSpeed = .6;

/* ───────────── Geometria procedural ───────────── */
function grade(nu, nv, f, { fecha = false, vira = false } = {}) {
  const W = nu + 1, pos = new Float32Array(W * (nv + 1) * 3), uv = new Float32Array(W * (nv + 1) * 2), idx = [], o = V();
  for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) {
    f(i / nu, j / nv, o, i, j);
    pos[k * 3] = o.x; pos[k * 3 + 1] = o.y; pos[k * 3 + 2] = o.z; uv[k * 2] = i / nu; uv[k * 2 + 1] = j / nv;
    if (i < nu && j < nv) { const a = k, b = k + 1, c = k + W, d = c + 1; vira ? idx.push(a, d, b, a, c, d) : idx.push(a, b, d, a, d, c); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); normais(g, fecha ? nu : 0); g.userData.nu = fecha ? nu : 0;
  return g;
}
/** Recalcula normais e costura a emenda quando a superfície fecha em volta. */
function normais(g, nu) {
  g.computeVertexNormals();
  if (!nu) return;
  const n = g.attributes.normal, W = nu + 1, a = V(), b = V();
  for (let k = 0; k < n.count; k += W) {
    a.fromBufferAttribute(n, k); b.fromBufferAttribute(n, k + nu); a.add(b).normalize();
    n.setXYZ(k, a.x, a.y, a.z); n.setXYZ(k + nu, a.x, a.y, a.z);
  }
}
function tubo(pts, raio, { lados = 10, seg = 40, fechado = false } = {}) {
  const c = new THREE.CatmullRomCurve3(pts, fechado, 'centripetal'), fr = c.computeFrenetFrames(seg, fechado), P = c.getSpacedPoints(seg);
  return grade(lados, seg, (u, v, o, i, j) => {
    const a = u * TAU, r = typeof raio === 'function' ? raio(v, u) : raio;
    o.copy(P[j]).addScaledVector(fr.normals[j], Math.cos(a) * r).addScaledVector(fr.binormals[j], Math.sin(a) * r);
  }, { fecha: true });
}
/** Sólido de revolução com perfil [y, raio]. */
const revol = (perfil, lados, seg, dx) => { const r = curva(perfil), y0 = perfil[0][0], y1 = perfil.at(-1)[0];
  return grade(lados, seg, (u, v, o) => { const a = u * TAU, y = mix(y0, y1, v), q = Math.max(r(y), 0); o.set(Math.sin(a) * q + (dx ? dx(y) : 0), y, Math.cos(a) * q); }, { fecha: true }); };
const esfera = (sx, sy, sz, x = 0, y = 0, z = 0, a = 20, b = 14) => new THREE.SphereGeometry(1, a, b).scale(sx, sy, sz).translate(x, y, z);
const matriz = (p, q, s) => new THREE.Matrix4().compose(p, q || new THREE.Quaternion(), typeof s === 'number' ? V(s, s, s) : s || V(1, 1, 1));
const rumo = (dir, giro = 0) => new THREE.Quaternion().setFromUnitVectors(Y, dir.clone().normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(Y, giro));
function base(frente, cima, q = new THREE.Quaternion()) { const z = frente.clone().normalize(), x = cima.clone().cross(z).normalize(), y = z.clone().cross(x); return q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }
function repete(geo, mat, lista, sombra = true) {
  const m = new THREE.InstancedMesh(geo, mat, lista.length);
  lista.forEach((t, i) => { m.setMatrixAt(i, t.m); if (t.c) m.setColorAt(i, t.c); });
  m.castShadow = sombra; m.receiveShadow = true; m.frustumCulled = false;
  return m;
}
/** Funde malhas irmãs estáticas (transform local identidade) com o mesmo material e layout; reduz chamadas de desenho. */
function compacta(cena) {
  cena.updateMatrixWorld(true);
  const pais = [];
  cena.traverse(o => { if (o.children.length) pais.push(o); });
  const layout = g => Object.keys(g.attributes).sort().join(',') + '|' + (g.index ? 'i' : 'n');
  let fundidas = 0;
  for (const pai of pais) {
    const grupos = new Map();
    for (const c of [...pai.children]) {
      if (!c.isMesh || c.isInstancedMesh || !c.visible) continue;
      if (c.geometry.morphAttributes.position || c.morphTargetInfluences) continue;
      if (!c.matrix.elements.every((v, i) => v === (i % 5 === 0 ? 1 : 0))) continue;
      const m = c.material;
      if (!m || Array.isArray(m) || m.transmission > 0) continue;
      const k = m.uuid + '|' + layout(c.geometry);
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(c);
    }
    for (const lista of grupos.values()) {
      if (lista.length < 2) continue;
      const geo = mergeGeometries(lista.map(c => c.geometry));
      if (!geo) continue;
      const q = new THREE.Mesh(geo, lista[0].material);
      q.castShadow = lista.some(c => c.castShadow); q.receiveShadow = lista.some(c => c.receiveShadow); q.frustumCulled = false;
      lista.forEach(c => { pai.remove(c); c.geometry.dispose(); });
      pai.add(q); fundidas += lista.length - 1;
    }
  }
  return fundidas;
}
/** Lâmina foliar com nervura central dobrada, borda ondulada e espessura. */
function lamina({ L = 3, W = .7, arco = .6, dobra = .18, onda = .04, perfil = v => Math.pow(Math.sin(Math.PI * Math.pow(v, .8)), .75), nu = 16, nv = 40, esp = .02 }) {
  const f = s => (u, v, o) => { const x = u * 2 - 1, w = W * Math.max(perfil(v), 0) + .004; o.set(x * w, -arco * v * v * L + Math.abs(x) * w * dobra + Math.sin(v * 21 + x * 2) * onda * x * x + s * esp * (1 - x * x), v * L); };
  return mergeGeometries([grade(nu, nv, f(1), { vira: true }), grade(nu, nv, f(-1))]);
}

/* ───────────── Material orgânico: PBR + relevo procedural + translucidez ───────────── */
const RUIDO = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return vn(p)*.53+vn(p*2.1+7.)*.27+vn(p*4.3+3.)*.14+vn(p*8.7)*.06;}
vec3 vor(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=h22(i+g),r=g+.12+.76*o-f;float d=dot(r,r);if(d<a){b=a;a=d;id=o.x;}else if(d<b)b=d;}return vec3(sqrt(a),sqrt(b),id);}
float gPx;float nit(float f){return 1.-smoothstep(.25,.7,gPx*f);}
`;
const chave = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
/**
 * p posição do objeto, u uv, vI semente da instância. C cor linear, R rugosidade, S máscara da translucidez, O cor final.
 */
function organico({ cor = '', altura = '', rug = '', glsl = '', saida = '', vdecl = '', vert = '', mascara = '1.', luz = null, luzK = 1, relevo = 1, u = {}, ...pbr }) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: .6, ...pbr });
  const U = m.userData.u = { uRel: { value: relevo }, uLuz: { value: luz ? hex(luz) : rgb(0, 0, 0) }, uLuzK: { value: luzK }, ...u };
  const id = 'org' + chave([cor, altura, rug, glsl, saida, vdecl, vert, mascara, !!luz].join('|'));
  m.customProgramCacheKey = () => id;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    const V0 = 'varying vec3 vP;varying vec2 vU;varying float vI;\n' + vdecl;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + V0)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvP=position;vU=uv;vI=0.;\n#ifdef USE_INSTANCING\nvI=fract(sin(dot(instanceMatrix[3].xyz,vec3(12.9898,78.233,37.719)))*43758.5453);\n#endif\n${vert}`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\n${V0}\nuniform float uRel,uLuzK;uniform vec3 uLuz;\n${RUIDO}\n${glsl}\nfloat ALT(vec3 p,vec2 u){${altura ? 'return ' + altura : 'return 0.'};}\n`)
      .replace('#include <color_fragment>', `#include <color_fragment>\ngPx=length(fwidth(vP));{vec3 p=vP;vec2 u=vU;vec3 C=diffuseColor.rgb;${cor}\ndiffuseColor.rgb=max(C,vec3(0.));}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n{vec3 p=vP;vec2 u=vU;float R=roughnessFactor;${rug}\nroughnessFactor=clamp(R,.03,1.);}`);
    if (altura) f = f.replace('#include <normal_fragment_maps>', `{vec3 q=-vViewPosition,sx=dFdx(q),sy=dFdy(q);float h0=ALT(vP,vU);
      vec2 dH=vec2(ALT(vP+dFdx(vP),vU+dFdx(vU))-h0,ALT(vP+dFdy(vP),vU+dFdy(vU))-h0)*uRel;
      vec3 r1=cross(sy,normal),r2=cross(normal,sx);float det=dot(sx,r1)*faceDirection;
      vec3 g=sign(det)*(dH.x*r1+dH.y*r2);normal=normalize(abs(det)*normal-g);}`)
      .replace('#include <clearcoat_normal_fragment_begin>', '#ifdef USE_CLEARCOAT\nvec3 clearcoatNormal=normalize(mix(nonPerturbedNormal,normal,.45));\n#endif');
    if (luz) f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      {vec3 p=vP;vec2 u=vU;vec3 L=directionalLights[0].direction;float nl=dot(normal,L),S=${mascara};
      float t=(saturate((nl+.6)/1.6)-saturate(nl))*.45+saturate(-nl)*.55+pow(saturate(dot(geometryViewDir,-L)),4.)*.8;
      reflectedLight.directDiffuse+=directionalLights[0].color*uLuz*(t*S*uLuzK*RECIPROCAL_PI);}
      #endif`);
    if (saida) f = f.replace('#include <opaque_fragment>', `{vec3 p=vP;vec2 u=vU;vec3 O=outgoingLight;float A=diffuseColor.a;${saida}\noutgoingLight=O;diffuseColor.a=A;}\n#include <opaque_fragment>`);
    s.fragmentShader = f;
  };
  return m;
}
/** Líquido ou vidro: refração real no modo completo, brilho simples nos demais. */
function liquido({ cor = '#ffffff', turvo = '#ffffff', dist = 2, ior = 1.33, espessura = .4, opaco = .34, roughness = .04, ...r } = {}) {
  return NIVEL === 2
    ? new THREE.MeshPhysicalMaterial({ color: cor, roughness, transmission: 1, thickness: espessura, ior, attenuationColor: hex(turvo), attenuationDistance: dist, envMapIntensity: 1.2, ...r })
    : new THREE.MeshPhysicalMaterial({ color: turvo, roughness, transparent: true, opacity: opaco, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1.6, depthWrite: false, ...r });
}

/* ───────────── Ambiente: fundo desfocado e luz de estúdio gerados em canvas ───────────── */
function ambiente(cena, { faixas, manchas = [], paineis = [], semente = 1, env = 1 }) {
  const r = rngOf(semente), c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512);
  faixas.forEach(([k, h]) => gr.addColorStop(k, h)); g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
  for (const m of manchas) for (let i = 0; i < m.n; i++) {
    const x = r() * 1024, y = mix(m.y[0], m.y[1], r()) * 512, R = mix(m.r[0], m.r[1], r() ** 1.6), k = m.cores[Math.floor(r() * m.cores.length)], a = mix(m.a[0], m.a[1], r());
    for (const dx of [-1024, 0, 1024]) {
      if (x + dx + R * 2 < 0 || x + dx - R * 2 > 1024) continue;
      g.save(); g.translate(x + dx, y); g.scale(1 / Math.max(.35, Math.sin(Math.PI * clamp(y / 512, .1, .9))), 1);
      const q = g.createRadialGradient(0, 0, 0, 0, 0, R), h = n => k + Math.round(clamp(n) * 255).toString(16).padStart(2, '0');
      if (m.disco) { q.addColorStop(0, h(a * .75)); q.addColorStop(.82, h(a)); q.addColorStop(.93, h(a * .8)); q.addColorStop(1, h(0)); }
      else { q.addColorStop(0, h(a)); q.addColorStop(.5, h(a * .55)); q.addColorStop(1, h(0)); }
      g.fillStyle = q; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill(); g.restore();
    }
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping;
  const geo = new THREE.SphereGeometry(60, 48, 32), mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false });
  const ceu = new THREE.Mesh(geo, mat); ceu.renderOrder = -10; cena.add(ceu);
  const e = new THREE.Scene(), dome = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide })); e.add(dome);
  const lixo = [dome.material];
  for (const p of paineis) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.h), new THREE.MeshBasicMaterial({ color: hex(p.cor || '#ffffff').multiplyScalar(p.k), side: THREE.DoubleSide }));
    m.position.setFromSphericalCoords(20, Math.PI / 2 - p.el, p.az); m.lookAt(0, 0, 0); e.add(m); lixo.push(m.geometry, m.material);
  }
  const cubo = new THREE.WebGLCubeRenderTarget(NIVEL === 2 ? 512 : 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  new THREE.CubeCamera(.1, 100, cubo).update(renderer, e); cena.userData.cubo = cubo.texture;
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(e, .02, .1, 100); pm.dispose(); lixo.forEach(x => x.dispose());
  cena.environment = rt.texture; cena.userData.lixo = [rt, tex, cubo]; cena.userData.env = env;
  return ceu;
}
function sol(cena, { de, cor = '#fff3e0', k = 3, raio = 6, centro = V(), suave = .14 }) {
  const l = new THREE.DirectionalLight(cor, k); l.position.copy(centro).addScaledVector(de.clone().normalize(), 26); l.target.position.copy(centro);
  l.castShadow = true; l.shadow.mapSize.setScalar(NIVEL === 2 ? 2048 : 1024); l.shadow.radius = suave * 46 / (2 * raio); l.shadow.bias = -.0004; l.shadow.normalBias = raio * .004;
  Object.assign(l.shadow.camera, { left: -raio, right: raio, top: raio, bottom: -raio, near: 4, far: 50 });
  cena.add(l, l.target); l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; l.userData.raio = l.shadow.radius = Math.max(1, Math.round(l.shadow.radius * 64)) / 64; cena.userData.sol = l; return l;
}
const contra = (cena, de, cor, k) => { const l = new THREE.DirectionalLight(cor, k); l.position.copy(de); cena.add(l); return l; };

/* ───────────── Pós-processamento: oclusão, profundidade de campo, brilho e tom ───────────── */
const pos = (() => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const cam = new THREE.Camera(), cena = new THREE.Scene(), tela = new THREE.Mesh(geo); tela.frustumCulled = false; cena.add(tela);
  const passe = (frag, u, tom = false) => new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, toneMapped: tom,
    vertexShader: 'varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: frag });
  const roda = (m, alvo) => { tela.material = m; renderer.setRenderTarget(alvo); renderer.render(cena, cam); };
  const T = n => ({ value: n ?? null }), v2 = () => ({ value: new THREE.Vector2() });
  const uF = { value: 0 }, IGN = 'uniform float uF;float ign(vec2 p){p+=uF*5.588238;return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}';
  const NAO = INTEGRADA ? 7 : 14;
  const ao = passe(`varying vec2 vUv;uniform sampler2D tD;uniform mat4 pi;uniform float raio,esc,asp;${IGN}
    vec3 vp(vec2 u){vec4 v=pi*vec4(u*2.-1.,textureLod(tD,u,0.).x*2.-1.,1.);return v.xyz/v.w;}
    void main(){float d=textureLod(tD,vUv,0.).x;if(d>.9995){gl_FragColor=vec4(1.);return;}
    vec3 P=vp(vUv),N=normalize(cross(dFdx(P),dFdy(P)));float rs=min(raio*esc/-P.z,.16),a0=ign(gl_FragCoord.xy)*6.2832,o=0.;
    for(int i=0;i<${NAO};i++){float f=(float(i)+.5)/${NAO}.,a=a0+float(i)*2.39996;vec3 Q=vp(vUv+vec2(cos(a)/asp,sin(a))*sqrt(f)*rs)-P;float l=length(Q);
     o+=max(0.,dot(N,Q)/(l+1e-4)-.14)*clamp(1.-l/(raio*2.),0.,1.);}
    gl_FragColor=vec4(vec3(clamp(1.-o*3.36/${NAO}.,0.,1.)),1.);}`, { tD: T(), pi: T(new THREE.Matrix4()), raio: T(.5), esc: T(1), asp: T(1), uF });
  const aoB = passe(`varying vec2 vUv;uniform sampler2D tA,tD;uniform vec2 px;uniform float n,f;float z(vec2 u){return n*f/(f-textureLod(tD,u,0.).x*(f-n));}
    void main(){float c=z(vUv),s=0.,w=0.;for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){vec2 u=vUv+(vec2(x,y)+.5)*px;float k=1./(1.+60.*abs(z(u)-c)/c);s+=textureLod(tA,u,0.).x*k;w+=k;}gl_FragColor=vec4(vec3(s/w),1.);}`,
    { tA: T(), tD: T(), px: v2(), n: T(.1), f: T(140) });
  const AM = NIVEL === 2 && !INTEGRADA ? 46 : 24;
  const dof = passe(`varying vec2 vUv;uniform sampler2D tC,tD,tA;uniform vec2 px;uniform float n,f,foco,abre,maxi,kAO,am;${IGN}
    float z(vec2 u){return n*f/(f-textureLod(tD,u,0.).x*(f-n));}float coc(float d){return clamp(abs(d-foco)/d*abre,0.,maxi);}
    vec3 cor(vec2 u){vec3 c=textureLod(tC,u,0.).rgb;c*=min(1.,7./max(max(c.r,c.g),max(c.b,1e-3)));return c*mix(1.,textureLod(tA,u,0.).x,kAO);}
    void main(){float cz=z(vUv),cs=coc(cz),R=maxi*maxi/(2.*am),r=R,a=ign(gl_FragCoord.xy)*6.2832,t=1.;vec3 c=cor(vUv);
    for(int i=0;i<${AM};i++){if(float(i)>=am)break;vec2 u=vUv+vec2(cos(a),sin(a))*px*r;float d=z(u),s=coc(d);if(d>cz)s=min(s,cs*2.);c+=mix(c/t,cor(u),smoothstep(r-.6,r+.6,s));t+=1.;r+=R/r;a+=2.39996;}
    gl_FragColor=vec4(c/t,clamp(cs*.5,0.,1.));}`, { tC: T(), tD: T(), tA: T(), px: v2(), n: T(.1), f: T(140), foco: T(10), abre: T(20), maxi: T(14), kAO: T(.85), am: T(46), uF });
  const claro = passe('varying vec2 vUv;uniform sampler2D tC;void main(){vec3 c=min(texture2D(tC,vUv).rgb,vec3(10.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.9,2.4,l),1.);}', { tC: T() });
  const gauss = passe(`varying vec2 vUv;uniform sampler2D tC;uniform vec2 d;void main(){vec3 c=texture2D(tC,vUv).rgb*.196;
    c+=(texture2D(tC,vUv+d*1.41).rgb+texture2D(tC,vUv-d*1.41).rgb)*.297;c+=(texture2D(tC,vUv+d*3.29).rgb+texture2D(tC,vUv-d*3.29).rgb)*.0945;c+=(texture2D(tC,vUv+d*5.18).rgb+texture2D(tC,vUv-d*5.18).rgb)*.0104;gl_FragColor=vec4(c,1.);}`, { tC: T(), d: v2() });
  const fim = passe(`varying vec2 vUv;uniform sampler2D tC,tB;uniform float t,kB,vin;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    uniform vec2 px;uniform float suave;void main(){vec4 q0=texture2D(tC,vUv);vec3 c=q0.rgb,s=c*4.;float w=4.;if(q0.a>.05&&suave>.5){for(int i=0;i<8;i++){vec2 o=i<4?vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.):(i<6?vec2(i==4?-1.4:1.4,0.):vec2(0.,i==6?-1.4:1.4));vec4 k=texture2D(tC,vUv+o*px);float g=k.a+.02;s+=k.rgb*g*2.;w+=g*2.;}c=mix(c,s/w,min(q0.a*1.5,1.));}c+=texture2D(tB,vUv).rgb*kB;vec2 q=vUv-.5;c*=1.-dot(q,q)*vin;gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb+=(h(gl_FragCoord.xy+fract(t)*61.)-.5)*.014;}`, { tC: T(), tB: T(), px: v2(), suave: T(1), t: T(0), kB: T(.35), vin: T(.75) }, true);
  const media = passe('varying vec2 vUv;uniform sampler2D tC;uniform float k;void main(){gl_FragColor=vec4(texture2D(tC,vUv).rgb,k);}', { tC: T(), k: T(1) });
  media.transparent = true; media.blending = THREE.NormalBlending;
  const RT = (a, b, tipo = THREE.HalfFloatType, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { type: tipo, depthBuffer: false, ...o });
  // Dois conjuntos de alvos: um menor para o movimento e outro inteiro para a imagem parada.
  const monta = (w, h, ms) => { const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    return { w, h, S: RT(w, h, THREE.HalfFloatType, { depthBuffer: true, depthTexture: dt, samples: ms }), A: RT(w / 2, h / 2, THREE.UnsignedByteType), A2: RT(w / 2, h / 2, THREE.UnsignedByteType), D: RT(w, h), B1: RT(w / 4, h / 4), B2: RT(w / 4, h / 4) }; };
  const solta = c => c && Object.values(c).forEach(r => { if (r.isWebGLRenderTarget) { r.depthTexture?.dispose(); r.dispose(); } });
  let rapido = null, cheio = null, soma = null; const buf = V(), dim = new THREE.Vector2();
  return {
    abre: 18, raioAO: .5, kAO: .85, quadros: INTEGRADA ? 40 : NIVEL === 2 ? 32 : 14,
    /** k < 0: quadro em movimento, na resolução e. k >= 0: quadro parado número k, em resolução cheia, somado aos anteriores. */
    desenha(scene, foco, t, e = 1, k = -1) {
      renderer.getDrawingBufferSize(dim); const parado = k >= 0, w = Math.max(2, Math.round(dim.x * (parado ? 1 : e))), h = Math.max(2, Math.round(dim.y * (parado ? 1 : e)));
      let c = parado ? cheio : rapido; if (!c || c.w !== w || c.h !== h) { solta(c); c = monta(w, h, parado ? (NIVEL === 2 ? 4 : 0) : NIVEL === 2 && e > .8 ? 4 : 2); parado ? cheio = c : rapido = c; if (parado) { soma?.dispose(); soma = RT(w, h, THREE.HalfFloatType); } }
      const { S, A, A2, D, B1, B2 } = c; uF.value = parado ? k % 64 : 0;
      renderer.setRenderTarget(S); renderer.render(scene, camera);
      const dz = S.depthTexture;
      if (NIVEL === 2) {
        ao.uniforms.tD.value = dz; ao.uniforms.pi.value.copy(camera.projectionMatrixInverse); ao.uniforms.raio.value = this.raioAO;
        ao.uniforms.esc.value = camera.projectionMatrix.elements[5] * .5; ao.uniforms.asp.value = w / h; roda(ao, A);
        aoB.uniforms.tA.value = A.texture; aoB.uniforms.tD.value = dz; aoB.uniforms.px.value.set(2 / w, 2 / h); roda(aoB, A2);
      } else if (!A2.limpo) { renderer.setRenderTarget(A2); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.setClearColor(0, 1); A2.limpo = true; }
      const q = h / 800, u = dof.uniforms; u.tC.value = S.texture; u.tD.value = dz; u.tA.value = A2.texture; u.px.value.set(1 / w, 1 / h);
      u.foco.value = foco; u.abre.value = this.abre * q; u.maxi.value = 15 * q; u.kAO.value = this.kAO; u.am.value = parado || e > .9 ? AM : INTEGRADA ? 14 : 22; roda(dof, D);
      let img = D;
      if (parado) { media.uniforms.tC.value = D.texture; media.uniforms.k.value = 1 / (k + 1); const ac = renderer.autoClear; renderer.autoClear = k === 0; roda(media, soma); renderer.autoClear = ac; img = soma; }
      claro.uniforms.tC.value = img.texture; roda(claro, B1);
      for (const k of [1, 2.4]) { gauss.uniforms.tC.value = B1.texture; gauss.uniforms.d.value.set(4 * k / w, 0); roda(gauss, B2); gauss.uniforms.tC.value = B2.texture; gauss.uniforms.d.value.set(0, 4 * k / h); roda(gauss, B1); }
      fim.uniforms.tC.value = img.texture; fim.uniforms.tB.value = B1.texture; fim.uniforms.px.value.set(1 / w, 1 / h); fim.uniforms.suave.value = parado && k > 3 ? 0 : 1; fim.uniforms.t.value = CALMO ? 0 : t; roda(fim, null);
    },
  };
})();

/* ───────────── Contador e gotas balísticas ───────────── */
function gotas(cena, mat, max, { g = -9, arrasto = .15, chao = () => 0, some = 6 } = {}) {
  const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), mat, max), L = [], q = new THREE.Quaternion(), M = new THREE.Matrix4(), s = V();
  m.frustumCulled = false; m.castShadow = true; m.count = 0; cena.add(m);
  return {
    L, lanca(p, v, r) { if (L.length >= max) L.shift(); L.push({ p: p.clone(), v: v.clone(), r, voa: true, t: 0 }); }, limpa() { L.length = 0; m.count = 0; },
    get voando() { return L.filter(d => d.voa).length; },
    tick(dt) {
      for (let i = L.length - 1; i >= 0; i--) {
        const d = L[i]; d.t += dt;
        if (d.voa) {
          d.v.y += g * dt; d.v.multiplyScalar(Math.exp(-arrasto * dt)); d.p.addScaledVector(d.v, dt);
          const y = chao(d.p); if (y > -1e3 && d.p.y - d.r < y) { d.p.y = y; d.voa = false; d.t = 0; }
          if (d.p.y < -8) { L.splice(i, 1); continue; }
        } else if (d.t > some) { L.splice(i, 1); continue; }
      }
      L.forEach((d, i) => {
        if (d.voa) { const k = clamp(d.v.length() * .035, 0, .45); q.setFromUnitVectors(Y, d.v.lengthSq() > 1e-6 ? d.v.clone().normalize() : Y); s.set(d.r * (1 - k * .4), d.r * (1 + k), d.r * (1 - k * .4)); }
        else { const f = 1 - sstep(some - 1.5, some, d.t), e = sstep(0, .12, d.t); q.identity(); s.set(d.r * mix(1, 1.5, e) * f, d.r * mix(1, .5, e) * f, d.r * mix(1, 1.5, e) * f).max(V(1e-4, 1e-4, 1e-4)); }
        m.setMatrixAt(i, M.compose(d.p, q, s));
      });
      m.count = L.length; m.instanceMatrix.needsUpdate = true;
    },
  };
}
/* ───────────── Biblioteca compartilhada pelos temas ───────────── */
/** Atalho para criar malhas com sombra dentro de um grupo. */
const poeEm = padrao => (g, m, pai = padrao, s = true) => { const q = new THREE.Mesh(g, m); q.castShadow = s; q.receiveShadow = true; pai.add(q); return q; };
const euler = (x, y, z, o = 'XYZ') => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, o));
/** Terreno em grade: alt(x,z) dá a altura. */
const terreno = (lx, lz, alt, { nu = 60, nv = 46, cx = 0, cz = 0 } = {}) => grade(nu, nv, (u, v, o) => { const x = cx + (u - .5) * lx, z = cz + (.5 - v) * lz; o.set(x, alt(x, z), z); });
/** Pedra arredondada com relevo largo; s é a semente. */
const pedraGeo = (s, a = 16, b = 11) => grade(a, b, (u, v, o) => {
  const f = u * TAU, t = Math.PI * (v - .5), c = Math.cos(t); o.set(Math.sin(f) * c, Math.sin(t), Math.cos(f) * c);
  const k = 1 + .55 * (fbm(o.x * 1.1 + s * 9, o.y * 1.1 + 5, o.z * 1.1) - .5) + .1 * (noise(o.x * 3 + s, o.y * 3, o.z * 3 + 8) - .5); o.multiplyScalar(k); o.y *= .72;
}, { fecha: true });
const matPedra = o => organico({ roughness: .85, cor: 'float s=vI*31.;C*=mix(.6,1.25,fbm(p*2.3+s));float g=vn(p*21.+s);C=mix(C,C*.45,smoothstep(.7,.8,g)*.7);C=mix(C,vec3(.6,.58,.5),smoothstep(.8,.9,vn(p*15.+s+40.))*.45);', altura: 'fbm(p*5.+vI*31.)*.09+vn(p*26.)*.012', ...o });
/** Espalha pedras sobre o terreno. */
function pedras(cena, r, { n, area: [lx, lz], centro: [cx, cz] = [0, 0], tam: [a, b], alt, cores, fora = () => false, mat }) {
  const L = [[], []];
  for (let i = 0, k = 0; k < n && i < n * 8; i++) {
    const x = cx + (r() - .5) * lx, z = cz + (r() - .5) * lz, q = mix(a, b, r() ** 2.4); if (fora(x, z, q)) continue; k++;
    L[k % 2].push({ m: matriz(V(x, alt(x, z) + q * .18, z), euler((r() - .5) * .5, r() * 6.3, (r() - .5) * .5), V(q * mix(.85, 1.3, r()), q * mix(.6, 1, r()), q)), c: hex(cores[Math.floor(r() * cores.length)]).multiplyScalar(mix(.75, 1.1, r())) });
  }
  L.forEach((l, i) => l.length && cena.add(repete(pedraGeo(i + 1), mat, l)));
}
/** Tufos de capim: lâminas curvas instanciadas, com translucidez. */
function capim(cena, r, { n, area: [lx, lz], centro: [cx, cz] = [0, 0], alt, h: [h0, h1], fora = () => false, cores = ['#6f9a35', '#8fb24a', '#4f7a2a'], larg = .035 }) {
  const geo = grade(2, 6, (u, v, o) => { const x = (u - .5) * 2, w = larg * Math.pow(1 - v, .6) * (1 + v); o.set(x * w, v * (1 - .12 * v), .34 * v * v + Math.abs(x) * w * .5); }), L = [];
  for (let i = 0; L.length < n && i < n * 6; i++) {
    const x0 = cx + (r() - .5) * lx, z0 = cz + (r() - .5) * lz; if (fora(x0, z0)) continue; const m = 3 + Math.floor(r() * 5);
    for (let k = 0; k < m && L.length < n; k++) { const x = x0 + (r() - .5) * .16, z = z0 + (r() - .5) * .16, e = mix(h0, h1, r()); L.push({ m: matriz(V(x, alt(x, z) - .02, z), euler((r() - .5) * .4, r() * TAU, 0, 'YXZ'), V(mix(.8, 1.3, r()), e, e)), c: hex(cores[Math.floor(r() * cores.length)]).multiplyScalar(mix(.6, 1.05, r())) }); }
  }
  const m = repete(geo, organico({ side: THREE.DoubleSide, roughness: .5, clearcoat: .15, luz: '#c4dc50', luzK: .8, cor: 'C*=mix(.35,1.1,smoothstep(0.,.5,u.y));C=mix(C,C*vec3(1.5,1.25,.7),smoothstep(.7,1.,u.y)*.5);' }), L); cena.add(m); return m;
}
/** Pétala no plano XY, crescendo em +y, com frente em +z. */
function petala(L, W, { nu = 8, nv = 14, onda = .03, cup = .15, dobra = .1, p = .72, eixo = .5 } = {}) {
  return grade(nu, nv, (u, v, o) => { const x = u * 2 - 1, w = W * Math.pow(Math.sin(Math.PI * Math.pow(clamp(v * .985 + .012), Math.log(.5) / Math.log(eixo))), p); o.set(x * w, v * L, cup * Math.sin(Math.PI * v * .9) * L + dobra * x * x * w * 2 + onda * Math.sin(v * 11 + x * 3) * x * x); });
}
/** Vespa articulada, frente em +z. userData: asas (pivôs), anda(fase). */
function vespa({ corpo, listra, pelo = '#c9a24a', pelos = 160, esc = 1, semente = 3, fina = false }) {
  const g = new THREE.Group(), c = new THREE.Group(), r = rngOf(semente), T = (p, ra, s = 6) => tubo(p.map(a => V(...a)), ra, { lados: 6, seg: s }), asas = [], pernas = [];
  const mat = organico({ roughness: .32, clearcoat: .6, clearcoatRoughness: .2, u: { uL: { value: hex(listra) } }, glsl: 'uniform vec3 uL;', color: corpo, cor: 'C*=mix(.6,1.25,vn(p*26.));float b=smoothstep(.12,.0,abs(fract(p.z*5.2)-.5)-.2)*step(p.z,-.42);C=mix(C,uL,b*.85);', altura: 'vn(p*70.)*.003' });
  const abd = grade(18, 26, (u, v, o) => { const a = u * TAU, z = mix(-.36, -1.52, v), q = (fina ? .15 : .25) * Math.pow(Math.sin(Math.PI * clamp(v * .97 + .015)), .62) * (1 + .035 * Math.cos(v * 38)); o.set(Math.sin(a) * q, Math.cos(a) * q * .9 - .12 * v * v, z); }, { fecha: true });
  const pecas = [esfera(.19, .17, .14, 0, 0, .5, 16, 12), esfera(.23, .23, .3, 0, .03, .08, 18, 12), esfera(.13, .12, .14, 0, 0, -.27, 10, 8), abd];
  for (const s of [1, -1]) {
    pecas.push(T([[.07 * s, .08, .6], [.13 * s, .22, .76], [.24 * s, .2, 1.0], [.3 * s, .1, 1.18]], v => .02 * (1 - v * .3), 10), T([[.05 * s, -.1, .58], [.06 * s, -.16, .64], [0, -.17, .67]], .02, 4));
    [.2, .04, -.12].forEach((z, i) => { const d = [.5, 0, -.6][i], p = new THREE.Group(); p.position.set(.14 * s, -.1, z); const q = new THREE.Mesh(mergeGeometries([T([[0, 0, 0], [.2 * s, .06, d * .25], [.36 * s, .02, d * .45]], v => .034 - .008 * v), T([[.36 * s, .02, d * .45], [.46 * s, -.18, d * .7], [.5 * s, -.34, d * .85]], v => .022 - .008 * v), T([[.5 * s, -.34, d * .85], [.56 * s, -.38, d], [.62 * s, -.38, d * 1.12]], .01, 4)]), mat); q.castShadow = true; p.add(q); p.userData = { s, f: ((i + (s > 0 ? 0 : 1)) % 2) * Math.PI }; pernas.push(p); c.add(p); });
  }
  const m = new THREE.Mesh(mergeGeometries(pecas), mat); m.castShadow = true; c.add(m);
  c.add(new THREE.Mesh(mergeGeometries([.14, -.14].map(x => esfera(.07, .11, .085, x, .03, .53, 12, 9))), new THREE.MeshPhysicalMaterial({ color: 0x0c0604, roughness: .1, clearcoat: 1 })));
  const L = []; for (let i = 0; i < pelos; i++) { const y = 1 - 2 * (i + .5) / pelos, k = Math.sqrt(1 - y * y), a = i * GOLD, d = V(Math.cos(a) * k, y, Math.sin(a) * k), torax = i % 3 > 0; L.push({ m: matriz(torax ? V(d.x * .22, .03 + d.y * .22, .08 + d.z * .28) : V(d.x * .235, d.y * .2, -.75 + d.z * .3), rumo(d.add(V((r() - .5) * .4, .1, -.5))), V(1, mix(.7, 1.4, r()), 1)) }); }
  if (pelos) c.add(repete(tubo([V(), V(.004, .06, 0), V(.016, .12, 0)], v => .006 * (1 - v * .8), { lados: 3, seg: 2 }), organico({ color: pelo, roughness: .7, luz: pelo, luzK: .8 }), L));
  const mA = organico({ side: THREE.DoubleSide, transparent: true, depthWrite: false, roughness: .12, clearcoat: 1, iridescence: .6, iridescenceIOR: 1.5, iridescenceThicknessRange: [180, 420], color: '#d9cba8',
    cor: 'float k=min(abs(u.y-.5)*2.,1.);float a=abs(fract(u.x*4.+u.y*1.7)-.5)*2.;float b=abs(fract(u.y*3.)-.5)*2.;C=mix(C,vec3(.12,.06,.03),max(smoothstep(.88,.97,a),max(smoothstep(.9,.98,b),smoothstep(.9,.98,k))));', saida: 'float a=abs(fract(u.x*4.+u.y*1.7)-.5)*2.;float b=abs(fract(u.y*3.)-.5)*2.;A=mix(.3,.85,max(smoothstep(.88,.97,a),smoothstep(.9,.98,b)));' });
  for (const s of [1, -1]) for (const [L2, W2, z, gi] of [[1.15, .19, .16, -.35], [.78, .16, 0, -.75]]) {
    const pv = new THREE.Group(); pv.position.set(.1 * s, .2, z); const geo = grade(10, 5, (u, v, o) => { const w = W2 * Math.pow(Math.sin(Math.PI * clamp(Math.pow(u, 1.35) * .94 + .05)), .6), a = gi, x = u * L2, q = (v - .5) * 2 * w; o.set(s * (x * Math.cos(a) + q * Math.sin(a) * -1), .04 * Math.sin(u * 3), x * Math.sin(a) + q * Math.cos(a)); });
    pv.add(new THREE.Mesh(geo, mA)); pv.userData = { s }; asas.push(pv); c.add(pv);
  }
  g.add(c); g.scale.setScalar(esc);
  g.userData = { corpo: c, asas, bate: (f, amp) => asas.forEach((w, i) => { w.rotation.z = w.userData.s * (.15 + amp * Math.sin(f + (i % 2) * .3)); }), anda: (f, amp = 1) => pernas.forEach(p => { const a = f + p.userData.f; p.rotation.set(0, Math.sin(a) * .3 * amp * p.userData.s, Math.max(0, Math.cos(a)) * .25 * amp * p.userData.s); }) };
  return g;
}

/** Formiga articulada; frente em +z, marcha em trípode alternado. */
function formiga(mat, esc = .11) {
  const g = new THREE.Group(), corpo = new THREE.Group(), pernas = [], T = (p, r, s = 10) => tubo(p.map(a => V(...a)), r, { lados: 7, seg: s });
  const pecas = [esfera(.42, .36, .47, 0, .1, 1.12), esfera(.27, .3, .3, 0, .1, .55), esfera(.25, .27, .42, 0, .06, .12), esfera(.12, .2, .12, 0, .06, -.38, 12, 8),
    esfera(.44, .42, .66, 0, .08, -1.08, 24, 16), T([[.12, -.05, 1.45], [.2, -.1, 1.68], [.04, -.12, 1.84]], v => .07 * (1 - v * .8)), T([[-.12, -.05, 1.45], [-.2, -.1, 1.68], [-.04, -.12, 1.84]], v => .07 * (1 - v * .8))];
  for (const s of [1, -1]) pecas.push(T([[.18 * s, .2, 1.4], [.42 * s, .5, 1.75], [.55 * s, .55, 1.95]], .035), T([[.55 * s, .55, 1.95], [.62 * s, .35, 2.3], [.6 * s, .12, 2.55]], v => .035 + .02 * v));
  corpo.add(new THREE.Mesh(mergeGeometries(pecas), mat));
  const olhos = new THREE.Mesh(mergeGeometries([esfera(.09, .11, .12, .36, .2, 1.2, 10, 8), esfera(.09, .11, .12, -.36, .2, 1.2, 10, 8)]), new THREE.MeshPhysicalMaterial({ color: 0x050403, roughness: .12, clearcoat: 1 }));
  corpo.add(olhos);
  for (const s of [1, -1]) [.62, .28, -.02].forEach((z, i) => {
    const d = [.75, .05, -.95][i], p = new THREE.Group(); p.position.set(.2 * s, 0, z);
    p.add(new THREE.Mesh(mergeGeometries([T([[0, 0, 0], [.35 * s, .28, d * .25], [.72 * s, .42, d * .5]], v => .075 - .02 * v), T([[.72 * s, .42, d * .5], [1.0 * s, .05, d * .78], [1.2 * s, -.38, d]], v => .05 - .02 * v), T([[1.2 * s, -.38, d], [1.38 * s, -.46, d * 1.16], [1.55 * s, -.47, d * 1.3]], .024)]), mat));
    p.userData = { s, fase: ((i + (s > 0 ? 0 : 1)) % 2) * Math.PI }; pernas.push(p); corpo.add(p);
  });
  corpo.position.y = .47; g.add(corpo); g.scale.setScalar(esc); g.traverse(m => { if (m.isMesh) m.castShadow = true; });
  g.userData.anda = (f, amp = 1, erra = 0) => pernas.forEach((p, i) => { const a = f + p.userData.fase + erra * Math.sin(f * .7 + i * 2.1) * 2; p.rotation.set(0, Math.sin(a) * .34 * amp * p.userData.s, Math.max(0, Math.cos(a)) * .3 * amp * p.userData.s); });
  return g;
}

/** Tapete de esfagno: capítulos em estrela instanciados sobre o relevo. */
function musgo(cena, r, { raio, n, alt, fora = () => false, cores, nf = 19 }) {
  const pos = [], uv = [], idx = [], e1 = V(), lat = V(), cim = V();
  for (let k = 0; k < nf; k++) {
    const a = k * GOLD, el = mix(1.35, -.25, Math.pow(k / nf, .8)), l = mix(.42, 1, k / nf), w = mix(.075, .115, k / nf), b = pos.length / 3;
    e1.set(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)); lat.set(-Math.sin(a), 0, Math.cos(a)); cim.crossVectors(lat, e1).multiplyScalar(e1.y > .9 ? 0 : 1); if (cim.y < 0) cim.negate();
    const pt = (t, s, h) => { pos.push(e1.x * t * l + lat.x * s * w + cim.x * h, e1.y * t * l + cim.y * h, e1.z * t * l + lat.z * s * w + cim.z * h); uv.push(s * .5 + .5, t); };
    pt(0, 0, 0); pt(.5, -1, .1); pt(.5, 1, .1); pt(1, 0, -.2); idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const L = [];
  for (let i = 0; L.length < n && i < n * 4; i++) {
    const d = Math.sqrt(r()) * raio, a = r() * TAU, x = Math.sin(a) * d, z = Math.cos(a) * d; if (fora(x, z)) continue;
    const y = alt(x, z), e = .05, up = V(alt(x - e, z) - alt(x + e, z), 2 * e, alt(x, z - e) - alt(x, z + e)).normalize();
    const c = cores[Math.floor(clamp(fbm(x * .8 + 5, z * .8) * 1.7 - .3 + (r() - .5) * .35, 0, .999) * cores.length)];
    L.push({ m: matriz(V(x, y + .02, z), rumo(up.add(V((r() - .5) * .7, 0, (r() - .5) * .7)), r() * TAU), mix(.16, .3, r())), c: hex(c).multiplyScalar(mix(.75, 1.15, r())) });
  }
  const m = repete(geo, organico({ side: THREE.DoubleSide, roughness: .62, clearcoat: .25, clearcoatRoughness: .4, luz: '#a9c23a', luzK: .8, cor: 'C*=mix(.35,1.15,smoothstep(.0,.55,length(p)));' }), L); cena.add(m); return m;
}

/** Som curto sintetizado; só toca depois de um gesto e respeita o botão de som. */
const som = (() => {
  let ac = null, vol = null, ruido = null, ligado = true;
  const pronto = () => { if (!ligado || !navigator.userActivation?.hasBeenActive) return false; if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); vol = ac.createGain(); vol.gain.value = .5; vol.connect(ac.destination);
    ruido = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } if (ac.state === 'suspended') ac.resume(); return true; };
  const env = (g, a, d, t = ac.currentTime) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + .002); g.gain.exponentialRampToValueAtTime(1e-4, t + d); };
  return {
    get ligado() { return ligado; }, alterna() { ligado = !ligado; if (vol) vol.gain.value = ligado ? .5 : 0; return ligado; },
    toque(f = 800, a = .2, d = .08, tipo = 'sine', cai = .6) { if (!pronto()) return; const o = ac.createOscillator(), g = ac.createGain(); o.type = tipo; o.frequency.setValueAtTime(f, ac.currentTime); o.frequency.exponentialRampToValueAtTime(Math.max(20, f * cai), ac.currentTime + d); env(g, a, d); o.connect(g).connect(vol); o.start(); o.stop(ac.currentTime + d + .02); },
    chiado(f = 2000, a = .2, d = .1, q = 1, tipo = 'bandpass') { if (!pronto()) return; const o = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); o.buffer = ruido; b.type = tipo; b.frequency.value = f; b.Q.value = q; env(g, a, d); o.connect(b).connect(g).connect(vol); o.start(0, Math.random() * .8, d + .05); },
  };
})();

/**
 * Corpos esféricos rígidos: gravidade, colisão entre corpos, atrito de Coulomb com rolamento e restituição.
 * solidos: funções (p, n) => distância com sinal, que escrevem a normal em n.
 */
class Mundo {
  constructor({ g = -30, solidos = [], atrito = .45, quica = .25, passos = 4, arrasto = .25, rola = .6, aoBater = null } = {}) { Object.assign(this, { g, solidos, atrito, quica, passos, arrasto, rola, aoBater }); this.c = []; this.fixos = []; }
  poe(p, r, { v = V(), w = V(), q = new THREE.Quaternion(), m = r * r * r, ...x } = {}) { const b = { p: p.clone(), v: v.clone(), w: w.clone(), q: q.clone(), r, m, dorme: false, calmo: 0, ...x }; this.c.push(b); return b; }
  acorda(p, R = 1e9) { for (const b of this.c) if (b.p.distanceToSquared(p) < R * R) { b.dorme = false; b.calmo = 0; } }
  contato(b, n, prof, o) {
    // Resolve um contato: normal n aponta para fora do obstáculo, na direção de b.
    const t = Mundo.t, vr = Mundo.vr, j = Mundo.j, k = o ? o.m / (b.m + o.m) : 1;
    b.p.addScaledVector(n, prof * k); if (o) o.p.addScaledVector(n, -prof * (1 - k));
    vr.crossVectors(b.w, n).multiplyScalar(-b.r).add(b.v); if (o) vr.sub(o.v).sub(t.crossVectors(o.w, n).multiplyScalar(o.r));
    const vn = vr.dot(n); if (vn > 0) return 0;
    const jn = -(1 + (vn < -1.2 ? this.quica : 0)) * vn; j.copy(vr).addScaledVector(n, -vn); const vt = j.length();
    const jt = Math.min(this.atrito * jn, vt / 3.5); if (vt > 1e-6) j.multiplyScalar(-jt / vt); else j.set(0, 0, 0);
    b.v.addScaledVector(n, jn * k).addScaledVector(j, k); b.w.addScaledVector(t.crossVectors(n, j), -2.5 * k / b.r);
    if (o && !o.dorme) { const q = 1 - k; o.v.addScaledVector(n, -jn * q).addScaledVector(j, -q); o.w.addScaledVector(t, -2.5 * q / o.r); } else if (o && jn > .5) { o.dorme = false; o.calmo = 0; }
    return -vn;
  }
  tick(dt) {
    if (!this.c.length) return; const h = dt / this.passos, n = Mundo.n, d = Mundo.d, cel = this.cel ||= Math.max(...this.c.map(b => b.r), ...this.fixos.map(b => b.r)) * 2.05, K = (x, y, z) => (x * 73856093 ^ y * 19349663 ^ z * 83492791) | 0;
    if (!this.gf || this.gf.n !== this.fixos.length || this.fixosMudou) { this.gf = new Map(); this.gf.n = this.fixos.length; this.fixosMudou = false; for (const b of this.fixos) { const k = K(Math.floor(b.p.x / cel), Math.floor(b.p.y / cel), Math.floor(b.p.z / cel)); let l = this.gf.get(k); if (!l) this.gf.set(k, l = []); l.push(b); } }
    for (let s = 0; s < this.passos; s++) {
      const grade = new Map();
      for (const b of this.c) {
        if (!b.dorme) { b.v.y += this.g * h; b.v.multiplyScalar(Math.exp(-this.arrasto * h)); b.w.multiplyScalar(Math.exp(-this.rola * h)); b.p.addScaledVector(b.v, h); }
        const k = K(Math.floor(b.p.x / cel), Math.floor(b.p.y / cel), Math.floor(b.p.z / cel)); let l = grade.get(k); if (!l) grade.set(k, l = []); l.push(b);
      }
      this.c.forEach((b, i) => { b.i = i; });
      for (const b of this.c) {
        if (b.dorme) continue; let forte = 0;
        const X = Math.floor(b.p.x / cel), Yb = Math.floor(b.p.y / cel), Z = Math.floor(b.p.z / cel);
        for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
          const k = K(X + x, Yb + y, Z + z), A = grade.get(k), F = this.gf.get(k);
          if (A) for (const o of A) { if (o === b || (!o.dorme && o.i < b.i)) continue; d.subVectors(b.p, o.p); const D = d.length(), R = b.r + o.r; if (D < R && D > 1e-6) forte = Math.max(forte, this.contato(b, n.copy(d).divideScalar(D), (R - D) * .8, o)); }
          if (F) for (const o of F) { if (o.solto) continue; d.subVectors(b.p, o.p); const D = d.length(), R = b.r + o.r; if (D < R && D > 1e-6) forte = Math.max(forte, this.contato(b, n.copy(d).divideScalar(D), Math.min(R - D, .02), null)); }
        }
        for (const f of this.solidos) { const D = f(b.p, n) - b.r; if (D < 0) { forte = Math.max(forte, this.contato(b, n, Math.min(-D, .08), null)); const a = Math.exp(-3.2 * h); b.w.multiplyScalar(a); } }
        if (forte > 1.5 && this.aoBater) this.aoBater(b, forte);
        const wl = b.w.length(); if (wl > 1e-4) b.q.premultiply(Mundo.q.setFromAxisAngle(d.copy(b.w).divideScalar(wl), Math.min(wl * h, 1))).normalize();
      }
    }
    for (const b of this.c) { if (b.dorme) continue; b.calmo = b.v.lengthSq() < .012 && b.w.lengthSq() * b.r * b.r < .02 ? b.calmo + dt : 0; if (b.calmo > .45) { b.dorme = true; b.v.set(0, 0, 0); b.w.set(0, 0, 0); } }
  }
}
for (const k of ['n', 'd', 't', 'vr', 'j']) Mundo[k] = V(); Mundo.q = new THREE.Quaternion();
/** Plano horizontal como sólido. */
const chao = y => (p, n) => { n.set(0, 1, 0); return p.y - y; };

/* ───────────── Corpos translúcidos com raio traçado no espaço do objeto ─────────────
 * O fragmento refrata o olhar para dentro da peça e segue o raio analiticamente. Disponível em `glsl`:
 *  p posição, N normal, D direção do olhar (tudo no espaço do objeto), T dados da instância (aT),
 *  irr luz difusa que chega (branca, com sombra), O luz especular da superfície; some a ela a cor interna.
 *  mundo(d) leva uma direção ao mundo; ceu(d, borra) lê o ambiente. */
function tracado({ glsl, funcs = '', altura = '', relevo = 1, u = {}, cubo, solDir = V(0, 1, 0), solCor = '#ffffff', solK = 1, ...pbr }) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .08, ...pbr });
  const U = m.userData.u = { uCubo: { value: cubo }, uSol: { value: solDir }, uSolC: { value: hex(solCor).multiplyScalar(solK) }, uEnv: { value: 1 }, uRel: { value: relevo }, ...u };
  m.customProgramCacheKey = () => 'tr' + chave(glsl + funcs + altura);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    const VA = 'varying vec3 vP,vNo;varying vec2 vU;flat varying mat3 vM;flat varying vec3 vCam;flat varying vec4 vT;\n';
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n#ifdef USE_INSTANCING\nattribute vec4 aT;\n#endif\n' + VA)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        mat4 mm=modelMatrix;vT=vec4(.5);
        #ifdef USE_INSTANCING
        mm=modelMatrix*instanceMatrix;vT=aT;
        #endif
        vP=position;vNo=normal;vU=uv;vM=mat3(mm);vCam=(inverse(mm)*vec4(cameraPosition,1.)).xyz;`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\n${VA}uniform samplerCube uCubo;uniform vec3 uSol,uSolC;uniform float uEnv,uRel;\n${RUIDO}
      vec3 mundo(vec3 d){return normalize(vM*d);}
      vec3 ceu(vec3 d,float b){vec3 w=mundo(d);return textureLod(uCubo,w,b).rgb*uEnv;}
      vec3 brilhoSol(vec3 d,float n){return uSolC*pow(max(dot(mundo(d),uSol),0.),n);}
      float ALT(vec3 p){${altura ? 'return ' + altura : 'return 0.'};}
      ${funcs}`)
      .replace('#include <opaque_fragment>', `{vec3 p=vP,N=normalize(vNo),D=normalize(vP-vCam);vec4 T=vT;
        vec3 irr=(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse);vec3 O=max(outgoingLight-totalDiffuse,vec3(0.));
        ${glsl}
        outgoingLight=O;}\n#include <opaque_fragment>`);
    if (altura) f = f.replace('#include <normal_fragment_maps>', `{vec3 q=-vViewPosition,sx=dFdx(q),sy=dFdy(q);float h0=ALT(vP);vec2 dH=vec2(ALT(vP+dFdx(vP))-h0,ALT(vP+dFdy(vP))-h0)*uRel;
      vec3 r1=cross(sy,normal),r2=cross(normal,sx);float det=dot(sx,r1)*faceDirection;normal=normalize(abs(det)*normal-sign(det)*(dH.x*r1+dH.y*r2));}`);
    s.fragmentShader = f;
  };
  return m;
}
/** Atributo por instância lido como T em tracado(). */
const dadosInst = (malha, L) => { malha.geometry.setAttribute('aT', new THREE.InstancedBufferAttribute(new Float32Array(L.flat()), 4)); return malha; };
/** Mola criticamente amortecida, para mover peças sem trancos. */
const mola = (x = 0, k = 60, c = 1) => ({ x, v: 0, alvo: x, tick(dt) { const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n; for (let i = 0; i < n; i++) { this.v += (k * (this.alvo - this.x) - 2 * c * Math.sqrt(k) * this.v) * h; this.x += this.v * h; } return this.x; }, get quieta() { return Math.abs(this.v) < 1e-4 && Math.abs(this.x - this.alvo) < 1e-4; } });

const VISTAS = [];
