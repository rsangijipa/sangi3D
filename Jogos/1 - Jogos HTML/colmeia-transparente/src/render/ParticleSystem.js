/**
 * ParticleSystem.js — Pooled particles for suspended pollen, collection bursts,
 * rain drops, wind-blown leaves, and waggle-dance communication rings.
 */
import * as THREE from 'three';

export class ParticleSystem {
  constructor(scene, scale = 1.0) {
    this.scene = scene;
    this.scale = scale;

    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,244,195,1)');
    g.addColorStop(0.45, 'rgba(255,212,110,0.45)');
    g.addColorStop(1, 'rgba(255,200,90,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    this.spriteTex = new THREE.CanvasTexture(c);

    // 1. Pollen & atmospheric motes
    this.NP = Math.round(240 * scale);
    this.pPos = new Float32Array(this.NP * 3);
    this.pSeed = new Float32Array(this.NP);
    for (let i = 0; i < this.NP; i++) {
      this.pPos[i * 3] = (Math.random() - 0.5) * 14;
      this.pPos[i * 3 + 1] = 0.2 + Math.random() * 2.8;
      this.pPos[i * 3 + 2] = (Math.random() - 0.5) * 10;
      this.pSeed[i] = Math.random() * 100;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    this.pollenPoints = new THREE.Points(pGeo, new THREE.PointsMaterial({
      map: this.spriteTex, size: 0.06, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe8a6, opacity: 0.65,
    }));
    this.pollenPoints.frustumCulled = false;
    scene.add(this.pollenPoints);

    // 2. Rain drops
    this.NR = Math.round(450 * scale);
    this.rPos = new Float32Array(this.NR * 3);
    for (let i = 0; i < this.NR; i++) {
      this.rPos[i * 3] = (Math.random() - 0.5) * 16;
      this.rPos[i * 3 + 1] = Math.random() * 7;
      this.rPos[i * 3 + 2] = (Math.random() - 0.5) * 12;
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.BufferAttribute(this.rPos, 3));
    this.rainPoints = new THREE.Points(rGeo, new THREE.PointsMaterial({
      color: 0xc8e0f0, size: 0.045, transparent: true, opacity: 0.55, depthWrite: false,
    }));
    this.rainPoints.visible = false;
    this.rainPoints.frustumCulled = false;
    scene.add(this.rainPoints);

    // 3. Burst pool (harvest / pollen / dance)
    this.NB = 64;
    this.bPos = new Float32Array(this.NB * 3);
    this.bVel = new Float32Array(this.NB * 3);
    this.burstLife = 0;
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.BufferAttribute(this.bPos, 3));
    this.burstMat = new THREE.PointsMaterial({
      map: this.spriteTex, size: 0.11, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffc440, opacity: 0,
    });
    this.burstPoints = new THREE.Points(bGeo, this.burstMat);
    this.burstPoints.frustumCulled = false;
    scene.add(this.burstPoints);
  }

  triggerBurst(x, y, z, color = 0xffc440) {
    this.burstMat.color.setHex(color);
    for (let i = 0; i < this.NB; i++) {
      this.bPos[i * 3] = x;
      this.bPos[i * 3 + 1] = y;
      this.bPos[i * 3 + 2] = z;
      const a = Math.random() * Math.PI * 2;
      const sp = 0.4 + Math.random() * 1.1;
      this.bVel[i * 3] = Math.cos(a) * sp;
      this.bVel[i * 3 + 1] = 0.8 + Math.random() * 1.4;
      this.bVel[i * 3 + 2] = Math.sin(a) * sp;
    }
    this.burstPoints.geometry.attributes.position.needsUpdate = true;
    this.burstLife = 1.3;
  }

  update(dt, state, time, paused) {
    if (paused) return;
    const wind = state.windSpeed || 0.8;
    const wx = Math.cos(state.windAngle || 0) * wind * 0.15;
    const wz = Math.sin(state.windAngle || 0) * wind * 0.15;

    // Pollen motes
    const pa = this.pollenPoints.geometry.attributes.position;
    for (let i = 0; i < this.NP; i++) {
      const s = this.pSeed[i];
      pa.array[i * 3] += (Math.sin(time * 0.4 + s) * 0.06 + wx) * dt;
      pa.array[i * 3 + 1] += Math.cos(time * 0.5 + s) * 0.05 * dt;
      pa.array[i * 3 + 2] += wz * dt;
      if (pa.array[i * 3] > 7) pa.array[i * 3] = -7;
      if (pa.array[i * 3] < -7) pa.array[i * 3] = 7;
    }
    pa.needsUpdate = true;

    // Rain
    const isRain = state.weather === 'light_rain' || state.weather === 'heavy_rain';
    this.rainPoints.visible = isRain;
    if (isRain) {
      const speed = state.weather === 'heavy_rain' ? 9.5 : 5.5;
      const ra = this.rainPoints.geometry.attributes.position;
      for (let i = 0; i < this.NR; i++) {
        ra.array[i * 3] += wx * 1.5 * dt;
        ra.array[i * 3 + 1] -= speed * dt;
        if (ra.array[i * 3 + 1] < 0) {
          ra.array[i * 3 + 1] = 6.5 + Math.random();
          ra.array[i * 3] = (Math.random() - 0.5) * 16;
        }
      }
      ra.needsUpdate = true;
    }

    // Burst
    if (this.burstLife > 0) {
      this.burstLife -= dt;
      this.burstMat.opacity = Math.max(0, this.burstLife / 1.3);
      const ba = this.burstPoints.geometry.attributes.position;
      for (let i = 0; i < this.NB; i++) {
        this.bVel[i * 3 + 1] -= dt * 2.4;
        ba.array[i * 3] += this.bVel[i * 3] * dt;
        ba.array[i * 3 + 1] += this.bVel[i * 3 + 1] * dt;
        ba.array[i * 3 + 2] += this.bVel[i * 3 + 2] * dt;
      }
      ba.needsUpdate = true;
    }
  }

  getCount() {
    return this.NP + (this.rainPoints.visible ? this.NR : 0) + (this.burstLife > 0 ? this.NB : 0);
  }

  dispose() {
    this.spriteTex.dispose();
    this.pollenPoints.geometry.dispose();
    this.pollenPoints.material.dispose();
    this.rainPoints.geometry.dispose();
    this.rainPoints.material.dispose();
    this.burstPoints.geometry.dispose();
    this.burstPoints.material.dispose();
  }
}
