import * as THREE from 'three';

/**
 * InteractiveObjects — manages raycaster-pickable objects with historical info.
 * Each object has { mesh, info, timelineGroups? }.
 * findNearest(camPos) — returns closest interactable within maxDist.
 * inspect(id, camera, camMgr) — enters macro inspect mode.
 * stopInspect() — returns to previous camera mode.
 */
export class InteractiveObjects {
  constructor(scene) {
    this.scene = scene;
    this._objects = [];
    this._inspecting = null;
    this._prevMode = 'fps';

    // Highlight material (outline effect via scale)
    this._highlightMat = new THREE.MeshStandardMaterial({
      color: 0xd6ba84,
      emissive: 0xd6ba84,
      emissiveIntensity: 0.4,
      wireframe: false,
      transparent: true,
      opacity: 0.22,
    });
    this._highlightMesh = null;
  }

  /**
   * Register a mesh as interactable.
   * info: { name, material, era, function, condition, historical, zone }
   */
  addObject(mesh, info) {
    mesh.userData.interactable = true;
    mesh.userData.interactableId = info.id ?? `obj_${this._objects.length}`;
    this._objects.push({ mesh, info });
  }

  /**
   * Returns the nearest interactable within maxDist of camPos, or null.
   */
  findNearest(camPos, maxDist = 3.5) {
    let best = null;
    let bestDist = Infinity;
    for (const obj of this._objects) {
      const d = camPos.distanceTo(obj.mesh.position);
      if (d < maxDist && d < bestDist) {
        best = obj;
        bestDist = d;
      }
    }
    return best;
  }

  /**
   * Raycaster-based pick from screen center (or given coords).
   */
  raycastPick(camera, ndc = new THREE.Vector2(0, 0)) {
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, camera);
    const meshes = this._objects.map(o => o.mesh);
    const hits = raycaster.intersectObjects(meshes, true);
    if (hits.length === 0) return null;
    const hitMesh = hits[0].object;
    return this._objects.find(o => o.mesh === hitMesh || o.mesh.getObjectById(hitMesh.id));
  }

  /**
   * Show highlight overlay on an object.
   */
  highlight(obj) {
    this.clearHighlight();
    if (!obj) return;
    // Clone geometry and show semi-transparent overlay slightly enlarged
    const clone = obj.mesh.clone();
    clone.material = this._highlightMat;
    clone.scale.multiplyScalar(1.06);
    clone.userData.interactable = false;
    this.scene.add(clone);
    this._highlightMesh = clone;
  }

  clearHighlight() {
    if (this._highlightMesh) {
      this.scene.remove(this._highlightMesh);
      this._highlightMesh = null;
    }
  }

  /**
   * Enter inspect mode: smoothly focus camera on object.
   */
  startInspect(obj, camera, camMgr) {
    if (!obj) return;
    this._inspecting = obj;
    this._prevMode = camMgr.mode;
    camMgr.setMode('macro');
    camMgr.macroFocus(obj.mesh);
  }

  stopInspect(camMgr) {
    this._inspecting = null;
    camMgr.setMode(this._prevMode);
  }

  getInfo(obj) {
    return obj?.info ?? null;
  }

  get inspecting() {
    return this._inspecting;
  }

  dispose() {
    this.clearHighlight();
    this._highlightMat.dispose();
  }
}
