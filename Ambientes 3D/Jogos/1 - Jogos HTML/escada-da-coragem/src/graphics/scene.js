import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mulberry32 } from '../core/prng.js';
import { TextureFactory } from './textures.js';
import { EnvironmentController } from './environment.js';
import { StaircaseBuilder } from './staircase.js';
import { StreamBuilder } from './water.js';
import { FloraBuilder, getTerrainHeight } from './flora.js';
import { WildlifeController } from './wildlife.js';

export class CourageGardenScene {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.rand = mulberry32(42026);
    this.clock = new THREE.Clock();
    this.hoveredStep = -1;
    this.cameraAnim = null;
    this.isDisposed = false;
    this.navMode = 'orbital'; // 'orbital' | 'firstPerson' | 'guided'

    // First-person state
    this.fpKeys = { forward: false, backward: false, left: false, right: false };
    this.fpYaw = 0;
    this.fpPitch = -0.05;
    this.fpDragging = false;
    this.fpLastPtr = { x: 0, y: 0 };

    // Guided tour state
    this.guidedPaused = false;
    this.guidedTimer = 0;

    // Adaptive quality telemetry
    this.qualityMode = 'auto';
    this.effectiveQuality = 'high';
    this.fpsSamples = [];
    this.currentFps = 60;
    this.lastAdaptCheck = 0;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(-99, -99);
    this.pointerDownPos = { x: 0, y: 0 };

    this.initRendererAndMaterials();
    this.env = new EnvironmentController(this.scene, this.materials.glowTexture, this.rand);
    this.staircase = new StaircaseBuilder(this.scene, this.materials, this.rand);
    this.stream = new StreamBuilder(this.scene, this.materials.stoneMat, this.rand);
    this.flora = new FloraBuilder(this.scene, this.materials, this.rand);
    this.wildlife = new WildlifeController(this.scene, this.rand);

    this.setupInteractions();
    this.updateCameraFraming(true);
  }

  initRendererAndMaterials() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xd8c59e, 0.021);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.15, 160);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false
    });
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      if (this.callbacks.onToast) this.callbacks.onToast('Contexto gráfico pausado. Tentando restaurar...');
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      if (this.callbacks.onToast) this.callbacks.onToast('Jardim 3D restaurado.');
    });

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.minPolarAngle = Math.PI * 0.16;
    this.controls.minDistance = 4.5;
    this.controls.maxDistance = 17.5;
    this.controls.minAzimuthAngle = -Math.PI * 0.42;
    this.controls.maxAzimuthAngle = Math.PI * 0.42;
    this.controls.panSpeed = 0.55;
    this.controls.rotateSpeed = 0.65;

    const stoneMaps = TextureFactory.createStoneMaps(512);
    const woodMaps = TextureFactory.createWoodMaps(512);

    this.materials = {
      stoneMat: new THREE.MeshStandardMaterial({
        map: stoneMaps.map,
        bumpMap: stoneMaps.bumpMap,
        bumpScale: 0.065,
        roughnessMap: stoneMaps.roughnessMap,
        roughness: 0.92,
        metalness: 0.04
      }),
      woodMat: new THREE.MeshStandardMaterial({
        map: woodMaps.map,
        bumpMap: woodMaps.bumpMap,
        bumpScale: 0.05,
        roughness: 0.86,
        metalness: 0.04
      }),
      bronzeMat: new THREE.MeshStandardMaterial({
        color: 0x4b3823,
        roughness: 0.42,
        metalness: 0.78
      }),
      terracottaMat: new THREE.MeshStandardMaterial({
        map: TextureFactory.createTerracottaMap(256),
        roughness: 0.85,
        metalness: 0.02
      }),
      leafTexture: TextureFactory.createLeafTexture(),
      glowTexture: TextureFactory.createSoftGlowTexture()
    };
  }

  setEnvironmentPreset(presetId, immediate = false) {
    this.env.applyPreset(presetId, immediate);
  }

  setNavigationMode(mode) {
    this.navMode = mode;
    this.cameraAnim = null;

    if (mode === 'orbital') {
      this.controls.enabled = true;
      this.updateCameraFraming(false);
    } else if (mode === 'firstPerson') {
      this.controls.enabled = false;
      this.camera.position.set(0, 1.55, 4.4);
      this.fpYaw = 0;
      this.fpPitch = 0.06;
      this._applyFirstPersonLook();
    } else if (mode === 'guided') {
      this.controls.enabled = false;
      this.guidedPaused = false;
      this.guidedTimer = 0;
    }
  }

  _applyFirstPersonLook() {
    const dir = new THREE.Vector3(
      Math.sin(this.fpYaw) * Math.cos(this.fpPitch),
      Math.sin(this.fpPitch),
      -Math.cos(this.fpYaw) * Math.cos(this.fpPitch)
    );
    const target = this.camera.position.clone().add(dir);
    this.camera.lookAt(target);
  }

  setFirstPersonKey(action, pressed) {
    if (action in this.fpKeys) this.fpKeys[action] = pressed;
  }

  getHomeCameraPose() {
    const w = window.innerWidth;
    if (w >= 1024) {
      return { pos: new THREE.Vector3(1.15, 3.05, 7.65), target: new THREE.Vector3(1.05, 1.55, -2.1) };
    }
    if (w >= 768) {
      return { pos: new THREE.Vector3(0.95, 3.15, 8.2), target: new THREE.Vector3(0.75, 1.55, -2.1) };
    }
    return { pos: new THREE.Vector3(0.0, 3.35, 8.9), target: new THREE.Vector3(0.0, 1.25, -1.9) };
  }

  updateCameraFraming(immediate = false) {
    if (this.navMode === 'firstPerson') {
      this.camera.position.set(0, 1.55, 4.4);
      this.fpYaw = 0;
      this.fpPitch = 0.06;
      this._applyFirstPersonLook();
      return;
    }
    const pose = this.getHomeCameraPose();
    const reduced = this.callbacks.isReducedMotion ? this.callbacks.isReducedMotion() : false;
    if (immediate || reduced) {
      this.camera.position.copy(pose.pos);
      this.controls.target.copy(pose.target);
      this.controls.update();
      this.cameraAnim = null;
    } else {
      this.animateCameraTo(pose.pos, pose.target, 0.95);
    }
  }

  focusStepGently(stepIdx) {
    const s = this.staircase.stepGroups[stepIdx];
    if (!s) return;

    if (this.navMode === 'firstPerson') {
      const targetPos = s.worldCenter.clone().add(new THREE.Vector3(0, 1.45, 2.1));
      this.camera.position.copy(targetPos);
      this.fpYaw = 0;
      this.fpPitch = -0.14;
      this._applyFirstPersonLook();
      return;
    }

    const home = this.getHomeCameraPose();
    const targetOffset = home.target.clone();
    targetOffset.y = THREE.MathUtils.lerp(home.target.y, s.worldCenter.y + 0.35, 0.45);
    targetOffset.z = THREE.MathUtils.lerp(home.target.z, s.worldCenter.z - 0.6, 0.38);

    const posOffset = home.pos.clone();
    posOffset.y = THREE.MathUtils.lerp(home.pos.y, s.worldCenter.y + 2.25, 0.3);
    posOffset.z = THREE.MathUtils.lerp(home.pos.z, s.worldCenter.z + 5.2, 0.25);

    const reduced = this.callbacks.isReducedMotion ? this.callbacks.isReducedMotion() : false;
    if (reduced) {
      this.camera.position.copy(posOffset);
      this.controls.target.copy(targetOffset);
      this.controls.update();
    } else {
      this.animateCameraTo(posOffset, targetOffset, 0.78);
    }
  }

  animateCameraTo(targetPos, targetLook, duration = 0.85) {
    this.cameraAnim = {
      startPos: this.camera.position.clone(),
      endPos: targetPos.clone(),
      startLook: this.controls.target.clone(),
      endLook: targetLook.clone(),
      elapsed: 0,
      duration
    };
  }

  applyQuality(mode) {
    this.qualityMode = mode;
    const tier = mode === 'auto' ? (window.innerWidth < 768 ? 'balanced' : 'high') : mode;
    this._applyEffectiveTier(tier);
  }

  _applyEffectiveTier(tier) {
    this.effectiveQuality = tier;
    const dpr = window.devicePixelRatio || 1;
    if (tier === 'high') {
      this.renderer.setPixelRatio(Math.min(dpr, 2));
      this.renderer.shadowMap.enabled = true;
      this.env.sunLight.castShadow = true;
      this.env.sunbeamMeshes.forEach((m) => (m.visible = true));
      this.env.pollenPoints.visible = true;
      this.flora.setGrassVisible(true);
      this.wildlife.setVisible(true);
      this.staircase.lanternLights.forEach((l) => (l.light.visible = true));
    } else if (tier === 'balanced') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.env.sunLight.castShadow = true;
      this.env.sunbeamMeshes.forEach((m, i) => (m.visible = i < 2));
      this.env.pollenPoints.visible = true;
      this.flora.setGrassVisible(true);
      this.wildlife.setVisible(true);
      this.staircase.lanternLights.forEach((l, i) => (l.light.visible = i < 3));
    } else {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.env.sunLight.castShadow = false;
      this.env.sunbeamMeshes.forEach((m) => (m.visible = false));
      this.env.pollenPoints.visible = false;
      this.flora.setGrassVisible(false);
      this.wildlife.setVisible(false);
      this.staircase.lanternLights.forEach((l, i) => (l.light.visible = i < 2));
    }
    this.renderer.shadowMap.needsUpdate = true;
  }

  syncStepsVisualState(activeStep, stepsData, reducedMotion) {
    this.staircase.syncStepsVisualState(activeStep, this.hoveredStep, stepsData, reducedMotion);
  }

  triggerReflectionRipple(stepIdx, reducedMotion) {
    this.staircase.triggerReflectionRipple(stepIdx, reducedMotion);
  }

  captureGardenPhoto() {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  getMetrics() {
    const info = this.renderer.info;
    return {
      fps: Math.round(this.currentFps),
      quality: this.effectiveQuality,
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures
    };
  }

  setupInteractions() {
    const dom = this.renderer.domElement;
    const tooltip = document.getElementById('step-tooltip');

    const updatePointer = (clientX, clientY) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    dom.addEventListener('pointermove', (e) => {
      if (this.navMode === 'firstPerson' && this.fpDragging) {
        const dx = e.clientX - this.fpLastPtr.x;
        const dy = e.clientY - this.fpLastPtr.y;
        this.fpLastPtr = { x: e.clientX, y: e.clientY };
        this.fpYaw -= dx * 0.0045;
        this.fpPitch = Math.max(-0.7, Math.min(0.7, this.fpPitch - dy * 0.0038));
        this._applyFirstPersonLook();
        return;
      }

      updatePointer(e.clientX, e.clientY);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.staircase.stepHitMeshes, false);

      if (hits.length > 0) {
        const idx = hits[0].object.userData.stepIndex;
        if (this.hoveredStep !== idx) {
          this.hoveredStep = idx;
          if (this.callbacks.onHoverChange) this.callbacks.onHoverChange();
        }
        dom.style.cursor = 'pointer';
        if (tooltip) {
          tooltip.textContent = `Explorar degrau ${idx + 1}`;
          tooltip.style.left = `${e.clientX}px`;
          tooltip.style.top = `${e.clientY}px`;
          tooltip.classList.add('visible');
        }
      } else {
        if (this.hoveredStep !== -1) {
          this.hoveredStep = -1;
          if (this.callbacks.onHoverChange) this.callbacks.onHoverChange();
        }
        dom.style.cursor = 'grab';
        if (tooltip) tooltip.classList.remove('visible');
      }
    });

    dom.addEventListener('pointerleave', () => {
      this.hoveredStep = -1;
      this.fpDragging = false;
      if (this.callbacks.onHoverChange) this.callbacks.onHoverChange();
      if (tooltip) tooltip.classList.remove('visible');
    });

    dom.addEventListener('pointerdown', (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.cameraAnim = null;
      if (this.navMode === 'firstPerson') {
        this.fpDragging = true;
        this.fpLastPtr = { x: e.clientX, y: e.clientY };
      }
    });

    dom.addEventListener('pointerup', (e) => {
      this.fpDragging = false;
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (dist > 8) return;
      updatePointer(e.clientX, e.clientY);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.staircase.stepHitMeshes, false);
      if (hits.length > 0 && this.callbacks.onSelectStep) {
        const idx = hits[0].object.userData.stepIndex;
        this.callbacks.onSelectStep(idx);
      }
    });

    this._onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    window.addEventListener('resize', this._onResize);
  }

  _updateFirstPerson(dt) {
    const moveSpeed = 2.6 * dt;
    const forward = new THREE.Vector3(Math.sin(this.fpYaw), 0, -Math.cos(this.fpYaw));
    const right = new THREE.Vector3(Math.cos(this.fpYaw), 0, Math.sin(this.fpYaw));

    if (this.fpKeys.forward) this.camera.position.addScaledVector(forward, moveSpeed);
    if (this.fpKeys.backward) this.camera.position.addScaledVector(forward, -moveSpeed);
    if (this.fpKeys.right) this.camera.position.addScaledVector(right, moveSpeed);
    if (this.fpKeys.left) this.camera.position.addScaledVector(right, -moveSpeed);

    // Clamp inside sanctuary bounds
    this.camera.position.x = Math.max(-5.8, Math.min(5.8, this.camera.position.x));
    this.camera.position.z = Math.max(-8.2, Math.min(6.5, this.camera.position.z));

    // Smoothly follow stair or terrain height
    let floorY = getTerrainHeight(this.camera.position.x, this.camera.position.z);
    if (Math.abs(this.camera.position.x) < 2.25 && this.camera.position.z < 2.6 && this.camera.position.z > -5.5) {
      const stairProgress = Math.max(0, Math.min(1, (2.5 - this.camera.position.z) / 7.2));
      floorY = Math.max(floorY, stairProgress * 2.66);
    }
    const targetEyeY = floorY + 1.55;
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, targetEyeY, Math.min(1, dt * 8));
    this._applyFirstPersonLook();
  }

  _updateGuided(dt, activeStep) {
    if (this.guidedPaused) return;
    this.guidedTimer += dt;
    if (this.guidedTimer > 5.5) {
      this.guidedTimer = 0;
      const nextIdx = (activeStep + 1) % 7;
      if (this.callbacks.onSelectStep) this.callbacks.onSelectStep(nextIdx);
    }
  }

  animate() {
    if (this.isDisposed) return;
    requestAnimationFrame(() => this.animate());

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    const t = this.clock.elapsedTime;

    // Rolling FPS & adaptive quality
    if (rawDt > 0) {
      const instFps = Math.min(120, 1 / rawDt);
      this.fpsSamples.push(instFps);
      if (this.fpsSamples.length > 30) this.fpsSamples.shift();
      this.currentFps = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;

      if (this.qualityMode === 'auto' && t - this.lastAdaptCheck > 4.0 && this.fpsSamples.length >= 20) {
        this.lastAdaptCheck = t;
        if (this.currentFps < 28 && this.effectiveQuality === 'high') {
          this._applyEffectiveTier('balanced');
        } else if (this.currentFps < 22 && this.effectiveQuality === 'balanced') {
          this._applyEffectiveTier('eco');
        }
      }
    }

    const state = this.callbacks.getState ? this.callbacks.getState() : { activeStep: 2, reducedMotion: false, autoCycle: false };
    const reduced = Boolean(state.reducedMotion);

    if (this.navMode === 'firstPerson') {
      this._updateFirstPerson(dt);
    } else {
      if (this.navMode === 'guided') {
        this._updateGuided(dt, state.activeStep);
      }
      if (this.cameraAnim) {
        this.cameraAnim.elapsed += dt;
        const p = Math.min(1, this.cameraAnim.elapsed / this.cameraAnim.duration);
        const ease = 1 - Math.pow(1 - p, 3);
        this.camera.position.lerpVectors(this.cameraAnim.startPos, this.cameraAnim.endPos, ease);
        this.controls.target.lerpVectors(this.cameraAnim.startLook, this.cameraAnim.endLook, ease);
        if (p >= 1) this.cameraAnim = null;
      }
      this.controls.target.y = Math.max(0.4, Math.min(4.5, this.controls.target.y));
      this.controls.update();
    }

    this.env.update(dt, t, reduced, Boolean(state.autoCycle));
    this.staircase.update(dt, t, state.activeStep, reduced, this.env.getLanternBoost());
    this.stream.update(t, this.env.skyMat.uniforms.uSunDir.value, this.env.skyMat.uniforms.uSkyMid.value, reduced);
    this.flora.update(t, reduced);
    this.wildlife.update(t, reduced);

    if (this.callbacks.onCameraUpdate) {
      this.callbacks.onCameraUpdate(this.camera.position, this.stream.streamCenter);
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.isDisposed = true;
    window.removeEventListener('resize', this._onResize);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
