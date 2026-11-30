import * as THREE from 'three';

/**
 * LightingSystem v2.0 — 8 atmospheric profiles, sprite-based volumetric
 * sunbeams (AE-12: no cylinder geometry), smooth profile lerp, flashlight.
 */
export class LightingSystem {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.flashlightOn = false;
    this.sunbeams = [];
    this._currentProfile = null;
    this._targetProfile = null;
    this._lerpT = 1;
    this._lerpDuration = 1.5;

    // 8 named presets
    this.profiles = {
      amanhecer: {
        sunColor: 0xffb87a, sunIntensity: 1.4,
        hemiSky: 0xf0c0a0, hemiGround: 0x3a2a18, hemiIntensity: 0.44,
        bgColor: 0xd4895a, fogColor: 0xd48058, fogDensity: 0.016,
        exposure: 1.1, beamOpacity: 0.11,
        sunPos: new THREE.Vector3(-18, 4, 12),
      },
      manha: {
        sunColor: 0xfff4d6, sunIntensity: 2.5,
        hemiSky: 0xcee6f4, hemiGround: 0x4a3c2a, hemiIntensity: 0.72,
        bgColor: 0xcbd9e2, fogColor: 0xcbd9e2, fogDensity: 0.012,
        exposure: 1.05, beamOpacity: 0.08,
        sunPos: new THREE.Vector3(14, 14, 13),
      },
      meiodia: {
        sunColor: 0xffffff, sunIntensity: 3.2,
        hemiSky: 0xdce8f8, hemiGround: 0x514a3c, hemiIntensity: 0.9,
        bgColor: 0xd8e8f2, fogColor: 0xd8e8f2, fogDensity: 0.009,
        exposure: 1.12, beamOpacity: 0.05,
        sunPos: new THREE.Vector3(2, 24, 8),
      },
      tarde: {
        sunColor: 0xffe090, sunIntensity: 2.1,
        hemiSky: 0xe8d8c0, hemiGround: 0x4c3a24, hemiIntensity: 0.65,
        bgColor: 0xd8c090, fogColor: 0xd8b870, fogDensity: 0.014,
        exposure: 1.08, beamOpacity: 0.1,
        sunPos: new THREE.Vector3(20, 10, 10),
      },
      nublado: {
        sunColor: 0xd0d8e0, sunIntensity: 0.9,
        hemiSky: 0xb8c8d8, hemiGround: 0x4a4845, hemiIntensity: 0.55,
        bgColor: 0xa8b8c8, fogColor: 0xa8b8c8, fogDensity: 0.022,
        exposure: 0.92, beamOpacity: 0.0,
        sunPos: new THREE.Vector3(8, 20, 10),
      },
      chuva: {
        sunColor: 0x9090a8, sunIntensity: 0.55,
        hemiSky: 0x8898a8, hemiGround: 0x3c3c40, hemiIntensity: 0.4,
        bgColor: 0x7888a0, fogColor: 0x7080a0, fogDensity: 0.03,
        exposure: 0.82, beamOpacity: 0.0,
        sunPos: new THREE.Vector3(5, 18, 8),
      },
      crepusculo: {
        sunColor: 0xff6a28, sunIntensity: 0.8,
        hemiSky: 0xf04020, hemiGround: 0x28183a, hemiIntensity: 0.35,
        bgColor: 0xc04030, fogColor: 0xb83820, fogDensity: 0.018,
        exposure: 1.0, beamOpacity: 0.14,
        sunPos: new THREE.Vector3(-22, 3, 10),
      },
      noite: {
        sunColor: 0x1a2a4a, sunIntensity: 0.0,
        hemiSky: 0x0a1428, hemiGround: 0x08100e, hemiIntensity: 0.18,
        bgColor: 0x08101e, fogColor: 0x06100c, fogDensity: 0.028,
        exposure: 0.65, beamOpacity: 0.0,
        sunPos: new THREE.Vector3(0, 25, 0),
      },
    };

    this._initLights();
    this._initSunbeams();
    this.setProfile('manha');
  }

  _initLights() {
    this.hemi = new THREE.HemisphereLight(0xcee6f4, 0x4a3c2a, 0.72);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff4d6, 2.5);
    this.sun.position.set(14, 14, 13);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 70;
    this.sun.shadow.camera.left = -24;
    this.sun.shadow.camera.right = 24;
    this.sun.shadow.camera.top = 24;
    this.sun.shadow.camera.bottom = -24;
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun);

    // Virtual Flashlight
    this.flashlight = new THREE.SpotLight(0xfff4e0, 0, 26, Math.PI / 5.5, 0.45, 1.4);
    this.flashlightTarget = new THREE.Object3D();
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlightTarget);
    this.flashlight.position.set(0.18, -0.15, 0);
    this.flashlightTarget.position.set(0, -0.1, -6);
    this.flashlight.target = this.flashlightTarget;
    this.scene.add(this.camera);
  }

  /**
   * AE-12: Sunbeams are Sprites with radial canvas texture — no cylinder geometry.
   */
  _initSunbeams() {
    // Build a soft radial gradient sprite texture
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const gr = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    gr.addColorStop(0, 'rgba(255, 240, 180, 0.9)');
    gr.addColorStop(0.4, 'rgba(255, 232, 160, 0.4)');
    gr.addColorStop(1, 'rgba(255, 232, 160, 0)');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, size, size);
    this.beamTex = new THREE.CanvasTexture(canvas);

    this.beamMat = new THREE.SpriteMaterial({
      map: this.beamTex,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    // Window shaft sprite placements [x, y, z, scaleX, scaleY]
    const placements = [
      [0, 3.8, 3.5, 2.2, 5.5],
      [0, 3.8, -1.5, 1.8, 5.0],
      [9.5, 2.0, 4.0, 1.5, 4.0],
      [9.5, 2.0, -4.0, 1.5, 4.0],
      [0, 2.0, 7.8, 2.0, 3.5],
    ];
    for (const [x, y, z, sx, sy] of placements) {
      const sprite = new THREE.Sprite(this.beamMat);
      sprite.position.set(x, y, z);
      sprite.scale.set(sx, sy, 1);
      this.scene.add(sprite);
      this.sunbeams.push(sprite);
    }
  }

  /**
   * Transition to a named profile with smooth lerp over 1.5 seconds.
   */
  setProfile(name) {
    const p = this.profiles[name];
    if (!p) return;
    this._prevProfileSnap = this._currentProfile
      ? { ...this._currentProfile }
      : { ...p };
    this._currentProfile = p;
    this._targetProfile = p;
    this._lerpT = 0;
    // Immediate background + fog color start
    if (!this.scene.background) this.scene.background = new THREE.Color(p.bgColor);
    if (!this.scene.fog) this.scene.fog = new THREE.FogExp2(p.fogColor, p.fogDensity);
  }

  /** Legacy API for UIManager slider compat */
  setSunTime(t) {
    const idx = Math.floor(t * 7.99);
    const names = ['noite', 'amanhecer', 'manha', 'manha', 'meiodia', 'tarde', 'crepusculo', 'noite'];
    this.setProfile(names[Math.max(0, Math.min(7, idx))]);
  }

  setFlashlight(on) {
    this.flashlightOn = Boolean(on);
    this.flashlight.intensity = this.flashlightOn ? 42 : 0;
  }

  setShadowQuality(level) {
    const size = level === 'low' ? 512 : level === 'balanced' ? 1024 : 2048;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      if (this.sun.shadow.map) {
        this.sun.shadow.map.dispose();
        this.sun.shadow.map = null;
      }
    }
  }

  update(dt) {
    if (this._lerpT >= 1 || !this._targetProfile) return;
    this._lerpT = Math.min(1, this._lerpT + dt / this._lerpDuration);
    const k = this._lerpT;
    const prev = this._prevProfileSnap;
    const tgt = this._targetProfile;

    // Lerp light values
    this.sun.intensity = THREE.MathUtils.lerp(prev.sunIntensity, tgt.sunIntensity, k);
    this.hemi.intensity = THREE.MathUtils.lerp(prev.hemiIntensity, tgt.hemiIntensity, k);
    this.renderer?.setToneMappingExposure?.(
      THREE.MathUtils.lerp(prev.exposure, tgt.exposure, k)
    );

    const sc = new THREE.Color(prev.sunColor).lerp(new THREE.Color(tgt.sunColor), k);
    this.sun.color.copy(sc);
    this.hemi.color.copy(new THREE.Color(prev.hemiSky).lerp(new THREE.Color(tgt.hemiSky), k));
    this.hemi.groundColor.copy(
      new THREE.Color(prev.hemiGround).lerp(new THREE.Color(tgt.hemiGround), k)
    );

    const bgC = new THREE.Color(prev.bgColor).lerp(new THREE.Color(tgt.bgColor), k);
    this.scene.background = bgC;
    if (this.scene.fog) {
      this.scene.fog.color.copy(
        new THREE.Color(prev.fogColor).lerp(new THREE.Color(tgt.fogColor), k)
      );
      this.scene.fog.density = THREE.MathUtils.lerp(prev.fogDensity, tgt.fogDensity, k);
    }

    // Sun position lerp
    const pPos = prev.sunPos || new THREE.Vector3(14, 14, 13);
    const tPos = tgt.sunPos;
    this.sun.position.lerpVectors(pPos, tPos, k);

    // Beam opacity
    const bo = THREE.MathUtils.lerp(prev.beamOpacity ?? 0.08, tgt.beamOpacity, k);
    this.beamMat.opacity = bo;
  }

  /** Call once from SceneManager so update can lerp exposure on renderer */
  setRenderer(renderer) {
    this.renderer = renderer;
  }

  dispose() {
    this.beamMat.dispose();
    this.beamTex.dispose();
    for (const b of this.sunbeams) {
      this.scene.remove(b);
    }
  }
}
