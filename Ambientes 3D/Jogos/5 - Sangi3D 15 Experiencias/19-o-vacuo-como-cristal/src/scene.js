// ─────────────────────────────────────────────────────────────────────────────
// O Vácuo como Cristal — cena, materiais e instrumento (consome a simulação).
// Assets 100% procedurais: nenhum GLB, textura externa ou CDN.
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from '../../../../Sistema/shared/vendor/three.module.js';
import { EngineRenderer } from '../../../../Sistema/shared/engine/renderer.js';
import { STAR_RADIUS } from './simulation.js';

const TAU = Math.PI * 2;

// ── Ruído de valor 3D para o shader da estrela ───────────────────────────────
const NOISE_GLSL = /* glsl */`
  vec3 hash33(vec3 p){
    p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
    return fract(sin(p) * 43758.5453);
  }
  float vnoise(vec3 p){
    vec3 i = floor(p); vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);
    float a = dot(hash33(i + vec3(0,0,0)), vec3(0.333));
    float b = dot(hash33(i + vec3(1,0,0)), vec3(0.333));
    float c = dot(hash33(i + vec3(0,1,0)), vec3(0.333));
    float d = dot(hash33(i + vec3(1,1,0)), vec3(0.333));
    float e = dot(hash33(i + vec3(0,0,1)), vec3(0.333));
    float f1 = dot(hash33(i + vec3(1,0,1)), vec3(0.333));
    float g = dot(hash33(i + vec3(0,1,1)), vec3(0.333));
    float h = dot(hash33(i + vec3(1,1,1)), vec3(0.333));
    return mix(mix(mix(a,b,u.x), mix(c,d,u.x), u.y), mix(mix(e,f1,u.x), mix(g,h,u.x), u.y), u.z);
  }
  float fbm(vec3 p){
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * vnoise(p); p *= 2.03; a *= 0.5; }
    return v;
  }
`;

// Rampa sequencial didática para o retardamento δ (cor NÃO física, sempre rotulada).
const PALETTE_GLSL = /* glsl */`
  vec3 deltaPalette(float v){
    v = clamp(v, 0.0, 1.0);
    vec3 c0 = vec3(0.043, 0.322, 0.404); // teal escuro  (δ ≈ 0)
    vec3 c1 = vec3(0.110, 0.596, 0.635); // ciano
    vec3 c2 = vec3(0.424, 0.769, 0.647); // verde-água
    vec3 c3 = vec3(0.871, 0.812, 0.427); // âmbar claro
    vec3 c4 = vec3(0.839, 0.459, 0.745); // magenta      (δ ≈ 2π)
    if (v < 0.25) return mix(c0, c1, v / 0.25);
    if (v < 0.50) return mix(c1, c2, (v - 0.25) / 0.25);
    if (v < 0.75) return mix(c2, c3, (v - 0.50) / 0.25);
    return mix(c3, c4, (v - 0.75) / 0.25);
  }
`;

export function createScene(canvas, sim, hooks = {}) {
  const engine = new EngineRenderer(canvas, {
    maxPixelRatio: 1.6,
    toneMappingExposure: 1.05,
    environmentIntensity: 0.22,
    shadowMap: false,
    initialQuality: 'BALANCED',
  });
  const { renderer } = engine;
  renderer.setClearColor(0x030509, 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030509);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 700);
  scene.add(camera);

  const disposables = [];
  const track = (res) => { disposables.push(res); return res; };

  // ── Iluminação motivada: a estrela é a fonte ───────────────────────────────
  const starLight = track(new THREE.PointLight(0xffc287, 900, 0, 2));
  scene.add(starLight);
  scene.add(track(new THREE.AmbientLight(0x232c3a, 0.55)));

  // ── Fundo: poeira tênue e estrelas de campo ────────────────────────────────
  const starField = (() => {
    const COUNT = 1500;
    const positions = new Float32Array(COUNT * 3);
    let s = 1709;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < COUNT; i++) {
      const r = 260 + rnd() * 150, az = rnd() * TAU, el = (rnd() * 2 - 1) * 1.35;
      positions[i * 3] = r * Math.cos(el) * Math.cos(az);
      positions[i * 3 + 1] = r * Math.sin(el);
      positions[i * 3 + 2] = r * Math.cos(el) * Math.sin(az);
    }
    const geo = track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = track(new THREE.PointsMaterial({
      color: 0xbfcadb, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.75, fog: false,
    }));
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    scene.add(points);
    return { points, mat, geo, COUNT };
  })();

  // ── Estrela de nêutrons: shader térmico procedural ─────────────────────────
  const makeDeltaTexture = (cols, rows) => {
    const t = new THREE.DataTexture(new Uint8Array(cols * rows * 4), cols, rows, THREE.RGBAFormat);
    t.wrapS = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    track(t);
    return t;
  };
  let deltaTexture = makeDeltaTexture(64, 32);

  const starMat = track(new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFalseColor: { value: 0 },
      uDeltaMap: { value: deltaTexture },
      uDeltaOn: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec3 vPosL; varying vec3 vNormalW; varying vec3 vPosW;
      void main(){
        vPosL = normalize(position);
        vec4 world = modelMatrix * vec4(position, 1.0);
        vPosW = world.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uFalseColor; uniform float uDeltaOn; uniform sampler2D uDeltaMap;
      varying vec3 vPosL; varying vec3 vNormalW; varying vec3 vPosW;
      ${NOISE_GLSL}
      ${PALETTE_GLSL}
      void main(){
        vec3 n = normalize(vNormalW);
        vec3 v = normalize(cameraPosition - vPosW);
        float ndv = clamp(dot(n, v), 0.0, 1.0);
        // granulação térmica: domínios quentes sobre crosta escura
        float g = fbm(vPosL * 3.4 + vec3(0.0, uTime * 0.012, 0.0));
        float spots = smoothstep(0.62, 0.86, g) ;
        vec3 crust = vec3(0.16, 0.05, 0.02);
        vec3 warm  = vec3(0.95, 0.42, 0.10);
        vec3 hot   = vec3(1.00, 0.88, 0.62);
        vec3 base = mix(crust, warm, smoothstep(0.28, 0.62, g));
        base = mix(base, hot, spots * 0.85);
        // escurecimento de limbo + borda de atmosfera quente
        float limb = pow(ndv, 0.55);
        vec3 col = base * (0.28 + 1.15 * limb);
        col += vec3(1.0, 0.45, 0.14) * pow(1.0 - ndv, 3.2) * 0.55;
        // falsa cor analítica (δ por direção; cor NÃO física)
        if (uDeltaOn > 0.5) {
          vec3 dir = normalize(vPosL);
          vec2 uv = vec2(atan(dir.z, dir.x) / 6.2831853 + 0.5, asin(clamp(dir.y, -1.0, 1.0)) / 3.1415926 + 0.5);
          float dval = texture2D(uDeltaMap, uv).r;
          vec3 fc = deltaPalette(dval);
          col = mix(col * 0.34, fc, 0.88);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const star = new THREE.Mesh(track(new THREE.SphereGeometry(STAR_RADIUS, 72, 48)), starMat);
  scene.add(star);

  // ── Halo atmosférico (sprite aditivo, sutil) ───────────────────────────────
  const haloTexture = track((() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,190,120,0.55)');
    grad.addColorStop(0.35, 'rgba(255,140,60,0.18)');
    grad.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })());
  const halo = new THREE.Sprite(track(new THREE.SpriteMaterial({
    map: haloTexture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85, fog: false,
  })));
  halo.scale.setScalar(STAR_RADIUS * 4.6);
  scene.add(halo);

  // ── Linhas de campo (só no modo analítico) ─────────────────────────────────
  const fieldGroup = new THREE.Group();
  fieldGroup.visible = false;
  scene.add(fieldGroup);
  let fieldLines = null;
  function buildFieldLines(azDeg, elevDeg) {
    if (fieldLines) {
      fieldGroup.remove(fieldLines);
      track(fieldLines.geometry); // geometria anterior entra na lista de descarte
      fieldLines.geometry.dispose();
    }
    const az = azDeg * Math.PI / 180, el = elevDeg * Math.PI / 180;
    const axis = new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
    const shells = [1.35, 1.9, 2.7, 3.9];
    const perShell = 14, perLine = 46;
    const pts = [];
    const v = new THREE.Vector3();
    for (const Lr of shells) {
      const L = Lr * STAR_RADIUS;
      const thetaMin = Math.asin(Math.sqrt(Math.min(1, 1 / Lr)));
      for (let a = 0; a < perShell; a++) {
        const phi = (a / perShell) * TAU + 0.11;
        for (let i = 0; i < perLine; i++) {
          const t0 = thetaMin + (Math.PI - 2 * thetaMin) * (i / (perLine - 1));
          const t1 = thetaMin + (Math.PI - 2 * thetaMin) * ((i + 1) / (perLine - 1));
          for (const t of [t0, t1]) {
            const r = L * Math.sin(t) * Math.sin(t);
            v.set(r * Math.sin(t) * Math.cos(phi), r * Math.cos(t), r * Math.sin(t) * Math.sin(phi)).applyQuaternion(quat);
            pts.push(v.x, v.y, v.z);
          }
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0x63c4d4, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    fieldLines = new THREE.LineSegments(geo, mat);
    fieldLines.renderOrder = 3;
    fieldGroup.add(fieldLines);
  }
  buildFieldLines(sim.state.dipoleAz, sim.state.dipoleElev);

  // ── Polarímetro: instrumento acoplado à câmera ─────────────────────────────
  const instrument = new THREE.Group();
  instrument.position.set(0, -0.02, -0.85);
  camera.add(instrument);
  instrument.visible = true;

  const bezel = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.40, 0.036, 14, 56)),
    track(new THREE.MeshStandardMaterial({ color: 0x9aa2ad, metalness: 0.85, roughness: 0.32 })),
  );
  instrument.add(bezel);

  // corpo curto do instrumento (dá sombra e massa ao objeto)
  const body = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.10, 0.13, 0.34, 20)),
    track(new THREE.MeshStandardMaterial({ color: 0x2e3440, metalness: 0.6, roughness: 0.5 })),
  );
  body.rotation.x = Math.PI / 2;
  body.position.z = 0.16;
  instrument.add(body);

  // disco de filtro: multiplicação do que está atrás (efeito real de transmissão)
  const filterMat = track(new THREE.MeshBasicMaterial({
    color: 0xffffff, blending: THREE.MultiplyBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false,
  }));
  const filterDisc = new THREE.Mesh(track(new THREE.CircleGeometry(0.385, 56)), filterMat);
  filterDisc.position.z = -0.012;
  filterDisc.renderOrder = 8;
  instrument.add(filterDisc);

  // marcador do eixo de transmissão (gira com θ)
  const axisMarker = new THREE.Group();
  const markerMat = track(new THREE.LineBasicMaterial({ color: 0xffe9c4, transparent: true, opacity: 0.95, depthWrite: false, fog: false }));
  {
    const pts = [];
    pts.push(-0.37, 0, 0, 0.37, 0, 0);
    pts.push(0, -0.37, 0, 0, 0.37, 0);
    const geo = track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    axisMarker.add(new THREE.LineSegments(geo, markerMat));
    const notch = track(new THREE.BufferGeometry());
    notch.setAttribute('position', new THREE.Float32BufferAttribute([0.30, -0.05, 0, 0.37, -0.05, 0], 3));
    axisMarker.add(new THREE.LineSegments(notch, markerMat));
  }
  axisMarker.position.z = 0.004;
  axisMarker.renderOrder = 9;
  instrument.add(axisMarker);

  // ── Aplicação de perfil de qualidade ───────────────────────────────────────
  let lowProfile = false;
  function applyProfile(tier) {
    lowProfile = tier === 'LOW';
    engine.setQuality(tier === 'HIGH' ? 'HIGH' : lowProfile ? 'LOW' : 'BALANCED');
    starField.mat.opacity = lowProfile ? 0.6 : 0.78;
    starField.points.geometry.setDrawRange(0, lowProfile ? 520 : starField.COUNT);
    halo.material.opacity = lowProfile ? 0.55 : 0.85;
    fieldGroup.visible = analyticMode && !lowProfile;
  }

  // ── Estado visual ──────────────────────────────────────────────────────────
  let analyticMode = false;
  let reducedMotion = false;
  let mapPending = null;

  function setAnalytic(on) {
    analyticMode = !!on;
    starMat.uniforms.uDeltaOn.value = analyticMode ? 1 : 0;
    fieldGroup.visible = analyticMode && !lowProfile;
    hooks.onAnalytic?.(analyticMode);
  }
  function setReducedMotion(on) {
    reducedMotion = !!on;
  }
  function updateDeltaMap(data, cols, rows) {
    if (deltaTexture.image.width !== cols || deltaTexture.image.height !== rows) {
      const old = deltaTexture;
      deltaTexture = makeDeltaTexture(cols, rows);
      starMat.uniforms.uDeltaMap.value = deltaTexture;
      try { old.dispose(); } catch { /* segue */ }
    }
    const px = deltaTexture.image.data;
    for (let i = 0; i < cols * rows; i++) {
      const v = Math.round(255 * Math.min(1, Math.max(0, data[i])));
      px[i * 4] = v; px[i * 4 + 1] = v; px[i * 4 + 2] = v; px[i * 4 + 3] = 255;
    }
    deltaTexture.needsUpdate = true;
  }
  function setFilterLevel(level) {
    const v = Math.min(1, Math.max(0.07, level));
    filterMat.color.setScalar(v);
  }
  function setInstrumentVisible(on) { instrument.visible = !!on; }
  function setFilterAxis(deg) { axisMarker.rotation.z = -deg * Math.PI / 180; }
  function refreshFieldLines() { buildFieldLines(sim.state.dipoleAz, sim.state.dipoleElev); fieldGroup.visible = analyticMode && !lowProfile; }

  // ── Atualização por quadro ─────────────────────────────────────────────────
  function update(dt) {
    starMat.uniforms.uTime.value += reducedMotion ? 0 : dt;
    if (!reducedMotion) star.rotation.y += dt * 0.02;
  }

  return {
    engine, renderer, scene, camera,
    star, halo, instrument, fieldGroup,
    applyProfile, setAnalytic, setReducedMotion,
    updateDeltaMap, setFilterLevel, setInstrumentVisible, setFilterAxis,
    refreshFieldLines, update,
    isAnalytic: () => analyticMode,
    dispose() {
      for (const res of disposables) { try { res.dispose?.(); } catch { /* segue */ } }
      engine.dispose();
    },
  };
}
