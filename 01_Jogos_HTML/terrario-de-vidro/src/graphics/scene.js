import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MARCA_PRESETS } from '../core/presets.js';
import {
  createRoundedBoxGeometry,
  createStudioEnvironment,
  createWoodTextures,
  createGranularTexture,
  createVeinedLeafTexture,
  createLinenTexture,
  createCorkTexture,
  createContactShadowTexture,
  createCausticsTexture,
  createBackdropTexture,
  CondensationManager
} from './textures.js';
import {
  NR,
  NT,
  LAYER_ORDER,
  createLayerGrids,
  syncGridsFromState,
  getMaterialSpec,
  depositGranularLocal,
  modifySubstrateLocal,
  levelEntireLayer
} from '../physics/granular.js';
import { addWaterVolume, stepWaterBalance } from '../physics/water.js';
import { stepEcology } from '../physics/ecology.js';
import { buildPlantMesh } from './botany.js';
import {
  jarInnerRadius,
  jarMouthY,
  jarMouthRadius,
  buildJarGeometry,
  buildCondensationGeometry,
  createDecorMesh,
  buildAtelierBackgroundProps
} from './studio.js';

export class TerrariumScene {
  constructor(container, state, callbacks = {}) {
    this.container = container;
    this.state = state;
    this.callbacks = callbacks;

    this.needsRender = true;
    this.continuousFrames = 0;
    this.isDisposed = false;
    this.isPageHidden = false;

    this.fpsSamples = [];
    this.currentFps = 60;
    this.lastAdaptCheck = 0;

    this.pourOpCounter = 0;
    this.pourState = { active: false, opId: 0, layerId: 'substrato', timer: 0, duration: 1.35, spawnAccum: 0 };
    this.sprayAnim = { active: false, timer: 0, duration: 0.72 };
    this.lidAnim = { t: state.lidClosed ? 1 : 0 };
    this.cameraAnim = null;

    this.draggedEntity = null;
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.downPos = { x: 0, y: 0 };

    this.initRenderer();
    this.initTexturesAndMaterials();
    this.buildStudioLightingAndTable();
    this.buildJarAndLayers();
    this.buildWorkbenchProps();
    this.buildParticlePools();
    this.setupInteractions();

    this.rebuildJar();
    this.rebuildEntitiesFromState();
    this.updateDayNightLighting();
    this.applyQualitySettings();
    this.updateCameraViewport();
  }

  initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance'
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      if (this.callbacks.onToast) this.callbacks.onToast('Contexto 3D pausado. Tentando restaurar...');
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      if (this.callbacks.onToast) this.callbacks.onToast('Terrário 3D restaurado.');
      this.requestRender(6);
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#EFEAE0');
    this.scene.fog = new THREE.FogExp2('#EFEAE0', 0.032);
    this.scene.environment = createStudioEnvironment(this.renderer);

    this.camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.1, 60);
    this.camera.position.set(0.55, 2.75, 6.25);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 1.32, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.1;
    this.controls.maxDistance = 9.2;
    this.controls.minPolarAngle = 0.18;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.addEventListener('change', () => this.requestRender(2));
  }

  initTexturesAndMaterials() {
    this.woodTex = createWoodTextures();
    this.leafTex = createVeinedLeafTexture('#3D764B', '#C8E6B8');
    this.condManager = new CondensationManager();

    const pebbleTex = createGranularTexture(['#EAE6DD', '#DCD6C9', '#F3F0E8', '#CFC8B9'], 520, 4, 12, '#CFC9BC');
    const sandTex = createGranularTexture(['#E5D0AC', '#D4B88C', '#C7A97A', '#EFE0C4'], 750, 1.5, 4.5, '#D9C29C');
    const charcoalTex = createGranularTexture(['#232624', '#313533', '#191B1A', '#3D423F'], 580, 3, 10, '#1D201E');
    const soilTex = createGranularTexture(['#473424', '#39281B', '#57402D', '#2D1F15'], 850, 2, 7, '#3D2B1E');
    const organicTex = createGranularTexture(['#6E4B32', '#523622', '#876042', '#3F2818'], 700, 3, 9, '#5C3E28');
    const mossTex = createGranularTexture(['#4D7E3B', '#3E6B2F', '#619546', '#72A851'], 950, 2, 8, '#467435');
    const corkTex = createCorkTexture();

    this.contactShadowTex = createContactShadowTexture();
    this.causticsTex = createCausticsTexture();
    this.backdropTex = createBackdropTexture();

    this.layerMats = {
      pedriscos: new THREE.MeshStandardMaterial({ map: pebbleTex.map, bumpMap: pebbleTex.bumpMap, bumpScale: 0.03, roughness: 0.68 }),
      areia: new THREE.MeshStandardMaterial({ map: sandTex.map, bumpMap: sandTex.bumpMap, bumpScale: 0.025, roughness: 0.85 }),
      carvao: new THREE.MeshStandardMaterial({ map: charcoalTex.map, bumpMap: charcoalTex.bumpMap, bumpScale: 0.035, roughness: 0.82 }),
      substrato: new THREE.MeshStandardMaterial({ map: soilTex.map, bumpMap: soilTex.bumpMap, bumpScale: 0.035, roughness: 0.94 }),
      materia_organica: new THREE.MeshStandardMaterial({ map: organicTex.map, bumpMap: organicTex.bumpMap, bumpScale: 0.04, roughness: 0.9 }),
      musgo: new THREE.MeshStandardMaterial({ map: mossTex.map, bumpMap: mossTex.bumpMap, bumpScale: 0.045, roughness: 0.92 })
    };

    const marca = MARCA_PRESETS[this.state.marcaId] || MARCA_PRESETS.verdeMiudo;
    this.corkMat = new THREE.MeshStandardMaterial({ map: corkTex.map, bumpMap: corkTex.bumpMap, bumpScale: 0.025, roughness: 0.88 });
    this.condMat = new THREE.MeshStandardMaterial({
      map: this.condManager.texture,
      transparent: true,
      opacity: 0.85,
      roughness: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    this.propMaterials = {
      woodPropMat: new THREE.MeshStandardMaterial({ map: this.woodTex.map, color: '#B5895E', roughness: 0.58 }),
      barkMat: new THREE.MeshStandardMaterial({ map: this.woodTex.bumpMap, color: '#6E523A', roughness: 0.9 }),
      ceramicCapMat: new THREE.MeshPhysicalMaterial({ color: marca.cores.acento3D.vernizCeramica, roughness: 0.16, clearcoat: 1.0 }),
      ceramicStemMat: new THREE.MeshStandardMaterial({ color: '#F2EAE0', roughness: 0.38 }),
      brassMat: new THREE.MeshStandardMaterial({ color: '#B89A67', roughness: 0.28, metalness: 0.85 }),
      steelMat: new THREE.MeshStandardMaterial({ color: '#C7CBC8', roughness: 0.32, metalness: 0.82 })
    };
  }

  buildStudioLightingAndTable() {
    this.hemiLight = new THREE.HemisphereLight('#F7F3EA', '#9A8B74', 0.44);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#FFF5E4', 2.35);
    this.keyLight.position.set(-5.2, 5.8, 3.4);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 18;
    this.keyLight.shadow.camera.left = -4.8;
    this.keyLight.shadow.camera.right = 4.8;
    this.keyLight.shadow.camera.top = 4.5;
    this.keyLight.shadow.camera.bottom = -3.2;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight('#D9E8F5', 0.55);
    this.rimLight.position.set(4.5, 3.2, -2.5);
    this.scene.add(this.rimLight);

    const marca = MARCA_PRESETS[this.state.marcaId] || MARCA_PRESETS.verdeMiudo;
    this.accentLight = new THREE.PointLight(marca.cores.acento3D.luzDestaque, 0.35, 7, 2);
    this.accentLight.position.set(1.8, 2.1, 2.2);
    this.scene.add(this.accentLight);

    const tableGeo = createRoundedBoxGeometry(12.5, 0.36, 7.6, 0.06, 3);
    const tableMat = new THREE.MeshStandardMaterial({
      map: this.woodTex.map,
      bumpMap: this.woodTex.bumpMap,
      bumpScale: 0.015,
      roughness: 0.64
    });
    const tableMesh = new THREE.Mesh(tableGeo, tableMat);
    tableMesh.name = 'mesa_madeira';
    tableMesh.position.set(0, -0.18, 0);
    tableMesh.receiveShadow = true;
    this.scene.add(tableMesh);

    const backdropMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 10),
      new THREE.MeshStandardMaterial({ map: this.backdropTex, roughness: 0.95 })
    );
    backdropMesh.name = 'fundo_estudio';
    backdropMesh.position.set(0, 3.8, -3.7);
    backdropMesh.receiveShadow = true;
    this.scene.add(backdropMesh);

    buildAtelierBackgroundProps(this.scene, this.propMaterials);

    this.causticsMat = new THREE.MeshBasicMaterial({
      map: this.causticsTex,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.causticsMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.2), this.causticsMat);
    this.causticsMesh.name = 'caustica_vidro';
    this.causticsMesh.rotation.x = -Math.PI / 2;
    this.causticsMesh.position.set(0.72, 0.005, -0.28);
    this.scene.add(this.causticsMesh);

    this.addContactShadow(0, 0, 2.7, 2.7, 0.62);
  }

  addContactShadow(x, z, rx, rz, opacity = 0.5) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(rx, rz),
      new THREE.MeshBasicMaterial({ map: this.contactShadowTex, transparent: true, opacity, depthWrite: false })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.003, z);
    this.scene.add(m);
  }

  buildJarAndLayers() {
    this.jarRoot = new THREE.Group();
    this.jarRoot.name = 'grupo_terrario';
    this.scene.add(this.jarRoot);

    this.layersGroup = new THREE.Group();
    this.layersGroup.name = 'grupo_camadas';
    this.jarRoot.add(this.layersGroup);

    this.floraGroup = new THREE.Group();
    this.floraGroup.name = 'grupo_plantas';
    this.jarRoot.add(this.floraGroup);

    this.decorGroup = new THREE.Group();
    this.decorGroup.name = 'grupo_decoracoes';
    this.jarRoot.add(this.decorGroup);

    this.layerGrids = createLayerGrids(this.state.layers);
    this.layerMeshes = {};

    // Instanced pebbles & moss microfoliage
    const pebbleGeo = new THREE.DodecahedronGeometry(0.055, 1);
    pebbleGeo.scale(1.15, 0.68, 0.92);
    this.pebbleInstMesh = new THREE.InstancedMesh(
      pebbleGeo,
      new THREE.MeshStandardMaterial({ color: '#EAE5DB', roughness: 0.55 }),
      130
    );
    this.pebbleInstMesh.receiveShadow = true;
    this.layersGroup.add(this.pebbleInstMesh);

    const mossTuftGeo = new THREE.SphereGeometry(0.052, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.6);
    this.mossTuftMesh = new THREE.InstancedMesh(
      mossTuftGeo,
      new THREE.MeshStandardMaterial({ color: '#5A8E42', roughness: 0.94 }),
      160
    );
    this.mossTuftMesh.receiveShadow = true;
    this.layersGroup.add(this.mossTuftMesh);

    // Placement guide ring
    this.plantGuideRing = new THREE.Mesh(
      new THREE.RingGeometry(0.11, 0.145, 32),
      new THREE.MeshBasicMaterial({ color: '#355E42', side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
    );
    this.plantGuideRing.rotation.x = -Math.PI / 2;
    this.plantGuideRing.visible = false;
    this.jarRoot.add(this.plantGuideRing);

    this.jarHitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.18, 2.55, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.jarHitbox.position.y = 1.28;
    this.jarHitbox.userData = { action: 'jar', label: 'Terrário de vidro' };
    this.jarRoot.add(this.jarHitbox);

    this.interactiveMeshes = [this.jarHitbox];
    this.glassMat = this.buildGlassMaterial();
  }

  buildGlassMaterial() {
    const high = ['ultra', 'alta'].includes(this.state.effectiveQuality);
    if (high) {
      return new THREE.MeshPhysicalMaterial({
        color: '#FAFFFC',
        transmission: 0.92,
        opacity: 1,
        transparent: false,
        roughness: 0.045,
        ior: 1.52,
        thickness: 0.24,
        envMapIntensity: 1.15,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        attenuationColor: new THREE.Color('#E3F4EB'),
        attenuationDistance: 4.2,
        side: THREE.FrontSide
      });
    }
    return new THREE.MeshPhysicalMaterial({
      color: '#F2FAF6',
      transparent: true,
      opacity: 0.24,
      roughness: 0.06,
      clearcoat: 1.0,
      depthWrite: false,
      side: THREE.FrontSide
    });
  }

  buildWorkbenchProps() {
    // Spray Bottle
    this.sprayGroup = new THREE.Group();
    this.sprayGroup.name = 'borrifador';
    this.sprayGroup.position.set(2.08, 0, 0.22);
    this.sprayGroup.rotation.y = -0.58;
    this.scene.add(this.sprayGroup);
    this.addContactShadow(2.08, 0.22, 1.05, 1.05, 0.45);

    const bottlePts = [
      new THREE.Vector2(0.01, 0.01),
      new THREE.Vector2(0.28, 0.01),
      new THREE.Vector2(0.3, 0.06),
      new THREE.Vector2(0.3, 0.68),
      new THREE.Vector2(0.12, 0.95),
      new THREE.Vector2(0.11, 1.08)
    ];
    this.amberGlassMat = new THREE.MeshPhysicalMaterial({ color: '#4B6B50', transparent: true, opacity: 0.78, roughness: 0.14 });
    const bottleBody = new THREE.Mesh(new THREE.LatheGeometry(bottlePts, 24), this.amberGlassMat);
    bottleBody.castShadow = true;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.12, 18), this.propMaterials.brassMat);
    collar.position.y = 1.12;
    const head = new THREE.Mesh(createRoundedBoxGeometry(0.28, 0.16, 0.14, 0.03, 2), this.propMaterials.brassMat);
    head.position.set(-0.04, 1.24, 0);
    this.sprayGroup.add(bottleBody, collar, head);

    const sprayHitbox = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.45, 10), new THREE.MeshBasicMaterial({ visible: false }));
    sprayHitbox.position.y = 0.72;
    sprayHitbox.userData = { action: 'spray', label: 'Borrifador' };
    this.sprayGroup.add(sprayHitbox);
    this.interactiveMeshes.push(sprayHitbox);

    // Substrate Bags
    const marca = MARCA_PRESETS[this.state.marcaId] || MARCA_PRESETS.verdeMiudo;
    this.bagClothTex = createLinenTexture(marca.cores.acento3D.tecidoSaco, marca.cores.acento3D.fitaSaco);
    this.bagMat = new THREE.MeshStandardMaterial({ map: this.bagClothTex, roughness: 0.88 });
    this.bagRibbonMat = new THREE.MeshStandardMaterial({ color: marca.cores.acento3D.fitaSaco, roughness: 0.78 });

    const bagSpecs = [
      { id: 'pedriscos', x: -2.42, z: -0.78, rot: 0.42, topColor: '#E5E0D5' },
      { id: 'carvao', x: -2.18, z: -0.1, rot: 0.3, topColor: '#292C2A' },
      { id: 'substrato', x: -1.96, z: 0.56, rot: 0.22, topColor: '#4A3626' },
      { id: 'musgo', x: -1.52, z: -1.16, rot: 0.58, topColor: '#4E7E3D' }
    ];
    this.bagGroups = {};
    bagSpecs.forEach((spec) => {
      const bg = new THREE.Group();
      bg.position.set(spec.x, 0, spec.z);
      bg.rotation.y = spec.rot;
      bg.userData = { homePos: new THREE.Vector3(spec.x, 0, spec.z), homeRotY: spec.rot };
      this.scene.add(bg);
      this.addContactShadow(spec.x, spec.z, 0.95, 0.85, 0.42);

      const body = new THREE.Mesh(createRoundedBoxGeometry(0.56, 0.62, 0.44, 0.12, 3), this.bagMat);
      body.position.y = 0.31;
      body.castShadow = true;
      const fillTop = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
        new THREE.MeshStandardMaterial({ color: spec.topColor, roughness: 0.9 })
      );
      fillTop.position.y = 0.58;
      fillTop.scale.set(1, 0.45, 0.88);
      const hit = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.88, 0.64), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.y = 0.42;
      hit.userData = { action: 'pour', layerId: spec.id };
      bg.add(body, fillTop, hit);
      this.interactiveMeshes.push(hit);
      this.bagGroups[spec.id] = bg;
    });

    // Workbench Tool Props (Trowel, Tweezers, Tamper)
    const trowel = new THREE.Group();
    trowel.position.set(1.62, 0.04, 1.38);
    trowel.rotation.y = 0.48;
    const tHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.42, 12), this.propMaterials.woodPropMat);
    tHandle.rotation.z = Math.PI / 2;
    const tScoop = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.03, 0.32, 10, 1, true, 0, Math.PI), this.propMaterials.steelMat);
    tScoop.rotation.z = Math.PI / 2;
    tScoop.position.set(-0.34, 0.01, 0);
    trowel.add(tHandle, tScoop);
    this.scene.add(trowel);

    const tweezers = new THREE.Group();
    tweezers.position.set(1.98, 0.025, 1.18);
    tweezers.rotation.y = 0.82;
    const arm1 = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.016, 0.022), this.propMaterials.brassMat);
    arm1.position.z = 0.025;
    arm1.rotation.y = 0.04;
    const arm2 = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.016, 0.022), this.propMaterials.brassMat);
    arm2.position.z = -0.025;
    arm2.rotation.y = -0.04;
    tweezers.add(arm1, arm2);
    this.scene.add(tweezers);
  }

  buildParticlePools() {
    this.MAX_GRAINS = 110;
    const grainGeo = new THREE.DodecahedronGeometry(0.026, 0);
    this.grainMat = new THREE.MeshStandardMaterial({ color: '#4B3728', roughness: 0.85 });
    this.grainMesh = new THREE.InstancedMesh(grainGeo, this.grainMat, this.MAX_GRAINS);
    this.grainMesh.count = 0;
    this.scene.add(this.grainMesh);
    this.grains = Array.from({ length: this.MAX_GRAINS }, () => ({
      active: false,
      opId: 0,
      layerId: 'substrato',
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      rot: new THREE.Euler(),
      scale: 1
    }));

    this.MAX_MIST = 90;
    const mistGeo = new THREE.SphereGeometry(0.022, 6, 5);
    const mistMat = new THREE.MeshBasicMaterial({ color: '#F2FAF8', transparent: true, opacity: 0.55, depthWrite: false });
    this.mistMesh = new THREE.InstancedMesh(mistGeo, mistMat, this.MAX_MIST);
    this.mistMesh.count = 0;
    this.scene.add(this.mistMesh);
    this.mistDrops = Array.from({ length: this.MAX_MIST }, () => ({
      active: false,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 1
    }));

    this.dummy = new THREE.Object3D();
    this.tmpColor = new THREE.Color();
  }

  getCumulativeHeight(upToIndex, ir, it) {
    let y = this.state.jarShape === 'cupula' ? 0.145 : 0.095;
    for (let k = 0; k <= upToIndex; k++) {
      const id = LAYER_ORDER[k];
      const val = this.layerGrids[id][ir * (NT + 1) + it];
      y += val * getMaterialSpec(id).maxThick;
    }
    return y;
  }

  getSurfaceYAt(x, z) {
    const r = Math.hypot(x, z);
    let topIdx = -1;
    for (let i = LAYER_ORDER.length - 1; i >= 0; i--) {
      if ((this.state.layers[LAYER_ORDER[i]] || 0) > 0.02) {
        topIdx = i;
        break;
      }
    }
    if (topIdx < 0) return this.state.jarShape === 'cupula' ? 0.145 : 0.095;
    const approxY = this.getCumulativeHeight(topIdx, 0, 0);
    const maxR = Math.max(0.2, jarInnerRadius(this.state.jarShape, approxY) - 0.04);
    const ir = Math.min(NR, Math.max(0, Math.round((r / maxR) * NR)));
    let theta = Math.atan2(z, x);
    if (theta < 0) theta += Math.PI * 2;
    const it = Math.min(NT, Math.max(0, Math.round((theta / (Math.PI * 2)) * NT)));
    return this.getCumulativeHeight(topIdx, ir, it);
  }

  buildSingleLayerGeometry(layerIndex) {
    const id = LAYER_ORDER[layerIndex];
    const fill = this.state.layers[id] || 0;
    if (fill <= 0.01) return null;

    const positions = [];
    const uvs = [];
    const indices = [];

    for (let ir = 0; ir <= NR; ir++) {
      const rNorm = ir / NR;
      for (let it = 0; it <= NT; it++) {
        const theta = (it / NT) * Math.PI * 2;
        const yTop = this.getCumulativeHeight(layerIndex, ir, it);
        const rMax = Math.max(0.1, jarInnerRadius(this.state.jarShape, yTop) - 0.032);
        const r = rNorm * rMax;
        const x = Math.cos(theta) * r;
        const z = Math.sin(theta) * r;
        positions.push(x, yTop, z);
        uvs.push(x * 0.75 + 0.5, z * 0.75 + 0.5);
      }
    }

    for (let ir = 0; ir < NR; ir++) {
      for (let it = 0; it < NT; it++) {
        const a = ir * (NT + 1) + it;
        const b = (ir + 1) * (NT + 1) + it;
        const c = (ir + 1) * (NT + 1) + (it + 1);
        const d = ir * (NT + 1) + (it + 1);
        indices.push(a, d, b, b, d, c);
      }
    }

    const skirtStart = positions.length / 3;
    const skirtRings = 3;
    for (let sr = 0; sr <= skirtRings; sr++) {
      const t = sr / skirtRings;
      for (let it = 0; it <= NT; it++) {
        const theta = (it / NT) * Math.PI * 2;
        const yBot = layerIndex === 0 ? (this.state.jarShape === 'cupula' ? 0.145 : 0.095) : this.getCumulativeHeight(layerIndex - 1, NR, it);
        const yTop = this.getCumulativeHeight(layerIndex, NR, it);
        const y = yBot + (yTop - yBot) * t;
        const r = Math.max(0.1, jarInnerRadius(this.state.jarShape, y) - 0.03);
        positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
        uvs.push((it / NT) * 3.0, t * 0.65);
      }
    }

    for (let sr = 0; sr < skirtRings; sr++) {
      for (let it = 0; it < NT; it++) {
        const a = skirtStart + sr * (NT + 1) + it;
        const b = skirtStart + (sr + 1) * (NT + 1) + it;
        const c = skirtStart + (sr + 1) * (NT + 1) + (it + 1);
        const d = skirtStart + sr * (NT + 1) + (it + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  rebuildAllLayers() {
    LAYER_ORDER.forEach((id, idx) => {
      if (this.layerMeshes[id]) {
        this.layersGroup.remove(this.layerMeshes[id]);
        this.layerMeshes[id].geometry.dispose();
        delete this.layerMeshes[id];
      }
      const geo = this.buildSingleLayerGeometry(idx);
      if (geo) {
        const mesh = new THREE.Mesh(geo, this.layerMats[id]);
        mesh.receiveShadow = true;
        this.layersGroup.add(mesh);
        this.layerMeshes[id] = mesh;
      }
    });
    this.updateInstancedLayerDetails();
  }

  updateInstancedLayerDetails() {
    const pFill = this.state.layers.pedriscos || 0;
    let pIdx = 0;
    const basePebbleY = this.state.jarShape === 'cupula' ? 0.15 : 0.105;
    if (pFill > 0.04) {
      const count = Math.floor(130 * Math.min(1, pFill));
      for (let i = 0; i < count; i++) {
        const a = i * 2.39996;
        const ringFrac = i < 75 ? 0.86 + (i % 3) * 0.04 : Math.sqrt((i - 74) / 60) * 0.85;
        const hFrac = i < 75 ? (i * 0.19) % 1 : 0.96;
        const y = basePebbleY + hFrac * pFill * getMaterialSpec('pedriscos').maxThick;
        const rMax = Math.max(0.12, jarInnerRadius(this.state.jarShape, y) - 0.075);
        const r = ringFrac * rMax;
        this.dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        this.dummy.rotation.set(i * 0.7, i * 1.1, i * 0.3);
        const sc = 0.72 + ((i * 37) % 10) * 0.065;
        this.dummy.scale.set(sc, sc * 0.85, sc);
        this.dummy.updateMatrix();
        this.pebbleInstMesh.setMatrixAt(pIdx, this.dummy.matrix);
        const shade = 0.84 + ((i * 17) % 10) * 0.016;
        this.tmpColor.setRGB(shade, shade * 0.98, shade * 0.93);
        this.pebbleInstMesh.setColorAt(pIdx, this.tmpColor);
        pIdx++;
      }
    }
    this.pebbleInstMesh.count = pIdx;
    this.pebbleInstMesh.instanceMatrix.needsUpdate = true;
    if (this.pebbleInstMesh.instanceColor) this.pebbleInstMesh.instanceColor.needsUpdate = true;

    const mFill = this.state.layers.musgo || 0;
    let mIdx = 0;
    const lodFactor = this.state.effectiveQuality === 'leve' ? 0.45 : 1.0;
    if (mFill > 0.04) {
      const count = Math.floor(150 * Math.min(1, mFill) * lodFactor);
      const topLayerIdx = LAYER_ORDER.indexOf('musgo');
      for (let i = 0; i < count; i++) {
        const a = i * 2.39996;
        const radNorm = Math.sqrt((i + 0.5) / count) * 0.92;
        const topY = this.getCumulativeHeight(
          topLayerIdx,
          Math.min(NR, Math.round(radNorm * NR)),
          Math.floor(((a % (Math.PI * 2)) / (Math.PI * 2)) * NT)
        );
        const rMax = Math.max(0.12, jarInnerRadius(this.state.jarShape, topY) - 0.07);
        const r = radNorm * rMax;
        this.dummy.position.set(Math.cos(a) * r, topY - 0.015, Math.sin(a) * r);
        this.dummy.rotation.set(0, a, 0);
        const sc = 0.75 + ((i * 29) % 10) * 0.08;
        this.dummy.scale.set(sc * 1.15, sc * 0.75, sc * 1.15);
        this.dummy.updateMatrix();
        this.mossTuftMesh.setMatrixAt(mIdx, this.dummy.matrix);
        this.tmpColor.setHSL(0.25 + ((i * 13) % 7) * 0.012, 0.48, 0.3 + ((i * 19) % 8) * 0.022);
        this.mossTuftMesh.setColorAt(mIdx, this.tmpColor);
        mIdx++;
      }
    }
    this.mossTuftMesh.count = mIdx;
    this.mossTuftMesh.instanceMatrix.needsUpdate = true;
    if (this.mossTuftMesh.instanceColor) this.mossTuftMesh.instanceColor.needsUpdate = true;
  }

  rebuildJar() {
    if (this.jarMesh) {
      this.jarRoot.remove(this.jarMesh);
      this.jarMesh.geometry.dispose();
    }
    if (this.condMesh) {
      this.jarRoot.remove(this.condMesh);
      this.condMesh.geometry.dispose();
    }
    if (this.lidMesh) this.jarRoot.remove(this.lidMesh);
    if (this.cupulaBaseMesh) {
      this.jarRoot.remove(this.cupulaBaseMesh);
      this.cupulaBaseMesh.geometry.dispose();
      this.cupulaBaseMesh = null;
    }

    this.jarMesh = new THREE.Mesh(buildJarGeometry(this.state.jarShape, this.state.cutawayEnabled), this.glassMat);
    this.jarMesh.name = 'pote_vidro';
    this.jarMesh.renderOrder = 10;
    this.jarRoot.add(this.jarMesh);

    if (this.state.jarShape === 'cupula') {
      this.cupulaBaseMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.24, 1.28, 0.14, 44),
        this.propMaterials.woodPropMat
      );
      this.cupulaBaseMesh.position.y = 0.07;
      this.cupulaBaseMesh.receiveShadow = true;
      this.jarRoot.add(this.cupulaBaseMesh);
    }

    this.condMesh = new THREE.Mesh(buildCondensationGeometry(this.state.jarShape), this.condMat);
    this.condMesh.renderOrder = 9;
    this.jarRoot.add(this.condMesh);

    this.lidMesh = new THREE.Group();
    this.lidMesh.name = 'tampa_pote';
    if (this.state.jarShape === 'cupula') {
      const seal = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.028, 10, 44), this.corkMat);
      seal.rotation.x = Math.PI / 2;
      seal.position.y = 0.14;
      this.lidMesh.add(seal);
    } else if (this.state.jarShape !== 'aquario') {
      const rMouth = jarMouthRadius(this.state.jarShape);
      const cork = new THREE.Mesh(new THREE.CylinderGeometry(rMouth * 1.07, rMouth * 0.92, 0.3, 28), this.corkMat);
      cork.castShadow = true;
      this.lidMesh.add(cork);
    }
    this.jarRoot.add(this.lidMesh);
    this.updateLidTransform(1);
    this.rebuildAllLayers();
    this.repositionEntities();
    this.requestRender(4);
  }

  updateLidTransform(instant = null) {
    if (!this.lidMesh) return;
    const t = instant !== null ? (this.state.lidClosed ? 1 : 0) : this.lidAnim.t;
    if (this.state.jarShape === 'cupula') {
      this.jarMesh.position.y = (1 - t) * 0.28;
      this.condMesh.position.y = (1 - t) * 0.28;
      return;
    }
    this.jarMesh.position.y = 0;
    this.condMesh.position.y = 0;
    const mouthY = jarMouthY(this.state.jarShape);
    const openPos = new THREE.Vector3(1.52, 0.16, 0.78);
    const closedPos = new THREE.Vector3(0, mouthY + 0.04, 0);
    const p = new THREE.Vector3().lerpVectors(openPos, closedPos, t);
    p.y += Math.sin(t * Math.PI) * 0.42;
    this.lidMesh.position.copy(p);
    this.lidMesh.rotation.z = (1 - t) * 0.18;
  }

  rebuildEntitiesFromState() {
    while (this.floraGroup.children.length) {
      const ch = this.floraGroup.children[0];
      this.floraGroup.remove(ch);
    }
    while (this.decorGroup.children.length) {
      const ch = this.decorGroup.children[0];
      this.decorGroup.remove(ch);
    }

    for (const p of this.state.plants) {
      const mesh = buildPlantMesh(p, this.leafTex);
      p.mesh = mesh;
      this.floraGroup.add(mesh);
    }
    for (const d of this.state.decors) {
      const mesh = createDecorMesh(d.type, this.propMaterials);
      mesh.userData = { entityType: 'decor', entityId: d.id };
      d.mesh = mesh;
      this.decorGroup.add(mesh);
    }
    this.repositionEntities();
    this.requestRender(6);
  }

  repositionEntities() {
    for (const p of this.state.plants) {
      if (!p.mesh) continue;
      const y = this.getSurfaceYAt(p.x, p.z);
      const maxR = Math.max(0.2, jarInnerRadius(this.state.jarShape, y) - 0.24);
      const curR = Math.hypot(p.x, p.z);
      if (curR > maxR && curR > 0.001) {
        p.x = (p.x / curR) * maxR;
        p.z = (p.z / curR) * maxR;
      }
      p.mesh.position.set(p.x, this.getSurfaceYAt(p.x, p.z) - 0.01, p.z);
      p.mesh.rotation.y = p.rotationY || 0;
      p.mesh.scale.setScalar((p.baseScale || 1) * (p.size || 1));
    }
    for (const d of this.state.decors) {
      if (!d.mesh) continue;
      const y = this.getSurfaceYAt(d.x, d.z);
      const maxR = Math.max(0.2, jarInnerRadius(this.state.jarShape, y) - 0.22);
      const curR = Math.hypot(d.x, d.z);
      if (curR > maxR && curR > 0.001) {
        d.x = (d.x / curR) * maxR;
        d.z = (d.z / curR) * maxR;
      }
      d.mesh.position.set(d.x, this.getSurfaceYAt(d.x, d.z) - 0.012, d.z);
      d.mesh.rotation.y = d.rotationY || 0;
      d.mesh.scale.setScalar(d.scale || 1);
    }
  }

  startPouring(layerId) {
    if (this.state.lidClosed) this.setLidClosed(false);
    this.state.selectedLayer = layerId;
    this.pourOpCounter += 1;
    this.pourState = {
      active: true,
      opId: this.pourOpCounter,
      layerId,
      timer: 0,
      duration: 1.35,
      spawnAccum: 0
    };
    const spec = getMaterialSpec(layerId);
    this.grainMat.color.set(spec.cor);
    this.requestRender(90);
  }

  triggerSpray() {
    if (this.state.lidClosed) {
      if (this.callbacks.onToast) this.callbacks.onToast('Abra a tampa para borrifar água dentro do pote.');
      return false;
    }
    this.sprayAnim = { active: true, timer: 0, duration: 0.72 };
    addWaterVolume(this.state, 18, 'leaf'); // virtual 18 mL mist
    this.condManager.update(this.state.water.condensationLevel, 0);

    const mouthY = jarMouthY(this.state.jarShape);
    let spawned = 0;
    for (const m of this.mistDrops) {
      if (!m.active && spawned < 42) {
        m.active = true;
        m.life = 0;
        m.maxLife = 0.55 + Math.random() * 0.45;
        m.pos.set(0.62 + (Math.random() - 0.5) * 0.08, mouthY + 0.34, 0.08 + (Math.random() - 0.5) * 0.08);
        m.vel.set(-1.35 - Math.random() * 0.65, -0.55 - Math.random() * 0.55, (Math.random() - 0.5) * 0.45);
        spawned++;
      }
    }
    this.requestRender(70);
    return true;
  }

  setLidClosed(closed) {
    this.state.lidClosed = closed;
    this.requestRender(50);
  }

  setCameraPreset(preset) {
    this.state.cameraPreset = preset;
    const isMobile = window.innerWidth <= 820;
    const target = new THREE.Vector3(0, isMobile ? 1.2 : 1.32, 0);
    let pos = new THREE.Vector3(0.55, 2.75, 6.25);

    if (preset === 'macro') {
      pos.set(0.25, 1.55, 2.55);
      target.set(0, 1.05, 0);
    } else if (preset === 'superior') {
      pos.set(0.05, 4.8, 0.85);
      target.set(0, 0.9, 0);
    } else if (preset === 'lateral') {
      pos.set(4.5, 1.25, 0.15);
      target.set(0, 1.05, 0);
    } else if (preset === 'foco' && this.state.plants.length > 0) {
      const p = this.state.plants.find((pl) => pl.id === this.state.selectedEntityId) || this.state.plants[0];
      const py = this.getSurfaceYAt(p.x, p.z);
      target.set(p.x, py + 0.18, p.z);
      pos.set(p.x + 0.55, py + 0.85, p.z + 1.65);
    }

    if (this.state.reducedMotion) {
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.controls.update();
    } else {
      this.cameraAnim = {
        startPos: this.camera.position.clone(),
        endPos: pos,
        startLook: this.controls.target.clone(),
        endLook: target,
        elapsed: 0,
        duration: 0.75
      };
    }
    this.requestRender(60);
  }

  updateDayNightLighting() {
    const h = ((this.state.hourOfDay % 24) + 24) % 24;
    const sunAngle = ((h - 6) / 12) * Math.PI;
    const isDay = h >= 5.5 && h <= 18.8;
    const elev = isDay ? Math.max(0.18, Math.sin(sunAngle)) : 0.35;

    if (isDay) {
      const az = -Math.PI * 0.62 + ((h - 6) / 12) * Math.PI * 0.55;
      this.keyLight.position.set(Math.cos(az) * 6.5, 2.2 + elev * 5.2, Math.sin(az) * 4.5 + 4.0);
      const warmth = Math.max(0, 1 - Math.abs(h - 12.2) / 6.2);
      this.keyLight.color.lerpColors(new THREE.Color('#FFA96E'), new THREE.Color('#FFF6E8'), warmth);
      this.keyLight.intensity = 1.15 + warmth * 1.35;
      this.hemiLight.intensity = 0.26 + warmth * 0.24;
      this.accentLight.intensity = 0.25;
      const bg = new THREE.Color().lerpColors(new THREE.Color('#DFD3C3'), new THREE.Color('#EFEAE0'), warmth);
      this.scene.background.copy(bg);
      this.scene.fog.color.copy(bg);
      this.causticsMat.opacity = 0.22 + warmth * 0.42;
    } else {
      this.keyLight.position.set(-4.2, 5.4, 3.2);
      this.keyLight.color.set('#7A9AD4');
      this.keyLight.intensity = 0.68;
      this.hemiLight.intensity = 0.16;
      this.accentLight.intensity = 0.85;
      const nightBg = new THREE.Color('#232C36');
      this.scene.background.copy(nightBg);
      this.scene.fog.color.copy(nightBg);
      this.causticsMat.opacity = 0.06;
    }
    this.requestRender(3);
  }

  updateCameraViewport() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    const tier = this.state.effectiveQuality;
    const maxDpr = tier === 'ultra' ? 2 : tier === 'alta' ? 1.75 : tier === 'equilibrada' ? 1.25 : 1;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));

    this.camera.aspect = w / h;
    if (w <= 820) {
      this.camera.setViewOffset(w, h, 0, h * 0.08, w, h);
    } else {
      this.camera.setViewOffset(w, h, -w * 0.06, h * 0.02, w, h);
    }
    this.camera.updateProjectionMatrix();
    this.requestRender(3);
  }

  applyQualitySettings() {
    const tier = this.state.quality === 'auto' ? this.state.effectiveQuality : this.state.quality;
    this.state.effectiveQuality = tier;
    this.glassMat.dispose();
    this.glassMat = this.buildGlassMaterial();
    if (this.jarMesh) this.jarMesh.material = this.glassMat;

    const mapSize = tier === 'ultra' || tier === 'alta' ? 2048 : tier === 'equilibrada' ? 1024 : 512;
    this.keyLight.shadow.mapSize.set(mapSize, mapSize);
    if (this.keyLight.shadow.map) {
      this.keyLight.shadow.map.dispose();
      this.keyLight.shadow.map = null;
    }
    this.updateInstancedLayerDetails();
    this.updateCameraViewport();
    this.requestRender(4);
  }

  applyBrandTo3D() {
    const marca = MARCA_PRESETS[this.state.marcaId] || MARCA_PRESETS.verdeMiudo;
    this.bagClothTex.dispose();
    this.bagClothTex = createLinenTexture(marca.cores.acento3D.tecidoSaco, marca.cores.acento3D.fitaSaco);
    this.bagMat.map = this.bagClothTex;
    this.bagMat.needsUpdate = true;
    this.bagRibbonMat.color.set(marca.cores.acento3D.fitaSaco);
    this.propMaterials.ceramicCapMat.color.set(marca.cores.acento3D.vernizCeramica);
    this.accentLight.color.set(marca.cores.acento3D.luzDestaque);
    this.plantGuideRing.material.color.set(marca.cores.primaria);
    this.requestRender(4);
  }

  requestRender(frames = 2) {
    this.needsRender = true;
    this.continuousFrames = Math.max(this.continuousFrames, frames);
  }

  capturePNG(withPostcard = false) {
    this.renderer.render(this.scene, this.camera);
    if (!withPostcard) return this.renderer.domElement.toDataURL('image/png');

    const c = document.createElement('canvas');
    c.width = this.renderer.domElement.width;
    c.height = this.renderer.domElement.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(this.renderer.domElement, 0, 0);

    // Botanical postcard frame
    ctx.strokeStyle = '#FAF6EE';
    ctx.lineWidth = Math.max(18, c.width * 0.02);
    ctx.strokeRect(0, 0, c.width, c.height);
    ctx.fillStyle = 'rgba(250, 246, 238, 0.88)';
    ctx.fillRect(24, c.height - 64, 340, 40);
    ctx.fillStyle = '#355E42';
    ctx.font = '600 18px Georgia, serif';
    ctx.fillText(`Terrário de Vidro · Dia ${this.state.dayCount} · ${Math.round(this.state.water.humidityPct)}% UR`, 38, c.height - 38);
    return c.toDataURL('image/png');
  }

  getMetrics() {
    return {
      fps: Math.round(this.currentFps),
      quality: this.state.effectiveQuality,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles
    };
  }

  setupInteractions() {
    const dom = this.renderer.domElement;
    const getNDC = (ev) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    dom.addEventListener('pointerdown', (ev) => {
      this.downPos = { x: ev.clientX, y: ev.clientY };
      this.cameraAnim = null;

      if (this.state.activeTool === 'orbita') {
        getNDC(ev);
        this.raycaster.setFromCamera(this.pointer, this.camera);
        const entityRoots = [...this.floraGroup.children, ...this.decorGroup.children];
        const hits = this.raycaster.intersectObjects(entityRoots, true);
        if (hits.length > 0) {
          let obj = hits[0].object;
          while (obj && !obj.userData?.entityId && obj.parent) obj = obj.parent;
          if (obj && obj.userData?.entityId) {
            this.draggedEntity = obj.userData;
            this.state.selectedEntityId = obj.userData.entityId;
            this.controls.enabled = false;
            if (this.callbacks.onEntitySelected) this.callbacks.onEntitySelected(obj.userData);
          }
        }
      }
    });

    dom.addEventListener('pointermove', (ev) => {
      getNDC(ev);
      this.raycaster.setFromCamera(this.pointer, this.camera);

      if (this.draggedEntity) {
        const topY = this.getSurfaceYAt(0, 0);
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -topY);
        const pt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(plane, pt)) {
          const maxR = Math.max(0.2, jarInnerRadius(this.state.jarShape, topY) - 0.24);
          let px = pt.x;
          let pz = pt.z;
          const r = Math.hypot(px, pz);
          if (r > maxR) {
            px = (px / r) * maxR;
            pz = (pz / r) * maxR;
          }
          const list = this.draggedEntity.entityType === 'plant' ? this.state.plants : this.state.decors;
          const ent = list.find((e) => e.id === this.draggedEntity.entityId);
          if (ent) {
            ent.x = px;
            ent.z = pz;
            this.repositionEntities();
            this.requestRender(2);
          }
        }
        return;
      }

      const hits = this.raycaster.intersectObjects(this.interactiveMeshes, false);
      dom.classList.toggle('hover-interactive', hits.length > 0);

      const placementTools = ['pinca', 'pa', 'espatula', 'rastelo', 'socador', 'pincel', 'pipeta', 'decorar'];
      if (placementTools.includes(this.state.activeTool)) {
        const topY = this.getSurfaceYAt(0, 0);
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -topY);
        const pt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(plane, pt)) {
          const maxR = Math.max(0.2, jarInnerRadius(this.state.jarShape, topY) - 0.22);
          if (Math.hypot(pt.x, pt.z) <= maxR) {
            this.plantGuideRing.visible = true;
            this.plantGuideRing.position.set(pt.x, this.getSurfaceYAt(pt.x, pt.z) + 0.015, pt.z);
            this.requestRender(2);
          } else {
            this.plantGuideRing.visible = false;
          }
        }
      } else if (this.plantGuideRing.visible) {
        this.plantGuideRing.visible = false;
        this.requestRender(2);
      }
    });

    dom.addEventListener('pointerup', (ev) => {
      if (this.draggedEntity) {
        this.draggedEntity = null;
        this.controls.enabled = true;
        if (this.callbacks.onStateMutated) this.callbacks.onStateMutated('Objeto reposicionado.');
        return;
      }
      const dist = Math.hypot(ev.clientX - this.downPos.x, ev.clientY - this.downPos.y);
      if (dist > 7) return;

      getNDC(ev);
      this.raycaster.setFromCamera(this.pointer, this.camera);

      // Check direct plant click for tesoura / lupa
      if (this.state.activeTool === 'tesoura' || this.state.activeTool === 'lupa') {
        const pHits = this.raycaster.intersectObjects(this.floraGroup.children, true);
        if (pHits.length > 0) {
          let obj = pHits[0].object;
          while (obj && !obj.userData?.entityId && obj.parent) obj = obj.parent;
          if (obj && this.callbacks.onPlantToolAction) {
            this.callbacks.onPlantToolAction(this.state.activeTool, obj.userData.entityId);
            return;
          }
        }
      }

      const hits = this.raycaster.intersectObjects(this.interactiveMeshes, false);
      if (!hits.length) return;
      const data = hits[0].object.userData;

      if (data.action === 'spray' && this.callbacks.onAction) {
        this.callbacks.onAction('spray');
      } else if (data.action === 'pour' && this.callbacks.onAction) {
        this.callbacks.onAction('pour', data.layerId);
      } else if (data.action === 'jar' && this.callbacks.onJarSurfaceClick) {
        const topY = this.getSurfaceYAt(0, 0);
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -topY);
        const pt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(plane, pt)) {
          const maxR = Math.max(0.2, jarInnerRadius(this.state.jarShape, topY) - 0.22);
          let px = pt.x;
          let pz = pt.z;
          const r = Math.hypot(px, pz);
          if (r > maxR) {
            px = (px / r) * maxR;
            pz = (pz / r) * maxR;
          }
          this.callbacks.onJarSurfaceClick(px, pz, r / maxR, Math.atan2(pz, px));
        }
      }
    });

    this._onResize = () => this.updateCameraViewport();
    this._onVisChange = () => {
      this.isPageHidden = document.hidden;
    };
    window.addEventListener('resize', this._onResize);
    document.addEventListener('visibilitychange', this._onVisChange);
  }

  applySubstrateToolAt(toolId, rNorm, theta) {
    const map = { pa: 'excavate', espatula: 'level', rastelo: 'rake', socador: 'compact', pincel: 'brush' };
    const mode = map[toolId];
    if (!mode) return false;
    modifySubstrateLocal(this.layerGrids, this.state.layers, this.state.selectedLayer, rNorm, theta, mode);
    this.rebuildAllLayers();
    this.repositionEntities();
    this.requestRender(8);
    return true;
  }

  levelCurrentLayer() {
    levelEntireLayer(this.layerGrids, this.state.layers, this.state.selectedLayer);
    this.rebuildAllLayers();
    this.repositionEntities();
    this.requestRender(8);
  }

  syncLayersFromState() {
    syncGridsFromState(this.layerGrids, this.state.layers);
    this.rebuildAllLayers();
    this.repositionEntities();
    this.requestRender(8);
  }

  animate() {
    if (this.isDisposed) return;
    requestAnimationFrame(() => this.animate());
    if (this.isPageHidden) return;

    const rawDt = this.clock ? this.clock.getDelta() : 0.016;
    if (!this.clock) this.clock = new THREE.Clock();
    const dt = Math.min(rawDt, 0.05);
    const elapsed = this.clock.elapsedTime;
    let activeMotion = false;

    // Adaptive quality check
    if (rawDt > 0) {
      this.fpsSamples.push(Math.min(120, 1 / rawDt));
      if (this.fpsSamples.length > 30) this.fpsSamples.shift();
      this.currentFps = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;
      if (this.state.quality === 'auto' && elapsed - this.lastAdaptCheck > 4.0 && this.fpsSamples.length >= 20) {
        this.lastAdaptCheck = elapsed;
        if (this.currentFps < 26 && this.state.effectiveQuality === 'alta') {
          this.state.effectiveQuality = 'equilibrada';
          this.applyQualitySettings();
        } else if (this.currentFps < 20 && this.state.effectiveQuality === 'equilibrada') {
          this.state.effectiveQuality = 'leve';
          this.applyQualitySettings();
        }
      }
    }

    // Camera transition
    if (this.cameraAnim) {
      activeMotion = true;
      this.cameraAnim.elapsed += dt;
      const p = Math.min(1, this.cameraAnim.elapsed / this.cameraAnim.duration);
      const ease = 1 - Math.pow(1 - p, 3);
      this.camera.position.lerpVectors(this.cameraAnim.startPos, this.cameraAnim.endPos, ease);
      this.controls.target.lerpVectors(this.cameraAnim.startLook, this.cameraAnim.endLook, ease);
      if (p >= 1) this.cameraAnim = null;
    }

    // Lid transition
    const lidTarget = this.state.lidClosed ? 1 : 0;
    if (Math.abs(this.lidAnim.t - lidTarget) > 0.004) {
      this.lidAnim.t += (lidTarget - this.lidAnim.t) * Math.min(1, dt * 6.5);
      this.updateLidTransform();
      activeMotion = true;
    }

    // Pouring bag & localized radial/angular grain settling (with opId guard!)
    if (this.pourState.active) {
      activeMotion = true;
      this.pourState.timer += dt;
      const t = Math.min(1, this.pourState.timer / this.pourState.duration);
      const bag = this.bagGroups[this.pourState.layerId];
      const mouthY = jarMouthY(this.state.jarShape);

      if (bag) {
        const pourPos = new THREE.Vector3(-0.36, mouthY + 0.56, 0.06);
        const k = t < 0.2 ? t / 0.2 : t > 0.82 ? (1 - t) / 0.18 : 1;
        const smoothK = k * k * (3 - 2 * k);
        bag.position.lerpVectors(bag.userData.homePos, pourPos, smoothK);
        bag.rotation.z = -smoothK * 1.18;
      }

      if (t > 0.18 && t < 0.8) {
        this.pourState.spawnAccum += dt * 72;
        while (this.pourState.spawnAccum >= 1) {
          this.pourState.spawnAccum -= 1;
          const slot = this.grains.find((g) => !g.active);
          if (slot) {
            slot.active = true;
            slot.opId = this.pourState.opId;
            slot.layerId = this.pourState.layerId;
            slot.pos.set((Math.random() - 0.5) * 0.22, mouthY + 0.28, (Math.random() - 0.5) * 0.22);
            slot.vel.set((Math.random() - 0.5) * 0.45, -0.8 - Math.random() * 0.4, (Math.random() - 0.5) * 0.45);
            slot.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
            slot.scale = 0.75 + Math.random() * 0.65;
          }
        }
        if (this.callbacks.onGrainSound && Math.random() < 0.35) this.callbacks.onGrainSound(this.pourState.layerId);
      }

      if (this.pourState.timer >= this.pourState.duration) {
        this.pourState.active = false;
        if (bag) {
          bag.position.copy(bag.userData.homePos);
          bag.rotation.set(0, bag.userData.homeRotY, 0);
        }
      }
    }

    let grainCount = 0;
    let heightChanged = false;
    for (const g of this.grains) {
      if (!g.active) continue;
      activeMotion = true;
      g.vel.y -= 5.8 * dt;
      g.pos.addScaledVector(g.vel, dt);
      g.rot.x += dt * 6;
      g.rot.z += dt * 5;

      const surfaceY = this.getSurfaceYAt(g.pos.x, g.pos.z);
      if (g.pos.y <= surfaceY + 0.02) {
        g.active = false;
        // Guard: only deposit into the layer that originated this particle!
        const maxR = Math.max(0.25, jarInnerRadius(this.state.jarShape, surfaceY) - 0.05);
        const rNorm = Math.min(1, Math.hypot(g.pos.x, g.pos.z) / maxR);
        const theta = Math.atan2(g.pos.z, g.pos.x);
        if (depositGranularLocal(this.layerGrids, this.state.layers, g.layerId, rNorm, theta, 0.028)) {
          heightChanged = true;
        }
        continue;
      }

      this.dummy.position.copy(g.pos);
      this.dummy.rotation.copy(g.rot);
      this.dummy.scale.setScalar(g.scale);
      this.dummy.updateMatrix();
      this.grainMesh.setMatrixAt(grainCount++, this.dummy.matrix);
    }
    this.grainMesh.count = grainCount;
    if (grainCount > 0) this.grainMesh.instanceMatrix.needsUpdate = true;
    if (heightChanged) {
      this.rebuildAllLayers();
      this.repositionEntities();
    }

    // Spray mist
    if (this.sprayAnim.active) {
      activeMotion = true;
      this.sprayAnim.timer += dt;
      const t = Math.min(1, this.sprayAnim.timer / this.sprayAnim.duration);
      const k = Math.sin(t * Math.PI);
      const mouthY = jarMouthY(this.state.jarShape);
      this.sprayGroup.position.lerpVectors(new THREE.Vector3(2.08, 0, 0.22), new THREE.Vector3(1.12, mouthY - 0.65, 0.22), k);
      this.sprayGroup.rotation.z = k * 0.26;
      if (this.sprayAnim.timer >= this.sprayAnim.duration) {
        this.sprayAnim.active = false;
        this.sprayGroup.position.set(2.08, 0, 0.22);
        this.sprayGroup.rotation.z = 0;
      }
    }

    let mistCount = 0;
    for (const m of this.mistDrops) {
      if (!m.active) continue;
      activeMotion = true;
      m.life += dt;
      if (m.life >= m.maxLife) {
        m.active = false;
        continue;
      }
      m.vel.multiplyScalar(0.95);
      m.vel.y -= 0.45 * dt;
      m.pos.addScaledVector(m.vel, dt);
      this.dummy.position.copy(m.pos);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar((1 - m.life / m.maxLife) * 1.1);
      this.dummy.updateMatrix();
      this.mistMesh.setMatrixAt(mistCount++, this.dummy.matrix);
    }
    this.mistMesh.count = mistCount;
    if (mistCount > 0) this.mistMesh.instanceMatrix.needsUpdate = true;

    // Independent Ecology & Water Balance Simulation
    if (this.state.timePlaying || this.state.rainEnabled) {
      activeMotion = true;
      const hoursDelta = this.state.timePlaying ? dt * (this.state.timeSpeed * 0.55) : dt * 0.15;
      this.state.hourOfDay += hoursDelta;
      this.state.totalVirtualHours += hoursDelta;
      if (this.state.hourOfDay >= 24) {
        this.state.hourOfDay -= 24;
        this.state.dayCount += 1;
      }
      stepWaterBalance(this.state, hoursDelta);
      stepEcology(this.state, hoursDelta);
      this.updateDayNightLighting();
      this.condManager.update(this.state.water.condensationLevel, dt, this.callbacks.onDropSound);
      this.repositionEntities();

      if (!this.state.reducedMotion) {
        for (const p of this.state.plants) {
          if (p.mesh) p.mesh.rotation.z = Math.sin(elapsed * 1.4 + (p.phase || 0)) * 0.025;
        }
      }
      if (this.callbacks.onTimeTick) this.callbacks.onTimeTick();
    }

    if (this.controls.update()) activeMotion = true;

    if (activeMotion || this.needsRender || this.continuousFrames > 0) {
      if (this.continuousFrames > 0) this.continuousFrames--;
      this.needsRender = false;
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.isDisposed = true;
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisChange);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
