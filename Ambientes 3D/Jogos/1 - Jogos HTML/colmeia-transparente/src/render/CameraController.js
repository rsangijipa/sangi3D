/**
 * CameraController.js — 8 specialized camera modes:
 * free, macro, follow, pov, interior, inspect, anatomy, cinematic.
 */
import * as THREE from 'three';

export const CAMERA_MODES = {
  free:      { label: 'Observador livre',    fov: 42 },
  macro:     { label: 'Fotografia macro',    fov: 28 },
  follow:    { label: 'Seguir uma abelha',   fov: 38 },
  pov:       { label: 'Perspectiva abelha',  fov: 64 },
  interior:  { label: 'Interior da colmeia', fov: 40 },
  inspect:   { label: 'Inspeção científica', fov: 35 },
  anatomy:   { label: 'Corte anatômico',     fov: 30 },
  cinematic: { label: 'Cinematográfico',     fov: 36 },
};

export class CameraController {
  constructor(camera, controls) {
    this.camera = camera;
    this.controls = controls;
    this.mode = 'free';
    this.followBeeId = 1;
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.targetPos = null;
    this.targetLook = null;
    this._cineTime = 0;

    controls.addEventListener('start', () => {
      this.targetPos = null;
      this.targetLook = null;
    });
  }

  setMode(mode, beeId = null) {
    if (!CAMERA_MODES[mode]) return;
    this.mode = mode;
    if (beeId !== null) this.followBeeId = beeId;

    const cfg = CAMERA_MODES[mode];
    this.camera.fov = cfg.fov;
    this.camera.updateProjectionMatrix();

    if (mode === 'free') {
      this.targetPos = new THREE.Vector3(4.8, 3.8, 7.2);
      this.targetLook = new THREE.Vector3(0.2, 0.85, 0.1);
      this.controls.enabled = true;
    } else if (mode === 'interior') {
      this.targetPos = new THREE.Vector3(-1.8, 1.48, 2.35);
      this.targetLook = new THREE.Vector3(-1.8, 1.35, 0.1);
      this.controls.enabled = true;
    } else if (mode === 'macro') {
      this.targetPos = new THREE.Vector3(1.9, 0.92, 0.65);
      this.targetLook = new THREE.Vector3(1.92, 0.45, -0.18);
      this.controls.enabled = true;
    } else if (mode === 'inspect') {
      this.targetPos = new THREE.Vector3(-3.6, 1.65, 3.3);
      this.targetLook = new THREE.Vector3(-4.8, 0.85, 1.85);
      this.controls.enabled = true;
    } else if (mode === 'anatomy') {
      this.targetPos = new THREE.Vector3(-1.1, 1.45, 1.45);
      this.targetLook = new THREE.Vector3(-1.8, 1.38, 0.14);
      this.controls.enabled = true;
    } else if (mode === 'follow' || mode === 'pov' || mode === 'cinematic') {
      this.targetPos = null;
      this.targetLook = null;
      this.controls.enabled = mode === 'follow';
    }
  }

  update(dt, state) {
    const k = this.reducedMotion ? 1 : 1 - Math.exp(-dt * 5.5);

    if (this.mode === 'follow' || this.mode === 'pov') {
      const bee = state.agents.find((a) => a.id === this.followBeeId) || state.agents[0];
      if (bee) {
        const bx = bee.pos[0], by = bee.pos[1], bz = bee.pos[2];
        const yaw = bee.yaw || 0;
        if (this.mode === 'follow') {
          const desiredPos = new THREE.Vector3(bx - Math.sin(yaw) * 0.55, by + 0.24, bz - Math.cos(yaw) * 0.55);
          const desiredLook = new THREE.Vector3(bx, by, bz);
          this.camera.position.lerp(desiredPos, k);
          this.controls.target.lerp(desiredLook, k);
        } else {
          // Stabilized first-person bee perspective
          const eyePos = new THREE.Vector3(bx + Math.sin(yaw) * 0.08, by + 0.03, bz + Math.cos(yaw) * 0.08);
          const lookAt = new THREE.Vector3(bx + Math.sin(yaw) * 1.2, by - 0.05, bz + Math.cos(yaw) * 1.2);
          this.camera.position.lerp(eyePos, k * 1.4);
          this.controls.target.lerp(lookAt, k * 1.4);
        }
      }
    } else if (this.mode === 'cinematic') {
      this._cineTime += dt * (this.reducedMotion ? 0.04 : 0.14);
      const cx = Math.cos(this._cineTime) * 5.8;
      const cz = Math.sin(this._cineTime) * 5.2 + 0.5;
      const cy = 2.2 + Math.sin(this._cineTime * 1.7) * 0.7;
      this.camera.position.lerp(new THREE.Vector3(cx, cy, cz), k);
      this.controls.target.lerp(new THREE.Vector3(0.1, 0.85, 0.1), k);
    } else if (this.targetPos && this.targetLook) {
      this.camera.position.lerp(this.targetPos, k);
      this.controls.target.lerp(this.targetLook, k);
      if (this.camera.position.distanceTo(this.targetPos) < 0.02) {
        this.targetPos = null;
        this.targetLook = null;
      }
    }

    this.controls.update();
  }
}
