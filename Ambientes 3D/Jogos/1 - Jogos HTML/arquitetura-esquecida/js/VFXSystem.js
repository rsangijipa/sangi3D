import * as THREE from 'three';

/**
 * VFXSystem v2.0 — Delta-time-correct particles (AE-13), object pooling,
 * rain droplets, leaf particles, insect flickers, and sway animation.
 */
export class VFXSystem {
  constructor(scene, swayingMeshes = []) {
    this.scene = scene;
    this.swayingMeshes = swayingMeshes;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
    this.timeline = 0;
    this.time = 0;
    this.rainEnabled = false;
    this.quality = 'high';

    // Particle counts per quality
    this._limits = {
      dust: { low: 120, balanced: 260, high: 420 },
      rain: { low: 0, balanced: 50, high: 100 },
      leaves: { low: 0, balanced: 10, high: 20 },
      insects: { low: 0, balanced: 3, high: 5 },
    };

    this._initDust();
    this._initRain();
    this._initLeaves();
    this._initInsects();
  }

  /* ─── DUST ──────────────────────────────────────────────────────────────── */

  _initDust() {
    const canvas = document.createElement('canvas');
    canvas.width = 32; canvas.height = 32;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 16);
    g.addColorStop(0, 'rgba(255, 244, 214, 0.9)');
    g.addColorStop(1, 'rgba(255, 244, 214, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    this.dustTex = new THREE.CanvasTexture(canvas);

    const max = 420;
    this._dustMax = max;
    this.dustGeo = new THREE.BufferGeometry();
    const pos = new Float32Array(max * 3);
    this._dustSpeeds = new Float32Array(max * 2);
    for (let i = 0; i < max; i++) {
      pos[i * 3]     = (Math.random() - 0.5) * 22;
      pos[i * 3 + 1] = 0.4 + Math.random() * 7.8;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 20;
      this._dustSpeeds[i * 2]     = 0.3 + Math.random() * 0.8;
      this._dustSpeeds[i * 2 + 1] = Math.random() * Math.PI * 2;
    }
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dustMat = new THREE.PointsMaterial({
      map: this.dustTex, size: 0.09, transparent: true,
      opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(this.dustGeo, this.dustMat);
    this.scene.add(this.dustPoints);
  }

  _updateDust(dt) {
    const count = this._limits.dust[this.quality] ?? 420;
    this.dustGeo.setDrawRange(0, count);
    const pos = this.dustGeo.attributes.position.array;
    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      const spd = this._dustSpeeds[i * 2];
      const ph  = this._dustSpeeds[i * 2 + 1];
      // AE-13: all movement scaled by dt
      pos[idx]     += Math.sin(this.time * 0.45 * spd + ph) * 0.4 * dt;
      pos[idx + 1] += Math.cos(this.time * 0.35 * spd + ph) * 0.3 * dt;
      if (pos[idx + 1] > 8.4) pos[idx + 1] = 0.4;
    }
    this.dustGeo.attributes.position.needsUpdate = true;
  }

  /* ─── RAIN DROPLETS ─────────────────────────────────────────────────────── */

  _initRain() {
    const max = 100;
    this._rainMax = max;
    this.rainGeo = new THREE.BufferGeometry();
    const pos = new Float32Array(max * 3);
    this._rainVel = new Float32Array(max); // fall speed per droplet
    for (let i = 0; i < max; i++) {
      pos[i * 3]     = (Math.random() - 0.5) * 24;
      pos[i * 3 + 1] = 1 + Math.random() * 9;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 24;
      this._rainVel[i] = 6 + Math.random() * 4;
    }
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));

    const rainCanvas = document.createElement('canvas');
    rainCanvas.width = 4; rainCanvas.height = 32;
    const rc = rainCanvas.getContext('2d');
    const rg = rc.createLinearGradient(0, 0, 0, 32);
    rg.addColorStop(0, 'rgba(180,210,255,0)');
    rg.addColorStop(0.4, 'rgba(180,210,255,0.6)');
    rg.addColorStop(1, 'rgba(180,210,255,0)');
    rc.fillStyle = rg;
    rc.fillRect(0, 0, 4, 32);
    this.rainTex = new THREE.CanvasTexture(rainCanvas);

    this.rainMat = new THREE.PointsMaterial({
      map: this.rainTex, size: 0.32, transparent: true,
      opacity: 0.55, depthWrite: false, blending: THREE.NormalBlending,
      sizeAttenuation: true,
    });
    this.rainPoints = new THREE.Points(this.rainGeo, this.rainMat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);
  }

  _updateRain(dt) {
    if (!this.rainEnabled) return;
    const count = this._limits.rain[this.quality] ?? 0;
    if (count === 0) return;
    this.rainGeo.setDrawRange(0, count);
    const pos = this.rainGeo.attributes.position.array;
    for (let i = 0; i < count; i++) {
      pos[i * 3 + 1] -= this._rainVel[i] * dt;
      if (pos[i * 3 + 1] < -0.5) {
        pos[i * 3]     = (Math.random() - 0.5) * 24;
        pos[i * 3 + 1] = 9 + Math.random() * 2;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 24;
      }
    }
    this.rainGeo.attributes.position.needsUpdate = true;
  }

  /* ─── LEAF PARTICLES ────────────────────────────────────────────────────── */

  _initLeaves() {
    const max = 20;
    this._leafMax = max;
    this._leafMeshes = [];
    const geo = new THREE.PlaneGeometry(0.12, 0.09);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x4a6230,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this._leafData = [];
    for (let i = 0; i < max; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(
        (Math.random() - 0.5) * 20,
        2 + Math.random() * 5,
        (Math.random() - 0.5) * 20
      );
      mesh.visible = false;
      this.scene.add(mesh);
      this._leafMeshes.push(mesh);
      this._leafData.push({
        vy: -(0.4 + Math.random() * 0.6),
        vx: (Math.random() - 0.5) * 0.3,
        vz: (Math.random() - 0.5) * 0.3,
        rotSpd: (Math.random() - 0.5) * 2.0,
      });
    }
  }

  _updateLeaves(dt) {
    const count = this._limits.leaves[this.quality] ?? 0;
    for (let i = 0; i < this._leafMax; i++) {
      const mesh = this._leafMeshes[i];
      mesh.visible = i < count;
      if (!mesh.visible) continue;
      const d = this._leafData[i];
      mesh.position.x += d.vx * dt + Math.sin(this.time * 0.7 + i) * 0.08 * dt;
      mesh.position.y += d.vy * dt;
      mesh.position.z += d.vz * dt;
      mesh.rotation.z += d.rotSpd * dt;
      if (mesh.position.y < 0.1) {
        mesh.position.set(
          (Math.random() - 0.5) * 20,
          6 + Math.random() * 3,
          (Math.random() - 0.5) * 20
        );
      }
    }
  }

  /* ─── INSECT FLICKERS ───────────────────────────────────────────────────── */

  _initInsects() {
    const max = 5;
    this._insectMax = max;
    this._insectSprites = [];
    this._insectData = [];

    const insCanvas = document.createElement('canvas');
    insCanvas.width = 16; insCanvas.height = 16;
    const ic = insCanvas.getContext('2d');
    const ig = ic.createRadialGradient(8, 8, 1, 8, 8, 8);
    ig.addColorStop(0, 'rgba(255,255,180,1)');
    ig.addColorStop(1, 'rgba(255,255,180,0)');
    ic.fillStyle = ig;
    ic.fillRect(0, 0, 16, 16);
    this._insectTex = new THREE.CanvasTexture(insCanvas);
    this._insectMat = new THREE.SpriteMaterial({
      map: this._insectTex,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
    });

    // Window positions for insects
    const windowPos = [
      [9.5, 2.5, 4.0], [9.5, 2.5, -4.0], [0, 3.0, 7.8],
      [-9.5, 2.5, 3.0], [0, 5.5, -1.5],
    ];
    for (let i = 0; i < max; i++) {
      const sp = new THREE.Sprite(this._insectMat);
      sp.scale.set(0.08, 0.08, 1);
      const wp = windowPos[i % windowPos.length];
      sp.position.set(wp[0] + (Math.random() - 0.5) * 1.2, wp[1], wp[2] + (Math.random() - 0.5) * 0.6);
      sp.visible = false;
      this.scene.add(sp);
      this._insectSprites.push(sp);
      this._insectData.push({
        base: sp.position.clone(),
        phase: Math.random() * Math.PI * 2,
        speed: 1.4 + Math.random() * 1.2,
        flickerTimer: 0,
      });
    }
  }

  _updateInsects(dt) {
    const count = this._limits.insects[this.quality] ?? 0;
    for (let i = 0; i < this._insectMax; i++) {
      const sp = this._insectSprites[i];
      sp.visible = i < count;
      if (!sp.visible) continue;
      const d = this._insectData[i];
      d.flickerTimer += dt;
      sp.position.x = d.base.x + Math.sin(this.time * d.speed + d.phase) * 0.35;
      sp.position.y = d.base.y + Math.sin(this.time * d.speed * 1.3 + d.phase) * 0.18;
      sp.position.z = d.base.z + Math.cos(this.time * d.speed * 0.9 + d.phase) * 0.28;
      // Random flicker opacity
      this._insectMat.opacity = 0.3 + Math.random() * 0.65;
    }
  }

  /* ─── PUBLIC API ─────────────────────────────────────────────────────────── */

  setRain(enabled) {
    this.rainEnabled = Boolean(enabled);
    this.rainPoints.visible = this.rainEnabled;
  }

  setTimeline(t) {
    this.timeline = t;
    // Historical 1924 has much less suspended dust
    this.dustMat.opacity = THREE.MathUtils.lerp(0.58, 0.14, t);
  }

  setQuality(level) {
    this.quality = level;
  }

  setReducedMotion(val) {
    this.reducedMotion = Boolean(val);
  }

  update(dt) {
    if (this.reducedMotion) return;
    this.time += dt;

    this._updateDust(dt);
    this._updateRain(dt);
    this._updateLeaves(dt);
    this._updateInsects(dt);

    // Sway animation for curtains / vines
    for (const m of this.swayingMeshes) {
      const ph  = m.userData.swayPhase || 0;
      const amp = m.userData.swayAmp || 0.07;
      m.rotation.z = Math.sin(this.time * 1.4 + ph) * amp;
    }
  }

  dispose() {
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.dustTex.dispose();
    this.rainGeo.dispose();
    this.rainMat.dispose();
    this.rainTex.dispose();
    for (const m of this._leafMeshes) {
      this.scene.remove(m);
      m.geometry.dispose();
    }
    for (const s of this._insectSprites) {
      this.scene.remove(s);
    }
    this._insectMat.dispose();
    this._insectTex.dispose();
    this.scene.remove(this.dustPoints);
    this.scene.remove(this.rainPoints);
  }
}
