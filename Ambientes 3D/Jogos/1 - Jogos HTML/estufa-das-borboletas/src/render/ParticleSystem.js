/**
 * Sistema de partículas ambientais otimizado com pools fixos:
 * Pólen/poeira iluminada, gotas de chuva, névoa de irrigação e pétalas em queda.
 */

import * as THREE from 'three';

const NIVEL = (typeof window !== 'undefined' && window.S3D && window.S3D.nivel) || 'alto';

export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.qualityScale = 1.0;

    // 1. Pólen e poeira suspensa dentro da estufa
    this.pollenCount = NIVEL === 'ultra' ? 520 : 160;
    this.pollenGeo = new THREE.BufferGeometry();
    this.pollenPos = new Float32Array(this.pollenCount * 3);
    this.pollenSeed = new Float32Array(this.pollenCount);
    for (let i = 0; i < this.pollenCount; i++) {
      this.pollenPos[i * 3] = (Math.random() - 0.5) * 9.5;
      this.pollenPos[i * 3 + 1] = 0.5 + Math.random() * 3.4;
      this.pollenPos[i * 3 + 2] = (Math.random() - 0.5) * 9.5;
      this.pollenSeed[i] = Math.random() * 100;
    }
    this.pollenGeo.setAttribute('position', new THREE.BufferAttribute(this.pollenPos, 3));
    this.pollenMat = new THREE.PointsMaterial({
      color: 0xf6e6a6,
      size: 0.042,
      transparent: true,
      opacity: 0.55,
      depthWrite: false
    });
    this.pollenPoints = new THREE.Points(this.pollenGeo, this.pollenMat);
    this.scene.add(this.pollenPoints);

    // 2. Chuva externa e respingos
    this.rainCount = NIVEL === 'ultra' ? 1100 : 320;
    this.rainGeo = new THREE.BufferGeometry();
    this.rainPos = new Float32Array(this.rainCount * 3);
    for (let i = 0; i < this.rainCount; i++) {
      this.rainPos[i * 3] = (Math.random() - 0.5) * 24;
      this.rainPos[i * 3 + 1] = Math.random() * 10;
      this.rainPos[i * 3 + 2] = (Math.random() - 0.5) * 24;
    }
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rainMat = new THREE.PointsMaterial({
      color: 0xcbe4eb,
      size: 0.075,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    this.rainPoints = new THREE.Points(this.rainGeo, this.rainMat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);

    // 3. Névoa de irrigação (ativa quando irrigationActive === true)
    this.mistCount = NIVEL === 'ultra' ? 360 : 120;
    this.mistGeo = new THREE.BufferGeometry();
    this.mistPos = new Float32Array(this.mistCount * 3);
    for (let i = 0; i < this.mistCount; i++) {
      this.mistPos[i * 3] = (i % 2 === 0 ? -2.8 : 2.8) + (Math.random() - 0.5) * 1.8;
      this.mistPos[i * 3 + 1] = 1.0 + Math.random() * 2.1;
      this.mistPos[i * 3 + 2] = -2.65 + (i % 3) * 2.5 + (Math.random() - 0.5) * 1.4;
    }
    this.mistGeo.setAttribute('position', new THREE.BufferAttribute(this.mistPos, 3));
    this.mistMat = new THREE.PointsMaterial({
      color: 0xe4f5f6,
      size: 0.09,
      transparent: true,
      opacity: 0.35,
      depthWrite: false
    });
    this.mistPoints = new THREE.Points(this.mistGeo, this.mistMat);
    this.mistPoints.visible = false;
    this.scene.add(this.mistPoints);
  }

  setQualityScale(scale) {
    this.qualityScale = scale;
    this.pollenGeo.setDrawRange(0, Math.floor(this.pollenCount * scale));
    this.rainGeo.setDrawRange(0, Math.floor(this.rainCount * scale));
    this.mistGeo.setDrawRange(0, Math.floor(this.mistCount * scale));
  }

  update(dt, time, env) {
    // Pólen e poeira suspensa
    const activePollen = Math.floor(this.pollenCount * this.qualityScale);
    for (let i = 0; i < activePollen; i++) {
      const idx = i * 3;
      const s = this.pollenSeed[i];
      this.pollenPos[idx] += Math.sin(time * 0.6 + s) * dt * 0.06 + env.wind * dt * 0.04;
      this.pollenPos[idx + 1] += Math.cos(time * 0.45 + s) * dt * 0.035;
      this.pollenPos[idx + 2] += Math.cos(time * 0.5 + s) * dt * 0.05;
      if (this.pollenPos[idx] > 4.9) this.pollenPos[idx] = -4.9;
      if (this.pollenPos[idx] < -4.9) this.pollenPos[idx] = 4.9;
      if (this.pollenPos[idx + 1] > 4.0) this.pollenPos[idx + 1] = 0.6;
      if (this.pollenPos[idx + 1] < 0.45) this.pollenPos[idx + 1] = 3.8;
    }
    this.pollenGeo.attributes.position.needsUpdate = true;
    this.pollenMat.opacity = 0.25 + env.luminosity * 0.42;

    // Chuva
    const rainStrength = env.weather === 'tropical_rain' ? 1.0 : env.weather === 'light_rain' ? 0.45 : 0;
    this.rainPoints.visible = rainStrength > 0.01;
    if (this.rainPoints.visible) {
      this.rainMat.opacity = 0.3 + rainStrength * 0.4;
      const activeRain = Math.floor(this.rainCount * this.qualityScale);
      const speed = 7.5 + rainStrength * 4.5;
      for (let i = 0; i < activeRain; i++) {
        const idx = i * 3;
        this.rainPos[idx + 1] -= speed * dt;
        this.rainPos[idx] += env.wind * 1.4 * dt;
        if (this.rainPos[idx + 1] < 0) {
          this.rainPos[idx + 1] = 9.5;
          this.rainPos[idx] = (Math.random() - 0.5) * 24;
          // Mantém gotas fora do interior da estufa
          if (Math.abs(this.rainPos[idx]) < 5.6 && Math.abs(this.rainPos[idx + 2]) < 5.8) {
            this.rainPos[idx] += this.rainPos[idx] >= 0 ? 6.2 : -6.2;
          }
        }
      }
      this.rainGeo.attributes.position.needsUpdate = true;
    }

    // Irrigação por microaspersão
    this.mistPoints.visible = Boolean(env.irrigationActive);
    if (this.mistPoints.visible) {
      const activeMist = Math.floor(this.mistCount * this.qualityScale);
      for (let i = 0; i < activeMist; i++) {
        const idx = i * 3;
        this.mistPos[idx + 1] -= dt * 0.95;
        this.mistPos[idx] += Math.sin(time * 2 + i) * dt * 0.18;
        if (this.mistPos[idx + 1] < 0.72) {
          this.mistPos[idx + 1] = 3.05;
        }
      }
      this.mistGeo.attributes.position.needsUpdate = true;
    }
  }

  dispose() {
    this.pollenGeo.dispose();
    this.pollenMat.dispose();
    this.rainGeo.dispose();
    this.rainMat.dispose();
    this.mistGeo.dispose();
    this.mistMat.dispose();
  }
}
