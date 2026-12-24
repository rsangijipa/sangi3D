import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/* ───────────── Utilidades ───────────── */
const $ = id => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const hex = h => new THREE.Color(h);
const num = (x, d = 0) => x.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const rngOf = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y = 0, z = 0) {
  const X = Math.floor(x), Yy = Math.floor(y), Z = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Yy), w = f(z - Z), h = (i, j, k) => hash3(X + i, Yy + j, Z + k);
  return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), u), mix(h(0, 1, 0), h(1, 1, 0), u), v), mix(mix(h(0, 0, 1), h(1, 0, 1), u), mix(h(0, 1, 1), h(1, 1, 1), u), v), w);
}
const fbm = (x, y = 0, z = 0) => noise(x, y, z) * .53 + noise(x * 2.1, y * 2.1, z * 2.1) * .27 + noise(x * 4.3, y * 4.3, z * 4.3) * .14 + noise(x * 8.7, y * 8.7, z * 8.7) * .06;
/** Interpola [[t, valor], …] em logaritmo (valores positivos). */
const logCurva = (p, t) => { let i = 0; while (i < p.length - 2 && t > p[i + 1][0]) i++; const [a, x] = p[i], [b, y] = p[i + 1]; return Math.exp(mix(Math.log(x), Math.log(y), clamp((t - a) / (b - a)))); };
const metros = (m, sinal = false) => {
  const s = m < 0 ? '−' : sinal ? '+' : ''; m = Math.abs(m);
  const [v, u] = m >= .01 ? [m * 100, 'cm'] : m >= 1e-3 ? [m * 1e3, 'mm'] : m >= 1e-6 ? [m * 1e6, 'µm'] : [m * 1e9, 'nm'];
  return s + num(v, v < 9.95 && v % 1 > .05 ? 1 : 0) + ' ' + u;
};

/* ───────────── Estado ───────────── */
const TOQUE = matchMedia('(pointer: coarse)').matches;
const CALMO = matchMedia('(prefers-reduced-motion: reduce)');
const est = { s: 0, alvoS: 0, yaw: 0, pitch: 0, vyaw: 0, vpitch: 0, realm: '', foco: .5, focoPonto: null, abertura: .5, pausa: false, lenta: false, campo: false, corte: false, atm: 0, df: 0, corteV: 0, atmV: 0, t: 0, qual: 'auto', nivel: 2, res: 1, v: {}, zoomExtra: 1 };

/* ───────────── Renderizador ───────────── */
const canvas = $('cena');
let renderer;
const NIVEIS = [
  { nome: 'leve', dpr: 1, ams: 0, dof: 14, sombra: 1024, env: 128, tex: 1024, dens: .4, trans: .5 },
  { nome: 'equilibrada', dpr: 1.5, ams: 4, dof: 28, sombra: 2048, env: 256, tex: 2048, dens: .7, trans: .75 },
  { nome: 'alta', dpr: 2, ams: 4, dof: 52, sombra: 2048, env: 512, tex: 2048, dens: 1, trans: 1 }
];
const Q = () => NIVEIS[est.nivel];
function criaRenderer() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.localClippingEnabled = true;
  renderer.info.autoReset = false;
  renderer.debug.checkShaderErrors = /[?&]debug/.test(location.search);
}
/** Nível inicial pelo hardware; o monitor de quadros corrige depois. */
function nivelInicial() {
  const n = window.S3D?.nivel; if (n) return { leve: 0, medio: 1 }[n] ?? 2;
  const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'), g = e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : '';
  if (/swiftshader|llvmpipe|basic render/i.test(g)) return 0;
  if (TOQUE) return (navigator.deviceMemory || 8) <= 3 ? 0 : 1;
  return /nvidia|geforce|radeon (rx|pro)|apple m|arc/i.test(g) ? 2 : 1;
}

/* ───────────── GLSL comum ───────────── */
const LIB = /* glsl */`
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<6/*Z*/;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5/*Z*/;i++){s+=a*vn(p);p=p.yzx*2.03+5.1;a*=.5;}return s;}
/* x: distância ao ponto mais próximo, y: ao segundo, z: identidade da célula */
vec3 cel(vec2 p){vec2 i=floor(p),f=fract(p);vec3 r=vec3(9.,9.,0.);for(int y=-1;y<=1/*Z*/;y++)for(int x=-1;x<=1/*Z*/;x++){vec2 g=vec2(x,y),o=h22(i+g);float d=length(g+o-f);if(d<r.x){r.y=r.x;r.x=d;r.z=h21(i+g+17.);}else if(d<r.y)r.y=d;}return r;}
vec3 cel(vec3 p){vec3 i=floor(p),f=fract(p);vec3 r=vec3(9.,9.,0.);for(int z=-1;z<=1/*Z*/;z++)for(int y=-1;y<=1/*Z*/;y++)for(int x=-1;x<=1/*Z*/;x++){vec3 g=vec3(x,y,z),o=h33(i+g);float d=length(g+o-f);if(d<r.x){r.y=r.x;r.x=d;r.z=h31(i+g+17.);}else if(d<r.y)r.y=d;}return r;}
/* Comprimento de onda (nm) para RGB linear, aproximação por parábolas (Zucconi) */
vec3 bmp(vec3 x,vec3 y){return clamp(1.-x*x-y,0.,1.);}
vec3 espectro(float l){float x=clamp((l-400.)/300.,0.,1.);
 return bmp(vec3(3.54585104,2.93225262,2.41593945)*(x-vec3(.69549072,.49228336,.27699880)),vec3(.02312639,.15225084,.52607955))
 +bmp(vec3(3.90307140,3.21182957,3.96587128)*(x-vec3(.11748627,.86755042,.66077860)),vec3(.84897130,.88445281,.73949448));}
/* Filme fino: interferência de duas interfaces. c = cosseno interno, d = espessura em nm */
vec3 filme(float c,float n,float d){vec3 l=vec3(640.,545.,455.);vec3 f=6.28318*2.*n*d*c/l;return .5-.5*cos(f);}
`;
/* Limite de laço que o compilador não consegue prever: impede o desenrolar e reduz muito a compilação no Direct3D */
const LIBF = LIB.replaceAll('/*Z*/', '+min(0,int(gl_FragCoord.x))');
const VQ = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadCena = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
quad.frustumCulled = false; quadCena.add(quad);
function passe(material, alvo = null) { quad.material = material; renderer.setRenderTarget(alvo); renderer.render(quadCena, quadCam); }
const tela = (fragmentShader, uniforms = {}, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VQ, fragmentShader: LIBF + 'varying vec2 vUv;\n' + fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...extra });

/* ───────────── Recursos do mundo aberto ───────────── */
let guardados = [];
const guarda = o => { guardados.push(o); return o; };
const RT = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, type: THREE.HalfFloatType, ...o });
/** Desenha uma textura procedural na GPU uma única vez. */
function assar(w, h, frag, { u = {}, mips = true, tipo = THREE.UnsignedByteType, rep = true, aniso = 8 } = {}) {
  const rt = guarda(RT(w, h, { type: tipo, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, wrapS: rep ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping, wrapT: rep ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping, anisotropy: aniso }));
  const m = tela(frag, u); passe(m, rt); m.dispose(); renderer.setRenderTarget(null); return rt.texture;
}
/** Mapa normal a partir da altura guardada no canal alfa. */
const assarNormal = (tex, w, h, k, rep = true) => assar(w, h, `uniform sampler2D t;uniform vec2 p;uniform float k;float H(vec2 o){return texture2D(t,vUv+o*p).a;}
void main(){vec2 g=vec2(H(vec2(1,0))-H(vec2(-1,0)),H(vec2(0,1))-H(vec2(0,-1)))*k;gl_FragColor=vec4(normalize(vec3(-g,1.))*.5+.5,1.);}`, { u: { t: { value: tex }, p: { value: new THREE.Vector2(1 / w, 1 / h) }, k: { value: k } }, rep });
function telaCanvas(w, h, desenha, { rep = false, srgb = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; desenha(c.getContext('2d'), w, h);
  const t = guarda(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = rep ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** Ambiente IBL: painéis emissivos {cor, i, pos, tam} sobre um domo em gradiente, filtrados pelo PMREM. */
function ambiente({ topo, meio, base, paineis = [], extra }) {
  const c = new THREE.Scene(), lixo = [];
  const domo = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { a: { value: hex(topo) }, b: { value: hex(meio) }, c: { value: hex(base) } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 a,b,c;varying vec3 d;void main(){float y=normalize(d).y;gl_FragColor=vec4(y>0.?mix(b,a,pow(y,.6)):mix(b,c,pow(-y,.5)),1.);}' }));
  c.add(domo); lixo.push(domo);
  for (const p of paineis) {
    const m = new THREE.Mesh(p.disco ? new THREE.CircleGeometry(1, 32) : new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: hex(p.cor).multiplyScalar(p.i), side: THREE.DoubleSide }));
    m.position.set(...p.pos); m.scale.set(p.tam[0], p.tam[1], 1); m.lookAt(0, 0, 0); if (p.giro) m.rotateZ(p.giro); c.add(m); lixo.push(m);
  }
  extra?.(c, lixo);
  const g = new THREE.PMREMGenerator(renderer), rt = g.fromScene(c, 0, .1, 100, { size: Q().env });
  g.dispose(); lixo.forEach(m => { m.geometry.dispose(); m.material.dispose(); });
  guarda(rt); return rt.texture;
}

/* ───────────── Materiais com ganchos GLSL ───────────── */
const G = { uT: { value: 0 }, uDF: { value: 0 }, uDFc: { value: hex('#8ff') }, uSol: { value: V(.4, .8, .4).normalize() }, uSolC: { value: hex('#fff') } };
const FPARS = /* glsl */`
uniform float uT,uDF;uniform vec3 uDFc,uSol,uSolC;varying vec3 vO,vWq;varying vec2 vUq;
vec3 bumpH(vec3 n,vec3 P,float h,float hx,float hy){vec3 dx=dFdx(P),dy=dFdy(P),a=cross(dy,n),b=cross(n,dx);float d=dot(dx,a);return normalize(abs(d)*n-sign(d)*((hx-h)*a+(hy-h)*b)+1e-12);}
vec3 solV(){return normalize((viewMatrix*vec4(uSol,0.)).xyz);}
/* Luz que atravessa uma lâmina fina ou um corpo turvo */
vec3 atravessa(vec3 n,vec3 cor,float k){vec3 l=solV(),v=normalize(vViewPosition);float b=pow(clamp(dot(v,-normalize(l+n*.35)),0.,1.),3.)+clamp(-dot(n,l),0.,1.)*.45+clamp(1.-abs(dot(n,l)),0.,1.)*.12;return cor*uSolC*b*k;}
#define RELEVO(H,p,k) normal=bumpH(normal,-vViewPosition,(k)*H(p),(k)*H((p)+dFdx(p)),(k)*H((p)+dFdy(p)))
`;
/**
 * Material PBR com código injetado. Ganchos: vpars, vn (objectNormal), v (transformed), fpars,
 * cor (diffuseColor), rug (roughnessFactor), nor (normal), emi (totalEmissiveRadiance), luz (reflectedLight), fim (outgoingLight), df (campo escuro).
 */
function mat(params, nome = '', p = {}, Tipo = THREE.MeshPhysicalMaterial) {
  const m = guarda(new Tipo(params)); m.name = nome;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, G, p.u || {});
    sh.vertexShader = '#ifdef AO\nattribute vec3 aO;\n#endif\nuniform float uT;varying vec3 vO,vWq;varying vec2 vUq;\n' + LIB + (p.vpars || '') + '\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + (p.vn || ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;vUq=uv;\n#ifdef AO\nvO=aO;\n#endif\n' + (p.v || ''))
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wq_=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq_=instanceMatrix*wq_;\n#endif\nvWq=(modelMatrix*wq_).xyz;');
    const f = (s, k, cod, antes) => cod ? s.replace(`#include <${k}>`, antes ? `${cod}\n#include <${k}>` : `#include <${k}>\n${cod}`) : s;
    let s = sh.fragmentShader;
    s = f(s, 'color_fragment', p.cor); s = f(s, 'roughnessmap_fragment', p.rug); s = f(s, 'normal_fragment_maps', p.nor); s = f(s, 'emissivemap_fragment', p.emi);
    s = f(s, 'lights_fragment_end', p.luz); s = f(s, 'transmission_fragment', p.tra);
    const luz = Tipo !== THREE.MeshBasicMaterial;
    s = f(s, 'opaque_fragment', (p.fim || '') + (luz ? `\nif(uDF>.001){float fz=1.-abs(dot(normalize(vViewPosition),normal));vec3 dfc=uDFc*(pow(fz,2.)*1.5+min(length(fwidth(normal))*.4,.6))+outgoingLight*.10;${p.df || ''}\noutgoingLight=mix(outgoingLight,dfc,uDF);}` : ''), true);
    sh.fragmentShader = LIBF + s.replace('void main() {', () => (luz ? FPARS + (p.fpars || '') : '') + '\nvoid main() {');
    m.userData.sh = sh;
  };
  m.customProgramCacheKey = () => nome;
  m.userData.p = p; return m;
}
const malha = (g, m, o = {}) => { const x = new THREE.Mesh(g, m); x.castShadow = o.proj ?? true; x.receiveShadow = o.rec ?? true; if (o.pos) x.position.set(...o.pos); if (o.rot) x.rotation.set(...o.rot); if (o.esc) x.scale.set(...[].concat(o.esc, o.esc, o.esc).slice(0, 3)); o.em?.add(x); return x; };
function instancia(g, m, lista, o = {}) {
  const x = new THREE.InstancedMesh(g, m, lista.length), d = new THREE.Object3D();
  lista.forEach((p, i) => { if (p.isMatrix4) return x.setMatrixAt(i, p); d.position.set(...p.pos); if (p.q) d.quaternion.copy(p.q); else d.rotation.set(...(p.rot || [0, 0, 0])); d.scale.set(...[].concat(p.esc ?? 1, p.esc ?? 1, p.esc ?? 1).slice(0, 3)); d.updateMatrix(); x.setMatrixAt(i, d.matrix); if (p.cor) x.setColorAt(i, p.cor); });
  x.castShadow = o.proj ?? true; x.receiveShadow = o.rec ?? true; if (o.solta) x.frustumCulled = false; else x.computeBoundingSphere(); o.em?.add(x); return x;
}
/** Superfície paramétrica u,v ∈ [0,1] → ponto. */
function superficie(nu, nv, f, { fechaU = false } = {}) {
  const p = [], uv = [], ix = [], o = V();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { f(i / nu, j / nv, o); p.push(o.x, o.y, o.z); uv.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; ix.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  if (fechaU) { const n = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu, t = V().fromBufferAttribute(n, a).add(V().fromBufferAttribute(n, b)).normalize(); n.setXYZ(a, t.x, t.y, t.z); n.setXYZ(b, t.x, t.y, t.z); } }
  return g;
}
const curva = (...p) => new THREE.CatmullRomCurve3(p.map(a => V(...a)));
/** Tubo com raio variável r(t). */
function tubo(c, r, ns = 40, nr = 10) {
  const fr = c.computeFrenetFrames(ns), pts = c.getSpacedPoints(ns), R = typeof r === 'function' ? r : () => r;
  return superficie(nr, ns, (u, v, o) => { const i = Math.round(v * ns), a = -u * TAU, q = R(v); o.copy(pts[i]).addScaledVector(fr.normals[i], Math.cos(a) * q).addScaledVector(fr.binormals[i], Math.sin(a) * q); }, { fechaU: true });
}
const aplica = (g, pos = [0, 0, 0], rot = [0, 0, 0], esc = 1) => { const o = new THREE.Object3D(); o.position.set(...pos); o.rotation.set(...rot); o.scale.set(...[].concat(esc, esc, esc).slice(0, 3)); o.updateMatrix(); return g.applyMatrix4(o.matrix); };
const junta = gs => { const s = gs.map(g => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); return n; }), r = mergeGeometries(s); s.forEach(g => g.dispose()); gs.forEach(g => g.dispose()); return r; };

/** Funde as malhas estáticas de um grupo por material: menos chamadas de desenho. A posição original segue em aO, para a textura não mudar. */
function funde(grupo, fora = []) {
  grupo.updateMatrixWorld(true); const inv = grupo.matrixWorld.clone().invert(), por = new Map();
  grupo.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !fora.includes(o) && !o.children.length && o.material.userData.p) { const k = o.material.uuid + o.castShadow; if (!por.has(k)) por.set(k, []); por.get(k).push(o); } });
  for (const ms of por.values()) {
    if (ms.length < 2) continue; const m = ms[0].material;
    const r = mergeGeometries(ms.map(o => { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); g.setAttribute('aO', g.attributes.position.clone()); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); g.clearGroups(); return g; }));
    m.defines = { ...m.defines, AO: 1 }; malha(r, m, { em: grupo, proj: ms[0].castShadow }); for (const o of ms) { o.geometry.dispose(); o.removeFromParent(); }
    grupo.traverse(o => { if (o.isInstancedMesh && o.material === m && !o.geometry.attributes.aO) { o.geometry = o.geometry.clone(); o.geometry.setAttribute('aO', o.geometry.attributes.position.clone()); } });
  }
}

/* ───────────── Corte com tampa sólida (stencil) ───────────── */
const cortes = [];
let ordemCorte = 10;
/**
 * grupo: referencial do plano. planoLocal: plano no referencial do grupo. malhas: sólidos fechados que recebem tampa comum.
 * soCorta: outras malhas que só são recortadas. tampa: material da face cortada. tam: lado do quadrado da tampa.
 */
function criaCorte({ grupo, plano, malhas, soCorta = [], tampa, tam, recuo = 0 }) {
  const mundo = plano.clone(), n = ordemCorte; ordemCorte += 3;
  const base = { colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, clippingPlanes: [mundo] };
  const extras = [];
  for (const m of malhas) for (const [side, op] of [[THREE.BackSide, THREE.IncrementWrapStencilOp], [THREE.FrontSide, THREE.DecrementWrapStencilOp]]) {
    const p = m.material.userData.p || {};
    const mt = mat({ ...base, side, stencilFail: op, stencilZFail: op, stencilZPass: op }, 'st-' + (p.v ? m.material.customProgramCacheKey() : ''), { u: p.u, vpars: p.vpars, v: p.v }, THREE.MeshBasicMaterial);
    let c; if (m.isInstancedMesh) { c = new THREE.InstancedMesh(m.geometry, mt, m.count); c.instanceMatrix = m.instanceMatrix; c.frustumCulled = false; } else c = new THREE.Mesh(m.geometry, mt);
    c.renderOrder = n; c.visible = false; c.raycast = () => {}; m.add(c); extras.push(c);
  }
  Object.assign(tampa, { stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp, side: THREE.DoubleSide });
  const t = new THREE.Mesh(new THREE.PlaneGeometry(tam, tam), tampa); t.renderOrder = n + 1; t.visible = false; t.raycast = () => {}; t.receiveShadow = true; grupo.add(t);
  const local = plano.clone(), alvo = plano.constant;
  const mats = [...new Set([...malhas, ...soCorta].flatMap(m => m.material))];
  const c = {
    /** v: 0 fechado, 1 aberto. O plano desliza até a posição final. */
    aplica(v) {
      const on = v > .004; local.constant = mix(alvo + tam * .5 + recuo, alvo, sstep(0, 1, v));
      grupo.updateWorldMatrix(true, false); mundo.copy(local).applyMatrix4(grupo.matrixWorld);
      for (const e of extras) e.visible = on; t.visible = on;
      for (const m of mats) { m.clippingPlanes = on ? [mundo] : null; m.clipShadows = on; }
      if (on) { t.position.copy(local.normal).multiplyScalar(-local.constant); t.quaternion.setFromUnitVectors(V(0, 0, 1), local.normal.clone().negate()); }
    }
  };
  cortes.push(c); return c;
}

/* ───────────── Ondas rasas na GPU (águas rasas linearizadas, malha alternada) ───────────── */
class Ondas {
  /** nx, ny: células. lx, ly: tamanho em unidades. c: velocidade da onda (unidades/s). mascara: GLSL float M(vec2 uv), 1 dentro. */
  constructor({ nx, ny, lx, ly, c = 1, atrito = .5, mascara = 'float M(vec2 p){return 1.;}' }) {
    Object.assign(this, { nx, ny, lx, ly, c, dx: lx / nx, acum: 0, gotas: [], incl: new THREE.Vector2(), atrito });
    const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.a = guarda(RT(nx, ny, o)); this.b = guarda(RT(nx, ny, o));
    const cab = `uniform sampler2D t;uniform float k,atr;uniform vec2 inc,tm;uniform vec4 gt[4];${mascara}
      vec4 T(ivec2 p){return texelFetch(t,clamp(p,ivec2(0),ivec2(tm)-1),0);}float K(ivec2 p){if(any(lessThan(p,ivec2(0)))||any(greaterThanEqual(p,ivec2(tm))))return 0.;return M((vec2(p)+.5)/tm);}`;
    const u = () => ({ t: { value: null }, k: { value: 0 }, atr: { value: 0 }, inc: { value: new THREE.Vector2() }, tm: { value: new THREE.Vector2(nx, ny) }, gt: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) } });
    this.mv = guarda(tela(cab + `void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec4 c=T(p);float m=K(p);
      c.y=(c.y-k*(T(p+ivec2(1,0)).x-c.x)+inc.x)*atr*m*K(p+ivec2(1,0));c.z=(c.z-k*(T(p+ivec2(0,1)).x-c.x)+inc.y)*atr*m*K(p+ivec2(0,1));gl_FragColor=c;}`, u()));
    this.mh = guarda(tela(cab + `void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec4 c=T(p);float m=K(p);c.x=(c.x-k*(c.y-T(p-ivec2(1,0)).y+c.z-T(p-ivec2(0,1)).z))*m;
      for(int i=0;i<4;i++)if(gt[i].w!=0.){vec2 d=(vec2(p)+.5-gt[i].xy*tm)/(gt[i].z*tm.x);float r=dot(d,d);c.x+=gt[i].w*exp(-r)*(1.-r)*m;}
      c.x*=.9995;c.w=mix(c.w,min(1.,length(c.yz)*3.),.06);gl_FragColor=c;}`, u()));
    for (const r of [this.a, this.b]) { renderer.setRenderTarget(r); renderer.setClearColor(0, 0); renderer.clear(); }
    renderer.setRenderTarget(null); this.tex = { value: this.a.texture };
  }
  /** Perturbação de massa nula (cava central com crista em volta). x, y em uv; r relativo à largura. */
  gota(x, y, r, amp) { if (this.gotas.length < 12) this.gotas.push([x, y, r, amp]); }
  passo(dt) {
    const h = .42 * this.dx / this.c; this.acum = Math.min(this.acum + dt, h * 10);
    while (this.acum >= h) {
      this.acum -= h; const k = this.c * h / this.dx;
      const mv = this.mv.uniforms, mh = this.mh.uniforms;
      mv.t.value = this.a.texture; mv.k.value = k; mv.inc.value.copy(this.incl).multiplyScalar(k * this.dx); mv.atr.value = Math.exp(-this.atrito * h);
      passe(this.mv, this.b);
      mh.t.value = this.b.texture; mh.k.value = k; const gs = this.gotas.splice(0, 4); mh.gt.value.forEach((v, i) => v.set(...(gs[i] || [0, 0, 1, 0])));
      passe(this.mh, this.a);
    }
    renderer.setRenderTarget(null);
  }
}
/** Oscilador harmônico amortecido, integração semi-implícita. */
class Mola {
  constructor(w, z, x = 0) { this.w = w; this.z = z; this.x = x; this.v = 0; this.alvo = x; }
  passo(dt, forca = 0) { const n = Math.max(1, Math.ceil(dt * this.w / .3)), h = dt / n; for (let i = 0; i < n; i++) { this.v += (this.w * this.w * (this.alvo - this.x) - 2 * this.z * this.w * this.v + forca) * h; this.x += this.v * h; } return this.x; }
}

/* ───────────── Câmera multiescala ───────────── */
const camA = new THREE.PerspectiveCamera(42, 1, .01, 200), camB = new THREE.PerspectiveCamera(26, 1, .01, 200);
const vista = { alvo: V(), az: 0, el: 0 }, LARG = { w: 1, h: 1 };
/** Comprimento de referência (m) na escala s: é o que o trilho e a régua mostram. */
const escalaEm = s => logCurva(META.escala, s);
const fovEm = s => mix(42, 26, sstep(0, 1, s));
let focoZ = [1, 1], focoUn = 1;
function posiciona(cam, realm, i) {
  const un = META.un[realm], fov = fovEm(est.s), a = LARG.w / LARG.h, k = logCurva(Array.isArray(META.k[0]) ? META.k : [[0, META.k[0]], [1, META.k[1]]], est.s);
  mundo.vista(est.s, realm, vista);
  const campo = k * escalaEm(est.s) / un * est.zoomExtra * (a < 1 ? mix(mix(META.retrato ?? 1.45, 1.45, sstep(.2, .7, est.s)), 1, clamp((a - .45) / .55)) : 1), d = campo / (2 * Math.tan(fov * Math.PI / 360));
  const lim = META.lim[realm], el = clamp(vista.el + est.pitch, lim[0], lim[1]), az = vista.az + (lim[2] ? clamp(est.yaw, -lim[2], lim[2]) : est.yaw);
  cam.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(vista.alvo);
  mundo.limita?.(cam.position, realm, d);
  cam.up.set(0, 1, 0); cam.lookAt(vista.alvo); cam.fov = fov; cam.aspect = a; cam.near = Math.max(d * .03, 1e-4); cam.far = META.longe[realm];
  const des = LARG.w >= 760 ? Math.min(110, LARG.w * .06) : 0, dy = LARG.w < 760 ? LARG.h * .07 : 0;
  cam.setViewOffset(LARG.w, LARG.h, des, dy, LARG.w, LARG.h); cam.updateMatrixWorld();
  if (est.focoPonto && est.focoPonto.realm === realm) { const p = est.focoPonto.pos(); focoZ[i] = Math.max(cam.near * 2, V().copy(p).applyMatrix4(cam.matrixWorldInverse).z * -1); }
  else focoZ[i] = d * Math.pow(2.2, (est.foco - .5) * 2);
  if (i === (est.s >= .5 && !META.unica ? 1 : 0)) { focoUn = un; cam.userData.d = d; cam.userData.campo = campo; }
  return d;
}

/* ───────────── Pós-processamento ───────────── */
const pos = { rts: null };
function criaAlvos() {
  soltaAlvos(); const w = Math.max(2, Math.round(LARG.w * pr())), h = Math.max(2, Math.round(LARG.h * pr())), q = Q();
  const cena = () => { const r = RT(w, h, { depthBuffer: true, stencilBuffer: true, samples: q.ams }); r.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedInt248Type); r.depthTexture.format = THREE.DepthStencilFormat; return r; };
  const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, bl = [];
  for (let i = 0, a = w >> 1, b = h >> 1; i < 6 && a > 4 && b > 4; i++, a >>= 1, b >>= 1) bl.push(RT(a, b, o));
  pos.rts = { w, h, a: cena(), b: META.un.micro === META.un.macro && META.unica ? null : cena(), prep: RT(w, h, o), dof: RT(w >> 1, h >> 1, o), bl };
}
function soltaAlvos() { const r = pos.rts; if (!r) return; for (const t of [r.a, r.b, r.prep, r.dof, ...r.bl]) { t?.depthTexture?.dispose(); t?.dispose(); } pos.rts = null; }
const pr = () => Math.min(window.devicePixelRatio || 1, Q().dpr) * est.res;
function criaPos() {
  const u = v => ({ value: v }), v2 = () => u(new THREE.Vector2());
  pos.irisG = `uniform float iris,asp,tmp;float borda(vec2 v){vec2 q=(v-.5)*vec2(asp,1.);float a=atan(q.y,q.x);float w=fbm(vec2(cos(a),sin(a))*2.2+vec2(tmp*.25,0.))*.16+vn(vec2(cos(a),sin(a))*9.+tmp*.4)*.02;return length(q)+w-iris*(.62*length(vec2(asp,1.))+.2);}\n`;
  pos.prep = tela(pos.irisG + `uniform sampler2D tA,tB,dA,dB;uniform vec2 cA,cB;uniform float fA,fB,ap,R;uniform bool duas;
    float vz(float d,vec2 c){return c.x*c.y/(c.y-d*(c.y-c.x));}
    vec4 L(sampler2D t,sampler2D dt,vec2 c,float f,vec2 v){float z=vz(texture2D(dt,v).r,c);return vec4(min(texture2D(t,v).rgb,vec3(24.)),clamp(ap*(z-f)/z,-R,R));}
    void main(){if(!duas){gl_FragColor=L(tA,dA,cA,fA,vUv);return;}
      float b=borda(vUv);vec2 n=normalize(vUv-.5+1e-5);float l=exp(-b*b*180.);vec2 v=vUv-n*l*.05;
      gl_FragColor=b<0.?L(tB,dB,cB,fB,v):L(tA,dA,cA,fA,v);}`, { tA: u(null), tB: u(null), dA: u(null), dB: u(null), cA: v2(), cB: v2(), fA: u(1), fB: u(1), ap: u(0), R: u(20), duas: u(false), iris: u(0), asp: u(1), tmp: u(0) });
  pos.dof = tela(`uniform sampler2D t;uniform vec2 px;uniform float R;const int N=${Q().dof};
    void main(){vec4 c=texture2D(t,vUv);vec3 col=c.rgb;float tot=1.,fg=0.,pas=R/sqrt(float(N));
      for(int i=0;i<N;i++){float r=sqrt((float(i)+.5)/float(N))*R,a=float(i)*2.399963;vec4 s=texture2D(t,vUv+vec2(cos(a),sin(a))*r*px);
        float q=abs(s.a);if(s.a>c.a)q=clamp(q,0.,abs(c.a)*2.);float m=smoothstep(r-pas*.6,r+pas*.6,q);col+=mix(col/tot,s.rgb,m);tot+=1.;if(s.a<-.5)fg+=m;}
      gl_FragColor=vec4(col/tot,clamp(max(smoothstep(.6,2.,abs(c.a)),fg/float(N)*2.4),0.,1.));}`, { t: u(null), px: v2(), R: u(20) });
  pos.desce = tela(`uniform sampler2D t;uniform vec2 px;uniform float lim;vec3 S(float x,float y){return texture2D(t,vUv+vec2(x,y)*px).rgb;}
    void main(){vec3 c=S(0.,0.)*.25+(S(-1.,-1.)+S(1.,-1.)+S(-1.,1.)+S(1.,1.))*.125+(S(-2.,0.)+S(2.,0.)+S(0.,2.)+S(0.,-2.))*.0625;
      if(lim>0.){c=min(c,vec3(9.));float l=max(c.r,max(c.g,c.b));c*=smoothstep(lim*.6,lim*1.8,l);}gl_FragColor=vec4(c,1.);}`, { t: u(null), px: v2(), lim: u(0) });
  pos.sobe = tela(`uniform sampler2D t;uniform vec2 px;uniform float g;vec3 S(float x,float y){return texture2D(t,vUv+vec2(x,y)*px).rgb;}
    void main(){gl_FragColor=vec4((S(0.,0.)*4.+(S(1.,0.)+S(-1.,0.)+S(0.,1.)+S(0.,-1.))*2.+S(1.,1.)+S(-1.,1.)+S(1.,-1.)+S(-1.,-1.))/16.*g,1.);}`, { t: u(null), px: v2(), g: u(1) }, { blending: THREE.AdditiveBlending, transparent: true });
  pos.final = tela(pos.irisG + `uniform sampler2D tP,tD,tB;uniform vec2 px;uniform float bri,vin,sat,con,fade,grao,anel;uniform vec3 cAnel,tint;
    vec4 D(vec2 v){return (texture2D(tD,v+px*vec2(1.,.4))+texture2D(tD,v+px*vec2(-.4,1.))+texture2D(tD,v+px*vec2(-1.,-.4))+texture2D(tD,v+px*vec2(.4,-1.)))*.25;}
    void main(){vec2 q=vUv-.5;vec4 d=D(vUv);vec3 c=mix(texture2D(tP,vUv).rgb,d.rgb,d.a);
      c+=texture2D(tB,vUv).rgb*bri;c*=tint;
      if(anel>.001){float b=borda(vUv);c+=cAnel*(exp(-b*b*5000.)*.8+exp(-b*b*240.)*.10+exp(-pow(b-.03,2.)*16000.)*.25)*anel;}
      float r=dot(q,q);c*=1.-vin*smoothstep(.12,.62,r);
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      vec3 o=gl_FragColor.rgb;float l=dot(o,vec3(.2126,.7152,.0722));o=mix(vec3(l),o,sat);o=mix(o,smoothstep(0.,1.,o),con);
      o+=(h21(gl_FragCoord.xy+fract(tmp)*91.)-.5)*grao;gl_FragColor=vec4(o*fade,1.);}`, { tP: u(null), tD: u(null), tB: u(null), px: v2(), bri: u(.1), vin: u(.5), sat: u(1.25), con: u(.35), fade: u(1), grao: u(.018), anel: u(0), cAnel: u(hex('#fff')), tint: u(V(1, 1, 1)), iris: u(0), asp: u(1), tmp: u(0) }, { toneMapped: true });
}
function soltaPos() { for (const k of ['prep', 'dof', 'desce', 'sobe', 'final']) { pos[k]?.dispose(); pos[k] = null; } soltaAlvos(); }

function desenha() {
  const r = pos.rts, s = est.s, unica = META.unica, duas = !unica && s > .465 && s < .535, micro = s >= .5;
  const iris = clamp((s - .465) / .07);
  renderer.info.reset();
  renderer.transmissionResolutionScale = Q().trans;
  const rA = !unica && s >= .535 ? 'micro' : 'macro';
  if (unica) posiciona(camA, micro ? 'micro' : 'macro', 0), focoZ[1] = focoZ[0];
  else if (rA === 'macro') posiciona(camA, 'macro', 0);
  if (!unica && (duas || rA === 'micro')) posiciona(camB, 'micro', 1);
  const c1 = rA === 'macro' || unica ? camA : camB;
  mundo.antes?.(c1, rA);
  renderer.setRenderTarget(r.a); renderer.render(rA === 'micro' ? mundo.micro : mundo.macro, c1);
  if (duas) { renderer.setRenderTarget(r.b); renderer.render(mundo.micro, camB); }
  const ap = est.abertura * est.abertura * r.h * .075, R = r.h * .021, p = pos.prep.uniforms, a = r.w / r.h;
  p.tA.value = r.a.texture; p.dA.value = r.a.depthTexture; p.cA.value.set(c1.near, c1.far); p.fA.value = rA === 'micro' ? focoZ[1] : focoZ[0];
  if (duas) { p.tB.value = r.b.texture; p.dB.value = r.b.depthTexture; p.cB.value.set(camB.near, camB.far); p.fB.value = focoZ[1]; } else { p.tB.value = r.a.texture; p.dB.value = r.a.depthTexture; }
  p.duas.value = duas; p.iris.value = iris; p.asp.value = a; p.tmp.value = est.t; p.ap.value = ap; p.R.value = R; passe(pos.prep, r.prep);
  const d = pos.dof.uniforms; d.t.value = r.prep.texture; d.px.value.set(1 / r.w, 1 / r.h); d.R.value = R; passe(pos.dof, r.dof);
  const e = pos.desce.uniforms; let src = r.dof;
  r.bl.forEach((b, i) => { e.t.value = src.texture; e.px.value.set(1 / src.width, 1 / src.height); e.lim.value = i ? 0 : mundo.brilhoLim ?? 1.1; passe(pos.desce, b); src = b; });
  const f = pos.sobe.uniforms, ac = renderer.autoClear; renderer.autoClear = false;
  for (let i = r.bl.length - 1; i > 0; i--) { f.t.value = r.bl[i].texture; f.px.value.set(1 / r.bl[i].width, 1 / r.bl[i].height); f.g.value = .85; passe(pos.sobe, r.bl[i - 1]); }
  renderer.autoClear = ac;
  const g = pos.final.uniforms, m = mundo.grade || {}; g.tP.value = r.prep.texture; g.tD.value = r.dof.texture; g.tB.value = r.bl[0].texture; g.px.value.set(1 / r.dof.width, 1 / r.dof.height);
  g.bri.value = (m.brilho ?? .1); g.vin.value = m.vinheta ?? .55; g.sat.value = m.sat ?? 1.25; g.con.value = m.con ?? .35; g.grao.value = m.grao ?? .016;
  g.anel.value = Math.exp(-Math.pow((s - .5) / .022, 2)); g.cAnel.value.copy(META.cor); g.iris.value = iris; g.asp.value = a; g.tmp.value = est.t; g.fade.value = est.fade;
  renderer.toneMappingExposure = m.expo ?? 1;
  passe(pos.final, null);
}
est.fade = 0;

/* ───────────── Ciclo de vida do mundo (WorldManager) ───────────── */
let mundo = null;
const respira = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
const progresso = (f, txt) => { $('barra').value = f; if (txt) $('etapa').textContent = txt; };
/* As cenas sobrevivem à recarga: o Three guarda o render target de transmissão por cena e nunca o descarta */
const CENAS = [new THREE.Scene(), new THREE.Scene()];
const ctx = { cena(i) { const c = CENAS[i]; c.clear(); c.environment = c.background = c.fog = null; c.environmentIntensity = 1; return c; }, guarda, get q() { return Q(); }, renderer: () => renderer, async passo(f, txt) { progresso(f, txt); await respira(); await new Promise(r => setTimeout(r, 0)); } };
const Gerente = {
  abrindo: false,
  async abre() {
    if (this.abrindo) return; this.abrindo = true;
    try {
      $('loading').classList.remove('fim'); est.fade = 0; this.fecha(); progresso(0, 'Preparando a óptica'); await respira();
      redimensiona(); criaPos(); criaAlvos();
      mundo = criaMundo(ctx); await mundo.init(ctx);
      mundo.setAtmosphere(est.atm, true); mundo.onScaleChange(est.s);
      await ctx.passo(.9, 'Compilando materiais');
      mundo.update(0, est.t); /* define o ambiente: sem ele, cada material compilaria duas vezes */
      renderer.setRenderTarget(pos.rts.a);
      await renderer.compileAsync(mundo.macro, camA); if (mundo.micro) await renderer.compileAsync(mundo.micro, camB);
      renderer.setRenderTarget(null); mundo.update(1 / 60, est.t);
      /* Aquece sombras, transmissão e corte antes de abrir, para a travessia não engasgar */
      await ctx.passo(.97, 'Aquecendo a travessia');
      { const s0 = est.s, c0 = est.corteV; for (const [s, c] of [[META.micro, 1], [META.micro, 0], [.5, 0], [0, 1], [s0, c0]]) { est.s = s; est.corteV = c; mundo.onScaleChange(s); mundo.update(0, est.t); desenha(); await respira(); } }
      progresso(1, 'Pronto');
      $('loading').classList.add('fim'); medidor.zera();
    } finally { this.abrindo = false; }
  },
  /** Libera tudo que o mundo criou na GPU. */
  fecha() {
    if (mundo) {
      mundo.dispose();
      for (const c of new Set([mundo.macro, mundo.micro])) c?.traverse(o => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach(m => m.dispose()); if (o.isInstancedMesh) o.dispose(); if (o.isLight) { o.shadow?.map?.depthTexture?.dispose(); o.dispose?.(); } });
    }
    for (const g of guardados) g.dispose?.(); guardados = []; cortes.length = 0; ordemCorte = 10; mundo = null; soltaPos(); renderer.renderLists.dispose();
    if (renderer) renderer.setRenderTarget(null);
  }
};

/* ───────────── Qualidade adaptativa ───────────── */
const medidor = {
  n: 0, t0: 0, fps: 0, lento: 0, folga: 0, desde: 0,
  zera() { this.n = 0; this.t0 = 0; this.lento = 0; this.folga = 0; this.desde = performance.now(); },
  quadro(agora) {
    if (document.hidden) { this.t0 = 0; return; } if (!this.t0) { this.t0 = agora; this.n = 0; return; } this.n++;
    const d = agora - this.t0; if (d < 1000) return;
    this.fps = this.n * 1000 / d; this.t0 = agora; this.n = 0; mostraEstado();
    if (est.qual !== 'auto' || agora - this.desde < 3500 || this.teste) return;
    if (this.fps < 44) { this.folga = 0; if (++this.lento >= 2) { this.lento = 0; this.desce(); } } else { this.lento = 0; if (this.fps > 57 && est.res < 1 && ++this.folga >= 8) { this.folga = 0; est.res = Math.min(1, est.res + .1); criaAlvos(); } }
  },
  desce() { if (est.res > .72) { est.res = Math.max(.7, est.res - .15); criaAlvos(); } else if (est.nivel > 0) { est.nivel--; est.res = 1; redimensiona(); Gerente.abre().catch(falha); } }
};
function redimensiona() {
  LARG.w = Math.max(2, window.innerWidth); LARG.h = Math.max(2, window.innerHeight);
  renderer.setPixelRatio(pr()); renderer.setSize(LARG.w, LARG.h, false); if (pos.rts) criaAlvos();
}

/* ───────────── Laço ───────────── */
let ultimo = 0;
function quadro(agora) {
  requestAnimationFrame(quadro); const dt = Math.min(.05, Math.max(0, (agora - ultimo) / 1000)); ultimo = agora;
  if (!mundo || Gerente.abrindo) return;
  try { avanca(dt); desenha(); depois(dt); medidor.quadro(agora); } catch (e) { falha(e); }
}
function avanca(dt) {
  const ds = est.alvoS - est.s; if (CALMO.matches) est.s = est.alvoS; else est.s += clamp(ds * (1 - Math.exp(-dt * 3.2)), -dt * .34, dt * .34); if (Math.abs(ds) < 1e-5) est.s = est.alvoS;
  if (!arrasto.on) { est.yaw += est.vyaw * dt; est.pitch += est.vpitch * dt; const k = Math.exp(-dt * 4.5); est.vyaw *= k; est.vpitch *= k; }
  est.pitch = clamp(est.pitch, -1.2, 1.2);
  const lig = (v, a) => v + (a - v) * (1 - Math.exp(-dt * 5));
  est.df = lig(est.df, +est.campo); est.atmV = Math.abs(est.atm - est.atmV) < .002 ? est.atm : est.atmV + clamp(est.atm - est.atmV, -dt * 1.1, dt * 1.1); est.corteV += clamp(+est.corte - est.corteV, -dt * .9, dt * .9); est.fade = Math.min(1, est.fade + dt * 1.6);
  G.uDF.value = est.df;
  const realm = est.s < .465 ? 'macro' : est.s > .535 ? 'micro' : 'membrane'; if (realm !== est.realm) { est.realm = realm; document.body.dataset.realm = realm; est.focoPonto = null; trocaDominio(realm); }
  mundo.onScaleChange(est.s);
  const sim = est.pausa ? 0 : dt * (est.lenta ? .2 : 1); est.t += sim; G.uT.value = est.t;
  mundo.update(sim, est.t); for (const c of cortes) c.aplica(est.corteV);
}

/* ───────────── Entrada na cena ───────────── */
const arrasto = { on: false, ids: new Map(), d0: 0, x0: 0, y0: 0, andou: 0, t: 0 };
function ligaEntrada() {
  const raio = new THREE.Raycaster(), p2 = new THREE.Vector2();
  const dist = () => { const [a, b] = [...arrasto.ids.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); arrasto.ids.set(e.pointerId, { x: e.clientX, y: e.clientY }); arrasto.on = true; arrasto.t = e.timeStamp; if (arrasto.ids.size === 1) { arrasto.andou = 0; est.vyaw = est.vpitch = 0; } else arrasto.d0 = dist(); });
  canvas.addEventListener('pointermove', e => {
    const p = arrasto.ids.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (arrasto.ids.size > 1) { const d = dist(); if (arrasto.d0 > 0) vaiPara(est.alvoS + Math.log(d / arrasto.d0) * .16); arrasto.d0 = d; arrasto.andou = 99; return; }
    arrasto.andou += Math.abs(dx) + Math.abs(dy); if (arrasto.andou < 6) return;
    const k = .0052, dt = Math.max(.008, (e.timeStamp - arrasto.t) / 1000); arrasto.t = e.timeStamp; est.yaw -= dx * k; est.pitch += dy * k; est.vyaw = mix(est.vyaw, -dx * k / dt, .3); est.vpitch = mix(est.vpitch, dy * k / dt, .3);
  });
  const fim = e => {
    if (!arrasto.ids.delete(e.pointerId)) return; arrasto.on = arrasto.ids.size > 0;
    if (e.timeStamp - arrasto.t > 90) est.vyaw = est.vpitch = 0;
    if (e.type === 'pointerup' && !arrasto.on && arrasto.andou < 6 && mundo) {
      const c = est.s >= .5 && !META.unica ? camB : camA; p2.set(e.clientX / LARG.w * 2 - 1, 1 - e.clientY / LARG.h * 2); raio.setFromCamera(p2, c); mundo.tocar?.(raio, est.s >= .5 ? 'micro' : 'macro');
    }
  };
  canvas.addEventListener('pointerup', fim); canvas.addEventListener('pointercancel', fim);
  canvas.addEventListener('wheel', e => { e.preventDefault(); vaiPara(est.alvoS - clamp(e.deltaY, -160, 160) * .00032); }, { passive: false });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); falha(new Error('O sistema gráfico interrompeu a cena.')); });
}
const vaiPara = s => { est.alvoS = clamp(s); };
