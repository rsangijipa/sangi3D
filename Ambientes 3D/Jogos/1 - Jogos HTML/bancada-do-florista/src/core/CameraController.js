import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BOUQUET_ANCHOR, WORKBENCH_Y } from '../world/FloristWorld.js';

export const CAMERA_MODES = [
  { id: 'orbit', nome: 'Bancada (Orbital)', pos: [0.42, 1.68, 1.48], target: [0, 1.24, 0.22] },
  { id: 'overview', nome: 'Vista geral do ateliê', pos: [2.8, 2.55, 2.75], target: [-0.2, 1.15, -0.4] },
  { id: 'composition', nome: 'Composição frontal', pos: [0, 1.38, 1.12], target: [0, 1.28, 0.22] },
  { id: 'top', nome: 'Vista superior', pos: [0, 2.45, 0.24], target: [0, 1.12, 0.22] },
  { id: 'front', nome: 'Vista frontal baixa', pos: [0, 1.18, 0.98], target: [0, 1.22, 0.22] },
  { id: 'side', nome: 'Vista lateral', pos: [1.18, 1.36, 0.22], target: [0, 1.26, 0.22] },
  { id: 'macro', nome: 'Macro (detalhes)', pos: [0.22, 1.45, 0.62], target: [0, 1.35, 0.22] },
  { id: 'photo', nome: 'Câmera fotográfica', pos: [0.05, 1.38, 1.26], target: [0, 1.28, 0.22] },
  { id: 'first_person', nome: 'Primeira pessoa (WASD)', pos: [0, 1.65, 1.75], target: [0, 1.35, 0.2] },
  { id: 'turntable', nome: 'Apresentação giratória', pos: [0.55, 1.56, 1.25], target: [0, 1.26, 0.22] },
];

// Controlador de câmera com 10 modos, transições suaves, limites arquiteturais
// e bloqueio temporário durante manipulação de flores.
export class CameraController {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;
    this.mode = 'orbit';
    this.locked = false;
    this.keys = new Set();

    this.controls = new OrbitControls(camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.28;
    this.controls.maxDistance = 5.5;
    this.controls.maxPolarAngle = Math.PI * 0.49;

    this._goalPos = new THREE.Vector3(0.42, 1.68, 1.48);
    this._goalTarget = new THREE.Vector3(0, 1.24, 0.22);
    this._transitioning = false;

    this.setMode('orbit', true);
  }

  setMode(modeId, immediate = false) {
    const m = CAMERA_MODES.find((x) => x.id === modeId) || CAMERA_MODES[0];
    this.mode = m.id;
    this._goalPos.set(...m.pos);
    this._goalTarget.set(...m.target);

    if (immediate) {
      this.camera.position.copy(this._goalPos);
      this.controls.target.copy(this._goalTarget);
      this.controls.update();
      this._transitioning = false;
    } else {
      this._transitioning = true;
    }
    this.controls.autoRotate = m.id === 'turntable';
    this.controls.autoRotateSpeed = 1.4;
  }

  setLocked(locked) {
    this.locked = Boolean(locked);
    this.controls.enabled = !this.locked;
  }

  handleKey(code, isDown) {
    if (isDown) this.keys.add(code);
    else this.keys.delete(code);
  }

  update(dt) {
    if (this._transitioning) {
      const k = Math.min(1, dt * 6);
      this.camera.position.lerp(this._goalPos, k);
      this.controls.target.lerp(this._goalTarget, k);
      if (this.camera.position.distanceTo(this._goalPos) < 0.015) {
        this._transitioning = false;
      }
    }

    // Movimento em primeira pessoa (WASD / Setas)
    if (this.mode === 'first_person' && !this.locked && this.keys.size) {
      const speed = dt * 1.8;
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();
      const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

      const move = new THREE.Vector3();
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) move.add(forward);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) move.sub(forward);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) move.add(right);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) move.sub(right);

      if (move.lengthSq() > 0) {
        move.normalize().multiplyScalar(speed);
        this.camera.position.add(move);
        this.controls.target.add(move);
      }
    }

    // Limites espaciais para não atravessar paredes ou o piso
    this.camera.position.x = THREE.MathUtils.clamp(this.camera.position.x, -4.0, 4.0);
    this.camera.position.y = THREE.MathUtils.clamp(this.camera.position.y, 0.35, 3.25);
    this.camera.position.z = THREE.MathUtils.clamp(this.camera.position.z, -3.2, 3.0);

    if (!this.locked) {
      this.controls.update();
    }
  }

  focusOnPoint(point) {
    this._goalTarget.copy(point || BOUQUET_ANCHOR);
    this._goalPos.copy(this._goalTarget).add(new THREE.Vector3(0.24, 0.16, 0.42));
    this._transitioning = true;
  }

  dispose() {
    this.controls.dispose();
  }
}
