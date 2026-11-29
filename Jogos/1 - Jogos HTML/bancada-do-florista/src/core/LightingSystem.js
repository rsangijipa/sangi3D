import * as THREE from 'three';
import { LIGHT_PRESETS } from '../data/catalog.js';

// Sistema de iluminação cinematográfica e naturalista com 8 presets e controles manuais.
export class LightingSystem {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.presetId = 'morning';

    this.hemi = new THREE.HemisphereLight('#dce6df', '#8b735a', 0.72);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight('#fff1d9', 2.3);
    this.sun.position.set(-4.5, 6.2, 4.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 0.5;
    this.sun.shadow.camera.far = 22;
    const d = 4.6;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun);

    // Luz de preenchimento suave pela janela
    this.fillLight = new THREE.DirectionalLight('#e3ede7', 0.55);
    this.fillLight.position.set(4.5, 3.2, -2.5);
    this.scene.add(this.fillLight);

    // Luzes de estúdio fotográfico (softbox + recorte)
    this.studioSoftbox = new THREE.SpotLight('#fffaf0', 0, 10, Math.PI / 4, 0.65, 1.2);
    this.studioSoftbox.position.set(1.8, 2.8, 2.2);
    this.studioSoftbox.target.position.set(0, 1.25, 0.25);
    this.scene.add(this.studioSoftbox, this.studioSoftbox.target);

    this.studioRim = new THREE.PointLight('#ffe8cb', 0, 7, 1.5);
    this.studioRim.position.set(-1.1, 2.2, -0.9);
    this.scene.add(this.studioRim);

    this.applyPreset('morning');
  }

  applyPreset(id) {
    const p = LIGHT_PRESETS.find((x) => x.id === id) || LIGHT_PRESETS[0];
    this.presetId = p.id;
    this.sun.position.set(...p.sunPos);
    this.sun.color.set(p.sunColor);
    this.sun.intensity = p.sunIntensity;
    this.hemi.color.set(p.ambColor);
    this.hemi.intensity = p.ambIntensity;
    this.renderer.toneMappingExposure = p.exposure;
    this.scene.background = new THREE.Color(p.bg);
    if (this.scene.fog) {
      this.scene.fog.color.set(p.bg);
    }

    const isStudio = p.id === 'studio_editorial' || p.id === 'catalog_white' || p.id === 'dark_bg';
    this.studioSoftbox.intensity = isStudio ? 3.2 : 0;
    this.studioRim.intensity = isStudio ? 1.8 : 0;
  }

  setExposure(val) {
    this.renderer.toneMappingExposure = Math.max(0.5, Math.min(1.8, val));
  }

  setStudioLights({ softbox = 3.2, rim = 1.8 } = {}) {
    this.studioSoftbox.intensity = softbox;
    this.studioRim.intensity = rim;
  }

  setShadowQuality(enabled, size) {
    this.sun.castShadow = enabled;
    if (this.sun.shadow.mapSize.width !== size) {
      this.sun.shadow.mapSize.set(size, size);
      if (this.sun.shadow.map) {
        this.sun.shadow.map.dispose();
        this.sun.shadow.map = null;
      }
    }
  }
}
