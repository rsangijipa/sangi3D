/**
 * BotanicalGarden.js — Naturalistic rural meadow, 18 interactive flower plots,
 * 12 detailed botanical species (stems, leaves, buds, petals, stamens, anthers,
 * nectar droplets), mossy rocks, fallen logs, shallow water trough, wooden fence,
 * distant trees, instanced grass blades, wind sway & bee landing deflection.
 */
import * as THREE from 'three';
import { PLANT_SPECIES } from '../core/Config.js';
import { GARDEN_PLOTS } from '../sim/Plots.js';

export class BotanicalGarden {
  constructor(scene, mats, grassCount = 900) {
    this.scene = scene;
    this.mats = mats;
    this.root = new THREE.Group();
    scene.add(this.root);

    this.plotHitboxes = [];
    this.flowerMeshes = new Map();
    this.waterMesh = null;
    this.grassInst = null;
    this._sr = 4099;

    this._buildTerrain(grassCount);
    this._buildPlots();
  }

  _rand() {
    this._sr = (Math.imul(this._sr, 1664525) + 1013904223) >>> 0;
    return this._sr / 4294967296;
  }

  _buildTerrain(grassCount) {
    const { grass, soil, wood, darkWood, stone, moss, water } = this.mats;

    // Main meadow ground
    const ground = new THREE.Mesh(new THREE.BoxGeometry(44, 0.24, 44), grass);
    ground.position.set(0, -0.13, 0);
    ground.receiveShadow = true;
    this.root.add(ground);

    // Irregular garden soil beds & dirt footpath
    const mainBed = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.35, 0.06, 24), soil);
    mainBed.scale.set(1.25, 1, 0.88);
    mainBed.position.set(2.35, -0.01, 0.15);
    mainBed.receiveShadow = true;
    this.root.add(mainBed);

    const apiaryPad = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.8, 0.06, 18), soil);
    apiaryPad.position.set(-1.8, -0.01, 0.1);
    apiaryPad.receiveShadow = true;
    this.root.add(apiaryPad);

    // Dirt stepping path between apiary, garden, and lab
    for (let i = 0; i < 9; i++) {
      const step = new THREE.Mesh(new THREE.CylinderGeometry(0.24 + this._rand() * 0.1, 0.28, 0.04, 10), stone);
      step.position.set(-4.2 + i * 0.72, 0.005, 1.45 - Math.sin(i * 0.5) * 0.35);
      step.receiveShadow = true;
      this.root.add(step);
    }

    // Shallow water trough / stone fountain for bee hydration
    const trough = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.16, 16), stone);
    trough.position.set(0.2, 0.06, 2.25);
    trough.castShadow = trough.receiveShadow = true;
    this.root.add(trough);

    this.waterMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.03, 16), water);
    this.waterMesh.position.set(0.2, 0.13, 2.25);
    this.root.add(this.waterMesh);

    // Floating cork landing pads in water trough
    for (const [cx, cz] of [[0.08, 2.18], [0.32, 2.32]]) {
      const cork = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.08), wood);
      cork.position.set(cx, 0.145, cz);
      cork.rotation.y = this._rand() * 3;
      this.root.add(cork);
    }

    // Mossy rocks & fallen log
    for (let i = 0; i < 14; i++) {
      const a = this._rand() * Math.PI * 2;
      const rx = 2.4 + Math.cos(a) * (3.6 + this._rand() * 1.4);
      const rz = Math.sin(a) * (2.6 + this._rand() * 1.2);
      const rSize = 0.14 + this._rand() * 0.22;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rSize, 1), stone);
      rock.position.set(rx, rSize * 0.45, rz);
      rock.scale.set(1.2, 0.65, 1.0);
      rock.rotation.set(this._rand(), this._rand() * 3, 0);
      rock.castShadow = rock.receiveShadow = true;
      this.root.add(rock);

      if (i % 2 === 0) {
        const mossCap = new THREE.Mesh(new THREE.SphereGeometry(rSize * 0.72, 7, 5), moss);
        mossCap.position.set(rx, rSize * 0.7, rz);
        mossCap.scale.set(1.1, 0.35, 0.9);
        this.root.add(mossCap);
      }
    }

    const fallenLog = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.20, 2.4, 10), darkWood);
    fallenLog.rotation.set(0.04, 0.42, Math.PI / 2);
    fallenLog.position.set(-0.4, 0.14, -2.55);
    fallenLog.castShadow = fallenLog.receiveShadow = true;
    this.root.add(fallenLog);

    // Wooden rustic fence behind apiary & meadow
    for (let i = -3; i <= 4; i++) {
      const fx = i * 1.65;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.95, 8), darkWood);
      post.position.set(fx, 0.46, -3.8);
      post.castShadow = true;
      this.root.add(post);
      if (i < 4) {
        for (const ry of [0.35, 0.72]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.06, 0.04), wood);
          rail.position.set(fx + 0.825, ry, -3.8);
          rail.castShadow = true;
          this.root.add(rail);
        }
      }
    }

    // Instanced grass blades & distant tree line
    const bladeGeo = new THREE.ConeGeometry(0.028, 0.26, 4);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x6b8744, roughness: 0.94 });
    this.grassInst = new THREE.InstancedMesh(bladeGeo, bladeMat, grassCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < grassCount; i++) {
      let x = (this._rand() - 0.5) * 20;
      let z = (this._rand() - 0.5) * 16;
      if (x > -2.5 && x < 4.8 && Math.abs(z) < 2.2) z = (z < 0 ? -1 : 1) * (2.3 + this._rand() * 3.5);
      dummy.position.set(x, 0.08, z);
      dummy.scale.set(0.6 + this._rand(), 0.5 + this._rand() * 1.1, 0.6 + this._rand());
      dummy.rotation.set((this._rand() - 0.5) * 0.4, this._rand() * 6.28, (this._rand() - 0.5) * 0.4);
      dummy.updateMatrix();
      this.grassInst.setMatrixAt(i, dummy.matrix);
    }
    this.grassInst.instanceMatrix.needsUpdate = true;
    this.root.add(this.grassInst);

    // Distant multi-species trees
    const trunkMat = darkWood;
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x506e34, roughness: 0.92 });
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.26, 2.4, 8), trunkMat, 22);
    const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.2, 1), crownMat, 66);
    const col = new THREE.Color();
    for (let i = 0; i < 22; i++) {
      const a = -Math.PI * 0.95 + (i / 21) * Math.PI * 1.15 + this._rand() * 0.08;
      const r = 13 + this._rand() * 6;
      const tx = Math.cos(a) * r, tz = Math.sin(a) * r - 2.5;
      dummy.position.set(tx, 1.1, tz);
      dummy.rotation.set(0, this._rand() * 3, 0);
      dummy.scale.set(1, 0.9 + this._rand() * 0.5, 1);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      for (let j = 0; j < 3; j++) {
        const s = 0.9 + this._rand() * 0.9;
        dummy.position.set(tx + (this._rand() - 0.5) * 1.2, 2.4 + j * 0.65, tz + (this._rand() - 0.5) * 1.2);
        dummy.scale.set(s, s * 0.85, s);
        dummy.updateMatrix();
        crowns.setMatrixAt(i * 3 + j, dummy.matrix);
        col.setHSL(0.24 + this._rand() * 0.06, 0.42, 0.22 + this._rand() * 0.08);
        crowns.setColorAt(i * 3 + j, col);
      }
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    this.root.add(trunks, crowns);
  }

  _buildPlots() {
    const plotGeo = new THREE.CylinderGeometry(0.24, 0.27, 0.045, 14);
    for (const p of GARDEN_PLOTS) {
      const m = new THREE.Mesh(plotGeo, this.mats.soil);
      m.position.set(p.pos[0], 0.022, p.pos[2]);
      m.receiveShadow = true;
      m.userData = { kind: 'plant', id: p.id };
      this.root.add(m);
      this.plotHitboxes.push(m);
    }
  }

  rebuildFlowers(state) {
    for (const entry of this.flowerMeshes.values()) {
      this.root.remove(entry.group);
    }
    this.flowerMeshes.clear();

    for (const fl of state.flowers) {
      const plot = GARDEN_PLOTS[fl.id];
      if (!plot) continue;
      const sp = PLANT_SPECIES[fl.type] || PLANT_SPECIES[0];
      const g = new THREE.Group();
      g.position.set(plot.pos[0], 0.04, plot.pos[2]);

      const stemMat = new THREE.MeshStandardMaterial({ color: sp.stemColor, roughness: 0.86 });
      const petalMat = new THREE.MeshStandardMaterial({ color: sp.color, roughness: 0.65, side: THREE.DoubleSide });
      const accentMat = new THREE.MeshStandardMaterial({ color: sp.accent, roughness: 0.72 });
      const nectarMat = new THREE.MeshPhysicalMaterial({ color: 0xfff0b0, roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.85 });

      const count = sp.shape === 'spike' || sp.shape === 'shrub' ? 3 : 1;
      let nectarDrop = null;

      for (let s = 0; s < count; s++) {
        const ox = (s - (count - 1) / 2) * 0.085;
        const h = sp.height * (0.85 + s * 0.08);
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.015, h, 7), stemMat);
        stem.position.set(ox, h / 2, 0);
        stem.castShadow = true;
        g.add(stem);

        // Leaves along stem
        for (const side of [-1, 1]) {
          const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 4), stemMat);
          leaf.scale.set(1.3, 0.25, 0.55);
          leaf.position.set(ox + side * 0.042, h * (0.35 + (side > 0 ? 0.12 : 0)), 0);
          leaf.rotation.z = side * 0.5;
          g.add(leaf);
        }

        if (sp.shape === 'spike' || sp.shape === 'shrub') {
          for (let ring = 0; ring < 4; ring++) {
            for (let k = 0; k < 4; k++) {
              const a = (k * Math.PI) / 2 + ring * 0.45;
              const floret = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 5), petalMat);
              floret.position.set(ox + Math.cos(a) * 0.028, h + ring * 0.032, Math.sin(a) * 0.028);
              g.add(floret);
            }
          }
        } else if (sp.shape === 'clover') {
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), petalMat);
          head.position.set(ox, h, 0);
          g.add(head);
        } else if (sp.shape === 'bell') {
          for (let b = 0; b < 3; b++) {
            const bell = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.08, 7, 1, true), petalMat);
            bell.rotation.set(0.7, b * 2.1, 0);
            bell.position.set(ox + Math.cos(b * 2.1) * 0.04, h - 0.02, Math.sin(b * 2.1) * 0.04);
            g.add(bell);
          }
        } else {
          // Daisy / Sunflower / Zinnia radial petals + stamens + nectar droplet
          const pCount = sp.shape === 'sunflower' ? 18 : sp.shape === 'zinnia' ? 14 : 10;
          const rad = sp.shape === 'sunflower' ? 0.13 : 0.075;
          for (let k = 0; k < pCount; k++) {
            const a = (k * Math.PI * 2) / pCount;
            const petal = new THREE.Mesh(new THREE.SphereGeometry(rad * 0.52, 6, 4), petalMat);
            petal.scale.set(1.2, 0.22, 0.45);
            petal.position.set(ox + Math.cos(a) * rad, h, Math.sin(a) * rad);
            petal.rotation.y = -a;
            g.add(petal);
          }
          const disk = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.55, rad * 0.55, 0.028, 10), accentMat);
          disk.position.set(ox, h + 0.008, 0);
          g.add(disk);
        }

        if (s === 0) {
          nectarDrop = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), nectarMat);
          nectarDrop.position.set(ox, h + 0.025, 0);
          g.add(nectarDrop);
        }
      }

      this.root.add(g);
      this.flowerMeshes.set(fl.id, { group: g, nectarDrop, bend: 0 });
    }
  }

  update(state, time, dt) {
    const wind = state.windSpeed || 0.8;
    // Check if any bee is landed on a flower for physical stem deflection
    const landedPlots = new Set();
    for (const a of state.agents) {
      if (a.phase === 'land' || a.phase === 'collect_nectar' || a.phase === 'collect_pollen') {
        landedPlots.add(a.targetPlot);
      }
    }

    for (const fl of state.flowers) {
      const entry = this.flowerMeshes.get(fl.id);
      if (!entry) continue;
      entry.group.scale.setScalar(0.35 + fl.growth * 0.65);

      const targetBend = landedPlots.has(fl.id) ? 0.16 : 0;
      entry.bend += (targetBend - entry.bend) * Math.min(1, dt * 8);

      const sway = Math.sin(time * (1.2 + wind * 0.4) + fl.id * 0.9) * (0.03 + wind * 0.025);
      entry.group.rotation.z = sway + entry.bend;
      entry.group.rotation.x = Math.cos(time * 1.1 + fl.id) * (0.02 + wind * 0.015);

      if (entry.nectarDrop) {
        const sp = PLANT_SPECIES[fl.type] || PLANT_SPECIES[0];
        const ratio = Math.max(0.01, fl.nectar / sp.maxNectar);
        entry.nectarDrop.visible = fl.stage === 'bloom' && fl.nectar > 0.2;
        entry.nectarDrop.scale.setScalar(0.4 + ratio * 0.9);
      }
    }

    if (this.waterMesh) {
      this.waterMesh.position.y = 0.13 + Math.sin(time * 2.2) * 0.002;
    }
  }
}
