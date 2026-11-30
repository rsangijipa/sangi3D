import * as THREE from 'three';

/**
 * WeatherSystem — Light rain streaks and rising street steam vents.
 */
export class WeatherSystem {
  constructor(scene, steamVents = []) {
    this.scene = scene;
    this.steamVents = steamVents;
    this.rainIntensity = 0.45;
    this.steamEnabled = true;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
    this.time = 0;

    this._initRain();
    this._initSteam();
  }

  _initRain() {
    this.rainCount = 650;
    const pos = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      const x = (Math.random() - 0.5) * 14;
      const y = Math.random() * 14;
      const z = (Math.random() - 0.5) * 48;
      pos[i * 6] = x;
      pos[i * 6 + 1] = y;
      pos[i * 6 + 2] = z;
      pos[i * 6 + 3] = x - 0.04;
      pos[i * 6 + 4] = y - 0.42;
      pos[i * 6 + 5] = z;
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xaad4ff,
      transparent: true,
      opacity: 0.28,
    });
    this.rainLines = new THREE.LineSegments(this.rainGeo, this.rainMat);
    this.scene.add(this.rainLines);
  }

  _initSteam() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(225, 235, 245, 0.32)');
    g.addColorStop(1, 'rgba(225, 235, 245, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);

    this.steamTex = new THREE.CanvasTexture(c);
    this.steamMat = new THREE.SpriteMaterial({
      map: this.steamTex,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });

    this.steamPuffs = [];
    for (const v of this.steamVents) {
      for (let i = 0; i < 4; i++) {
        const sp = new THREE.Sprite(this.steamMat);
        sp.position.copy(v);
        sp.userData = { origin: v.clone(), phase: i * 1.5 + Math.random() };
        this.scene.add(sp);
        this.steamPuffs.push(sp);
      }
    }
  }

  setRain(val) {
    this.rainIntensity = Math.max(0, Math.min(1, val));
    this.rainLines.visible = this.rainIntensity > 0.02;
    this.rainMat.opacity = 0.08 + this.rainIntensity * 0.28;
    const activeVerts = Math.floor(this.rainCount * this.rainIntensity) * 2;
    this.rainGeo.setDrawRange(0, activeVerts);
  }

  setSteam(on) {
    this.steamEnabled = Boolean(on);
    for (const p of this.steamPuffs) p.visible = this.steamEnabled;
  }

  setReducedMotion(val) {
    this.reducedMotion = Boolean(val);
  }

  update(dt) {
    if (this.reducedMotion) return;
    this.time += dt;

    if (this.rainLines.visible) {
      const pos = this.rainGeo.attributes.position.array;
      const drop = 14.5 * dt;
      const active = Math.floor(this.rainCount * this.rainIntensity);
      for (let i = 0; i < active; i++) {
        const idx = i * 6;
        pos[idx + 1] -= drop;
        pos[idx + 4] -= drop;
        if (pos[idx + 1] < 0.1) {
          const ny = 13.5 + Math.random() * 2;
          pos[idx + 1] = ny;
          pos[idx + 4] = ny - 0.42;
        }
      }
      this.rainGeo.attributes.position.needsUpdate = true;
    }

    if (this.steamEnabled) {
      for (const p of this.steamPuffs) {
        const cycle = (this.time * 0.42 + p.userData.phase) % 1;
        const o = p.userData.origin;
        p.position.set(
          o.x + Math.sin(this.time + p.userData.phase) * 0.18,
          o.y + cycle * 2.2,
          o.z + Math.cos(this.time * 0.8 + p.userData.phase) * 0.15
        );
        const s = 0.5 + cycle * 1.4;
        p.scale.set(s, s, 1);
      }
    }
  }

  dispose() {
    this.rainGeo.dispose();
    this.rainMat.dispose();
    this.steamTex.dispose();
    this.steamMat.dispose();
  }
}
