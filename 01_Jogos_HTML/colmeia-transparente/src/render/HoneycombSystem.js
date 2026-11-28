/**
 * HoneycombSystem.js — Double-sided 3D hexagonal comb frames with per-cell
 * state rendering, capping domes, cross-section / X-ray / category / thermal /
 * occupancy visualization modes, and raycast cell inspection.
 */
import * as THREE from 'three';
import { CELL_STATES } from '../core/Config.js';

export class HoneycombSystem {
  constructor(scene, mats) {
    this.scene = scene;
    this.mats = mats;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.viewMode = 'natural'; // natural | xray | categories | thermal | occupancy
    this.exploded = 0;
    this.selectedCell = null;
    this.frameGroups = [];
    this.hitboxes = [];

    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();

    // Shared geometries
    const ringShape = new THREE.Shape();
    const hole = new THREE.Path();
    for (let i = 0; i <= 6; i++) {
      const a = Math.PI / 6 + (i * Math.PI) / 3;
      const x = Math.cos(a) * 0.058, y = Math.sin(a) * 0.058;
      i === 0 ? ringShape.moveTo(x, y) : ringShape.lineTo(x, y);
    }
    for (let i = 6; i >= 0; i--) {
      const a = Math.PI / 6 + (i * Math.PI) / 3;
      const x = Math.cos(a) * 0.045, y = Math.sin(a) * 0.045;
      i === 6 ? hole.moveTo(x, y) : hole.lineTo(x, y);
    }
    ringShape.holes.push(hole);
    this.ringGeo = new THREE.ExtrudeGeometry(ringShape, { depth: 0.042, bevelEnabled: false, curveSegments: 1 });
    this.fillGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.025, 6);
    this.fillGeo.rotateX(Math.PI / 2);
    this.capGeo = new THREE.SphereGeometry(0.044, 6, 4, 0, Math.PI * 2, 0, Math.PI * 0.5);
    this.capGeo.rotateX(Math.PI / 2);
    this.cellHitGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.09, 6);
    this.cellHitGeo.rotateX(Math.PI / 2);

    this.selectRing = new THREE.Mesh(
      new THREE.RingGeometry(0.052, 0.065, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
    );
    this.selectRing.visible = false;
    this.group.add(this.selectRing);
  }

  rebuild(state) {
    // Dispose prior instanced meshes cleanly
    for (const fg of this.frameGroups) {
      fg.group.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
      });
      this.group.remove(fg.group);
    }
    this.frameGroups = [];
    this.hitboxes = [];

    for (const f of state.frames) {
      const fg = new THREE.Group();
      const baseX = -1.8 + (f.id - 1) * 0.78;
      fg.position.set(baseX, 1.38, 0.14);
      this.group.add(fg);

      // Frame slot hitbox (for inserting/removing frames)
      const frameHit = new THREE.Mesh(
        new THREE.BoxGeometry(0.72, 1.38, 0.18),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      frameHit.userData = { kind: 'frame', id: f.id };
      fg.add(frameHit);
      this.hitboxes.push(frameHit);

      if (!f.active) {
        // Empty slot rails
        for (const y of [-0.64, 0.64]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.025, 0.09), this.mats.darkWood);
          rail.position.set(0, y, 0);
          fg.add(rail);
        }
        this.frameGroups.push({ id: f.id, group: fg, baseX, active: false });
        continue;
      }

      // Wooden frame bars
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.07, 0.18), this.mats.wood);
      topBar.position.set(0, 0.65, 0);
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.07, 0.18), this.mats.wood);
      botBar.position.set(0, -0.65, 0);
      const lBar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.30, 0.17), this.mats.wood);
      lBar.position.set(-0.345, 0, 0);
      const rBar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.30, 0.17), this.mats.wood);
      rBar.position.set(0.345, 0, 0);
      const midRib = new THREE.Mesh(new THREE.BoxGeometry(0.64, 1.22, 0.018), this.mats.waxOld);
      midRib.castShadow = true;
      midRib.receiveShadow = true;
      fg.add(topBar, botBar, lBar, rBar, midRib);

      // Double-sided hexagonal cells (96 instances = 48 front + 48 back)
      const rims = new THREE.InstancedMesh(this.ringGeo, this.mats.wax.clone(), 96);
      const fills = new THREE.InstancedMesh(this.fillGeo, this.mats.honey.clone(), 96);
      const caps = new THREE.InstancedMesh(this.capGeo, this.mats.wax.clone(), 96);
      rims.castShadow = rims.receiveShadow = true;
      fills.receiveShadow = true;
      fg.add(rims, fills, caps);

      for (let i = 0; i < 48; i++) {
        const row = Math.floor(i / 6), col = i % 6;
        const cx = (col - 2.5) * 0.102 + (row % 2 ? 0.025 : -0.025);
        const cy = (row - 3.5) * 0.146;

        // Front side
        this._dummy.position.set(cx, cy, 0.008);
        this._dummy.rotation.set(0, 0, 0);
        this._dummy.scale.set(1, 1, 1);
        this._dummy.updateMatrix();
        rims.setMatrixAt(i, this._dummy.matrix);

        // Back side
        this._dummy.position.set(cx, cy, -0.008);
        this._dummy.rotation.set(0, Math.PI, 0);
        this._dummy.updateMatrix();
        rims.setMatrixAt(i + 48, this._dummy.matrix);

        // Individual cell raycast hitbox (front)
        const cHit = new THREE.Mesh(this.cellHitGeo, new THREE.MeshBasicMaterial({ visible: false }));
        cHit.position.set(cx, cy, 0.03);
        cHit.userData = { kind: 'cell', frameId: f.id, index: i };
        fg.add(cHit);
        this.hitboxes.push(cHit);
      }
      rims.instanceMatrix.needsUpdate = true;

      this.frameGroups.push({ id: f.id, group: fg, baseX, active: true, rims, fills, caps, midRib });
    }
    this.syncVisuals(state);
  }

  setViewMode(mode) {
    this.viewMode = mode;
  }

  setExploded(val) {
    this.exploded = Math.max(0, Math.min(1, Number(val) || 0));
  }

  syncVisuals(state) {
    for (const fg of this.frameGroups) {
      fg.group.position.z = 0.14 + this.exploded * (fg.id * 0.35);
      if (!fg.active) continue;
      const frameData = state.frames[fg.id];
      const xray = this.viewMode === 'xray';
      fg.midRib.visible = !xray;
      fg.rims.material.transparent = xray;
      fg.rims.material.opacity = xray ? 0.32 : 1.0;

      for (let i = 0; i < 48; i++) {
        const c = frameData.cells[i];
        const row = Math.floor(i / 6), col = i % 6;
        const cx = (col - 2.5) * 0.102 + (row % 2 ? 0.025 : -0.025);
        const cy = (row - 3.5) * 0.146;

        // Determine color by viewMode
        if (this.viewMode === 'thermal') {
          const tNorm = Math.max(0, Math.min(1, (c.temp - 24) / 14));
          this._color.setHSL(0.65 - tNorm * 0.65, 0.85, 0.52);
        } else if (this.viewMode === 'occupancy') {
          this._color.set(c.state === 'empty' ? 0x3e4a3d : c.state === 'cleaning' ? 0x778866 : 0xe8a825);
        } else if (this.viewMode === 'categories') {
          this._color.set(CELL_STATES[c.state]?.color || '#d9bc7a');
        } else {
          // Natural
          if (c.state === 'capped_honey') this._color.set(0xf5c84c);
          else if (c.state === 'ripening_honey') this._color.set(0xe08d18);
          else if (c.state === 'nectar') this._color.set(0xf6df78);
          else if (c.state === 'pollen') this._color.set(0xd97d14);
          else if (c.state === 'egg' || c.state === 'larva') this._color.set(0xfaf4e0);
          else if (c.state === 'pupa' || c.state === 'capped_brood') this._color.set(0xb58643);
          else this._color.set(0x8e6628);
        }

        const hasFill = c.state !== 'empty' && c.state !== 'cleaning' && c.state !== 'building';
        const depthScale = hasFill ? Math.max(0.2, c.fill) : 0.001;

        for (const side of [0, 1]) {
          const idx = i + side * 48;
          const zSign = side === 0 ? 1 : -1;

          this._dummy.position.set(cx, cy, zSign * (0.022 + depthScale * 0.016));
          this._dummy.rotation.set(0, 0, 0);
          this._dummy.scale.set(1, 1, hasFill ? depthScale : 0.001);
          this._dummy.updateMatrix();
          fg.fills.setMatrixAt(idx, this._dummy.matrix);
          fg.fills.setColorAt(idx, this._color);

          // Capping dome for capped_honey & capped_brood
          const capped = c.state === 'capped_honey' || c.state === 'capped_brood';
          this._dummy.position.set(cx, cy, zSign * 0.048);
          this._dummy.rotation.set(0, side === 0 ? 0 : Math.PI, 0);
          this._dummy.scale.set(capped ? 1 : 0.001, capped ? 1 : 0.001, capped ? 0.55 : 0.001);
          this._dummy.updateMatrix();
          fg.caps.setMatrixAt(idx, this._dummy.matrix);
          fg.caps.setColorAt(idx, this._color.set(c.state === 'capped_honey' ? 0xf7e7b8 : 0xb88642));
        }
      }
      fg.fills.instanceMatrix.needsUpdate = true;
      if (fg.fills.instanceColor) fg.fills.instanceColor.needsUpdate = true;
      fg.caps.instanceMatrix.needsUpdate = true;
      if (fg.caps.instanceColor) fg.caps.instanceColor.needsUpdate = true;
    }

    if (this.selectedCell) {
      const { frameId, index } = this.selectedCell;
      const fg = this.frameGroups[frameId];
      if (fg && fg.active) {
        const row = Math.floor(index / 6), col = index % 6;
        const cx = (col - 2.5) * 0.102 + (row % 2 ? 0.025 : -0.025);
        const cy = (row - 3.5) * 0.146;
        this.selectRing.position.set(fg.group.position.x + cx, fg.group.position.y + cy, fg.group.position.z + 0.06);
        this.selectRing.visible = true;
      } else {
        this.selectRing.visible = false;
      }
    }
  }
}
