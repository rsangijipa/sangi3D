/**
 * Controlador de câmeras e exploração da estufa:
 * Orbital, Primeira Pessoa (WASD/Setas), Modo Livre, Macro,
 * Acompanhamento de voo, Vista Superior e Modo Cinematográfico.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BED_COORDS } from '../data/species.js';

export const CAMERA_MODES = [
  { id: 'orbit', label: 'Orbital' },
  { id: 'first_person', label: '1ª Pessoa' },
  { id: 'macro', label: 'Macro' },
  { id: 'follow', label: 'Seguir Borboleta' },
  { id: 'top', label: 'Vista Superior' },
  { id: 'cinematic', label: 'Cinematográfico' },
  { id: 'free', label: 'Livre' }
];

export class CameraController {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;
    this.orbit = new OrbitControls(camera, domElement);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.07;
    this.orbit.minDistance = 0.45;
    this.orbit.maxDistance = 26;
    this.orbit.maxPolarAngle = Math.PI * 0.492;
    this.orbit.minPolarAngle = 0.08;

    this.mode = 'orbit';
    this.destination = null;
    this.keys = new Set();
    this.followAgentId = null;
    this.baseFov = 45;

    this.camera.position.set(10.5, 7.2, 12.8);
    this.orbit.target.set(0, 1.2, -0.3);
    this.orbit.update();

    this._onOrbitStart = () => {
      this.destination = null;
      if (this.mode === 'cinematic') {
        this.mode = 'orbit';
        this.onModeInterrupted?.('orbit');
      }
    };
    this.orbit.addEventListener('start', this._onOrbitStart);

    this._onKeyDown = (e) => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        this.keys.add(k);
        if (this.mode === 'cinematic') {
          this.mode = 'first_person';
          this.onModeInterrupted?.('first_person');
        }
      }
    };
    this._onKeyUp = (e) => {
      this.keys.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
  }

  setMode(mode, slotIndex = 0, followId = null) {
    this.mode = mode;
    this.followAgentId = followId;
    const c = BED_COORDS[slotIndex] || BED_COORDS[0];

    if (mode === 'orbit') {
      this.orbit.maxDistance = 26;
      this.destination = {
        p: new THREE.Vector3(window.innerWidth < 700 ? 12 : 10.5, 7.2, 12.8),
        t: new THREE.Vector3(0, 1.2, -0.3)
      };
    } else if (mode === 'first_person') {
      this.orbit.maxDistance = 4;
      this.destination = {
        p: new THREE.Vector3(0, 1.65, 4.6),
        t: new THREE.Vector3(0, 1.55, -2.0)
      };
    } else if (mode === 'macro') {
      this.orbit.maxDistance = 8;
      this.destination = {
        p: new THREE.Vector3(c.x + (c.x < 0 ? 1.1 : -1.1), 1.65, c.z + 1.35),
        t: new THREE.Vector3(c.x, 1.05, c.z)
      };
    } else if (mode === 'top') {
      this.orbit.maxDistance = 28;
      this.destination = {
        p: new THREE.Vector3(0, 16.5, 0.2),
        t: new THREE.Vector3(0, 0.5, 0)
      };
    } else if (mode === 'free') {
      this.orbit.maxDistance = 36;
      this.destination = null;
    }
  }

  focusSlot(slotIndex, close = true) {
    const c = BED_COORDS[slotIndex] || BED_COORDS[0];
    this.destination = {
      p: close
        ? new THREE.Vector3(c.x + (c.x < 0 ? 1.7 : -1.7), 2.3, c.z + 2.2)
        : new THREE.Vector3(10.5, 7.2, 12.8),
      t: close ? new THREE.Vector3(c.x, 1.0, c.z) : new THREE.Vector3(0, 1.2, -0.3)
    };
  }

  setFov(fov) {
    this.baseFov = fov;
    this.camera.fov = this.camera.aspect < 0.8 ? Math.max(fov, 55) : fov;
    this.camera.updateProjectionMatrix();
  }

  update(dt, time, behaviorSystem) {
    if (this.mode === 'cinematic') {
      const ang = time * 0.14;
      const r = 6.8 + Math.sin(time * 0.25) * 1.4;
      const targetPos = new THREE.Vector3(Math.sin(ang) * r, 2.35 + Math.sin(time * 0.3) * 0.65, Math.cos(ang) * r);
      const lookPos = new THREE.Vector3(Math.sin(ang * 0.5) * 1.2, 1.35, -0.5);
      const k = 1 - Math.exp(-dt * 1.8);
      this.camera.position.lerp(targetPos, k);
      this.orbit.target.lerp(lookPos, k);
    } else if (this.mode === 'follow' && behaviorSystem) {
      const agents = Array.from(behaviorSystem.agents.values());
      const rt = agents.find((a) => a.id === this.followAgentId) || agents[0];
      if (rt) {
        this.followAgentId = rt.id;
        const p = rt.body.pos;
        const followTarget = new THREE.Vector3(p.x, p.y, p.z);
        const offset = new THREE.Vector3(
          p.x - Math.sin(rt.body.yaw) * 0.85,
          Math.max(0.75, p.y + 0.35),
          p.z - Math.cos(rt.body.yaw) * 0.85
        );
        const k = 1 - Math.exp(-dt * 3.5);
        this.orbit.target.lerp(followTarget, k);
        this.camera.position.lerp(offset, k * 0.65);
      }
    } else if (this.destination) {
      const k = 1 - Math.exp(-dt * 5.2);
      this.camera.position.lerp(this.destination.p, k);
      this.orbit.target.lerp(this.destination.t, k);
      if (this.camera.position.distanceTo(this.destination.p) < 0.03) {
        this.destination = null;
      }
    }

    // Movimento WASD / setas para 1ª pessoa e modo livre
    if (this.keys.size > 0 && (this.mode === 'first_person' || this.mode === 'free' || this.mode === 'orbit')) {
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      if (this.mode === 'first_person') forward.y = 0;
      forward.normalize();
      const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

      const move = new THREE.Vector3();
      if (this.keys.has('w') || this.keys.has('arrowup')) move.add(forward);
      if (this.keys.has('s') || this.keys.has('arrowdown')) move.sub(forward);
      if (this.keys.has('d') || this.keys.has('arrowright')) move.add(right);
      if (this.keys.has('a') || this.keys.has('arrowleft')) move.sub(right);

      if (move.lengthSq() > 0) {
        this.destination = null;
        move.normalize().multiplyScalar(dt * 3.4);
        this.camera.position.add(move);
        this.orbit.target.add(move);
        // Contenção em 1ª pessoa dentro da estufa
        if (this.mode === 'first_person') {
          this.camera.position.x = Math.max(-5.1, Math.min(5.1, this.camera.position.x));
          this.camera.position.z = Math.max(-5.2, Math.min(5.2, this.camera.position.z));
          this.camera.position.y = 1.65;
        }
      }
    }

    // Prevenção de atravessamento do piso
    if (this.camera.position.y < 0.35) this.camera.position.y = 0.35;
    this.orbit.update();
  }

  dispose() {
    this.orbit.removeEventListener('start', this._onOrbitStart);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.orbit.dispose();
  }
}
