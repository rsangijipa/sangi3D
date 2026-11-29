import * as THREE from 'three';
import { WORKBENCH_Y } from './FloristWorld.js';

// Sistema de água dinâmica (menisco, ondulações na inserção/remoção de hastes,
// deslocamento de nível) + modo opcional de conservação floral educativa.
export class WaterSystem {
  constructor(scene) {
    this.scene = scene;
    this.fillLevel = 0.65; // 0..1 do recipiente
    this.freshness = 1.0;  // 0..1 qualidade da água
    this.temperature = 19; // °C
    this.conservationEnabled = false;

    this._rippleAmp = 0;
    this._rippleTime = 0;

    const geo = new THREE.CircleGeometry(0.12, 24);
    const mat = new THREE.MeshPhysicalMaterial({
      color: '#b8e0e2',
      roughness: 0.06,
      metalness: 0.0,
      transmission: 0.85,
      thickness: 0.06,
      ior: 1.333,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    this.surfaceMesh = new THREE.Mesh(geo, mat);
    this.surfaceMesh.rotation.x = -Math.PI / 2;
    this.surfaceMesh.visible = false;
    this.scene.add(this.surfaceMesh);
  }

  triggerRipple(strength = 0.012) {
    this._rippleAmp = Math.min(0.025, this._rippleAmp + strength);
    this._rippleTime = 0;
  }

  setFillLevel(level) {
    this.fillLevel = Math.max(0, Math.min(1, level));
    this.triggerRipple(0.01);
  }

  refreshWater() {
    this.freshness = 1.0;
    this.fillLevel = Math.max(0.68, this.fillLevel);
    this.triggerRipple(0.015);
  }

  update(dt, time, containerDef, containerScale = 1, entities = []) {
    const showWater = Boolean(containerDef?.hasWater && this.fillLevel > 0.05);
    this.surfaceMesh.visible = showWater;

    if (showWater) {
      // Deslocamento sutil de volume proporcional às hastes submersas
      const stemDisplacement = Math.min(0.14, entities.length * 0.004);
      const effectiveLevel = Math.min(0.92, this.fillLevel + stemDisplacement);
      const h = containerDef.height * containerScale;
      const r = containerDef.radius * containerScale * (containerDef.tipo === 'bottle' ? 0.85 : 0.88);
      const waterY = WORKBENCH_Y + 0.02 + effectiveLevel * (h - 0.04);

      this.surfaceMesh.position.set(0, waterY, 0.22);
      this.surfaceMesh.scale.setScalar(r / 0.12);

      // Cor sutilmente alterada se a água perder frescor no modo conservação
      const tint = new THREE.Color('#b8e0e2').lerp(new THREE.Color('#8ea885'), (1 - this.freshness) * 0.55);
      this.surfaceMesh.material.color.copy(tint);

      if (this._rippleAmp > 0.0004) {
        this._rippleTime += dt * 10;
        this._rippleAmp *= Math.pow(0.18, dt);
        this.surfaceMesh.position.y += Math.sin(this._rippleTime) * this._rippleAmp;
      }
    }

    // Simulação educativa simplificada de hidratação (somente quando ativada!)
    if (this.conservationEnabled && entities.length) {
      this.freshness = Math.max(0.2, this.freshness - dt * 0.0025);
      const hasWater = showWater && this.fillLevel > 0.12;
      const tempFactor = Math.max(0.5, 1 + (this.temperature - 18) * 0.04);

      for (const e of entities) {
        if (e.def.hydrationRate >= 0.99) continue; // Secos não murcham
        if (hasWater) {
          const absorb = e.cut ? 0.022 : 0.011;
          const leafPenalty = e.leavesStripped ? 1.0 : 0.72;
          e.hydration = Math.min(1.0, e.hydration + dt * absorb * this.freshness * leafPenalty);
        } else {
          const loss = (1 - e.def.hydrationRate * 0.65) * 0.009 * tempFactor;
          e.hydration = Math.max(0.15, e.hydration - dt * loss);
        }
      }
    }
  }

  dispose() {
    this.surfaceMesh.geometry.dispose();
    this.surfaceMesh.material.dispose();
  }
}
