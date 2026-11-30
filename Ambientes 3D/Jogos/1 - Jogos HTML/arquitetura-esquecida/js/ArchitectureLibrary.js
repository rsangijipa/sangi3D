import * as THREE from 'three';

/**
 * ArchitectureLibrary v2.0 — Reusable 3D architectural modules:
 * Real semicircular arched windows (EllipseCurve+ExtrudeGeometry),
 * classical columns with entasis (LatheGeometry), turned balusters,
 * chandeliers, period furniture, ferns, creeping vines, and ornamental details.
 *
 * AE-09: Box windows replaced by genuine arched geometry.
 * AE-03: Collider info exposed via userData.collider on balustrade posts.
 */
export class ArchitectureLibrary {
  constructor(mats) {
    this.mats = mats;
  }

  /* ─── ARCHED WINDOW WALL ─────────────────────────────────────────────────── */

  /**
   * Wall segment with a TRUE semicircular arched window opening.
   * Uses Shape + ExtrudeGeometry so the opening is actual void geometry.
   */
  createArchedWindowWall({
    width = 3.2,
    height = 4.2,
    thickness = 0.38,
    winW = 1.6,
    winH = 2.5,
    sillY = 0.9,
    decayGroup,
    histGroup,
    swayingMeshes,
  }) {
    const group = new THREE.Group();
    const matWall = this.mats.plasterExt;
    const matStone = this.mats.stone;
    const matWood = this.mats.wood;

    // --- Wall with void opening using Shape + hole ---
    const archR = winW / 2;
    const straightH = winH - archR; // rectangular portion height below the arch

    const wallShape = new THREE.Shape();
    wallShape.moveTo(-width / 2, 0);
    wallShape.lineTo(width / 2, 0);
    wallShape.lineTo(width / 2, height);
    wallShape.lineTo(-width / 2, height);
    wallShape.closePath();

    // Hole = rectangular section + semicircular arch
    const hole = new THREE.Path();
    hole.moveTo(-archR, sillY);
    hole.lineTo(-archR, sillY + straightH);
    hole.absarc(0, sillY + straightH, archR, Math.PI, 0, true);
    hole.lineTo(archR, sillY);
    hole.closePath();
    wallShape.holes.push(hole);

    const extOpts = { depth: thickness, bevelEnabled: false };
    const wallGeo = new THREE.ExtrudeGeometry(wallShape, extOpts);
    wallGeo.translate(0, 0, -thickness / 2);
    const wallMesh = new THREE.Mesh(wallGeo, matWall);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    group.add(wallMesh);

    // --- Stone sill ---
    const sill = new THREE.Mesh(
      new THREE.BoxGeometry(winW + 0.28, 0.14, thickness + 0.16),
      matStone
    );
    sill.position.y = sillY;
    sill.castShadow = true;
    group.add(sill);

    // --- Arch stone surround ---
    const archSurroundPts = [];
    for (let i = 0; i <= 20; i++) {
      const a = Math.PI * (i / 20);
      archSurroundPts.push(
        new THREE.Vector2(Math.cos(a) * (archR + 0.11), Math.sin(a) * (archR + 0.11))
      );
    }
    for (let i = 20; i >= 0; i--) {
      const a = Math.PI * (i / 20);
      archSurroundPts.push(
        new THREE.Vector2(Math.cos(a) * archR, Math.sin(a) * archR)
      );
    }
    const archSurroundShape = new THREE.Shape(archSurroundPts);
    const archSurroundGeo = new THREE.ExtrudeGeometry(archSurroundShape, {
      depth: thickness + 0.1,
      bevelEnabled: false,
    });
    archSurroundGeo.translate(0, 0, -(thickness + 0.1) / 2);
    const archSurround = new THREE.Mesh(archSurroundGeo, matStone);
    archSurround.position.set(0, sillY + straightH, 0);
    archSurround.castShadow = true;
    group.add(archSurround);

    // --- Keystone at crown ---
    const keystone = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.32, thickness + 0.14),
      matStone
    );
    keystone.position.set(0, sillY + straightH + archR + 0.11, 0);
    group.add(keystone);

    // --- Wooden frame + mullions ---
    const frameH = straightH + archR - 0.08;
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, frameH, 0.08), matWood);
    vBar.position.set(0, sillY + frameH / 2, 0);
    const hBar1 = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.04, 0.06, 0.08), matWood);
    hBar1.position.set(0, sillY + frameH * 0.38, 0);
    const hBar2 = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.04, 0.06, 0.08), matWood);
    hBar2.position.set(0, sillY + frameH * 0.72, 0);
    group.add(vBar, hBar1, hBar2);

    // --- Historical glass pane (parented to group, toggled by histGroup visibility) ---
    if (histGroup) {
      const pane = new THREE.Mesh(
        new THREE.PlaneGeometry(winW - 0.1, frameH - 0.1),
        this.mats.glass
      );
      pane.position.set(0, sillY + frameH / 2, 0.01);
      group.userData._histPane = pane;
      group.add(pane);
    }

    // --- Torn curtain / tarp (decay) ---
    if (decayGroup && swayingMeshes) {
      const curtain = new THREE.Mesh(
        new THREE.PlaneGeometry(winW * 0.48, frameH * 0.82, 4, 8),
        this.mats.fabric
      );
      curtain.position.set(-winW * 0.22, sillY + frameH * 0.52, 0.12);
      curtain.userData.swayPhase = Math.random() * Math.PI * 2;
      curtain.userData.swayAmp = 0.09;
      group.userData._decayCurtain = curtain;
      swayingMeshes.push(curtain);
    }

    return group;
  }

  /* ─── CLASSICAL COLUMN ───────────────────────────────────────────────────── */

  createColumn(height = 4.2, radius = 0.24) {
    const g = new THREE.Group();

    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(radius * 2.8, 0.34, radius * 2.8),
      this.mats.stone
    );
    plinth.position.y = 0.17;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    g.add(plinth);

    // Entasis shaft via LatheGeometry
    const shaftH = height - 0.9;
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const entasis = Math.sin(t * Math.PI) * radius * 0.06;
      const r = radius * (1 - t * 0.18) + entasis;
      pts.push(new THREE.Vector2(r, t * shaftH));
    }
    const shaft = new THREE.Mesh(
      new THREE.LatheGeometry(pts, 18),
      this.mats.plasterExt
    );
    shaft.position.y = 0.34;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    g.add(shaft);

    // Echinus molding
    const echinusPts = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const r = radius * 0.84 + Math.sin(t * Math.PI * 0.5) * radius * 0.28;
      echinusPts.push(new THREE.Vector2(r, t * 0.22));
    }
    const echinus = new THREE.Mesh(
      new THREE.LatheGeometry(echinusPts, 16),
      this.mats.stone
    );
    echinus.position.y = 0.34 + shaftH;
    g.add(echinus);

    const abacus = new THREE.Mesh(
      new THREE.BoxGeometry(radius * 2.7, 0.2, radius * 2.7),
      this.mats.stone
    );
    abacus.position.y = height - 0.14;
    abacus.castShadow = true;
    g.add(abacus);

    return g;
  }

  /* ─── BALUSTRADE ─────────────────────────────────────────────────────────── */

  createBalustrade(length = 4, height = 0.95) {
    const g = new THREE.Group();

    const railTop = new THREE.Mesh(
      new THREE.BoxGeometry(length, 0.1, 0.14),
      this.mats.stone
    );
    railTop.position.y = height;
    railTop.castShadow = true;
    g.add(railTop);

    const railBot = new THREE.Mesh(
      new THREE.BoxGeometry(length, 0.1, 0.14),
      this.mats.stone
    );
    railBot.position.y = 0.05;
    g.add(railBot);

    // Turned balusters via LatheGeometry
    const balusterPts = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const h = t * (height - 0.18);
      const r = 0.028 + Math.sin(t * Math.PI) * 0.038 + (t < 0.1 || t > 0.9 ? 0.01 : 0);
      balusterPts.push(new THREE.Vector2(r, h));
    }
    const balGeo = new THREE.LatheGeometry(balusterPts, 10);

    const count = Math.max(2, Math.floor(length / 0.32));
    for (let i = 0; i <= count; i++) {
      const px = -length / 2 + (i / count) * length;
      const bal = new THREE.Mesh(balGeo, this.mats.stone);
      bal.position.set(px, 0.1, 0);
      bal.castShadow = true;
      bal.userData.collider = { hw: 0.06, hd: 0.06 };
      g.add(bal);
    }

    return g;
  }

  /* ─── CHANDELIER ─────────────────────────────────────────────────────────── */

  createChandelier(histLights = []) {
    const g = new THREE.Group();

    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 2.4, 8),
      this.mats.iron
    );
    rod.position.y = 1.2;
    g.add(rod);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.042, 10, 32),
      this.mats.brass
    );
    ring.rotation.x = Math.PI / 2;
    g.add(ring);

    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.032, 8, 24),
      this.mats.brass
    );
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = 0.22;
    g.add(innerRing);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const arm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.016, 0.98, 6),
        this.mats.brass
      );
      arm.position.set(Math.cos(a) * 0.49, 0, Math.sin(a) * 0.49);
      arm.rotation.z = Math.PI / 2;
      arm.rotation.y = a;
      g.add(arm);
    }

    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b5,
      emissive: 0xffb85c,
      emissiveIntensity: 0.0,
      roughness: 0.3,
    });

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.04, 0.12, 8),
        this.mats.brass
      );
      cup.position.set(Math.cos(a) * 0.95, 0.06, Math.sin(a) * 0.95);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), bulbMat);
      bulb.position.set(Math.cos(a) * 0.95, 0.18, Math.sin(a) * 0.95);
      g.add(cup, bulb);
    }

    const pt = new THREE.PointLight(0xffbe73, 0, 16, 1.5);
    pt.position.y = -0.2;
    g.add(pt);
    histLights.push({ light: pt, bulbMat, maxIntensity: 20 });
    return g;
  }

  /* ─── WEED CLUSTER ───────────────────────────────────────────────────────── */

  createWeedCluster(scale = 1) {
    const g = new THREE.Group();
    const bladeGeo = new THREE.ConeGeometry(0.055, 0.44, 4);
    bladeGeo.translate(0, 0.22, 0);
    for (let i = 0; i < 7; i++) {
      const b = new THREE.Mesh(bladeGeo, this.mats.foliage);
      const a = (i / 7) * Math.PI * 2 + Math.random() * 0.4;
      b.rotation.z = (Math.random() - 0.5) * 0.65;
      b.rotation.x = (Math.random() - 0.5) * 0.65;
      b.rotation.y = a;
      b.scale.setScalar((0.7 + Math.random() * 0.6) * scale);
      b.castShadow = true;
      g.add(b);
    }
    return g;
  }

  /* ─── FERN ───────────────────────────────────────────────────────────────── */

  createFern(scale = 1) {
    const g = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const len = 0.42 + Math.random() * 0.22;
      const frond = new THREE.Mesh(
        new THREE.PlaneGeometry(0.12, len, 1, 4),
        this.mats.foliage
      );
      frond.rotation.y = a;
      frond.rotation.x = -Math.PI * 0.22;
      frond.position.set(
        Math.cos(a) * len * 0.4,
        len * 0.3,
        Math.sin(a) * len * 0.4
      );
      frond.userData.swayPhase = a;
      frond.userData.swayAmp = 0.05;
      frond.scale.setScalar(scale);
      g.add(frond);
    }
    return g;
  }

  /* ─── CREEPING VINE ──────────────────────────────────────────────────────── */

  createCreepingVine(length = 2.2, swayingMeshes = []) {
    const g = new THREE.Group();
    const segments = 5;
    for (let i = 0; i < segments; i++) {
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018 - i * 0.002, 0.022 - i * 0.002, length / segments, 5),
        this.mats.foliage
      );
      seg.position.y = (i + 0.5) * (length / segments);
      seg.position.x = (Math.random() - 0.5) * 0.08;
      seg.userData.swayPhase = i * 0.8 + Math.random();
      seg.userData.swayAmp = 0.04 + i * 0.01;
      swayingMeshes.push(seg);
      g.add(seg);
      if (i % 2 === 0) {
        const leaf = new THREE.Mesh(
          new THREE.PlaneGeometry(0.14, 0.11),
          this.mats.foliage
        );
        leaf.position.set(0.08, (i + 0.5) * (length / segments), 0);
        leaf.rotation.y = Math.random() * Math.PI;
        g.add(leaf);
      }
    }
    return g;
  }

  /* ─── INTERIOR FURNITURE ─────────────────────────────────────────────────── */

  createInteriorFurniture(type = 'desk') {
    const g = new THREE.Group();

    if (type === 'desk') {
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.78), this.mats.wood);
      top.position.y = 0.78;
      top.castShadow = true;
      g.add(top);
      const legGeo = new THREE.BoxGeometry(0.07, 0.76, 0.07);
      for (const [lx, lz] of [[-0.73, -0.33], [0.73, -0.33], [-0.73, 0.33], [0.73, 0.33]]) {
        const leg = new THREE.Mesh(legGeo, this.mats.wood);
        leg.position.set(lx, 0.38, lz);
        leg.castShadow = true;
        g.add(leg);
      }
      const drawer = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.72), this.mats.wood);
      drawer.position.set(0.38, 0.69, 0);
      g.add(drawer);
      const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.012, 0.18, 6),
        this.mats.brass
      );
      handle.rotation.z = Math.PI / 2;
      handle.position.set(0.38, 0.69, 0.37);
      g.add(handle);

    } else if (type === 'chair') {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.06, 0.52), this.mats.wood);
      seat.position.y = 0.46;
      seat.castShadow = true;
      g.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.56, 0.05), this.mats.wood);
      back.position.set(0, 0.77, -0.24);
      back.castShadow = true;
      g.add(back);
      const legGeo = new THREE.BoxGeometry(0.05, 0.44, 0.05);
      for (const [lx, lz] of [[-0.21, -0.21], [0.21, -0.21], [-0.21, 0.21], [0.21, 0.21]]) {
        const leg = new THREE.Mesh(legGeo, this.mats.wood);
        leg.position.set(lx, 0.22, lz);
        g.add(leg);
      }

    } else if (type === 'telegraph') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.34), this.mats.wood);
      base.position.y = 0.06;
      base.castShadow = true;
      g.add(base);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.26), this.mats.iron);
      body.position.set(-0.08, 0.23, 0);
      body.castShadow = true;
      g.add(body);
      const key = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.04), this.mats.brass);
      key.position.set(0.14, 0.17, 0);
      key.rotation.z = -0.15;
      g.add(key);
      const coil = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.1, 10),
        this.mats.iron
      );
      coil.position.set(-0.14, 0.27, 0);
      g.add(coil);

    } else if (type === 'typewriter') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.38), this.mats.iron);
      base.position.y = 0.05;
      base.castShadow = true;
      g.add(base);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.18, 0.3), this.mats.iron);
      body.position.y = 0.19;
      body.castShadow = true;
      g.add(body);
      const roller = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 0.46, 10),
        this.mats.iron
      );
      roller.rotation.z = Math.PI / 2;
      roller.position.set(0, 0.3, -0.1);
      g.add(roller);
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 8; col++) {
          const key = new THREE.Mesh(
            new THREE.BoxGeometry(0.038, 0.022, 0.038),
            this.mats.stone
          );
          key.position.set(-0.14 + col * 0.042, 0.11, 0.06 + row * 0.045);
          g.add(key);
        }
      }

    } else if (type === 'filing_cabinet') {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.1, 0.68), this.mats.iron);
      cab.position.y = 0.55;
      cab.castShadow = true;
      g.add(cab);
      for (let i = 0; i < 3; i++) {
        const drawer = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.3, 0.64), this.mats.iron);
        drawer.position.set(0, 0.18 + i * 0.34, 0.025);
        g.add(drawer);
        const handle = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.03, 0.03),
          this.mats.brass
        );
        handle.position.set(0, 0.18 + i * 0.34, 0.345);
        g.add(handle);
      }
    }

    return g;
  }

  /* ─── STAIRCASE STEP ─────────────────────────────────────────────────────── */

  createStaircaseStep(width = 4.0, stepH = 0.26, stepD = 0.4) {
    const g = new THREE.Group();
    const tread = new THREE.Mesh(
      new THREE.BoxGeometry(width, stepH * 0.35, stepD + 0.06),
      this.mats.marble
    );
    tread.position.y = stepH - stepH * 0.175;
    tread.castShadow = true;
    tread.receiveShadow = true;
    g.add(tread);
    const riser = new THREE.Mesh(
      new THREE.BoxGeometry(width, stepH * 0.65, 0.04),
      this.mats.stone
    );
    riser.position.set(0, stepH * 0.325, stepD / 2);
    riser.castShadow = true;
    g.add(riser);
    return g;
  }
}
