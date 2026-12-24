/**
 * Orquestrador principal da Estufa das Borboletas 3.0.
 * Mantém a simulação ecológica independente do WebGL e integra todos os sistemas
 * 3D, áudio, fotografia, laboratório e ponte Sangi3D.
 */

import { PLANT_SPECIES, BUTTERFLY_SPECIES, BED_COORDS, HABITAT_TYPES } from './data/species.js';
import {
  makeGarden,
  createAgent,
  advanceSimulation,
  validateState,
  migrateState,
  runSelfDiagnosis,
  getHostSlots
} from './sim/EcosystemSimulation.js';
import { interpolateTimeAtmosphere, WEATHER_STATES } from './sim/WeatherSystem.js';
import { ButterflyBehaviorSystem } from './sim/ButterflyBehaviorSystem.js';
import { PhotographySystem } from './systems/PhotographySystem.js';
import { AudioSystem } from './systems/AudioSystem.js';
import { QualityManager } from './systems/QualityManager.js';
import { SaveManager } from './systems/SaveManager.js';
import { UIController } from './ui/UIController.js';
import { LabModal } from './ui/LabModal.js';

const $ = (id) => document.getElementById(id);
// Nível gráfico definido por s3d-ajustes.js (leve, medio, alto, ultra)
const NIVEL = (typeof window !== 'undefined' && window.S3D && window.S3D.nivel) || 'alto';

class EstufaApp {
  constructor() {
    this.state = makeGarden('demo');
    this.undo = [];
    this.redo = [];
    this.paused = false;
    this.speed = 1;
    this.behaviorSystem = new ButterflyBehaviorSystem();
    this.photoSystem = new PhotographySystem();
    this.audioSystem = new AudioSystem();
    this.saveManager = new SaveManager();
    this.qualityManager = null;
    this.rendererAdapter = null;
    this.disposed = false;

    this.labModal = new LabModal($('labModal'), () => this.state);
    this.ui = new UIController(this);
  }

  snap() {
    return JSON.stringify(this.state);
  }

  checkpoint() {
    this.undo.push(this.snap());
    if (this.undo.length > 25) this.undo.shift();
    this.redo = [];
  }

  setState(nextState) {
    if (!validateState(nextState)) throw new Error('Arquivo incompatível ou dados inválidos.');
    this.state = migrateState(JSON.parse(JSON.stringify(nextState)));
    this.rendererAdapter?.sync();
    this.ui.render();
  }

  changed(msg) {
    this.rendererAdapter?.sync();
    this.ui.render();
    this.ui.notify(msg);
    this.audioSystem.playTone();
  }

  plantAt(i, type = this.ui.chosenPlant) {
    if (this.state.plants[i] && !confirm('Substituir a planta deste canteiro?')) return;
    this.checkpoint();
    const sp = PLANT_SPECIES[type] || PLANT_SPECIES.milk;
    this.state.plants[i] = {
      type: sp.id,
      age: 0,
      nectar: sp.nectarCapacity * 0.2,
      herbivory: 0,
      soilMoisture: 0.72,
      seed: 930 + i * 41 + Math.floor(this.state.day * 7)
    };
    if (this.ui.guide === 0 && sp.roles.includes('Hospedeira')) this.ui.guide = 1;
    this.changed(`${sp.name} plantada no canteiro ${i + 1}`);
  }

  waterBed(i) {
    const p = this.state.plants[i];
    if (!p) return;
    this.checkpoint();
    p.soilMoisture = Math.min(1, (p.soilMoisture ?? 0.5) + 0.35);
    this.changed(`Canteiro ${i + 1} regado`);
  }

  removePlant(i) {
    this.checkpoint();
    this.state.plants[i] = null;
    this.changed(`Planta removida do canteiro ${i + 1}`);
  }

  habitatAt(i, v) {
    if (!HABITAT_TYPES[v]) return;
    this.checkpoint();
    this.state.habitats[i] = v;
    if (this.ui.guide === 1) this.ui.guide = 2;
    this.changed(`Habitat ${HABITAT_TYPES[v].name} no canteiro ${i + 1}`);
  }

  introduceEgg(slotIndex, speciesId = 'monarch') {
    const hosts = getHostSlots(this.state, speciesId);
    const allHosts = getHostSlots(this.state);
    if (!allHosts.length) return;
    const home = hosts.includes(slotIndex) ? slotIndex : hosts[0] ?? allHosts[0];
    this.checkpoint();
    const id = this.state.nextId++;
    this.state.agents.push(createAgent(id, 0, 0, home, speciesId, this.state.day));
    const sp = BUTTERFLY_SPECIES[speciesId] || BUTTERFLY_SPECIES.monarch;
    this.changed(`Ovo de ${sp.commonName} introduzido no canteiro ${home + 1}`);
  }

  advanceDays(days) {
    this.checkpoint();
    advanceSimulation(this.state, days);
    this.changed(`${days} dias se passaram`);
  }

  resetGarden(preset = 'demo') {
    if (!confirm('Trocar o jardim? Você pode desfazer esta ação.')) return;
    this.checkpoint();
    this.setState(makeGarden(preset));
    this.ui.notify('Novo jardim preparado');
  }

  undoStep(reverse = false) {
    const src = reverse ? this.redo : this.undo;
    const dst = reverse ? this.undo : this.redo;
    if (!src.length) return;
    dst.push(this.snap());
    this.setState(JSON.parse(src.pop()));
    this.ui.notify(reverse ? 'Alteração refeita' : 'Alteração desfeita');
  }

  restoreLocal() {
    const res = this.saveManager.restoreLocal();
    if (!res.ok) return this.ui.notify(res.message);
    this.checkpoint();
    this.setState(res.state);
    this.ui.notify(res.message);
  }

  async takePhoto() {
    if (!this.rendererAdapter) {
      this.ui.notify('Fotografia indisponível sem visualização 3D');
      return;
    }
    this.audioSystem.playShutter();
    const rec = await this.photoSystem.capture(
      this.rendererAdapter.renderer,
      this.rendererAdapter.scene,
      this.rendererAdapter.camera,
      this.state,
      this.behaviorSystem
    );
    if (rec) this.ui.notify(`Foto salva: ${rec.subject}`);
  }

  diagnose() {
    return runSelfDiagnosis();
  }

  async init3D() {
    try {
      const THREE = await import('three');
      const { TextureLibrary } = await import('./render/Textures.js');
      const { WorldBuilder } = await import('./render/WorldBuilder.js');
      const { WaterSystem } = await import('./render/WaterSystem.js');
      const { BotanicalSystem } = await import('./render/BotanicalSystem.js');
      const { ButterflyFactory } = await import('./render/ButterflyFactory.js');
      const { ParticleSystem } = await import('./render/ParticleSystem.js');
      const { CameraController } = await import('./render/CameraController.js');

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0xb8c9b0);
      scene.fog = new THREE.FogExp2(0xb8c9b0, 0.018);

      const renderer = new THREE.WebGLRenderer({
        antialias: NIVEL !== 'leve',
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = NIVEL === 'medio' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
      $('world').appendChild(renderer.domElement);
      $('fallback').hidden = true;

      // Ambiente procedural leve para reflexos em vidros, água e latão
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0xa6c0b6);
      const envRT = pmrem.fromScene(envScene, 0.04);
      scene.environment = envRT.texture;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 110);
      const cameraController = new CameraController(camera, renderer.domElement);
      cameraController.onModeInterrupted = (nextMode) => {
        const sel = $('cameraMode');
        if (sel) sel.value = nextMode;
      };

      // Iluminação cinematográfica naturalista
      const hemi = new THREE.HemisphereLight(0xe7f2ff, 0x5c4e3b, 2.0);
      scene.add(hemi);

      const sun = new THREE.DirectionalLight(0xffefd1, 3.0);
      sun.position.set(-5, 10, 6);
      sun.castShadow = true;
      sun.shadow.camera.left = -8.5;
      sun.shadow.camera.right = 8.5;
      sun.shadow.camera.top = 8.5;
      sun.shadow.camera.bottom = -8.5;
      sun.shadow.camera.near = 0.5;
      sun.shadow.camera.far = 32;
      sun.shadow.bias = -0.0003;
      sun.shadow.normalBias = 0.032;
      sun.shadow.mapSize.set(1024, 1024);
      scene.add(sun);

      const fill = new THREE.DirectionalLight(0xc7e2e9, 0.52);
      fill.position.set(6, 4, -6);
      scene.add(fill);

      const texLib = new TextureLibrary(renderer);
      const world = new WorldBuilder(scene, texLib);
      const water = new WaterSystem(scene, texLib);
      const botanical = new BotanicalSystem(world, texLib);
      const butterflyFactory = new ButterflyFactory(scene, texLib);
      const particles = new ParticleSystem(scene);

      this.qualityManager = new QualityManager(renderer, sun, particles);

      // Marcador de seleção do canteiro
      const selection = new THREE.Mesh(
        new THREE.BoxGeometry(1.22, 0.03, 2.2),
        new THREE.MeshBasicMaterial({ color: 0xffdc87, transparent: true, opacity: 0.34, depthWrite: false })
      );
      selection.position.set(BED_COORDS[0].x, 0.72, BED_COORDS[0].z);
      scene.add(selection);

      const lifeViews = new Map();

      const sync = () => {
        botanical.sync(this.state);
        const activeIds = new Set(this.state.agents.map((a) => a.id));
        for (const [id, g] of lifeViews) {
          if (!activeIds.has(id)) {
            butterflyFactory.disposeView(g);
            lifeViews.delete(id);
          }
        }
        for (const a of this.state.agents) {
          let g = lifeViews.get(a.id);
          if (g && (g.userData.stage !== a.stage || g.userData.species !== a.species)) {
            butterflyFactory.disposeView(g);
            lifeViews.delete(a.id);
            g = null;
          }
          if (!g) lifeViews.set(a.id, butterflyFactory.createView(a));
        }
      };

      const highlight = (i) => {
        selection.position.set(BED_COORDS[i].x, 0.72, BED_COORDS[i].z);
      };

      // Seleção por clique/toque nos canteiros
      const ray = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let down = null;
      renderer.domElement.addEventListener('pointerdown', (e) => {
        down = { x: e.clientX, y: e.clientY, id: e.pointerId };
      });
      renderer.domElement.addEventListener('pointerup', (e) => {
        if (!down || down.id !== e.pointerId || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return;
        const r = renderer.domElement.getBoundingClientRect();
        pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(pointer, camera);
        const hits = ray.intersectObjects(world.pickables, false);
        if (hits.length) this.ui.selectSlot(hits[0].object.userData.slot);
        down = null;
      });

      const resize = () => {
        renderer.setSize(window.innerWidth, window.innerHeight);
        camera.aspect = window.innerWidth / window.innerHeight;
        cameraController.setFov(this.photoSystem.active ? 45 / this.photoSystem.zoom : 45);
      };
      window.addEventListener('resize', resize);
      // Qualidade automática pelo aparelho; a escolha manual no seletor prevalece
      this.qualityManager.applyLevel(NIVEL);
      $('quality').value = this.qualityManager.profile;
      const onLevel = (e) => {
        if (this.qualityManager.manual) return;
        this.qualityManager.applyLevel(e.detail);
        $('quality').value = this.qualityManager.profile;
      };
      window.addEventListener('s3d:nivel', onLevel);
      resize();

      let shadowTick = 0;
      const frame = (t, dt) => {
        // Nos níveis leves o mapa de sombra é refeito só a cada 4 quadros
        const every = this.qualityManager.shadowEvery;
        renderer.shadowMap.autoUpdate = every === 1;
        if (every > 1 && shadowTick++ % every === 0) renderer.shadowMap.needsUpdate = true;
        this.qualityManager.recordFrame(t, dt);
        cameraController.update(dt, t, this.behaviorSystem);

        // Iluminação solar + clima
        const env = this.state.env;
        const atmo = interpolateTimeAtmosphere(env.hour);
        const weather = WEATHER_STATES[env.weather] || WEATHER_STATES.clear;
        scene.background.setHex(atmo.skyColor);
        scene.fog.color.setHex(atmo.skyColor);
        scene.fog.density = Math.max(0.008, atmo.fogDensity + weather.fogBoost);

        sun.color.setHex(atmo.sunColor);
        sun.intensity = atmo.sunInt * weather.sunMul;
        const rSun = 13;
        sun.position.set(
          Math.sin(atmo.sunAz) * Math.cos(atmo.sunElev) * rSun,
          Math.max(1.5, Math.sin(atmo.sunElev) * rSun),
          Math.cos(atmo.sunAz) * Math.cos(atmo.sunElev) * rSun
        );
        hemi.intensity = atmo.hemiInt * (0.65 + 0.35 * weather.sunMul);

        world.update(env, this.state.plants);
        water.update(t);
        botanical.update(t, dt, env);
        particles.update(dt, t, env);
        this.behaviorSystem.update(this.state, botanical.flowerAnchors, dt, t);

        // Atualiza visualização dos 4 estágios
        for (const a of this.state.agents) {
          const view = lifeViews.get(a.id);
          if (!view) continue;
          if (a.stage === 3) {
            const rt = this.behaviorSystem.agents.get(a.id);
            if (rt) butterflyFactory.updateAdultPose(view, rt, t);
          } else {
            const c = BED_COORDS[a.home] || BED_COORDS[0];
            const plant = this.state.plants[a.home];
            const plantH = plant ? 0.72 + Math.min(1, plant.age / 10) * 0.55 : 0.75;
            view.position.set(c.x + Math.sin(a.phase) * 0.16, plantH, c.z + Math.cos(a.phase) * 0.28);
            if (a.stage === 1 && view.userData.segments) {
              const scale = 0.65 + Math.min(0.65, (a.molts || 0) * 0.14);
              view.scale.setScalar(scale);
              view.userData.segments.forEach((seg, idx) => {
                seg.position.y = Math.sin(t * 2.5 + idx * 0.7 + a.phase) * 0.006;
              });
            } else if (a.stage === 2) {
              view.rotation.z = Math.sin(t * 1.4 + a.phase) * 0.04;
            }
          }
        }

        renderer.render(scene, camera);
      };

      const disposeAll = () => {
        if (this.disposed) return;
        this.disposed = true;
        window.removeEventListener('resize', resize);
        window.removeEventListener('s3d:nivel', onLevel);
        cameraController.dispose();
        for (const g of lifeViews.values()) butterflyFactory.disposeView(g);
        lifeViews.clear();
        butterflyFactory.dispose();
        botanical.dispose();
        water.dispose();
        particles.dispose();
        world.dispose();
        texLib.dispose();
        envRT.dispose();
        selection.geometry.dispose();
        selection.material.dispose();
        renderer.dispose();
        this.audioSystem.dispose();
      };

      renderer.domElement.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.rendererAdapter = null;
        $('fallback').hidden = false;
        $('loadTitle').textContent = 'Visualização interrompida';
        $('loadText').textContent = 'Seu jardim continua disponível nos controles. Recarregue para recuperar WebGL.';
        $('retry').hidden = false;
      });

      this.rendererAdapter = {
        renderer,
        scene,
        camera,
        cameraController,
        sync,
        frame,
        highlight,
        disposeAll
      };

      sync();
      highlight(this.ui.slot);
      this.ui.notify('Estufa 3.0 pronta para explorar');
    } catch (err) {
      console.error('Visualização 3D indisponível', err);
      $('fallback').hidden = false;
      $('loadTitle').textContent = 'Modo de jardim sem 3D';
      $('loadText').textContent = 'WebGL indisponível. Plantio, habitats, metamorfose, tempo e salvamento continuam ativos.';
      $('retry').hidden = false;
      this.ui.openTool('plant');
    }
  }
}

const app = new EstufaApp();

// API pública preservada para compatibilidade e testes
window.estufa = {
  diagnose: () => app.diagnose().message,
  make: makeGarden,
  advance: advanceSimulation,
  valid: validateState,
  migrate: migrateState,
  get state() {
    return app.state;
  },
  plantAt: (i, t) => app.plantAt(i, t),
  habitatAt: (i, v) => app.habitatAt(i, v),
  reset: (p) => app.resetGarden(p),
  setState: (s) => app.setState(s)
};

// Integração Sangi3D
window.addEventListener('sangi:pause', () => {
  app.paused = true;
});
window.addEventListener('sangi:resume', () => {
  app.paused = false;
});
window.addEventListener('sangi:mute', (e) => {
  app.audioSystem.setMuted(Boolean(e.detail?.muted));
  $('sound').textContent = 'Som: ' + (app.audioSystem.muted ? 'off' : 'on');
});
window.addEventListener('sangi:dispose', () => {
  app.rendererAdapter?.disposeAll();
});

// Loop principal com passo fixo de simulação
let last = performance.now();
let acc = 0;
let uiClock = 0;

function tick(now) {
  if (app.disposed) return;
  const delta = Math.min(0.1, (now - last) / 1000);
  last = now;

  if (!document.hidden && !window.__SANGI_PAUSED__) {
    acc += delta;
    while (acc >= 1 / 60) {
      if (!app.paused) advanceSimulation(app.state, ((1 / 60) * app.speed) / 25);
      acc -= 1 / 60;
    }
    app.rendererAdapter?.frame(now / 1000, delta);
    app.audioSystem.update(delta, app.state.env);

    uiClock += delta;
    if (uiClock > 0.8) {
      uiClock = 0;
      app.rendererAdapter?.sync();
      app.ui.renderStats();
      app.ui.renderMinimap();
      if (app.ui.tool === 'life' && !$('panel').contains(document.activeElement)) {
        app.ui.render();
      }
    }
  } else {
    acc = 0;
  }
  requestAnimationFrame(tick);
}

app.ui.render();
app.init3D();
requestAnimationFrame(tick);
