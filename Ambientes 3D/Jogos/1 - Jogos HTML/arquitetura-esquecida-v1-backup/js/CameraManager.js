import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/**
 * CameraManager — Supports 4 camera modes:
 * - 'fps': Walkable first-person with floor/staircase height & collision
 * - 'free': 6-DOF free camera
 * - 'orbit': Architectural orbital inspection
 * - 'cut': Top-down cutaway architectural plan view
 */
export class CameraManager {
  constructor(camera, domElement, urban, audio) {
    this.camera = camera;
    this.dom = domElement;
    this.urban = urban;
    this.audio = audio;

    this.mode = 'fps';
    this.yaw = 0;
    this.pitch = 0.05;
    this.keys = new Set();
    this.joyVec = { x: 0, y: 0 };
    this.dragging = false;
    this.lastPtr = { x: 0, y: 0 };
    this.playerPos = new THREE.Vector3(0, 0, 15.5);

    this.orbit = new OrbitControls(this.camera, this.dom);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.07;
    this.orbit.enabled = false;
    this.orbit.target.set(0, 2.5, 0);

    this._bindInput();
    this.setMode('fps');
  }

  _bindInput() {
    this._onKeyDown = (e) => {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      this.keys.add(e.code);
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);

    this._onPtrDown = (e) => {
      if (this.mode === 'orbit' || this.mode === 'cut') return;
      if (e.target !== this.dom) return;
      this.dragging = true;
      this.lastPtr.x = e.clientX;
      this.lastPtr.y = e.clientY;
    };
    this._onPtrMove = (e) => {
      if (!this.dragging || this.mode === 'orbit' || this.mode === 'cut') return;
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
    this.urban.setCutaway(mode === 'cut');

    if (mode === 'orbit') {
      this.orbit.enabled = true;
      this.orbit.target.set(0, 2.8, 0);
      this.camera.position.set(17, 13, 22);
      this.orbit.update();
    } else if (mode === 'cut') {
      this.orbit.enabled = true;
      this.orbit.target.set(0, 0, 0);
      this.camera.position.set(0, 27, 8);
      this.orbit.update();
    } else if (mode === 'fps') {
      this.orbit.enabled = false;
      this.playerPos.y = this.urban.getFloorHeight(this.playerPos.x, this.playerPos.z, this.playerPos.y);
      this.camera.position.set(this.playerPos.x, this.playerPos.y + 1.68, this.playerPos.z);
    } else if (mode === 'free') {
      this.orbit.enabled = false;
    }
  }

  teleportTo(pos, lookAt) {
    if (this.mode === 'orbit' || this.mode === 'cut') {
      this.setMode('fps');
    }
    this.playerPos.set(pos.x, Math.max(0, pos.y - 1.68), pos.z);
    this.camera.position.copy(pos);
    const dir = new THREE.Vector3().subVectors(lookAt, pos).normalize();
    this.yaw = Math.atan2(-dir.x, -dir.z);
    this.pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -0.95, 0.95));
  }

  setFov(fov) {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  update(dt) {
    if (this.mode === 'orbit' || this.mode === 'cut') {
      this.orbit.update();
      return;
    }

    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    let moveF = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
                (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) - this.joyVec.y;
    let moveR = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
                (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) + this.joyVec.x;

    const speed = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 7.2 : 4.2) * dt;
    const moving = Math.abs(moveF) > 0.05 || Math.abs(moveR) > 0.05;

    if (this.mode === 'fps') {
      if (moving) {
        const len = Math.hypot(moveF, moveR);
        if (len > 1) { moveF /= len; moveR /= len; }
        this.playerPos.addScaledVector(forward, moveF * speed);
        this.playerPos.addScaledVector(right, moveR * speed);
        this.urban.resolveCollision(this.playerPos);
        const targetY = this.urban.getFloorHeight(this.playerPos.x, this.playerPos.z, this.playerPos.y);
        this.playerPos.y = THREE.MathUtils.lerp(this.playerPos.y, targetY, Math.min(1, dt * 12));
        this.audio.playFootstep(this.playerPos.y > 0.3);
      }
      this.camera.position.set(this.playerPos.x, this.playerPos.y + 1.68, this.playerPos.z);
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

    const euler = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(euler);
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
