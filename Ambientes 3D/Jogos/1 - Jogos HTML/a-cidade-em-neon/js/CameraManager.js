import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/**
 * CameraManager — 4 modes:
 * - 'cine': Smooth cinematic dolly along the neon street
 * - 'fps': Walkable exploration on street & sidewalks
 * - 'free': 6-DOF free camera
 * - 'orbit': Orbital inspection
 */
export class CameraManager {
  constructor(camera, domElement) {
    this.camera = camera;
    this.dom = domElement;
    this.mode = 'cine';
    this.cineTime = 0;
    this.yaw = 0.08;
    this.pitch = 0.06;
    this.keys = new Set();
    this.joyVec = { x: 0, y: 0 };
    this.dragging = false;
    this.lastPtr = { x: 0, y: 0 };
    this.playerPos = new THREE.Vector3(-1.2, 0.16, 17);

    this.orbit = new OrbitControls(this.camera, this.dom);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.07;
    this.orbit.enabled = false;
    this.orbit.target.set(0, 3.0, 0);

    this._bindInput();
    this.setMode('cine');
  }

  _bindInput() {
    this._onKeyDown = (e) => {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      this.keys.add(e.code);
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);
    this._onPtrDown = (e) => {
      if (this.mode === 'orbit' || this.mode === 'cine') return;
      if (e.target !== this.dom) return;
      this.dragging = true;
      this.lastPtr.x = e.clientX;
      this.lastPtr.y = e.clientY;
    };
    this._onPtrMove = (e) => {
      if (!this.dragging || this.mode === 'orbit' || this.mode === 'cine') return;
      const dx = e.clientX - this.lastPtr.x;
      const dy = e.clientY - this.lastPtr.y;
      this.lastPtr.x = e.clientX;
      this.lastPtr.y = e.clientY;
      this.yaw -= dx * 0.0042;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0042, -1.35, 1.35);
    };
    this._onPtrUp = () => { this.dragging = false; };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    this.dom.addEventListener('pointerdown', this._onPtrDown);
    window.addEventListener('pointermove', this._onPtrMove);
    window.addEventListener('pointerup', this._onPtrUp);
    window.addEventListener('pointercancel', this._onPtrUp);
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === 'orbit') {
      this.orbit.enabled = true;
      this.orbit.target.set(0, 3.0, 0);
      this.camera.position.set(0, 14, 24);
      this.orbit.update();
    } else if (mode === 'fps') {
      this.orbit.enabled = false;
      this.camera.position.set(this.playerPos.x, this.playerPos.y + 1.65, this.playerPos.z);
    } else {
      this.orbit.enabled = false;
    }
  }

  setFov(fov) {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  update(dt) {
    if (this.mode === 'orbit') {
      this.orbit.update();
      return;
    }

    if (this.mode === 'cine') {
      this.cineTime += dt * 0.16;
      const z = Math.sin(this.cineTime) * 16;
      const x = Math.cos(this.cineTime * 0.7) * 1.4;
      this.camera.position.set(x, 2.2 + Math.sin(this.cineTime * 1.3) * 0.45, z + 4);
      this.camera.lookAt(Math.sin(this.cineTime * 0.5) * 1.8, 3.1, z - 10);
      return;
    }

    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    let moveF = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
                (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) - this.joyVec.y;
    let moveR = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
                (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) + this.joyVec.x;
    const speed = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 7.5 : 4.4) * dt;

    if (this.mode === 'fps') {
      if (Math.abs(moveF) > 0.05 || Math.abs(moveR) > 0.05) {
        this.playerPos.addScaledVector(forward, moveF * speed);
        this.playerPos.addScaledVector(right, moveR * speed);
        this.playerPos.x = THREE.MathUtils.clamp(this.playerPos.x, -5.4, 5.4);
        this.playerPos.z = THREE.MathUtils.clamp(this.playerPos.z, -23, 23);
        this.playerPos.y = Math.abs(this.playerPos.x) > 3.6 ? 0.16 : 0.0;
      }
      this.camera.position.set(this.playerPos.x, this.playerPos.y + 1.65, this.playerPos.z);
    } else if (this.mode === 'free') {
      const lookDir = new THREE.Vector3(
        -Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        -Math.cos(this.yaw) * Math.cos(this.pitch)
      );
      const up = (this.keys.has('KeyE') ? 1 : 0) - (this.keys.has('KeyQ') ? 1 : 0);
      this.camera.position.addScaledVector(lookDir, moveF * speed * 1.4);
      this.camera.position.addScaledVector(right, moveR * speed * 1.4);
      this.camera.position.y += up * speed * 1.2;
      this.camera.position.y = THREE.MathUtils.clamp(this.camera.position.y, 0.4, 24);
    }

    this.camera.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.dom.removeEventListener('pointerdown', this._onPtrDown);
    window.removeEventListener('pointermove', this._onPtrMove);
    window.removeEventListener('pointerup', this._onPtrUp);
    window.removeEventListener('pointercancel', this._onPtrUp);
    this.orbit.dispose();
  }
}
