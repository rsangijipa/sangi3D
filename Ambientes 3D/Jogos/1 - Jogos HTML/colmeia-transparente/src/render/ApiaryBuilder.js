/**
 * ApiaryBuilder.js — High-detail wooden observation hive with joints, screws,
 * hinges, latches, ventilation slots, landing board, glass panels, removable roof,
 * exploded view, and monitoring gauges (thermometer & hygrometer).
 */
import * as THREE from 'three';

export class ApiaryBuilder {
  constructor(scene, mats) {
    this.scene = scene;
    this.mats = mats;
    this.root = new THREE.Group();
    this.root.position.set(-1.8, 0, 0);
    scene.add(this.root);

    this.roofGroup = new THREE.Group();
    this.frontGlassGroup = new THREE.Group();
    this.backPanel = null;
    this.sideLeft = null;
    this.sideRight = null;
    this.tempNeedle = null;
    this.humNeedle = null;
    this.inspectionOpen = false;
    this.exploded = 0;

    this._build();
  }

  _box(mat, x, y, z, sx, sy, sz, parent = this.root) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  _cyl(mat, x, y, z, r, h, parent = this.root, rotX = 0, rotZ = 0) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12), mat);
    m.position.set(x, y, z);
    m.rotation.set(rotX, 0, rotZ);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  _build() {
    const { wood, darkWood, brass, iron, glass } = this.mats;

    // 4 legs + brass feet
    for (const x of [-1.08, 1.08]) {
      for (const z of [-0.36, 0.36]) {
        this._box(darkWood, x, 0.24, z, 0.14, 0.48, 0.14);
        this._box(iron, x, 0.02, z, 0.16, 0.04, 0.16);
      }
    }

    // Floor & landing board with entrance slot
    this._box(wood, 0, 0.52, 0, 2.54, 0.16, 1.14);
    this._box(wood, 0, 0.56, 0.78, 1.05, 0.06, 0.52); // landing platform
    this._box(darkWood, -0.45, 0.62, 0.62, 0.18, 0.08, 0.12);
    this._box(darkWood, 0.45, 0.62, 0.62, 0.18, 0.08, 0.12);

    // Back wall
    this.backPanel = this._box(wood, 0, 1.41, -0.50, 2.54, 1.78, 0.12);

    // Left & right walls with rails & ventilation louvres
    this.sideLeft = new THREE.Group();
    this.sideRight = new THREE.Group();
    this.root.add(this.sideLeft, this.sideRight);

    for (const [grp, sx] of [[this.sideLeft, -1], [this.sideRight, 1]]) {
      this._box(wood, sx * 1.22, 1.41, 0, 0.14, 1.78, 1.08, grp);
      for (const y of [0.71, 2.10]) {
        this._box(darkWood, sx * 1.22, y, 0, 0.18, 0.07, 1.14, grp);
      }
      // Screws along vertical edges
      for (const y of [0.75, 1.2, 1.65, 2.05]) {
        this._cyl(brass, sx * 1.295, y, 0.44, 0.014, 0.02, grp, 0, Math.PI / 2);
        this._cyl(brass, sx * 1.295, y, -0.44, 0.014, 0.02, grp, 0, Math.PI / 2);
      }
      // Ventilation slots
      for (let v = 0; v < 4; v++) {
        this._box(iron, sx * 1.29, 1.85 + v * 0.045, 0, 0.02, 0.02, 0.34, grp);
      }
    }

    // Internal frame support rails (3 slots)
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.78;
      this._box(darkWood, x, 0.69, 0.14, 0.72, 0.05, 0.36);
      this._box(darkWood, x, 2.09, 0.14, 0.72, 0.05, 0.36);
    }

    // Front observation glass panel + frame + hinges + latches
    this.root.add(this.frontGlassGroup);
    this.frontGlassGroup.position.set(-1.16, 1.41, 0.55); // pivot on left hinge
    const gFrame = new THREE.Group();
    gFrame.position.set(1.16, 0, 0);
    this.frontGlassGroup.add(gFrame);

    this._box(glass, 0, 0, 0, 2.28, 1.64, 0.024, gFrame);
    this._box(darkWood, 0, 0.84, 0, 2.34, 0.06, 0.04, gFrame);
    this._box(darkWood, 0, -0.84, 0, 2.34, 0.06, 0.04, gFrame);
    this._box(darkWood, -1.14, 0, 0, 0.06, 1.68, 0.04, gFrame);
    this._box(darkWood, 1.14, 0, 0, 0.06, 1.68, 0.04, gFrame);
    // Hinges & latches
    for (const y of [-0.55, 0.55]) {
      this._box(brass, -1.16, y, 0.02, 0.06, 0.11, 0.02, gFrame);
      this._box(brass, 1.15, y, 0.02, 0.05, 0.09, 0.03, gFrame);
    }
    // Brass plaque
    this._box(brass, 0, 0.84, 0.03, 0.55, 0.05, 0.01, gFrame);

    // Removable pitched roof
    this.root.add(this.roofGroup);
    this.roofGroup.position.set(0, 2.34, 0);
    this._box(wood, 0, 0, 0, 2.68, 0.13, 1.28, this.roofGroup);
    const cap = this._box(darkWood, 0, 0.11, -0.06, 2.82, 0.10, 1.38, this.roofGroup);
    cap.rotation.x = 0.09;

    // Monitoring gauges on right wall (Thermometer & Hygrometer)
    const gaugeGroup = new THREE.Group();
    gaugeGroup.position.set(1.30, 1.38, 0.12);
    gaugeGroup.rotation.y = Math.PI / 2;
    this.sideRight.add(gaugeGroup);

    for (const [gx, isTemp] of [[-0.16, true], [0.16, false]]) {
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 20), brass);
      bezel.rotation.x = Math.PI / 2;
      bezel.position.set(gx, 0, 0);
      gaugeGroup.add(bezel);
      const face = new THREE.Mesh(
        new THREE.CircleGeometry(0.095, 20),
        new THREE.MeshStandardMaterial({ color: 0xfaf5e6, roughness: 0.4 })
      );
      face.position.set(gx, 0, 0.017);
      gaugeGroup.add(face);
      const needle = new THREE.Mesh(
        new THREE.BoxGeometry(0.008, 0.07, 0.005),
        new THREE.MeshBasicMaterial({ color: isTemp ? 0xb33922 : 0x265985 })
      );
      needle.position.set(gx, 0, 0.022);
      gaugeGroup.add(needle);
      if (isTemp) this.tempNeedle = needle;
      else this.humNeedle = needle;
    }
  }

  setInspectionOpen(open) {
    this.inspectionOpen = !!open;
  }

  setExploded(val) {
    this.exploded = Math.max(0, Math.min(1, Number(val) || 0));
  }

  update(dt, hiveTemp, hiveHumidity) {
    // Smoothly animate glass door & roof
    const targetDoor = this.inspectionOpen ? -Math.PI * 0.42 : 0;
    this.frontGlassGroup.rotation.y += (targetDoor - this.frontGlassGroup.rotation.y) * Math.min(1, dt * 6);

    const targetRoofY = 2.34 + (this.inspectionOpen ? 0.42 : 0) + this.exploded * 0.75;
    this.roofGroup.position.y += (targetRoofY - this.roofGroup.position.y) * Math.min(1, dt * 6);

    this.backPanel.position.z = -0.50 - this.exploded * 0.65;
    this.sideLeft.position.x = -this.exploded * 0.55;
    this.sideRight.position.x = this.exploded * 0.55;

    if (this.tempNeedle) {
      const normT = Math.max(-1, Math.min(1, (hiveTemp - 30) / 10));
      this.tempNeedle.rotation.z = -normT * 1.1;
    }
    if (this.humNeedle) {
      const normH = Math.max(-1, Math.min(1, (hiveHumidity - 55) / 35));
      this.humNeedle.rotation.z = -normH * 1.1;
    }
  }
}
