import * as THREE from 'three';
import { createRng, smoothstep } from './prng';
import { createPetalPbr, disposePbrMaps, ProceduralPbrMaps } from './pbr';
import { QualityTier, SCENE_SEED } from '../data/botanicalData';

/**
 * Creates a single curved, cambered botanical petal with real volume/thickness (no flat plane).
 */
function createThickPetalGeometry(length: number, width: number, thickness: number): THREE.BufferGeometry {
  const lenSegs = 10;
  const widthSegs = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Build top & bottom surface of a pointed ovate-lanceolate Victoria petal
  for (let side = 0; side < 2; side++) {
    const sign = side === 0 ? 1 : -1;
    for (let i = 0; i <= lenSegs; i++) {
      const v = i / lenSegs; // 0 = base, 1 = pointed tip
      // Ovate-lanceolate profile: widest around v = 0.42, pointed tip at v = 1
      const wProfile = Math.sin(Math.pow(v, 0.72) * Math.PI) * width * 0.5;
      const yPos = v * length;
      // Natural gentle spoon-cupping along length
      const curveZ = -Math.pow(v, 1.8) * length * 0.16;
      const localThick = thickness * (1 - 0.72 * Math.pow(v, 1.4));

      for (let j = 0; j <= widthSegs; j++) {
        const u = j / widthSegs;
        const xNorm = u * 2 - 1; // -1..1
        const x = xNorm * wProfile;
        // Crosswise spoon concavity + edge taper
        const edgeFade = Math.sqrt(Math.max(0, 1 - xNorm * xNorm * 0.92));
        const cup = (1 - xNorm * xNorm) * 0.0055 * Math.sin(v * Math.PI);
        const z = curveZ - cup + sign * localThick * 0.5 * edgeFade;

        positions.push(x, yPos, z);
        uvs.push(u, v);
      }
    }
  }

  const cols = widthSegs + 1;
  const stride = (lenSegs + 1) * cols;

  // Top face triangles
  for (let i = 0; i < lenSegs; i++) {
    for (let j = 0; j < widthSegs; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  // Bottom face triangles (reversed winding)
  for (let i = 0; i < lenSegs; i++) {
    for (let j = 0; j < widthSegs; j++) {
      const a = stride + i * cols + j;
      const b = a + 1;
      const c = stride + (i + 1) * cols + j;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // Stitch outer perimeter edges so thickness is watertight
  for (let i = 0; i < lenSegs; i++) {
    // Left edge (j = 0)
    const t0 = i * cols;
    const t1 = (i + 1) * cols;
    const b0 = stride + t0;
    const b1 = stride + t1;
    indices.push(t0, t1, b0);
    indices.push(t1, b1, b0);

    // Right edge (j = widthSegs)
    const rt0 = i * cols + widthSegs;
    const rt1 = (i + 1) * cols + widthSegs;
    const rb0 = stride + rt0;
    const rb1 = stride + rt1;
    indices.push(rt0, rb0, rt1);
    indices.push(rt1, rb0, rb1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

interface PetalInstance {
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  whorl: number; // 0 = outer, 1 = mid, 2 = inner
  baseTilt: number;
  phaseOffset: number;
}

export interface VictoriaFlowerController {
  group: THREE.Group;
  headGroup: THREE.Group;
  interactables: { object: THREE.Object3D; structureId: string }[];
  setCycleT: (t: number) => void;
  setStructureDimming: (isolatedId: string | null) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

export function buildVictoriaFlower(
  quality: QualityTier,
  anisotropy: number
): VictoriaFlowerController {
  const rng = createRng(SCENE_SEED + 909);
  const group = new THREE.Group();
  group.name = 'victoria_flower_assembly';
  // Positioned cleanly beside the floating leaf (~1.13 m from center)
  group.position.set(-0.92, 0.0, 0.65);

  const texSize = quality === 'alta' ? 512 : 256;
  const petalMaps: ProceduralPbrMaps = createPetalPbr(texSize, SCENE_SEED + 77, anisotropy);

  // Materials
  const outerPetalMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#f7f3e8'),
    map: petalMaps.map,
    normalMap: petalMaps.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: petalMaps.roughnessMap,
    roughness: 0.72,
    metalness: 0.0,
    sheen: 0.55,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color('#fff9f0'),
    envMapIntensity: 0.85,
  });

  const innerPetalMat = outerPetalMat.clone();
  innerPetalMat.emissive = new THREE.Color('#ffe2b0');
  innerPetalMat.emissiveIntensity = 0.0;

  const sepalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5a262c'),
    map: petalMaps.map,
    normalMap: petalMaps.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.68,
    metalness: 0.0,
  });

  const receptacleMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#472025'),
    roughness: 0.74,
    metalness: 0.0,
  });

  const peduncleMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#4c3d30'),
    roughness: 0.78,
    metalness: 0.0,
  });

  const stamenMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e9c976'),
    roughness: 0.55,
    metalness: 0.0,
    emissive: new THREE.Color('#f7cb77'),
    emissiveIntensity: 0.05,
  });

  const calyxSpineMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#bfa77d'),
    roughness: 0.45,
    metalness: 0.0,
  });

  // 1. Submerged Peduncle (stem anchoring to pond silt)
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, -0.02, 0.0),
    new THREE.Vector3(0.04, -0.32, -0.04),
    new THREE.Vector3(0.09, -0.82, -0.08),
    new THREE.Vector3(0.14, -1.52, -0.14),
  ]);
  const stemGeo = new THREE.TubeGeometry(stemCurve, 28, 0.015, 10, false);
  const stemMesh = new THREE.Mesh(stemGeo, peduncleMat);
  stemMesh.castShadow = true;
  stemMesh.receiveShadow = true;
  stemMesh.userData.structureId = 'peciolo';
  group.add(stemMesh);

  // 2. Flower Head Assembly (rotates/submerges post-pollination)
  const headGroup = new THREE.Group();
  headGroup.position.set(0.0, 0.055, 0.0);
  group.add(headGroup);

  // Spiny Receptacle Cup (LatheGeometry)
  const recPts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -0.065),
    new THREE.Vector2(0.022, -0.055),
    new THREE.Vector2(0.046, -0.028),
    new THREE.Vector2(0.058, 0.005),
    new THREE.Vector2(0.052, 0.024),
    new THREE.Vector2(0.036, 0.028),
    new THREE.Vector2(0.001, 0.012),
  ];
  const recGeo = new THREE.LatheGeometry(recPts, 24);
  const recMesh = new THREE.Mesh(recGeo, receptacleMat);
  recMesh.castShadow = true;
  recMesh.receiveShadow = true;
  recMesh.userData.structureId = 'flor';
  headGroup.add(recMesh);

  // Calyx & Peduncle Spines (Instanced)
  const spineGeo = new THREE.ConeGeometry(0.0018, 0.012, 5);
  spineGeo.translate(0, 0.006, 0);
  const calyxSpineCount = quality === 'baixa' ? 48 : 88;
  const calyxSpines = new THREE.InstancedMesh(spineGeo, calyxSpineMat, calyxSpineCount);
  calyxSpines.userData.structureId = 'espinhos';
  const dummy = new THREE.Object3D();
  const upVec = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion();

  for (let i = 0; i < calyxSpineCount; i++) {
    const theta = rng() * Math.PI * 2;
    const h = -0.052 + rng() * 0.068;
    const r = 0.022 + smoothstep(-0.052, 0.016, h) * 0.035;
    const dir = new THREE.Vector3(Math.cos(theta), -0.2 + rng() * 0.5, Math.sin(theta)).normalize();
    quat.setFromUnitVectors(upVec, dir);
    dummy.position.set(Math.cos(theta) * r, h, Math.sin(theta) * r);
    dummy.quaternion.copy(quat);
    dummy.scale.setScalar(0.75 + rng() * 0.55);
    dummy.updateMatrix();
    calyxSpines.setMatrixAt(i, dummy.matrix);
  }
  calyxSpines.instanceMatrix.needsUpdate = true;
  calyxSpines.computeBoundingSphere();
  headGroup.add(calyxSpines);

  // 3. Outer 4 Sepals
  const sepalGeo = createThickPetalGeometry(0.145, 0.058, 0.006);
  const sepals: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + 0.35;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(angle) * 0.048, 0.012, Math.sin(angle) * 0.048);
    pivot.rotation.y = -angle + Math.PI / 2;

    const mesh = new THREE.Mesh(sepalGeo, sepalMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.structureId = 'flor';
    pivot.add(mesh);
    headGroup.add(pivot);
    sepals.push(pivot);
  }

  // 4. Multi-whorl Spiral Petals (Outer, Mid, Inner)
  const outerPetalGeo = createThickPetalGeometry(0.155, 0.052, 0.0045);
  const midPetalGeo = createThickPetalGeometry(0.132, 0.044, 0.0038);
  const innerPetalGeo = createThickPetalGeometry(0.102, 0.034, 0.0032);

  const petals: PetalInstance[] = [];
  const whorls = [
    { count: quality === 'baixa' ? 12 : 16, r: 0.046, y: 0.016, geo: outerPetalGeo, mat: outerPetalMat, baseTilt: 0.95 },
    { count: quality === 'baixa' ? 12 : 16, r: 0.038, y: 0.022, geo: midPetalGeo, mat: outerPetalMat, baseTilt: 0.68 },
    { count: quality === 'baixa' ? 10 : 14, r: 0.027, y: 0.026, geo: innerPetalGeo, mat: innerPetalMat, baseTilt: 0.36 },
  ];

  whorls.forEach((w, wIdx) => {
    for (let i = 0; i < w.count; i++) {
      const goldenAngle = (i / w.count) * Math.PI * 2 + wIdx * 0.41 + (rng() - 0.5) * 0.08;
      const pivot = new THREE.Group();
      pivot.position.set(Math.cos(goldenAngle) * w.r, w.y, Math.sin(goldenAngle) * w.r);
      pivot.rotation.y = -goldenAngle + Math.PI / 2;

      const mesh = new THREE.Mesh(w.geo, w.mat);
      mesh.scale.setScalar(0.92 + rng() * 0.16);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.structureId = 'flor';
      pivot.add(mesh);
      headGroup.add(pivot);

      petals.push({
        pivot,
        mesh,
        whorl: wIdx,
        baseTilt: w.baseTilt + (rng() - 0.5) * 0.08,
        phaseOffset: rng() * 0.06,
      });
    }
  });

  // 5. Inner Stamen / Staminode Ring + Central Stigmatic Chamber
  const stamenGeo = new THREE.ConeGeometry(0.003, 0.042, 6);
  stamenGeo.translate(0, 0.021, 0);
  const stamenCount = 32;
  const stamensInstanced = new THREE.InstancedMesh(stamenGeo, stamenMat, stamenCount);
  stamensInstanced.userData.structureId = 'flor';

  for (let i = 0; i < stamenCount; i++) {
    const a = (i / stamenCount) * Math.PI * 2;
    const rad = 0.016 + (i % 2) * 0.005;
    dummy.position.set(Math.cos(a) * rad, 0.024, Math.sin(a) * rad);
    dummy.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
    dummy.scale.setScalar(0.9 + rng() * 0.25);
    dummy.updateMatrix();
    stamensInstanced.setMatrixAt(i, dummy.matrix);
  }
  stamensInstanced.instanceMatrix.needsUpdate = true;
  stamensInstanced.computeBoundingSphere();
  headGroup.add(stamensInstanced);

  // Carpellary disc
  const carpelGeo = new THREE.CylinderGeometry(0.017, 0.013, 0.016, 16);
  const carpelMesh = new THREE.Mesh(carpelGeo, stamenMat);
  carpelMesh.position.set(0, 0.026, 0);
  carpelMesh.userData.structureId = 'flor';
  headGroup.add(carpelMesh);

  // Subtle thermogenesis / scent indicator glow inside chamber (only active during Night 1)
  const thermoLight = new THREE.PointLight('#ffdf9e', 0.0, 0.45, 2.0);
  thermoLight.position.set(0, 0.075, 0);
  headGroup.add(thermoLight);

  let cycleT = 0.26; // Start in Night 1 (White Female Phase — iconic open Victoria flower)
  const cWhite = new THREE.Color('#faf6ec');
  const cBlush = new THREE.Color('#df91a6');
  const cMagenta = new THREE.Color('#a42953');
  const cWilted = new THREE.Color('#5a182d');
  const cTmp = new THREE.Color();

  const applyCycleState = (t: number) => {
    // Opening factor:
    // 0.00..0.14: bud (closed: 0.12 -> 0.25)
    // 0.14..0.38: Night 1 open (1.0)
    // 0.38..0.58: Day 2 closed trap (0.18)
    // 0.58..0.82: Night 2 open (0.92)
    // 0.82..1.00: Wilting & submerging (0.92 -> 0.08)
    let openOuter = 0.15;
    let openMid = 0.10;
    let openInner = 0.04;

    if (t < 0.14) {
      const u = smoothstep(0.02, 0.14, t);
      openOuter = 0.14 + u * 0.82;
      openMid = 0.08 + u * 0.80;
      openInner = 0.04 + u * 0.68;
    } else if (t < 0.38) {
      const u = smoothstep(0.14, 0.26, t);
      openOuter = 0.96 + u * 0.06;
      openMid = 0.88 + u * 0.12;
      openInner = 0.72 + u * 0.20;
    } else if (t < 0.58) {
      // Closing for Day 2 beetle trap
      const closeU = smoothstep(0.36, 0.46, t);
      const reopenU = smoothstep(0.54, 0.62, t);
      const trap = closeU * (1 - reopenU);
      openOuter = 1.02 * (1 - trap * 0.74);
      openMid = 1.0 * (1 - trap * 0.84);
      openInner = 0.92 * (1 - trap * 0.92);
    } else if (t < 0.82) {
      const u = smoothstep(0.56, 0.68, t);
      openOuter = 0.28 + u * 0.76;
      openMid = 0.16 + u * 0.82;
      openInner = 0.08 + u * 0.84;
    } else {
      const wiltU = smoothstep(0.80, 0.94, t);
      openOuter = 1.04 * (1 - wiltU * 0.85);
      openMid = 0.98 * (1 - wiltU * 0.90);
      openInner = 0.92 * (1 - wiltU * 0.94);
    }

    // Color shift: White (Night 1) -> Blush (Day 2) -> Rose-Magenta (Night 2) -> Dark Plum (Submerging)
    if (t < 0.38) {
      cTmp.copy(cWhite);
    } else if (t < 0.58) {
      const u = smoothstep(0.38, 0.58, t);
      cTmp.copy(cWhite).lerp(cBlush, u * 0.65);
    } else if (t < 0.82) {
      const u = smoothstep(0.56, 0.72, t);
      cTmp.copy(cBlush).lerp(cMagenta, 0.25 + u * 0.75);
    } else {
      const u = smoothstep(0.82, 0.96, t);
      cTmp.copy(cMagenta).lerp(cWilted, u);
    }

    outerPetalMat.color.copy(cTmp);
    innerPetalMat.color.copy(cTmp).lerp(cWhite, 0.14);

    // Thermogenesis warmth during Night 1 (t ~ 0.16..0.38)
    const thermo = smoothstep(0.14, 0.23, t) * (1 - smoothstep(0.35, 0.44, t));
    innerPetalMat.emissiveIntensity = thermo * 0.22;
    thermoLight.intensity = thermo * 0.35;

    // Submergence downward after Night 2 (t > 0.82)
    const submerge = smoothstep(0.82, 0.98, t);
    headGroup.position.y = 0.058 - submerge * 0.24;
    headGroup.rotation.z = -submerge * 0.52;

    // Apply angles to sepals & petals
    sepals.forEach((sep) => {
      sep.rotation.x = 0.35 + openOuter * 1.15;
    });

    petals.forEach((p) => {
      const openVal = p.whorl === 0 ? openOuter : p.whorl === 1 ? openMid : openInner;
      const clamped = Math.max(0.02, Math.min(1.15, openVal + p.phaseOffset * 0.2));
      p.pivot.rotation.x = 0.12 + clamped * p.baseTilt * 1.25;
    });
  };

  applyCycleState(cycleT);

  const interactables = [
    { object: headGroup, structureId: 'flor' },
    { object: stemMesh, structureId: 'peciolo' },
  ];

  const setStructureDimming = (isolatedId: string | null) => {
    const dimFlower = isolatedId && isolatedId !== 'flor' ? 0.25 : 1.0;
    const dimStem = isolatedId && isolatedId !== 'peciolo' ? 0.25 : 1.0;
    const dimSpines = isolatedId && isolatedId !== 'espinhos' && isolatedId !== 'flor' ? 0.25 : 1.0;

    outerPetalMat.color.multiplyScalar(1); // trigger update via emissive/opacity-free brightness
    headGroup.visible = dimFlower > 0.5 || isolatedId === 'espinhos' || !isolatedId;
    if (isolatedId && isolatedId !== 'flor' && isolatedId !== 'espinhos') {
      outerPetalMat.transparent = true;
      outerPetalMat.opacity = 0.28;
      innerPetalMat.transparent = true;
      innerPetalMat.opacity = 0.28;
      sepalMat.transparent = true;
      sepalMat.opacity = 0.28;
      receptacleMat.transparent = true;
      receptacleMat.opacity = 0.28;
    } else {
      outerPetalMat.transparent = false;
      outerPetalMat.opacity = 1.0;
      innerPetalMat.transparent = false;
      innerPetalMat.opacity = 1.0;
      sepalMat.transparent = false;
      sepalMat.opacity = 1.0;
      receptacleMat.transparent = false;
      receptacleMat.opacity = 1.0;
    }
    calyxSpines.visible = dimSpines > 0.5;
    stemMesh.visible = dimStem > 0.5;
  };

  const setCycleT = (t: number) => {
    cycleT = Math.max(0, Math.min(1, t));
    applyCycleState(cycleT);
  };

  const update = (_dt: number, elapsed: number) => {
    // Gentle buoyancy sway on the water
    group.position.y = Math.sin(elapsed * 0.72 + 0.5) * 0.004;
    headGroup.rotation.x = Math.sin(elapsed * 0.52) * 0.018;
  };

  const dispose = () => {
    stemGeo.dispose();
    recGeo.dispose();
    spineGeo.dispose();
    sepalGeo.dispose();
    outerPetalGeo.dispose();
    midPetalGeo.dispose();
    innerPetalGeo.dispose();
    stamenGeo.dispose();
    carpelGeo.dispose();

    outerPetalMat.dispose();
    innerPetalMat.dispose();
    sepalMat.dispose();
    receptacleMat.dispose();
    peduncleMat.dispose();
    stamenMat.dispose();
    calyxSpineMat.dispose();

    disposePbrMaps(petalMaps);
  };

  return {
    group,
    headGroup,
    interactables,
    setCycleT,
    setStructureDimming,
    update,
    dispose,
  };
}
