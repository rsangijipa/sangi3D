/**
 * ObservationLab.js — Tertiary scientific observation station:
 * wooden workbench, virtual microscope, magnifying glass, pollen/wax samples,
 * honey jars (reflecting harvested count), scale, and field journal.
 */
import * as THREE from 'three';

export class ObservationLab {
  constructor(scene, mats) {
    this.scene = scene;
    this.mats = mats;
    this.root = new THREE.Group();
    this.root.position.set(-4.8, 0, 1.85);
    this.root.rotation.y = 0.45;
    scene.add(this.root);

    this.hitboxes = [];
    this.jarFills = [];
    this.pourStream = null;
    this._pourTimer = 0;

    this._build();
  }

  _box(mat, x, y, z, sx, sy, sz) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    this.root.add(m);
    return m;
  }

  _build() {
    const { wood, darkWood, brass, iron, glass, honey, wax, pollenMat } = this.mats;

    // Workbench
    this._box(wood, 0, 0.72, 0, 1.85, 0.08, 0.95);
    for (const x of [-0.82, 0.82]) {
      for (const z of [-0.38, 0.38]) {
        this._box(darkWood, x, 0.35, z, 0.09, 0.70, 0.09);
      }
    }

    // Virtual Microscope (interactive)
    const scopeGroup = new THREE.Group();
    scopeGroup.position.set(-0.48, 0.76, 0.05);
    this.root.add(scopeGroup);

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.26), iron);
    base.position.y = 0.02;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.06), iron);
    arm.position.set(0, 0.16, -0.06);
    const stage = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.16), iron);
    stage.position.set(0, 0.14, 0.03);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.20, 12), brass);
    tube.position.set(0, 0.27, 0.03);
    tube.rotation.x = 0.2;
    scopeGroup.add(base, arm, stage, tube);

    const scopeHit = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.30), new THREE.MeshBasicMaterial({ visible: false }));
    scopeHit.position.set(-0.48, 0.96, 0.05);
    scopeHit.userData = { kind: 'lab', action: 'microscope' };
    this.root.add(scopeHit);
    this.hitboxes.push(scopeHit);

    // Magnifying glass
    const lensRing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.01, 8, 20), brass);
    lensRing.rotation.x = Math.PI / 2;
    lensRing.position.set(-0.1, 0.78, 0.24);
    const lensGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.01, 16), glass);
    lensGlass.position.set(-0.1, 0.78, 0.24);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.16, 8), darkWood);
    handle.rotation.set(Math.PI / 2, 0, -0.5);
    handle.position.set(-0.02, 0.78, 0.36);
    this.root.add(lensRing, lensGlass, handle);

    // Pollen & Wax sample dishes
    for (const [dx, mat] of [[0.14, pollenMat], [0.34, wax]]) {
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 14), glass);
      dish.position.set(dx, 0.77, -0.15);
      const sample = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), mat);
      sample.scale.set(1, 0.45, 1);
      sample.position.set(dx, 0.78, -0.15);
      this.root.add(dish, sample);
    }

    // Honey Jars (3 glass jars that fill up as jars are harvested)
    for (let j = 0; j < 3; j++) {
      const jx = 0.22 + j * 0.22;
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.19, 14), glass);
      jar.position.set(jx, 0.855, 0.16);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.025, 14), brass);
      lid.position.set(jx, 0.96, 0.16);
      const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.15, 12), honey);
      fill.position.set(jx, 0.84, 0.16);
      fill.visible = false;
      this.root.add(jar, lid, fill);
      this.jarFills.push(fill);
    }

    // Honey pour stream (visible during extraction animation)
    this.pourStream = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.32, 8), honey);
    this.pourStream.position.set(0.44, 1.08, 0.16);
    this.pourStream.visible = false;
    this.root.add(this.pourStream);

    // Open Field Journal (interactive)
    const journal = this._box(new THREE.MeshStandardMaterial({ color: 0xf6eed6, roughness: 0.85 }), -0.12, 0.77, -0.14, 0.28, 0.025, 0.22);
    journal.rotation.y = 0.18;
    journal.userData = { kind: 'lab', action: 'journal' };
    this.hitboxes.push(journal);
  }

  triggerPour() {
    this._pourTimer = 2.2;
  }

  update(state, dt) {
    const jars = state.jars || 0;
    for (let i = 0; i < this.jarFills.length; i++) {
      this.jarFills[i].visible = jars > i;
    }
    if (this._pourTimer > 0) {
      this._pourTimer -= dt;
      this.pourStream.visible = true;
      this.pourStream.scale.x = this.pourStream.scale.z = 0.8 + Math.sin(this._pourTimer * 18) * 0.2;
    } else {
      this.pourStream.visible = false;
    }
  }
}
