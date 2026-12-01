import * as THREE from 'three';
import { createBrassPBR, createFabricPBR, createWoodPBR, PBRMapSet } from './pbr';

/**
 * Generates a continuous tapered tube along a 3D CatmullRomCurve3.
 */
export function createTaperedTube(
  points: THREE.Vector3[],
  radiusStart: number,
  radiusEnd: number,
  tubularSegments = 24,
  radialSegments = 10
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const vertex = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const p = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const radius = THREE.MathUtils.lerp(radiusStart, radiusEnd, t);

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);

      normal.x = cos * N.x + sin * B.x;
      normal.y = cos * N.y + sin * B.y;
      normal.z = cos * N.z + sin * B.z;
      normal.normalize();

      vertex.x = p.x + radius * normal.x;
      vertex.y = p.y + radius * normal.y;
      vertex.z = p.z + radius * normal.z;

      positions.push(vertex.x, vertex.y, vertex.z);
      normals.push(normal.x, normal.y, normal.z);
      uvs.push(j / radialSegments, t * 2);
    }
  }

  for (let i = 1; i <= tubularSegments; i++) {
    for (let j = 1; j <= radialSegments; j++) {
      const a = (radialSegments + 1) * (i - 1) + (j - 1);
      const b = (radialSegments + 1) * i + (j - 1);
      const c = (radialSegments + 1) * i + j;
      const d = (radialSegments + 1) * (i - 1) + j;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Generates an organic pleated cushion or soft cloud-pillow using LatheGeometry + gentle radial folds.
 */
export function createPlushCushionGeometry(
  radius: number,
  height: number,
  radialSegments = 36,
  pleats = 7,
  pleatDepth = 0.045
): THREE.BufferGeometry {
  const profile: THREE.Vector2[] = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = (t - 0.5) * Math.PI;
    // Slightly flattened plump cushion cross-section
    const r = Math.max(0.001, Math.cos(angle) * radius * (0.94 + 0.06 * Math.cos(angle * 2)));
    const y = Math.sin(angle) * (height * 0.5) + height * 0.5;
    profile.push(new THREE.Vector2(r, y));
  }

  const geo = new THREE.LatheGeometry(profile, radialSegments);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.01) {
      const theta = Math.atan2(z, x);
      const band = Math.sin((y / height) * Math.PI);
      const disp = 1 + Math.sin(theta * pleats) * pleatDepth * band;
      pos.setX(i, x * disp);
      pos.setZ(i, z * disp);
      // Softly dimple the center top like a cozy tufted pillow
      if (y > height * 0.65) {
        const centerFactor = Math.exp(-(r * r) / (radius * radius * 0.14));
        pos.setY(i, y - centerFactor * height * 0.12);
      }
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Soft rounded bevelled cylinder/disc for cozy wooden sanctuary platforms.
 */
function createBeveledDeckGeometry(radius: number, thickness: number, segs = 40): THREE.BufferGeometry {
  const bevel = Math.min(thickness * 0.35, 0.12);
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(radius - bevel, 0),
    new THREE.Vector2(radius, bevel * 0.65),
    new THREE.Vector2(radius, thickness - bevel * 0.65),
    new THREE.Vector2(radius - bevel, thickness),
    new THREE.Vector2(0.001, thickness),
  ];
  const geo = new THREE.LatheGeometry(profile, segs);
  // Planar top-down UVs in meters so wood grain looks crisp
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) * 0.28 + 0.5, pos.getZ(i) * 0.28 + 0.5);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a fluffy billowing cloud-base bolster beneath each floating sanctuary platform.
 */
function createCloudPlatformPillow(radius: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 3);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  // Soft ring of overlapping puffs
  const lobes: { x: number; y: number; z: number; r: number }[] = [
    { x: 0, y: -0.25, z: 0, r: radius * 0.88 },
  ];
  const count = 9;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + seed;
    const dist = radius * (0.64 + 0.12 * Math.sin(i * 2.3 + seed));
    lobes.push({
      x: Math.cos(a) * dist,
      y: -0.18 + 0.08 * Math.cos(i * 1.7 + seed),
      z: Math.sin(a) * dist,
      r: radius * (0.44 + 0.08 * Math.sin(i * 3.1)),
    });
  }

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    // Map sphere point softly into a flattened puffy cloud bolster
    const sx = v.x * radius * 1.08;
    const sz = v.z * radius * 1.08;
    const sy = v.y > 0 ? v.y * 0.34 : v.y * 0.85;

    const angle = Math.atan2(v.z, v.x);
    const wave =
      Math.sin(angle * 7 + seed) * 0.12 +
      Math.cos(angle * 4 - seed * 1.3) * 0.1 +
      Math.sin(v.y * 5 + seed) * 0.06;

    const rimBoost = 1 + wave * (1 - Math.abs(v.y) * 0.65);
    pos.setXYZ(i, sx * rimBoost, sy - 0.12 + Math.sin(angle * 5 + seed) * 0.07, sz * rimBoost);
  }
  geo.computeVertexNormals();
  return geo;
}

export interface LanternRig {
  group: THREE.Group;
  bulbMaterial: THREE.MeshStandardMaterial;
  light: THREE.PointLight | null;
  phase: number;
  basePivotZ: number;
}

export interface SanctuaryEnvironmentRig {
  root: THREE.Group;
  platforms: {
    group: THREE.Group;
    center: THREE.Vector3;
    radius: number;
    surfaceY: number;
    baseY: number;
    bobPhase: number;
  }[];
  lanterns: LanternRig[];
  pennants: THREE.Mesh[];
  chimes: THREE.Group[];
  windVane: THREE.Group | null;
  update: (elapsed: number, dt: number, reducedMotion: boolean, lanternGlow: number) => void;
  getSurfaceHeightAt: (x: number, z: number) => number;
  dispose: () => void;
}

/**
 * Creates the multi-platform cozy sky sanctuary (soft cloud pillows, timber decks,
 * plush cushions, tapered lantern arches, glowing sky lanterns, wind chimes, and telescope).
 */
export function createSanctuaryPlatforms(
  anisotropy: number,
  contactShadowTex: THREE.Texture
): SanctuaryEnvironmentRig {
  const root = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const pbrSets: PBRMapSet[] = [];

  const woodPBR = createWoodPBR(anisotropy, 256);
  const creamFabric = createFabricPBR(anisotropy, [248, 240, 229], 256);
  const sageFabric = createFabricPBR(anisotropy, [196, 219, 212], 256);
  const peachFabric = createFabricPBR(anisotropy, [242, 204, 192], 256);
  const brassPBR = createBrassPBR(anisotropy, 128);
  pbrSets.push(woodPBR, creamFabric, sageFabric, peachFabric, brassPBR);

  const woodMat = new THREE.MeshStandardMaterial({
    map: woodPBR.map,
    normalMap: woodPBR.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: woodPBR.roughnessMap,
    roughness: 0.85,
    metalness: 0.0,
  });

  const trimWoodMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#c89f79'),
    map: woodPBR.map,
    normalMap: woodPBR.normalMap,
    roughness: 0.78,
    metalness: 0.0,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    map: brassPBR.map,
    normalMap: brassPBR.normalMap,
    roughnessMap: brassPBR.roughnessMap,
    roughness: 0.35,
    metalness: 0.86,
  });

  const cushionCreamMat = new THREE.MeshPhysicalMaterial({
    map: creamFabric.map,
    normalMap: creamFabric.normalMap,
    roughnessMap: creamFabric.roughnessMap,
    roughness: 0.92,
    metalness: 0.0,
    sheen: 0.55,
    sheenRoughness: 0.75,
    sheenColor: new THREE.Color('#fff9f0'),
  });

  const cushionSageMat = new THREE.MeshPhysicalMaterial({
    map: sageFabric.map,
    normalMap: sageFabric.normalMap,
    roughnessMap: sageFabric.roughnessMap,
    roughness: 0.9,
    metalness: 0.0,
    sheen: 0.5,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color('#e6f5f0'),
  });

  const cushionPeachMat = new THREE.MeshPhysicalMaterial({
    map: peachFabric.map,
    normalMap: peachFabric.normalMap,
    roughnessMap: peachFabric.roughnessMap,
    roughness: 0.9,
    metalness: 0.0,
    sheen: 0.55,
    sheenRoughness: 0.75,
    sheenColor: new THREE.Color('#fff0e8'),
  });

  // Soft pillow cloud base material with gentle wrap-lighting
  const cloudPillowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f7f9ff'),
    roughness: 0.96,
    metalness: 0.0,
    emissive: new THREE.Color('#d8e6f8'),
    emissiveIntensity: 0.16,
  });

  const contactMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.5,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  disposables.push(
    woodMat,
    trimWoodMat,
    brassMat,
    cushionCreamMat,
    cushionSageMat,
    cushionPeachMat,
    cloudPillowMat,
    contactMat
  );

  const lanterns: LanternRig[] = [];
  const pennants: THREE.Mesh[] = [];
  const chimes: THREE.Group[] = [];
  let windVane: THREE.Group | null = null;

  const platforms: SanctuaryEnvironmentRig['platforms'] = [];

  // Helper to build a warm multi-part sky lantern hanging from a curved tapered post
  const addLanternPost = (
    parent: THREE.Group,
    x: number,
    y: number,
    z: number,
    rotY: number,
    addPointLight: boolean,
    phase: number
  ) => {
    const postGroup = new THREE.Group();
    postGroup.position.set(x, y, z);
    postGroup.rotation.y = rotY;

    // Tapered curved wood post
    const postGeo = createTaperedTube(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.03, 0.75, 0),
        new THREE.Vector3(0.14, 1.55, 0),
        new THREE.Vector3(0.42, 1.98, 0),
        new THREE.Vector3(0.68, 1.88, 0),
      ],
      0.085,
      0.038,
      20,
      8
    );
    const postMesh = new THREE.Mesh(postGeo, trimWoodMat);
    postMesh.castShadow = true;
    postMesh.receiveShadow = true;
    postGroup.add(postMesh);
    disposables.push(postGeo);

    // Base collar
    const collarGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(0.15, 0),
        new THREE.Vector2(0.13, 0.09),
        new THREE.Vector2(0.09, 0.14),
      ],
      14
    );
    const collarMesh = new THREE.Mesh(collarGeo, brassMat);
    collarMesh.receiveShadow = true;
    postGroup.add(collarMesh);
    disposables.push(collarGeo);

    // Swinging lantern assembly
    const lanternPivot = new THREE.Group();
    lanternPivot.position.set(0.66, 1.86, 0);

    // Hanging cord
    const cordGeo = createTaperedTube(
      [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.24, 0)],
      0.012,
      0.012,
      4,
      6
    );
    const cordMesh = new THREE.Mesh(cordGeo, brassMat);
    lanternPivot.add(cordMesh);
    disposables.push(cordGeo);

    // Brass cap & finial
    const capGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.005, 0.08),
        new THREE.Vector2(0.05, 0.06),
        new THREE.Vector2(0.18, -0.02),
        new THREE.Vector2(0.15, -0.04),
      ],
      16
    );
    const capMesh = new THREE.Mesh(capGeo, brassMat);
    capMesh.position.y = -0.24;
    lanternPivot.add(capMesh);
    disposables.push(capGeo);

    // Warm paper lantern globe (emissive > 1 at sunset/night for soft bloom)
    const globeGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.08, -0.34),
        new THREE.Vector2(0.16, -0.26),
        new THREE.Vector2(0.19, -0.15),
        new THREE.Vector2(0.16, -0.05),
        new THREE.Vector2(0.1, 0),
      ],
      18
    );
    const bulbMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fff4d6'),
      emissive: new THREE.Color('#ffb554'),
      emissiveIntensity: 0.7,
      roughness: 0.72,
      metalness: 0.0,
    });
    const globeMesh = new THREE.Mesh(globeGeo, bulbMaterial);
    globeMesh.position.y = -0.26;
    globeMesh.userData.noAO = true;
    lanternPivot.add(globeMesh);
    disposables.push(globeGeo, bulbMaterial);

    // Brass bottom ring
    const baseGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.005, -0.07),
        new THREE.Vector2(0.06, -0.03),
        new THREE.Vector2(0.11, 0.01),
      ],
      14
    );
    const baseMesh = new THREE.Mesh(baseGeo, brassMat);
    baseMesh.position.y = -0.6;
    lanternPivot.add(baseMesh);
    disposables.push(baseGeo);

    let light: THREE.PointLight | null = null;
    if (addPointLight) {
      light = new THREE.PointLight('#ffba6b', 1.4, 9.5, 1.8);
      light.position.set(0, -0.42, 0);
      lanternPivot.add(light);
    }

    postGroup.add(lanternPivot);
    parent.add(postGroup);
    lanterns.push({
      group: lanternPivot,
      bulbMaterial,
      light,
      phase,
      basePivotZ: 0,
    });
  };

  // Helper to build a delicate brass wind chime cluster
  const addWindChime = (parent: THREE.Group, x: number, y: number, z: number) => {
    const chimeGroup = new THREE.Group();
    chimeGroup.position.set(x, y, z);

    const ringGeo = new THREE.TorusGeometry(0.14, 0.015, 8, 18);
    ringGeo.rotateX(Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, brassMat);
    chimeGroup.add(ring);
    disposables.push(ringGeo);

    const tubeLengths = [0.34, 0.42, 0.38, 0.46, 0.31];
    tubeLengths.forEach((len, idx) => {
      const a = (idx / tubeLengths.length) * Math.PI * 2;
      const tGeo = new THREE.CylinderGeometry(0.014, 0.014, len, 8);
      const tMesh = new THREE.Mesh(tGeo, brassMat);
      tMesh.position.set(Math.cos(a) * 0.11, -len * 0.5 - 0.04, Math.sin(a) * 0.11);
      chimeGroup.add(tMesh);
      disposables.push(tGeo);
    });

    parent.add(chimeGroup);
    chimes.push(chimeGroup);
  };

  // Helper to build a soft grounded cushion
  const addCushion = (
    parent: THREE.Group,
    x: number,
    y: number,
    z: number,
    radius: number,
    height: number,
    mat: THREE.Material,
    rotY: number
  ) => {
    const cGeo = createPlushCushionGeometry(radius, height, 32, 7, 0.05);
    const cMesh = new THREE.Mesh(cGeo, mat);
    cMesh.position.set(x, y, z);
    cMesh.rotation.y = rotY;
    cMesh.castShadow = true;
    cMesh.receiveShadow = true;
    parent.add(cMesh);
    disposables.push(cGeo);

    // Contact shadow grounding
    const shGeo = new THREE.PlaneGeometry(radius * 2.5, radius * 2.5);
    shGeo.rotateX(-Math.PI / 2);
    const shMesh = new THREE.Mesh(shGeo, contactMat);
    shMesh.position.set(x, y + 0.012, z);
    shMesh.userData.noAO = true;
    parent.add(shMesh);
    disposables.push(shGeo);
  };

  // --- 1. MAIN CENTRAL SOFT PLATFORM ---
  {
    const mainGroup = new THREE.Group();
    const radius = 5.4;
    const deckThickness = 0.28;
    mainGroup.position.set(0, 0, 0);

    // Plush cloud bolster underneath
    const pillowGeo = createCloudPlatformPillow(radius * 1.12, 0.4);
    const pillow = new THREE.Mesh(pillowGeo, cloudPillowMat);
    pillow.position.y = -0.22;
    pillow.receiveShadow = true;
    mainGroup.add(pillow);
    disposables.push(pillowGeo);

    // Beveled circular timber sanctuary deck
    const deckGeo = createBeveledDeckGeometry(radius, deckThickness, 48);
    const deck = new THREE.Mesh(deckGeo, woodMat);
    deck.receiveShadow = true;
    deck.castShadow = true;
    mainGroup.add(deck);
    disposables.push(deckGeo);

    // Soft woven rug pad in center (slight Y offset >= 0.02 to prevent Z-fighting)
    const rugGeo = createPlushCushionGeometry(3.25, 0.09, 40, 12, 0.015);
    const rug = new THREE.Mesh(rugGeo, cushionCreamMat);
    rug.position.y = deckThickness + 0.015;
    rug.receiveShadow = true;
    mainGroup.add(rug);
    disposables.push(rugGeo);

    // Cozy cushions around the rim
    addCushion(mainGroup, -3.55, deckThickness, -1.9, 0.85, 0.34, cushionSageMat, 0.4);
    addCushion(mainGroup, -2.85, deckThickness, -2.8, 0.62, 0.28, cushionPeachMat, 1.1);
    addCushion(mainGroup, 3.6, deckThickness, -2.1, 0.78, 0.32, cushionPeachMat, 2.2);
    addCushion(mainGroup, 3.2, deckThickness, 2.75, 0.68, 0.28, cushionSageMat, 0.8);

    // Curved low timber railing arc along the back edge
    const railCurvePts = [
      new THREE.Vector3(-3.8, deckThickness + 0.62, -3.25),
      new THREE.Vector3(-1.9, deckThickness + 0.68, -4.55),
      new THREE.Vector3(0, deckThickness + 0.7, -4.95),
      new THREE.Vector3(1.9, deckThickness + 0.68, -4.55),
      new THREE.Vector3(3.8, deckThickness + 0.62, -3.25),
    ];
    const railGeo = createTaperedTube(railCurvePts, 0.065, 0.065, 28, 8);
    const rail = new THREE.Mesh(railGeo, trimWoodMat);
    rail.castShadow = true;
    rail.receiveShadow = true;
    mainGroup.add(rail);
    disposables.push(railGeo);

    // Support posts along the curved railing
    const postAngles = [-0.68, -0.34, 0, 0.34, 0.68];
    postAngles.forEach((ang) => {
      const px = Math.sin(ang) * 4.92;
      const pz = -Math.cos(ang) * 4.92;
      const pGeo = createTaperedTube(
        [new THREE.Vector3(px, deckThickness, pz), new THREE.Vector3(px, deckThickness + 0.68, pz)],
        0.07,
        0.055,
        6,
        8
      );
      const pMesh = new THREE.Mesh(pGeo, trimWoodMat);
      pMesh.castShadow = true;
      pMesh.receiveShadow = true;
      mainGroup.add(pMesh);
      disposables.push(pGeo);
    });

    // Two warm sky lanterns framing the sanctuary
    addLanternPost(mainGroup, -4.1, deckThickness, -2.85, -0.55, true, 0.3);
    addLanternPost(mainGroup, 4.15, deckThickness, -2.65, Math.PI + 0.65, true, 2.1);

    // Soft cloth pennants hanging beneath the back railing
    const pennantColors = ['#f6b8a6', '#b8ddd0', '#f9dfa8', '#d7c8f7'];
    for (let i = 0; i < 6; i++) {
      const t = (i + 0.5) / 6;
      const ang = THREE.MathUtils.lerp(-0.56, 0.56, t);
      const px = Math.sin(ang) * 4.9;
      const pz = -Math.cos(ang) * 4.9;
      const shape = new THREE.Shape();
      shape.moveTo(-0.18, 0);
      shape.lineTo(0.18, 0);
      shape.quadraticCurveTo(0.06, -0.26, 0, -0.38);
      shape.quadraticCurveTo(-0.06, -0.26, -0.18, 0);
      const pGeo = new THREE.ShapeGeometry(shape, 4);
      const pMat = new THREE.MeshStandardMaterial({
        color: pennantColors[i % pennantColors.length],
        roughness: 0.9,
        metalness: 0.0,
        side: THREE.DoubleSide,
      });
      const pMesh = new THREE.Mesh(pGeo, pMat);
      pMesh.position.set(px, deckThickness + 0.62, pz);
      pMesh.rotation.y = -ang;
      pMesh.userData.phase = i * 0.9;
      pMesh.userData.noAO = true;
      mainGroup.add(pMesh);
      pennants.push(pMesh);
      disposables.push(pGeo, pMat);
    }

    root.add(mainGroup);
    platforms.push({
      group: mainGroup,
      center: new THREE.Vector3(0, 0, 0),
      radius,
      surfaceY: deckThickness + 0.09,
      baseY: 0,
      bobPhase: 0,
    });
  }

  // --- 2. LEFT FLOATING CLOUD TERRACE (WITH COZY WEATHERVANE & CHIMES) ---
  {
    const leftGroup = new THREE.Group();
    const radius = 2.85;
    const deckThickness = 0.24;
    leftGroup.position.set(-7.6, 0.55, -1.6);

    const pillowGeo = createCloudPlatformPillow(radius * 1.15, 2.2);
    const pillow = new THREE.Mesh(pillowGeo, cloudPillowMat);
    pillow.position.y = -0.22;
    pillow.receiveShadow = true;
    leftGroup.add(pillow);
    disposables.push(pillowGeo);

    const deckGeo = createBeveledDeckGeometry(radius, deckThickness, 34);
    const deck = new THREE.Mesh(deckGeo, woodMat);
    deck.receiveShadow = true;
    deck.castShadow = true;
    leftGroup.add(deck);
    disposables.push(deckGeo);

    addCushion(leftGroup, 0.5, deckThickness, 0.85, 0.82, 0.34, cushionCreamMat, 0.3);
    addLanternPost(leftGroup, -1.75, deckThickness, -1.2, -0.3, false, 3.8);
    addWindChime(leftGroup, -1.1, deckThickness + 1.55, -1.2);

    // Gentle sky weathervane on brass-wood mast
    const mastGeo = createTaperedTube(
      [new THREE.Vector3(-1.35, deckThickness, 1.15), new THREE.Vector3(-1.35, deckThickness + 1.85, 1.15)],
      0.06,
      0.032,
      8,
      8
    );
    const mast = new THREE.Mesh(mastGeo, trimWoodMat);
    mast.castShadow = true;
    leftGroup.add(mast);
    disposables.push(mastGeo);

    const vane = new THREE.Group();
    vane.position.set(-1.35, deckThickness + 1.85, 1.15);
    const barGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.95, 8);
    barGeo.rotateZ(Math.PI / 2);
    const barMesh = new THREE.Mesh(barGeo, brassMat);
    vane.add(barMesh);
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.quadraticCurveTo(0.22, 0.16, 0.42, 0.06);
    finShape.quadraticCurveTo(0.24, -0.02, 0.42, -0.12);
    finShape.quadraticCurveTo(0.18, -0.14, 0, 0);
    const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.025, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 });
    const finMesh = new THREE.Mesh(finGeo, brassMat);
    finMesh.position.set(0.14, 0, -0.012);
    vane.add(finMesh);
    const orbGeo = new THREE.SphereGeometry(0.085, 14, 12);
    const orbMesh = new THREE.Mesh(orbGeo, brassMat);
    orbMesh.position.set(-0.46, 0, 0);
    vane.add(orbMesh);
    leftGroup.add(vane);
    windVane = vane;
    disposables.push(barGeo, finGeo, orbGeo);

    root.add(leftGroup);
    platforms.push({
      group: leftGroup,
      center: new THREE.Vector3(-7.6, 0.55, -1.6),
      radius,
      surfaceY: 0.55 + deckThickness,
      baseY: 0.55,
      bobPhase: 1.7,
    });
  }

  // --- 3. RIGHT FLOATING CLOUD LOUNGE (WITH SKY TELESCOPE) ---
  {
    const rightGroup = new THREE.Group();
    const radius = 2.65;
    const deckThickness = 0.24;
    rightGroup.position.set(7.5, 0.35, -1.2);

    const pillowGeo = createCloudPlatformPillow(radius * 1.15, 4.1);
    const pillow = new THREE.Mesh(pillowGeo, cloudPillowMat);
    pillow.position.y = -0.22;
    pillow.receiveShadow = true;
    rightGroup.add(pillow);
    disposables.push(pillowGeo);

    const deckGeo = createBeveledDeckGeometry(radius, deckThickness, 34);
    const deck = new THREE.Mesh(deckGeo, woodMat);
    deck.receiveShadow = true;
    deck.castShadow = true;
    rightGroup.add(deck);
    disposables.push(deckGeo);

    addCushion(rightGroup, -0.45, deckThickness, 0.65, 0.88, 0.36, cushionSageMat, 1.3);
    addCushion(rightGroup, 0.55, deckThickness, 1.05, 0.58, 0.25, cushionPeachMat, 0.2);

    // Cozy multi-part brass & wood sky telescope on tripod
    const scopeGroup = new THREE.Group();
    scopeGroup.position.set(0.95, deckThickness, -0.7);
    scopeGroup.rotation.y = -0.75;

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const legGeo = createTaperedTube(
        [
          new THREE.Vector3(Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42),
          new THREE.Vector3(0, 1.05, 0),
        ],
        0.032,
        0.026,
        6,
        6
      );
      const legMesh = new THREE.Mesh(legGeo, trimWoodMat);
      legMesh.castShadow = true;
      scopeGroup.add(legMesh);
      disposables.push(legGeo);
    }

    const tubeGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.055, -0.42),
        new THREE.Vector2(0.068, -0.38),
        new THREE.Vector2(0.072, 0.0),
        new THREE.Vector2(0.115, 0.48),
        new THREE.Vector2(0.13, 0.52),
        new THREE.Vector2(0.11, 0.56),
      ],
      18
    );
    tubeGeo.rotateX(Math.PI / 2 - 0.36);
    const tubeMesh = new THREE.Mesh(tubeGeo, brassMat);
    tubeMesh.position.set(0, 1.12, 0);
    tubeMesh.castShadow = true;
    scopeGroup.add(tubeMesh);
    disposables.push(tubeGeo);

    rightGroup.add(scopeGroup);

    // Stepping pillow cloud connecting main deck to right lounge
    const stepGeo = createCloudPlatformPillow(1.15, 6.2);
    const stepMesh = new THREE.Mesh(stepGeo, cloudPillowMat);
    stepMesh.position.set(-2.9, -0.15, 0.55);
    rightGroup.add(stepMesh);
    disposables.push(stepGeo);

    // Stepping pillow cloud connecting main deck to left terrace
    const stepLGeo = createCloudPlatformPillow(1.2, 8.4);
    const stepLMesh = new THREE.Mesh(stepLGeo, cloudPillowMat);
    stepLMesh.position.set(-12.2, 0.05, 0.15);
    rightGroup.add(stepLMesh);
    disposables.push(stepLGeo);

    root.add(rightGroup);
    platforms.push({
      group: rightGroup,
      center: new THREE.Vector3(7.5, 0.35, -1.2),
      radius,
      surfaceY: 0.35 + deckThickness,
      baseY: 0.35,
      bobPhase: 3.4,
    });
  }

  const update = (elapsed: number, _dt: number, reducedMotion: boolean, lanternGlow: number) => {
    const motion = reducedMotion ? 0.12 : 1.0;

    // Gentle breathing bob of floating platforms
    for (const p of platforms) {
      const bob = Math.sin(elapsed * 0.55 + p.bobPhase) * 0.065 * motion;
      p.group.position.y = p.baseY + bob;
    }

    // Organic lantern sway + cozy warm candle flicker
    for (const l of lanterns) {
      l.group.rotation.z = Math.sin(elapsed * 0.9 + l.phase) * 0.045 * motion;
      l.group.rotation.x = Math.cos(elapsed * 0.72 + l.phase * 1.4) * 0.028 * motion;

      const flicker =
        1.0 +
        (Math.sin(elapsed * 3.1 + l.phase) * 0.045 +
          Math.sin(elapsed * 5.7 + l.phase * 2.1) * 0.025) *
          (reducedMotion ? 0.1 : 1.0);

      l.bulbMaterial.emissiveIntensity = (0.45 + lanternGlow * 1.35) * flicker;
      if (l.light) {
        l.light.intensity = (0.35 + lanternGlow * 2.4) * flicker;
      }
    }

    // Soft breeze on pennants
    for (const pen of pennants) {
      const ph = pen.userData.phase as number;
      pen.rotation.x = Math.sin(elapsed * 1.65 + ph) * 0.16 * motion + 0.08 * motion;
    }

    // Subtle wind chime sway
    for (let i = 0; i < chimes.length; i++) {
      chimes[i].rotation.z = Math.sin(elapsed * 1.2 + i * 1.7) * 0.06 * motion;
    }

    if (windVane) {
      windVane.rotation.y = Math.sin(elapsed * 0.42) * 0.38 * motion + 0.25;
    }
  };

  const getSurfaceHeightAt = (x: number, z: number): number => {
    for (const p of platforms) {
      const d = Math.hypot(x - p.center.x, z - p.center.z);
      if (d <= p.radius + 0.4) {
        return p.group.position.y + (p.surfaceY - p.baseY);
      }
    }
    return 0.15;
  };

  const dispose = () => {
    pbrSets.forEach((s) => s.dispose());
    disposables.forEach((d) => d.dispose());
  };

  return {
    root,
    platforms,
    lanterns,
    pennants,
    chimes,
    windVane,
    update,
    getSurfaceHeightAt,
    dispose,
  };
}
