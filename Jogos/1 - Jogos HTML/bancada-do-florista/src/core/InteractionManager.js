import * as THREE from 'three';

// Gerenciador de interação 3D: separa seleção/arraste de flores individuais e objetos
// interativos do ateliê dos gestos de navegação da câmera.
export class InteractionManager {
  constructor(domElement, camera, cameraController, callbacks = {}) {
    this.domElement = domElement;
    this.camera = camera;
    this.cameraController = cameraController;
    this.callbacks = callbacks;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.0);
    this._downPos = { x: 0, y: 0 };
    this._draggingEntity = null;
    this._moved = false;

    this._onPointerDown = this._handleDown.bind(this);
    this._onPointerMove = this._handleMove.bind(this);
    this._onPointerUp = this._handleUp.bind(this);

    domElement.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
  }

  _updatePointer(e) {
    const rect = this.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  }

  _handleDown(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this._downPos = { x: e.clientX, y: e.clientY };
    this._moved = false;
    this._updatePointer(e);

    const flowerMeshes = this.callbacks.getFlowerMeshes?.() || [];
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(flowerMeshes, true);

    if (hits.length > 0) {
      let obj = hits[0].object;
      while (obj && !obj.userData?.entityUid) obj = obj.parent;
      if (obj?.userData?.entityUid) {
        const uid = obj.userData.entityUid;
        const selectedUid = this.callbacks.getSelectedUid?.();
        // Se já está selecionada ou modo arraste ativo, inicia arraste travando a câmera
        if (uid === selectedUid && this.callbacks.canDrag?.()) {
          this._draggingEntity = uid;
          this.dragPlane.set(new THREE.Vector3(0, 1, 0), -hits[0].point.y);
          this.cameraController.setLocked(true);
        }
      }
    }
  }

  _handleMove(e) {
    if (Math.hypot(e.clientX - this._downPos.x, e.clientY - this._downPos.y) > 4) {
      this._moved = true;
    }
    if (!this._draggingEntity) return;
    this._updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const pt = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.dragPlane, pt)) {
      this.callbacks.onDragEntity?.(this._draggingEntity, pt);
    }
  }

  _handleUp(e) {
    if (this._draggingEntity) {
      this.callbacks.onDragEnd?.(this._draggingEntity);
      this._draggingEntity = null;
      this.cameraController.setLocked(false);
      return;
    }

    if (this._moved) return;
    this._updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    // 1. Verifica clique em flores individuais
    const flowerMeshes = this.callbacks.getFlowerMeshes?.() || [];
    const flowerHits = this.raycaster.intersectObjects(flowerMeshes, true);
    if (flowerHits.length > 0) {
      let obj = flowerHits[0].object;
      while (obj && !obj.userData?.entityUid) obj = obj.parent;
      if (obj?.userData?.entityUid) {
        this.callbacks.onPickEntity?.(obj.userData.entityUid, flowerHits[0].point);
        return;
      }
    }

    // 2. Verifica clique em objetos interativos do ateliê (baldes, gavetas, torneira, câmara fria)
    const worldMeshes = this.callbacks.getWorldInteractiveMeshes?.() || [];
    const worldHits = this.raycaster.intersectObjects(worldMeshes, false);
    if (worldHits.length > 0) {
      const data = worldHits[0].object.userData?.interactive;
      if (data) {
        this.callbacks.onInteractWorld?.(data);
      }
    }
  }

  dispose() {
    this.domElement.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
  }
}
