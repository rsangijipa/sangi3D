import * as THREE from 'three';

/**
 * ArchitectureLibrary — Reusable 3D architectural modules:
 * arched windows with sills/mullions, columns, balustrades,
 * chandeliers, period furniture, and spontaneous vegetation.
 */
export class ArchitectureLibrary {
  constructor(mats) {
    this.mats = mats;
  }

  /**
   * Builds a wall segment with an arched window opening, stone sill, and mullions.
   */
  createArchedWindowWall({ width = 3.2, height = 4.2, thickness = 0.38, winW = 1.6, winH = 2.5, sillY = 0.9, decayGroup, histGroup, swayingMeshes }) {
    const group = new THREE.Group();
    const matWall = this.mats.plasterExt;
    const matStone = this.mats.stone;
    const matWood = this.mats.wood;

    // Lower apron below sill
    const apron = new THREE.Mesh(new THREE.BoxGeometry(width, sillY, thickness), matWall);
    apron.position.y = sillY / 2;
    apron.castShadow = true;
    apron.receiveShadow = true;
    group.add(apron);

    // Side piers
    const pierW = (width - winW) / 2;
    if (pierW > 0.05) {
      const pierGeo = new THREE.BoxGeometry(pierW, winH, thickness);
      const leftPier = new THREE.Mesh(pierGeo, matWall);
      leftPier.position.set(-winW / 2 - pierW / 2, sillY + winH / 2, 0);
      leftPier.castShadow = true;
      leftPier.receiveShadow = true;
      const rightPier = new THREE.Mesh(pierGeo, matWall);
      rightPier.position.set(winW / 2 + pierW / 2, sillY + winH / 2, 0);
      rightPier.castShadow = true;
      rightPier.receiveShadow = true;
      group.add(leftPier, rightPier);
    }

    // Header lintel above window
    const topH = Math.max(0.2, height - (sillY + winH));
    const header = new THREE.Mesh(new THREE.BoxGeometry(width, topH, thickness), matWall);
    header.position.y = sillY + winH + topH / 2;
    header.castShadow = true;
    header.receiveShadow = true;
    group.add(header);

    // Stone sill & keystone arch trim
    const sill = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.28, 0.14, thickness + 0.16), matStone);
    sill.position.y = sillY;
    sill.castShadow = true;
    sill.receiveShadow = true;
    group.add(sill);

    const lintelTrim = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.24, 0.16, thickness + 0.12), matStone);
    lintelTrim.position.y = sillY + winH;
    group.add(lintelTrim);

    // Wooden window frame & mullions
    const frameH = winH - 0.08;
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, frameH, 0.08), matWood);
    vBar.position.y = sillY + winH / 2;
    const hBar1 = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.06, 0.08), matWood);
    hBar1.position.y = sillY + winH * 0.35;
    const hBar2 = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.06, 0.08), matWood);
    hBar2.position.y = sillY + winH * 0.7;
    group.add(vBar, hBar1, hBar2);

    // Intact glass (visible in historical mode, partially missing in decay)
    if (histGroup) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(winW - 0.08, frameH - 0.08), this.mats.glass);
      pane.position.y = sillY + winH / 2;
      histGroup.add(pane);
      // Convert local pos when attached
      group.userData._histPane = pane;
    }

    // Torn curtain / tarp in decay mode
    if (decayGroup && swayingMeshes) {
      const curtain = new THREE.Mesh(
        new THREE.PlaneGeometry(winW * 0.48, winH * 0.85, 4, 8),
        this.mats.fabric
      );
      curtain.position.set(-winW * 0.24, sillY + winH * 0.5, 0.12);
      curtain.userData.swayPhase = Math.random() * Math.PI * 2;
      curtain.userData.swayAmp = 0.09;
      decayGroup.add(curtain);
      swayingMeshes.push(curtain);
      group.userData._decayCurtain = curtain;
    }

    return group;
  }

  /**
   * Builds a classical column with plinth, shaft, and capital.
   */
  createColumn(height = 4.2, radius = 0.24) {
    const g = new THREE.Group();
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.7, 0.32, radius * 2.7), this.mats.stone);
    plinth.position.y = 0.16;
    plinth.castShadow = true;
    plinth.receiveShadow = true;

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.88, radius, height - 0.62, 16),
      this.mats.plasterExt
    );
    shaft.position.y = 0.32 + (height - 0.62) / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;

    const cap = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.6, 0.3, radius * 2.6), this.mats.stone);
    cap.position.y = height - 0.15;
    cap.castShadow = true;

    g.add(plinth, shaft, cap);
    return g;
  }

  /**
   * Builds a balustrade railing segment along X axis.
   */
  createBalustrade(length = 4, height = 0.95) {
    const g = new THREE.Group();
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(length, 0.08, 0.12), this.mats.wood);
    railTop.position.y = height;
    railTop.castShadow = true;
    const railBot = new THREE.Mesh(new THREE.BoxGeometry(length, 0.08, 0.12), this.mats.stone);
    railBot.position.y = 0.04;
    g.add(railTop, railBot);

    const count = Math.max(2, Math.floor(length / 0.34));
    const postGeo = new THREE.CylinderGeometry(0.032, 0.042, height - 0.1, 8);
    for (let i = 0; i <= count; i++) {
      const px = -length / 2 + (i / count) * length;
      const post = new THREE.Mesh(postGeo, this.mats.iron);
      post.position.set(px, height / 2, 0);
      post.castShadow = true;
      g.add(post);
    }
    return g;
  }

  /**
   * Builds a period chandelier with brass arms and warm bulbs (lit in historical mode).
   */
  createChandelier(histLights = []) {
    const g = new THREE.Group();
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 8), this.mats.iron);
    rod.position.y = 1.1;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.045, 10, 28), this.mats.brass);
    ring.rotation.x = Math.PI / 2;
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.035, 8, 20), this.mats.brass);
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = 0.25;
    g.add(rod, ring, innerRing);

    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b5,
      emissive: 0xffb85c,
      emissiveIntensity: 0.0,
      roughness: 0.3,
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), bulbMat);
      bulb.position.set(Math.cos(a) * 0.95, 0.12, Math.sin(a) * 0.95);
      g.add(bulb);
    }

    const pt = new THREE.PointLight(0xffbe73, 0, 14, 1.6);
    pt.position.y = -0.2;
    g.add(pt);
    histLights.push({ light: pt, bulbMat, maxIntensity: 18 });
    return g;
  }

  /**
   * Builds a spontaneous weed / fern cluster for cracks & courtyards.
   */
  createWeedCluster(scale = 1) {
    const g = new THREE.Group();
    const bladeGeo = new THREE.ConeGeometry(0.06, 0.42, 4);
    bladeGeo.translate(0, 0.21, 0);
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
}
