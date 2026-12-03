import { buildNestAndEcosystem } from './nest.js';
import { buildAntRenderer } from './ants.js';

const LOCAL_THREE = '../../../Sistema/shared/vendor/three.module.js';
const CDN_THREE = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

let T;
try {
  T = await import(LOCAL_THREE);
} catch {
  try {
    T = await import(CDN_THREE);
  } catch (e) {
    console.warn('Three.js indisponível:', e.message);
    window.AntApp.fallback();
  }
}

if (T) init(T);

function init(T) {
  const A = window.AntApp;
  const { nodes } = AntSim;
  const host = document.getElementById('viewport');

  const scene = new T.Scene();
  scene.background = new T.Color('#1f2820');
  scene.fog = new T.FogExp2('#1f2820', 0.024);

  const camera = new T.PerspectiveCamera(40, 1, 0.05, 80);
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(1.65, devicePixelRatio));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;

  host.insertBefore(renderer.domElement, document.getElementById('viewNote'));
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    renderer.domElement.hidden = true;
    A.fallback();
  });

  // Lighting: surface sun + sky hemisphere + warm subterranean chamber glow
  const hemi = new T.HemisphereLight('#e6f0d4', '#4d3624', 1.85);
  scene.add(hemi);

  const sun = new T.DirectionalLight('#ffe4b5', 3.0);
  sun.position.set(-4.5, 8.5, 6.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 26 });
  scene.add(sun);

  const fill = new T.DirectionalLight('#b2d4ce', 0.95);
  fill.position.set(5, 1, 6);
  scene.add(fill);

  // Subtle warm point light inside royal nursery chamber
  const chamberLight = new T.PointLight('#ffbe78', 1.6, 5.5, 1.5);
  chamberLight.position.set(0, -2.35, 0.85);
  scene.add(chamberLight);

  const eco = buildNestAndEcosystem(T, scene, AntSim);
  const antRenderer = buildAntRenderer(T, scene, A.sim.ants.length, eco.leafTex);

  // Camera state for 4 3D views (global, cut, macro, follow) + 2D map mode handled by app.js
  const target = new T.Vector3(0, -1.8, 0);
  let radius = 12.8;
  let az = 0.24;
  let el = 0.22;
  let followAntIndex = 12; // default to an active media forager

  function setView(v) {
    if (v === 'map') {
      A.fallback(true); // show 2D functional map
      return;
    }
    A.use3D();
    if (v === 'macro') {
      target.set(0, -2.42, 0.08);
      radius = 3.2;
      az = 0.12;
      el = 0.04;
    } else if (v === 'cut') {
      target.set(0, -1.85, 0);
      radius = 11.8;
      az = 0.0;
      el = 0.02;
    } else if (v === 'follow') {
      radius = 1.65;
      az = 0.18;
      el = 0.22;
    } else {
      // global (external view)
      target.set(0, -1.5, 0);
      radius = 12.8;
      az = 0.34;
      el = 0.28;
    }
  }

  function nextFollowedAnt() {
    const ants = A.sim.ants;
    followAntIndex = (followAntIndex + 1) % ants.length;
    return ants[followAntIndex];
  }

  setView(A.view);

  // Pointer orbit, pinch zoom, and click-to-select route
  const pointers = new Map();
  let start = null;
  let pinch = 0;
  const dom = renderer.domElement;

  dom.addEventListener('pointerdown', (e) => {
    dom.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 1) start = [e.clientX, e.clientY];
    if (pointers.size === 2) {
      const [a, b] = pointers.values();
      pinch = Math.hypot(a[0] - b[0], a[1] - b[1]);
      start = null;
    }
  });

  dom.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2) {
      const [a, b] = pointers.values();
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch > 0) radius = Math.max(0.9, Math.min(23, radius * pinch / Math.max(1, d)));
      pinch = d;
    } else {
      az = Math.max(-1.05, Math.min(1.05, az - (e.clientX - prev[0]) * 0.005));
      el = Math.max(-0.2, Math.min(0.85, el + (e.clientY - prev[1]) * 0.005));
    }
  });

  const ray = new T.Raycaster();
  function endPointer(e) {
    if (start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) < 5) {
      const r = dom.getBoundingClientRect();
      ray.setFromCamera(
        new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1),
        camera
      );
      const hit = ray.intersectObjects(eco.routeMeshes.filter((_, i) => A.sim.edges[i].open));
      if (hit.length) A.selectRoute(hit[0].object.userData.edge);
    }
    pointers.delete(e.pointerId);
    start = null;
    pinch = 0;
  }
  dom.addEventListener('pointerup', endPointer);
  dom.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); start = null; pinch = 0; });
  dom.addEventListener('wheel', (e) => {
    e.preventDefault();
    radius = Math.max(0.9, Math.min(23, radius * Math.exp(e.deltaY * 0.001)));
  }, { passive: false });

  let adaptive = 1.4;
  let ema = 0.016;
  let check = 0;
  let profile = '';

  function draw(dt) {
    if (dom.hidden) return;
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return;

    ema = ema * 0.96 + dt * 0.04;
    check += dt;
    if (check > 2) {
      check = 0;
      if (ema > 0.032) adaptive = Math.max(0.65, adaptive - 0.2);
      else if (ema < 0.019) adaptive = Math.min(1.65, adaptive + 0.1);
    }

    const ratio = A.quality === 'auto' ? adaptive : { low: 0.7, medium: 1, high: 1.5, cinema: 2 }[A.quality];
    const pStr = String(ratio);
    if (profile !== pStr) {
      renderer.setPixelRatio(Math.min(devicePixelRatio, ratio));
      profile = pStr;
      renderer.shadowMap.enabled = ratio >= 1;
    }

    if (dom.clientWidth !== w || dom.clientHeight !== h || camera.aspect !== w / h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    const s = A.sim;

    // Follow individual ant smoothly
    if (A.view === 'follow' && s.ants[followAntIndex]) {
      const ant = s.ants[followAntIndex];
      const ap = s.position(ant);
      target.lerp(new T.Vector3(ap.x, ap.y, ap.z + 0.14), Math.min(1, dt * 8));
      A.setFollowInfo?.(ant);
    }

    camera.position.set(
      target.x + Math.sin(az) * Math.cos(el) * radius,
      target.y + Math.sin(el) * radius,
      target.z + Math.cos(az) * Math.cos(el) * radius
    );
    camera.lookAt(target);

    // Update pheromone trails & blockades
    for (const e of s.edges) {
      const m = eco.routeMeshes[e.i];
      m.visible = e.open && A.trails;
      m.material.opacity = Math.min(0.92, 0.06 + e.p * 0.28);
      if (e.alarm > 0.2) {
        m.material.color.set('#e8845a');
      } else {
        m.material.color.set('#c2e878');
      }
      eco.barriers[e.i].visible = e.blocked;
    }

    // Excavation tunnel visibility
    eco.digMeshes.forEach((m, i) => {
      m.visible = s.edges[13 + i] && s.edges[13 + i].open;
    });

    // Food leaf piles
    eco.foodGroups.forEach((fg, idx) => {
      const countVis = Math.ceil(Math.min(1, s.food[idx + 1] / 140) * fg.children.length);
      fg.children.forEach((o, j) => { o.visible = j < countVis; });
    });

    // Rain lighting dim
    sun.intensity = 3.0 - s.rainIntensity * 1.4;
    hemi.intensity = 1.85 - s.rainIntensity * 0.45;

    eco.update(dt, s.time, s);
    antRenderer.update(s, nodes, radius);
    renderer.render(scene, camera);
  }

  window.AntScene = { draw, setView, nextFollowedAnt };
  A.use3D();
}
