import * as THREE from 'three';
import { CATALOG, PRESETS } from '../data/catalog.js';
import { MaterialLibrary } from '../materials/MaterialLibrary.js';
import { LightingSystem } from './LightingSystem.js';
import { FloristWorld, BOUQUET_ANCHOR, WORKBENCH_Y } from '../world/FloristWorld.js';
import { BotanicalFactory } from '../botany/BotanicalFactory.js';
import { FlowerEntity } from '../entities/FlowerEntity.js';
import { StemPhysics } from '../physics/StemPhysics.js';
import { BouquetComposer } from '../composition/BouquetComposer.js';
import { ToolSystem } from '../tools/ToolSystem.js';
import { PaperSimulation } from '../materials/PaperSimulation.js';
import { RibbonSimulation } from '../materials/RibbonSimulation.js';
import { ContainerSystem } from '../world/ContainerSystem.js';
import { WaterSystem } from '../world/WaterSystem.js';
import { PhotographyStudio } from '../studio/PhotographyStudio.js';
import { CommerceSystem } from '../commerce/CommerceSystem.js';
import { AudioEngine } from '../systems/AudioEngine.js';
import { QualityManager } from '../systems/QualityManager.js';
import { UndoRedoManager } from '../systems/UndoRedoManager.js';
import { SaveManager, validateProjectData } from '../systems/SaveManager.js';
import { CameraController } from './CameraController.js';
import { InteractionManager } from './InteractionManager.js';

// Orquestrador central do simulador Bancada do Florista 3.0.
// Mantém separação entre renderização, simulação física, estado persistente e interface.
export class SceneManager {
  constructor({ canvas, fallbackCanvas, onStatus, onStateChange }) {
    this.canvas = canvas;
    this.fallbackCanvas = fallbackCanvas;
    this.onStatus = onStatus || (() => {});
    this.onStateChange = onStateChange || (() => {});

    this.params = new URLSearchParams(location.search);
    this.saveManager = new SaveManager();
    const legacy = this.saveManager.loadLegacySettings();

    this.presetId = this.params.get('marca') === 'neutro' ? 'neutro' : (legacy.preset || 'ipe');
    this.brand = { ...PRESETS[this.presetId] };
    window.MARCA = { ...this.brand, catalogos: { flores: CATALOG } };

    this.quality = new QualityManager(legacy.quality || 'auto');
    this.audio = new AudioEngine();
    this.undoRedo = new UndoRedoManager(60);
    this.commerce = new CommerceSystem(legacy.commerce || {});

    this.experienceMode = 'atelie_livre';
    this.selectedUid = null;
    this.projectId = 'proj_principal';
    this.projectName = 'Arranjo Principal';
    this.entities = [];
    this.paperId = null;
    this.ribbonId = null;
    this.cardText = '';
    this.trim = false;
    this.turn = 0;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.isWebGL = false;
    this.paused = false;
    this._disposed = false;
    this._raf = 0;
    this._lastTime = performance.now();

    this._initRenderer(legacy);
    this._restoreLegacyState(legacy.state);
  }

  _initRenderer(legacy) {
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.05;
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.isWebGL = true;
    } catch {
      this._activateFallback('Renderização 3D indisponível neste dispositivo. Usando visualização 2D.');
      return;
    }

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#d7e2db', 0.032);
    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / Math.max(1, window.innerHeight), 0.05, 45);

    this.materials = new MaterialLibrary();
    this.lighting = new LightingSystem(this.scene, this.renderer);
    if (legacy.light) this.lighting.applyPreset(legacy.light);

    this.world = new FloristWorld(this.scene, this.materials);
    this.botany = new BotanicalFactory(this.materials);
    this.physics = new StemPhysics();
    this.composer = new BouquetComposer(this.scene);
    this.tools = new ToolSystem(this.scene, this.audio);
    this.paperSim = new PaperSimulation(this.scene, this.materials);
    this.ribbonSim = new RibbonSimulation(this.scene, this.materials);
    this.containers = new ContainerSystem(this.scene, this.materials);
    this.water = new WaterSystem(this.scene);
    this.studio = new PhotographyStudio(this.renderer, this.scene, this.camera, this.audio);

    this.bouquetGroup = new THREE.Group();
    this.bouquetGroup.name = 'BouquetRoot';
    this.scene.add(this.bouquetGroup);

    this.cameraController = new CameraController(this.camera, this.canvas);
    this.interaction = new InteractionManager(this.canvas, this.camera, this.cameraController, {
      getFlowerMeshes: () => this.entities.map((e) => e.group),
      getSelectedUid: () => this.selectedUid,
      canDrag: () => this.tools.activeTool === 'select' || this.tools.activeTool === 'tweezers',
      onPickEntity: (uid) => this._handlePickEntity(uid),
      onDragEntity: (uid, pt) => this._handleDragEntity(uid, pt),
      onDragEnd: () => this._persistAll(),
      getWorldInteractiveMeshes: () => this.world.interactive,
      onInteractWorld: (data) => this._handleWorldInteraction(data),
    });

    this.quality.onChange((prof) => {
      this.lighting.setShadowQuality(prof.shadows, prof.shadowSize);
      this.resize();
    });

    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this._activateFallback('Contexto WebGL perdido. Modo 2D ativado para preservar seu trabalho.');
    });

    this.resize();
    this._startLoop();
  }

  _activateFallback(msg) {
    this.isWebGL = false;
    this.canvas.style.display = 'none';
    this.fallbackCanvas.style.display = 'block';
    this.onStatus(msg);
    this.draw2DFallback();
  }

  _restoreLegacyState(st) {
    if (!st || !Array.isArray(st.stems)) return;
    if (st.container) this.setContainer(st.container, { silent: true });
    if (st.compositionMode) this.composer?.setMode(st.compositionMode);
    for (const s of st.stems.slice(0, this.quality.profile.maxStems)) {
      this._spawnEntity(s, false);
    }
    if (st.paper) {
      this.paperId = st.paper;
      this.paperSim?.setPaper(st.paper);
    }
    if (st.ribbon) {
      this.ribbonId = st.ribbon;
      this.ribbonSim?.setRibbon(st.ribbon);
      this.physics?.setTieRadius(this.ribbonSim.getTieRadius());
    }
    if (st.card) {
      this.cardText = st.card;
      this.paperSim?.setCard(st.card);
    }
    this.trim = Boolean(st.trim);
    this.turn = Number(st.turn) || 0;
    this._applyBouquetTurn();
    this.onStateChange();
  }

  _spawnEntity(data, useSuggested = true) {
    if (this.entities.length >= this.quality.profile.maxStems) {
      this.onStatus(`Limite de ${this.quality.profile.maxStems} hastes atingido neste perfil gráfico.`);
      return null;
    }
    const def = CATALOG.find((c) => c.id === data.id) || CATALOG[0];
    const suggested = useSuggested ? this.composer.suggestTransform(def.id, this.entities.length) : {};
    const ent = new FlowerEntity({
      ...suggested,
      ...data,
      id: def.id,
    }, this.botany);

    if (this.isWebGL) {
      this.bouquetGroup.add(ent.group);
    }
    this.entities.push(ent);
    this.water?.triggerRipple(0.01);
    return ent;
  }

  addStem(speciesId, options = {}) {
    const def = CATALOG.find((c) => c.id === speciesId);
    if (!def) return null;
    let createdUid = null;

    this.undoRedo.execute({
      label: `Adicionar ${def.nome}`,
      do: () => {
        const ent = this._spawnEntity({ id: speciesId, ...options }, true);
        if (ent) {
          createdUid = ent.uid;
          this.selectEntity(ent.uid);
          this.physics?.triggerSway(0.035);
          this.audio.play(def.grupo === 'folhas' ? 'leaf' : 'leaf');
          this.onStatus(`${def.nome} adicionado ao arranjo.`);
          this._persistAll();
        }
      },
      undo: () => {
        if (createdUid) this._removeEntityByUid(createdUid);
      },
    });
    return createdUid;
  }

  _removeEntityByUid(uid) {
    const idx = this.entities.findIndex((e) => e.uid === uid);
    if (idx === -1) return null;
    const [ent] = this.entities.splice(idx, 1);
    const snapshot = ent.toJSON();
    if (this.bouquetGroup) this.bouquetGroup.remove(ent.group);
    ent.dispose();
    if (this.selectedUid === uid) this.selectedUid = this.entities[0]?.uid || null;
    this.water?.triggerRipple(0.008);
    this.onStateChange();
    return snapshot;
  }

  removeEntity(uid = this.selectedUid) {
    const target = this.entities.find((e) => e.uid === uid);
    if (!target) return;
    const snap = target.toJSON();
    this.undoRedo.execute({
      label: `Remover ${target.def.nome}`,
      do: () => {
        this._removeEntityByUid(snap.uid);
        this._persistAll();
        this.onStatus(`${target.def.nome} removido.`);
      },
      undo: () => {
        this._spawnEntity(snap, false);
        this.selectEntity(snap.uid);
        this._persistAll();
      },
    });
  }

  duplicateEntity(uid = this.selectedUid) {
    const src = this.entities.find((e) => e.uid === uid);
    if (!src) return;
    const data = src.toJSON();
    delete data.uid;
    data.position = [data.position[0] + 0.035, data.position[1], data.position[2] + 0.025];
    data.seed = Math.floor(Math.random() * 999999);
    this.addStem(data.id, data);
  }

  selectEntity(uid) {
    this.selectedUid = uid;
    for (const e of this.entities) e.setSelected(e.uid === uid);
    this.onStateChange();
  }

  getSelectedEntity() {
    return this.entities.find((e) => e.uid === this.selectedUid) || null;
  }

  updateSelectedEntity(patch = {}) {
    const ent = this.getSelectedEntity();
    if (!ent) return;
    let headDirty = false;
    if (patch.color && patch.color !== ent.color) { ent.color = patch.color; headDirty = true; }
    if (patch.stage && patch.stage !== ent.stage) { ent.stage = patch.stage; headDirty = true; }
    if (typeof patch.scale === 'number') { ent.scale = patch.scale; headDirty = true; }
    if (typeof patch.stemLength === 'number') { ent.stemLength = patch.stemLength; ent.initPhysicsNodes(8); }
    if (typeof patch.curvature === 'number') ent.curvature = patch.curvature;
    if (Array.isArray(patch.rotation)) ent.rotation = [...patch.rotation];
    if (Array.isArray(patch.position)) ent.position = [...patch.position];
    if (headDirty) ent.rebuildHead();
    ent.rebuildStemMesh();
    this._persistAll();
    this.onStateChange();
  }

  _handlePickEntity(uid) {
    const ent = this.entities.find((e) => e.uid === uid);
    if (!ent) return;
    this.selectEntity(uid);

    const tool = this.tools.activeTool;
    if (tool === 'scissors' || tool === 'pruner' || tool === 'knife') {
      this.tools.cutEntity(ent, this.tools.cutFraction);
      this.trim = true;
      this.onStatus(`Haste de ${ent.def.nome} cortada.`);
      this._persistAll();
    } else if (tool === 'leaf_stripper') {
      ent.leavesStripped = true;
      ent._buildVisuals();
      this.audio.play('leaf');
      this.onStatus(`Folhas inferiores de ${ent.def.nome} removidas.`);
    } else if (tool === 'thorn_remover') {
      ent.thornsRemoved = true;
      ent._buildVisuals();
      this.audio.play('leaf');
      this.onStatus(`Espinhos removidos de ${ent.def.nome}.`);
    } else if (tool === 'spray') {
      ent.hydration = Math.min(1, ent.hydration + 0.25);
      this.tools.spawnMist(BOUQUET_ANCHOR);
      this.onStatus(`Borrifada de água aplicada em ${ent.def.nome}.`);
    }
    this.onStateChange();
  }

  _handleDragEntity(uid, pt) {
    const ent = this.entities.find((e) => e.uid === uid);
    if (!ent) return;
    ent.position[0] = THREE.MathUtils.clamp(pt.x, -0.28, 0.28);
    ent.position[2] = THREE.MathUtils.clamp(pt.z, -0.05, 0.48);
    ent.initPhysicsNodes(8);
    ent.rebuildStemMesh();
  }

  _handleWorldInteraction(data) {
    if (data.type === 'bucket') {
      this.addStem(data.speciesId);
    } else if (data.type === 'drawer') {
      const open = this.world.toggleDrawer(data.index);
      this.audio.play('drawer');
      this.onStatus(open ? `${data.label} aberta.` : `${data.label} fechada.`);
    } else if (data.type === 'faucet') {
      const on = this.world.toggleFaucet();
      if (on) this.audio.play('water');
      this.onStatus(on ? 'Torneira aberta para lavar hastes.' : 'Torneira fechada.');
    } else if (data.type === 'chiller') {
      const open = this.world.toggleChiller();
      this.audio.play('wood');
      this.onStatus(open ? 'Câmara de conservação aberta.' : 'Câmara de conservação fechada.');
    }
  }

  _applyBouquetTurn() {
    if (!this.bouquetGroup) return;
    this.bouquetGroup.position.set(BOUQUET_ANCHOR.x, 0, BOUQUET_ANCHOR.z);
    // Rotaciona em torno do eixo central do arranjo
    this.bouquetGroup.rotation.y = this.turn;
    this.bouquetGroup.position.set(
      BOUQUET_ANCHOR.x - Math.cos(this.turn) * BOUQUET_ANCHOR.x + Math.sin(this.turn) * BOUQUET_ANCHOR.z,
      0,
      BOUQUET_ANCHOR.z - Math.sin(this.turn) * BOUQUET_ANCHOR.x - Math.cos(this.turn) * BOUQUET_ANCHOR.z
    );
  }

  setPaper(id) {
    this.paperId = id || null;
    this.paperSim?.setPaper(this.paperId);
    const isCello = id === 'celofane';
    if (id) this.audio.play(isCello ? 'cellophane' : 'paper');
    this._persistAll();
    this.onStateChange();
  }

  setRibbon(id, opts = {}) {
    this.ribbonId = id || null;
    this.ribbonSim?.setRibbon(this.ribbonId, opts);
    if (this.ribbonSim && this.physics) {
      this.physics.setTieRadius(this.ribbonId ? this.ribbonSim.getTieRadius() : 0.085);
    }
    if (id) this.audio.play('ribbon');
    this._persistAll();
    this.onStateChange();
  }

  setContainer(id, opts = {}) {
    if (!this.containers) return;
    this.containers.setContainer(id, opts);
    this.physics?.setContainerCollider(this.containers.getCollider());
    if (!opts.silent) {
      this.audio.play('ceramic');
      this._persistAll();
      this.onStateChange();
    }
  }

  setCard(text, style = {}) {
    this.cardText = (text || '').trim();
    this.paperSim?.setCard(this.cardText, style);
    this._persistAll();
    this.onStateChange();
  }

  trimAll() {
    if (!this.entities.length) {
      this.onStatus('Escolha uma flor primeiro.');
      return;
    }
    for (const e of this.entities) {
      this.tools.cutEntity(e, 0.16);
    }
    this.trim = true;
    this.onStatus('Caules nivelados com a tesoura articulada.');
    this._persistAll();
    this.onStateChange();
  }

  rotateBouquet(delta = Math.PI / 4) {
    this.turn += delta;
    this._applyBouquetTurn();
    this.physics?.triggerSway(0.025);
    this._persistAll();
    this.onStateChange();
  }

  resetArrangement() {
    while (this.entities.length) {
      const e = this.entities.pop();
      this.bouquetGroup?.remove(e.group);
      e.dispose();
    }
    this.selectedUid = null;
    this.setPaper(null);
    this.setRibbon(null);
    this.setCard('');
    this.trim = false;
    this.turn = 0;
    this._applyBouquetTurn();
    this.tools?.clearWorkbenchDebris();
    this._persistAll();
    this.onStateChange();
  }

  getState() {
    return {
      version: 3,
      id: this.projectId,
      name: this.projectName,
      stems: this.entities.map((e) => e.toJSON()),
      paper: this.paperId,
      ribbon: this.ribbonId,
      container: this.containers?.containerId || 'suporte_bancada',
      containerColor: this.containers?.customColor || null,
      containerScale: this.containers?.scale || 1.0,
      compositionMode: this.composer?.mode || 'espiral',
      card: this.cardText,
      trim: this.trim,
      turn: this.turn,
      experienceMode: this.experienceMode,
    };
  }

  loadProjectData(raw) {
    const clean = validateProjectData(raw);
    if (!clean) return false;
    this.resetArrangement();
    this.projectId = clean.id;
    this.projectName = clean.name;
    this.setContainer(clean.container, { color: clean.containerColor, scale: clean.containerScale, silent: true });
    this.composer?.setMode(clean.compositionMode);
    for (const s of clean.stems) {
      this._spawnEntity(s, false);
    }
    if (clean.paper) this.setPaper(clean.paper);
    if (clean.ribbon) this.setRibbon(clean.ribbon);
    if (clean.card) this.setCard(clean.card);
    this.trim = clean.trim;
    this.turn = clean.turn;
    this._applyBouquetTurn();
    this.onStateChange();
    return true;
  }

  _persistAll() {
    const st = this.getState();
    this.saveManager.saveLegacySnapshot(st, {
      preset: this.presetId,
      quality: this.quality.mode,
      light: this.lighting?.presetId || 'morning',
      commerce: this.commerce.config,
    });
    this.saveManager.saveProject(st);
  }

  resize() {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    if (!this.isWebGL) {
      this.draw2DFallback();
      return;
    }
    const pr = this.quality.computePixelRatio(w, h);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  draw2DFallback() {
    const c = this.fallbackCanvas;
    if (!c) return;
    const w = (c.width = window.innerWidth);
    const h = (c.height = window.innerHeight);
    const ctx = c.getContext('2d');
    ctx.fillStyle = this.brand.cores.fundo;
    ctx.fillRect(0, 0, w, h);

    // Bancada estilizada 2D
    ctx.fillStyle = '#9a6e4a';
    ctx.fillRect(0, h * 0.68, w, h * 0.32);

    const cx = w * 0.5;
    const cy = h * 0.52;
    this.entities.forEach((e, i) => {
      const ang = (i - (this.entities.length - 1) / 2) * 0.18;
      const tx = cx + Math.sin(ang) * 90;
      const ty = cy - 95 + Math.abs(ang) * 24;
      ctx.strokeStyle = '#3f6639';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 75);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.arc(tx, ty, 16, 0, Math.PI * 2);
      ctx.fill();
    });

    if (this.paperId) {
      ctx.fillStyle = 'rgba(186,137,88,0.65)';
      ctx.beginPath();
      ctx.moveTo(cx - 70, cy - 10);
      ctx.lineTo(cx + 70, cy - 10);
      ctx.lineTo(cx + 22, cy + 90);
      ctx.lineTo(cx - 22, cy + 90);
      ctx.closePath();
      ctx.fill();
    }
    if (this.cardText) {
      ctx.fillStyle = '#fff9ee';
      ctx.fillRect(cx + 40, cy + 10, 120, 60);
      ctx.fillStyle = '#253c31';
      ctx.font = '12px Georgia, serif';
      ctx.fillText(this.cardText.slice(0, 18), cx + 48, cy + 44);
    }
  }

  renderNow() {
    if (this.isWebGL) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.draw2DFallback();
    }
  }

  _startLoop() {
    const tick = (now) => {
      if (this._disposed) return;
      this._raf = requestAnimationFrame(tick);
      if (this.paused || document.hidden) {
        this._lastTime = now;
        return;
      }

      const dt = Math.min(0.05, (now - this._lastTime) / 1000);
      this._lastTime = now;
      const t = now * 0.001;

      this.world.update(dt, t, this.reducedMotion, this.quality.profile.particles);
      this.physics.step(this.entities, dt, t, this.reducedMotion);
      this.tools.update(dt);
      this.water.update(dt, t, this.containers.activeDef, this.containers.scale, this.entities);
      this.cameraController.update(dt);

      const t0 = performance.now();
      this.renderer.render(this.scene, this.camera);
      this.quality.recordFrame(performance.now() - t0);
    };
    this._raf = requestAnimationFrame(tick);
  }

  getMetrics() {
    const info = this.renderer?.info;
    return {
      quality: this.quality.activeKey,
      fps: this.quality.fps,
      frameCPU: Number(this.quality.frameMs.toFixed(2)),
      triangles: info?.render?.triangles || 0,
      calls: info?.render?.calls || 0,
      webgl: this.isWebGL,
      stems: this.entities.length,
    };
  }

  dispose() {
    this._disposed = true;
    cancelAnimationFrame(this._raf);
    this.audio.dispose();
    this.interaction?.dispose();
    this.cameraController?.dispose();
    this.botany?.dispose();
    this.materials?.dispose();
    this.paperSim?.dispose();
    this.ribbonSim?.dispose();
    this.containers?.dispose();
    this.water?.dispose();
    for (const e of this.entities) e.dispose();
    this.renderer?.dispose();
  }
}
