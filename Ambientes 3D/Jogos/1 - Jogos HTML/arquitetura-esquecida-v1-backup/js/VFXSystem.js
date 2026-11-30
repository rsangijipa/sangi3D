import * as THREE from 'three';

/**
 * VFXSystem — Suspended dust particles in sunbeams and wind-swaying
 * light materials (torn curtains, creeping vines).
 */
export class VFXSystem {
  constructor(scene, swayingMeshes = []) {
    this.scene = scene;
    this.swayingMeshes = swayingMeshes;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
    this.timeline = 0;
    this.time = 0;

    this.maxCount = 420;
    this.activeCount = 420;
    this._initDust();
  }

  _initDust() {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 16);
    g.addColorStop(0, 'rgba(255, 244, 214, 0.9)');
    g.addColorStop(1, 'rgba(255, 244, 214, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);

    this.dustTex = new THREE.CanvasTexture(canvas);
    this.dustGeo = new THREE.BufferGeometry();
    const pos = new Float32Array(this.maxCount * 3);
    this.speeds = new Float32Array(this.maxCount * 2);

    for (let i = 0; i < this.maxCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 21;
      pos[i * 3 + 1] = 0.4 + Math.random() * 7.8;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 18;
      this.speeds[i * 2] = 0.3 + Math.random() * 0.8;
      this.speeds[i * 2 + 1] = Math.random() * Math.PI * 2;
    }

    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dustMat = new THREE.PointsMaterial({
      map: this.dustTex,
      size: 0.09,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(this.dustGeo, this.dustMat);
    this.scene.add(this.dustPoints);
  }

  setTimeline(t) {
    this.timeline = t;
    // Historical 1924 has much less suspended dust
    this.dustMat.opacity = THREE.MathUtils.lerp(0.58, 0.14, t);
  }

  setQuality(level) {
    this.activeCount = level === 'low' ? 140 : level === 'balanced' ? 280 : this.maxCount;
    this.dustGeo.setDrawRange(0, this.activeCount);
  }

  setReducedMotion(val) {
    this.reducedMotion = Boolean(val);
  }

  update(dt) {
    if (this.reducedMotion) return;
    this.time += dt;

    const pos = this.dustGeo.attributes.position.array;
    for (let i = 0; i < this.activeCount; i++) {
      const idx = i * 3;
      const spd = this.speeds[i * 2];
      const ph = this.speeds[i * 2 + 1];
      pos[idx] += Math.sin(this.time * 0.45 * spd + ph) * 0.004;
      pos[idx + 1] += Math.cos(this.time * 0.35 * spd + ph) * 0.003;
      if (pos[idx + 1] > 8.4) pos[idx + 1] = 0.4;
    }
    this.dustGeo.attributes.position.needsUpdate = true;

    for (const m of this.swayingMeshes) {
      const ph = m.userData.swayPhase || 0;
      const amp = m.userData.swayAmp || 0.07;
      m.rotation.z = Math.sin(this.time * 1.4 + ph) * amp;
    }
  }

  dispose() {
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.dustTex.dispose();
  }
}
