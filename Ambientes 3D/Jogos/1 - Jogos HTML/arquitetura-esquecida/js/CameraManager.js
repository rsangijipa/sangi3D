import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/**
 * CameraManager v2.0 — 6 camera modes, AE-04 fix (separate pointer IDs for
 * joystick vs look), macro/photo/iso modes, smooth transitions, sensitivity controls.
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

    // AE-04: separate pointer IDs
    this._lookPointerId = null;
    this._lastLookX = 0;
    this._lastLookY = 0;

    this.playerPos = new THREE.Vector3(0, 0, 15.5);
    this.walkSpeed = 4.2;
    this.runSpeed = 7.2;
    this.sensitivity = 0.0042;

    // Smooth mode transition
    this._transPos = null;
    this._transTarget = null;
    this._transT = 1;
    this._transDur = 0.5;

    // Photo mode grid overlay
    this.photoGridEl = null;

    this.orbit = new OrbitControls(this.camera, this.dom);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.07;
    this.orbit.enabled = false;
    this.orbit.target.set(0, 2.5, 0);

    this._bindInput();
    this.setMode('fps');
  }

  /* ─── INPUT BINDING ──────────────────────────────────────────────────────── */

  _bindInput() {
    this._onKeyDown = (e) => {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      this.keys.add(e.code);
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);

    // AE-04: Use pointerId to distinguish look drag from joystick
    this._onPtrDown = (e) => {
      if (this.mode === 'orbit' || this.mode === 'cut' || this.mode === 'iso') return;
      if (e.target !== this.dom) return;
      // Only claim look pointer if no look pointer is active yet
      if (this._lookPointerId === null) {
        this._lookPointerId = e.pointerId;
        this._lastLookX = e.clientX;
        this._lastLookY = e.clientY;
        this.dom.setPointerCapture(e.pointerId);
      }
    };
    this._onPtrMove = (e) => {
      if (e.pointerId !== this._lookPointerId) return;
      if (this.mode === 'orbit' || this.mode === 'cut' || this.mode === 'iso') return;
      const dx = e.clientX - this._lastLookX;
      const dy = e.clientY - this._lastLookY;
      this._lastLookX = e.clientX;
      this._lastLookY = e.clientY;
      this.yaw -= dx * this.sensitivity;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * this.sensitivity, -1.35, 1.35);
    };
    this._onPtrUp = (e) => {
      if (e.pointerId === this._lookPointerId) {
        this._lookPointerId = null;
      }
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    this.dom.addEventListener('pointerdown', this._onPtrDown);
    window.addEventListener('pointermove', this._onPtrMove);
    window.addEventListener('pointerup', this._onPtrUp);
    window.addEventListener('pointercancel', this._onPtrUp);
  }

  /* ─── MODE SWITCHING ─────────────────────────────────────────────────────── */

  setMode(mode) {
    const prevMode = this.mode;
    this.mode = mode;

    // Update urban cutaway
    this.urban.setCutaway(mode === 'cut');

    // Photo grid visibility
    if (this.photoGridEl) {
      this.photoGridEl.style.display = mode === 'photo' ? 'grid' : 'none';
    }

    if (mode === 'orbit') {
      this.orbit.enabled = true;
      this.orbit.target.set(0, 2.8, 0);
      this._smoothTransition(
        new THREE.Vector3(17, 13, 22),
        new THREE.Vector3(0, 2.8, 0),
        0.6
      );
    } else if (mode === 'cut') {
      this.orbit.enabled = true;
      this.orbit.target.set(0, 0, 0);
      this._smoothTransition(
        new THREE.Vector3(0, 27, 8),
        new THREE.Vector3(0, 0, 0),
        0.6
      );
    } else if (mode === 'iso') {
      this.orbit.enabled = true;
      this.orbit.target.set(0, 0, 0);
      this._smoothTransition(
        new THREE.Vector3(0, 32, 0.001),
        new THREE.Vector3(0, 0, 0),
        0.5
      );
    } else if (mode === 'fps') {
      this.orbit.enabled = false;
      const floorY = this.urban.getFloorHeight(this.playerPos.x, this.playerPos.z, this.playerPos.y);
      this.playerPos.y = floorY;
      this.camera.position.set(this.playerPos.x, floorY + 1.68, this.playerPos.z);
    } else if (mode === 'free') {
      this.orbit.enabled = false;
    } else if (mode === 'photo') {
      // Photo mode: freeze movement, keep current look
      this.orbit.enabled = false;
    } else if (mode === 'macro') {
      // Macro: handled via teleport from interactive object inspection
      this.orbit.enabled = false;
    }
  }

  _smoothTransition(targetPos, targetLook, duration = 0.5) {
    this._transFromPos = this.camera.position.clone();
    this._transPos = targetPos.clone();
    this._transTarget = targetLook?.clone() ?? null;
    this._transT = 0;
    this._transDur = duration;
  }

  teleportTo(pos, lookAt) {
    if (this.mode === 'orbit' || this.mode === 'cut' || this.mode === 'iso') {
      this.setMode('fps');
    }
    this.playerPos.set(pos.x, Math.max(0, pos.y - 1.68), pos.z);
    this.camera.position.copy(pos);
    if (lookAt) {
      const dir = new THREE.Vector3().subVectors(lookAt, pos).normalize();
      this.yaw = Math.atan2(-dir.x, -dir.z);
      this.pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -0.95, 0.95));
    }
  }

  /**
   * Macro mode: smoothly dolly camera toward an interactable mesh.
   */
  macroFocus(mesh) {
    if (!mesh) return;
    const bbox = new THREE.Box3().setFromObject(mesh);
    const center = new THREE.Vector3();
    bbox.getCenter(center);
    const size = new THREE.Vector3();
    bbox.getSize(size);
    const dist = Math.max(0.5, size.length() * 1.2);

    const dir = new THREE.Vector3().subVectors(this.camera.position, center).normalize();
    const macroPos = center.clone().addScaledVector(dir, dist);
    macroPos.y = Math.max(macroPos.y, center.y + 0.1);

    this._smoothTransition(macroPos, center, 0.5);
    this.orbit.target.copy(center);
    this.orbit.enabled = true;
    this.orbit.minDistance = dist * 0.4;
    this.orbit.maxDistance = dist * 2;
  }

  setFov(fov) {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  setSensitivity(val) {
    this.sensitivity = Math.max(0.001, Math.min(0.012, val));
  }

  setWalkSpeed(val) {
    this.walkSpeed = Math.max(1.0, Math.min(12, val));
    this.runSpeed = this.walkSpeed * 1.72;
  }

  /* ─── UPDATE ─────────────────────────────────────────────────────────────── */

  update(dt) {
    // Smooth position transition
    if (this._transT < 1 && this._transPos) {
      this._transT = Math.min(1, this._transT + dt / this._transDur);
      const k = _easeInOut(this._transT);
      this.camera.position.lerpVectors(this._transFromPos, this._transPos, k);
      if (this._transTarget) {
        this.camera.lookAt(this._transTarget);
      }
      if (this._transT >= 1 && (this.mode === 'orbit' || this.mode === 'cut' || this.mode === 'iso')) {
        this.orbit.update();
      }
      return;
    }

    if (this.mode === 'orbit' || this.mode === 'cut' || this.mode === 'iso') {
      this.orbit.update();
      return;
    }

    if (this.mode === 'photo') return; // frozen

    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right   = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    let moveF = (this.keys.has('KeyW') || this.keys.has('ArrowUp')    ? 1 : 0)
              - (this.keys.has('KeyS') || this.keys.has('ArrowDown')  ? 1 : 0)
              - this.joyVec.y;
    let moveR = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0)
              - (this.keys.has('KeyA') || this.keys.has('ArrowLeft')  ? 1 : 0)
              + this.joyVec.x;

    const isRunning = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = (isRunning ? this.runSpeed : this.walkSpeed) * dt;
    const moving = Math.abs(moveF) > 0.05 || Math.abs(moveR) > 0.05;

    if (this.mode === 'fps') {
      if (moving) {
        const len = Math.hypot(moveF, moveR);
        if (len > 1) { moveF /= len; moveR /= len; }
        this.playerPos.addScaledVector(forward, moveF * speed);
        this.playerPos.addScaledVector(right,   moveR * speed);
        this.urban.resolveCollision(this.playerPos);
        const targetY = this.urban.getFloorHeight(this.playerPos.x, this.playerPos.z, this.playerPos.y);
        this.playerPos.y = THREE.MathUtils.lerp(this.playerPos.y, targetY, Math.min(1, dt * 12));

        // Surface detection for footstep sounds
        const surface = this._detectSurface(this.playerPos);
        this.audio.playFootstep(surface);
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
    } else if (this.mode === 'macro') {
      this.orbit.update();
    }

    if (this.mode !== 'orbit' && this.mode !== 'cut' && this.mode !== 'iso' && this.mode !== 'macro') {
      this.camera.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    }
  }

  _detectSurface(pos) {
    // Detect floor surface from Y level and position
    if (pos.y > 3.5) return 'wood'; // mezzanine wood floor
    if (pos.z > 10) return 'tile';  // exterior sidewalk (stone)
    // Lobby: check if on staircase zone
    if (Math.abs(pos.x) <= 2.2 && pos.z <= -1.8 && pos.z >= -8.6) return 'marble';
    // West wing tends to have rubble
    if (pos.x < -6 && Math.random() < 0.08) return 'rubble';
    return 'tile'; // default: hydraulic tile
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

function _easeInOut(t) {
  return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
}
