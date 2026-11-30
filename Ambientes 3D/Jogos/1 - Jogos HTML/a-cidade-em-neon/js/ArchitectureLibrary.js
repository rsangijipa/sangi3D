import * as THREE from 'three';

/**
 * ArchitectureLibrary — Modular commercial facade & storefront builder
 * with real 3D recessed interiors, awnings, upper windows, AC units, and neon signs.
 */
export class ArchitectureLibrary {
  constructor(mats) {
    this.mats = mats;
  }

  /**
   * Creates a multi-story commercial building bay facing +X (side = -1) or -X (side = 1).
   */
  createCommercialBuilding({
    widthZ = 7.6,
    depthX = 6.0,
    floors = 3,
    wallMat,
    awningMat,
    signText = 'CAFÉ 24H',
    neonColor = '#ff3b7f',
    category = 'bar',
    side = -1,
    neonLights = [],
    storeLights = [],
    steamVents = [],
  }) {
    const g = new THREE.Group();
    const floorH = 3.2;
    const groundH = 3.8;
    const totalH = groundH + (floors - 1) * floorH;

    // Upper body (above ground storefront)
    if (floors > 1) {
      const upperH = (floors - 1) * floorH;
      const body = new THREE.Mesh(new THREE.BoxGeometry(depthX, upperH, widthZ), wallMat);
      body.position.set(0, groundH + upperH / 2, 0);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);
    }

    // Back & side walls of ground floor (recessed storefront)
    const recess = 1.6;
    const backBox = new THREE.Mesh(new THREE.BoxGeometry(depthX - recess, groundH, widthZ), wallMat);
    backBox.position.set(-side * (recess / 2), groundH / 2, 0);
    backBox.castShadow = true;
    backBox.receiveShadow = true;
    g.add(backBox);

    // Side piers framing storefront
    const pierGeo = new THREE.BoxGeometry(recess, groundH, 0.55);
    const frontX = side * (depthX / 2 - recess / 2);
    const pierA = new THREE.Mesh(pierGeo, this.mats.concreteDark);
    pierA.position.set(frontX, groundH / 2, -widthZ / 2 + 0.28);
    const pierB = new THREE.Mesh(pierGeo, this.mats.concreteDark);
    pierB.position.set(frontX, groundH / 2, widthZ / 2 - 0.28);
    g.add(pierA, pierB);

    // Storefront glass & counter
    const faceX = side * (depthX / 2 - 0.15);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(widthZ - 1.2, groundH - 0.8), this.mats.glass);
    glass.position.set(faceX - side * 0.45, groundH / 2, 0);
    glass.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
    g.add(glass);

    const counter = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.0, widthZ - 1.6), this.mats.concreteDark);
    counter.position.set(faceX - side * 0.95, 0.5, 0);
    g.add(counter);

    // Interior warm establishment light
    const intMat = new THREE.MeshStandardMaterial({
      color: 0xffdfad,
      emissive: new THREE.Color(neonColor).lerp(new THREE.Color(0xffb464), 0.72),
      emissiveIntensity: 1.4,
    });
    const ceilingStrip = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, widthZ - 2.0), intMat);
    ceilingStrip.position.set(faceX - side * 0.85, groundH - 0.35, 0);
    g.add(ceilingStrip);

    const storePt = new THREE.PointLight(0xffbe7a, 10, 11, 1.7);
    storePt.position.set(faceX - side * 0.6, 2.6, 0);
    if (storeLights.length % 2 === 0) g.add(storePt);
    storeLights.push({ light: storePt, mat: intMat, category, maxInt: 10, baseEmissive: 1.4 });

    // Awning over sidewalk
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, widthZ - 0.5), awningMat);
    awning.position.set(side * (depthX / 2 + 0.65), groundH - 0.15, 0);
    awning.rotation.z = -side * 0.24;
    awning.castShadow = true;
    g.add(awning);

    // Projecting Neon Sign
    const signMat = this.mats.createNeonSignMaterial(signText, neonColor);
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.58, 0.12), signMat);
    signBoard.position.set(side * (depthX / 2 + 0.95), groundH + 0.85, widthZ * 0.26);
    g.add(signBoard);

    const neonPt = new THREE.PointLight(new THREE.Color(neonColor), 12, 13, 1.6);
    neonPt.position.set(side * (depthX / 2 + 1.25), groundH + 0.75, widthZ * 0.26);
    if (neonLights.length % 2 === 0) g.add(neonPt);
    neonLights.push({ light: neonPt, mat: signMat, category, maxInt: 12, baseEmissive: 1.35 });

    // Upper floor windows + AC units
    const winMatWarm = new THREE.MeshStandardMaterial({
      color: 0x222630,
      emissive: 0xffc878,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });
    const winMatDark = new THREE.MeshStandardMaterial({ color: 0x171a22, roughness: 0.15, metalness: 0.4 });

    for (let fl = 1; fl < floors; fl++) {
      const wy = groundH + (fl - 1) * floorH + 1.6;
      for (const wz of [-widthZ * 0.26, widthZ * 0.26]) {
        const lit = (fl + (wz > 0 ? 1 : 0)) % 2 === 0;
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 1.15), lit ? winMatWarm : winMatDark);
        pane.position.set(side * (depthX / 2 + 0.02), wy, wz);
        g.add(pane);
      }
      // AC compressor on floor 1
      if (fl === 1) {
        const ac = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.48, 0.72), this.mats.concreteDark);
        ac.position.set(side * (depthX / 2 + 0.22), wy - 0.5, 0);
        ac.castShadow = true;
        g.add(ac);
        steamVents.push(new THREE.Vector3(side * (depthX / 2 + 0.45), wy - 0.45, 0));
      }
    }

    // Cornice & rooftop parapet
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(depthX + 0.35, 0.28, widthZ + 0.2), this.mats.concreteDark);
    cornice.position.set(0, totalH + 0.14, 0);
    g.add(cornice);

    return g;
  }

  createStreetLamp() {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 4.8, 10), this.mats.darkMetal);
    pole.position.y = 2.4;
    pole.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.07, 0.07), this.mats.darkMetal);
    arm.position.set(0.4, 4.75, 0);
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xffeedd,
      emissive: 0xffd296,
      emissiveIntensity: 1.5,
    });
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.2), headMat);
    head.position.set(0.75, 4.68, 0);
    const pt = new THREE.PointLight(0xffd59e, 14, 16, 1.7);
    pt.position.set(0.75, 4.45, 0);
    g.add(pole, arm, head, pt);
    return { group: g, light: pt, mat: headMat };
  }
}
