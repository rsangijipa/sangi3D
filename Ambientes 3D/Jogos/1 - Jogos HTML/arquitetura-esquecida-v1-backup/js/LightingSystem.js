import * as THREE from 'three';

/**
 * LightingSystem — Natural solar cycle, shadow-casting sun, atmospheric fog,
 * volumetric-style window sunbeams, and camera-attached virtual flashlight.
 */
export class LightingSystem {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.sunTime = 0.25; // 0=morning, 0.5=noon, 0.8=golden hour, 1=twilight
    this.flashlightOn = false;
    this.sunbeams = [];

    this._initLights();
    this._initSunbeams();
    this.setSunTime(this.sunTime);
  }

  _initLights() {
    this.hemi = new THREE.HemisphereLight(0xdce8f2, 0x4b4238, 0.72);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.5);
    this.sun.position.set(16, 20, 14);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 65;
    this.sun.shadow.camera.left = -22;
    this.sun.shadow.camera.right = 22;
    this.sun.shadow.camera.top = 22;
    this.sun.shadow.camera.bottom = -22;
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun);

    // Virtual Flashlight attached to camera
    this.flashlight = new THREE.SpotLight(0xfff4e0, 0, 24, Math.PI / 5.5, 0.45, 1.4);
    this.flashlightTarget = new THREE.Object3D();
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlightTarget);
    this.flashlight.position.set(0.18, -0.15, 0);
    this.flashlightTarget.position.set(0, -0.1, -6);
    this.flashlight.target = this.flashlightTarget;
    this.scene.add(this.camera);
  }

  _initSunbeams() {
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe8be,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.beamMat = beamMat;

    const beamGeo = new THREE.CylinderGeometry(0.45, 1.7, 9.5, 16, 1, true);
    const placements = [
      // Skylight shafts into lobby
      [0, 5.4, 3.5, 0.15, -0.25],
      [0, 5.4, -1.5, 0.15, -0.25],
      // East corridor window shafts
      [9.5, 2.2, 4.0, 0.0, 0.65],
      [9.5, 2.2, -4.0, 0.0, 0.65],
      // Facade entrance shaft
      [0, 2.2, 7.8, -0.55, 0.0],
    ];
    for (const [x, y, z, rx, rz] of placements) {
      const m = new THREE.Mesh(beamGeo, beamMat);
      m.position.set(x, y, z);
      m.rotation.set(rx, 0, rz);
      this.scene.add(m);
      this.sunbeams.push(m);
    }
  }

  setSunTime(t) {
    this.sunTime = Math.max(0, Math.min(1, t));
    const angle = THREE.MathUtils.lerp(0.35, 2.75, this.sunTime);
    const elev = Math.sin(angle) * 22 + 4;
    const horiz = Math.cos(angle) * 24;
    this.sun.position.set(horiz, elev, 13);

    // Sky & fog interpolation
    const morning = new THREE.Color(0xcbd9e2);
    const noon = new THREE.Color(0xdbe8f0);
    const dusk = new THREE.Color(0x283244);
    const warm = new THREE.Color(0xffd7a3);

    let skyColor;
    if (this.sunTime < 0.5) {
      skyColor = morning.clone().lerp(noon, this.sunTime * 2);
      this.sun.color.setHex(0xfff1d6).lerp(new THREE.Color(0xffffff), this.sunTime * 2);
      this.sun.intensity = THREE.MathUtils.lerp(2.2, 2.9, this.sunTime * 2);
      this.hemi.intensity = THREE.MathUtils.lerp(0.68, 0.88, this.sunTime * 2);
    } else {
      const k = (this.sunTime - 0.5) * 2;
      skyColor = noon.clone().lerp(dusk, k);
      this.sun.color.copy(new THREE.Color(0xffffff)).lerp(warm, k);
      this.sun.intensity = THREE.MathUtils.lerp(2.9, 0.55, k);
      this.hemi.intensity = THREE.MathUtils.lerp(0.88, 0.3, k);
    }
    this.scene.background = skyColor;
    if (this.scene.fog) this.scene.fog.color.copy(skyColor);
    this.beamMat.opacity = this.sunTime > 0.85 ? 0.02 : 0.08;
  }

  setFlashlight(on) {
    this.flashlightOn = Boolean(on);
    this.flashlight.intensity = this.flashlightOn ? 38 : 0;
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

  dispose() {
    this.beamMat.dispose();
    for (const b of this.sunbeams) b.geometry.dispose();
  }
}
