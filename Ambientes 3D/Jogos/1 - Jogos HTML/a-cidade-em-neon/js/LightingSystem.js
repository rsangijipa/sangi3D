import * as THREE from 'three';

/**
 * LightingSystem — Night/twilight/dawn atmospheric cycle, streetlamps,
 * directional moon/sun rim light, and fog depth.
 */
export class LightingSystem {
  constructor(scene, urban) {
    this.scene = scene;
    this.urban = urban;

    this.hemi = new THREE.HemisphereLight(0x3a4a6b, 0x16181f, 0.72);
    this.scene.add(this.hemi);

    this.moon = new THREE.DirectionalLight(0x88b2e8, 0.85);
    this.moon.position.set(12, 22, -10);
    this.moon.castShadow = true;
    this.moon.shadow.mapSize.set(1024, 1024);
    this.moon.shadow.camera.near = 2;
    this.moon.shadow.camera.far = 65;
    this.moon.shadow.camera.left = -24;
    this.moon.shadow.camera.right = 24;
    this.moon.shadow.camera.top = 24;
    this.moon.shadow.camera.bottom = -24;
    this.scene.add(this.moon);

    this.setTimeOfDay('night');
  }

  /**
   * 'dusk' | 'night' | 'late' | 'dawn'
   */
  setTimeOfDay(tod) {
    const presets = {
      dusk: { sky: 0x262944, hemi: 0.95, moon: 1.15, moonCol: 0xffa675, lamps: 0.85, fog: 0.02 },
      night: { sky: 0x0b0f19, hemi: 0.65, moon: 0.82, moonCol: 0x8cb4eb, lamps: 1.0, fog: 0.024 },
      late: { sky: 0x06080f, hemi: 0.42, moon: 0.55, moonCol: 0x6b8ec7, lamps: 0.75, fog: 0.028 },
      dawn: { sky: 0x3b4863, hemi: 1.2, moon: 1.45, moonCol: 0xffd1a8, lamps: 0.35, fog: 0.018 },
    };
    const p = presets[tod] || presets.night;
    const col = new THREE.Color(p.sky);
    this.scene.background = col;
    if (this.scene.fog) {
      this.scene.fog.color.copy(col);
      this.scene.fog.density = p.fog;
    }
    this.hemi.intensity = p.hemi;
    this.moon.intensity = p.moon;
    this.moon.color.setHex(p.moonCol);

    for (const l of this.urban.streetLamps) {
      l.light.intensity = 14 * p.lamps;
      l.mat.emissiveIntensity = 1.5 * p.lamps;
    }
  }
}
