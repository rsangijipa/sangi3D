import * as THREE from 'three';
import { mulberry32 } from '../core/prng.js';

const dummy = new THREE.Object3D();
const tmpColor = new THREE.Color();

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Computes physiological visual modifiers from plant health, local water reserve, and age.
 */
function getPlantPhysiology(plant) {
  const health = clamp(plant.health ?? 0.9, 0.2, 1.0);
  const reserve = clamp(plant.waterReserve ?? 0.65, 0.15, 1.0);
  const size = clamp(plant.size ?? 1.0, 0.5, 1.55);
  const ageDays = (plant.ageHours || 0) / 24;
  const turgor = clamp(0.55 + health * 0.3 + reserve * 0.2, 0.48, 1.05);
  const droop = clamp((1 - turgor) * 0.52, 0, 0.28);
  const stressShift = clamp((1 - health) * 0.14 + Math.max(0, 0.45 - reserve) * 0.1, 0, 0.18);
  const shootBoost = Math.min(0.35, ageDays * 0.012);
  return { health, reserve, size, ageDays, turgor, droop, stressShift, shootBoost };
}

function createCurvedBladeGeometry(width, length, thickness = 0.014, arch = 0.045, segsY = 6) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(width * 0.55, length * 0.22, width * 0.45, length * 0.72, 0, length);
  shape.bezierCurveTo(-width * 0.45, length * 0.72, -width * 0.55, length * 0.22, 0, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.35,
    bevelSize: thickness * 0.28,
    bevelSegments: 1,
    curveSegments: segsY
  });
  geo.translate(0, 0, -thickness * 0.5);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = clamp(y / length, 0, 1);
    const cup = (x * x) * 1.4;
    const bend = Math.sin(t * Math.PI * 0.85) * arch - t * t * arch * 0.4;
    pos.setZ(i, z + bend + cup);
  }
  geo.computeVertexNormals();
  return geo;
}

function createArchedPlaneGeometry(width, height, segX = 2, segY = 4, arch = 0.028) {
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = x / (width * 0.5 || 1);
    const v = (y + height * 0.5) / (height || 1);
    const z = Math.sin(v * Math.PI) * arch - u * u * arch * 0.55;
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function addRootCluster(group, rand, spread = 0.14, depth = 0.12) {
  const rootMat = new THREE.MeshStandardMaterial({ color: '#A58B6C', roughness: 0.88 });
  const fineMat = new THREE.MeshStandardMaterial({ color: '#C2AA8A', roughness: 0.92 });
  const rootCount = 5;
  for (let r = 0; r < rootCount; r++) {
    const ang = (r / rootCount) * Math.PI * 2 + rand() * 0.45;
    const rLen = spread * (0.78 + rand() * 0.42);
    const rDep = depth * (0.78 + rand() * 0.4);
    const midPt = new THREE.Vector3(Math.cos(ang) * rLen * 0.52, -rDep * 0.48, Math.sin(ang) * rLen * 0.52);
    const endPt = new THREE.Vector3(Math.cos(ang) * rLen, -rDep, Math.sin(ang) * rLen);
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.01, 0), midPt, endPt]);
    const root = new THREE.Mesh(new THREE.TubeGeometry(curve, 6, 0.0085, 5, false), rootMat);
    root.userData.isRoot = true;
    group.add(root);

    // Secondary fine rootlet for cutaway legibility
    const subAng = ang + (rand() > 0.5 ? 0.55 : -0.55);
    const subCurve = new THREE.CatmullRomCurve3([
      midPt,
      new THREE.Vector3(
        midPt.x + Math.cos(subAng) * rLen * 0.38,
        midPt.y - rDep * 0.35,
        midPt.z + Math.sin(subAng) * rLen * 0.38
      )
    ]);
    const fine = new THREE.Mesh(new THREE.TubeGeometry(subCurve, 4, 0.0042, 4, false), fineMat);
    fine.userData.isRoot = true;
    group.add(fine);
  }
}

export function createEcheveriaMesh(plant) {
  const rand = mulberry32(plant.seed || 101);
  const phys = getPlantPhysiology(plant);
  const g = new THREE.Group();
  addRootCluster(g, rand, 0.12, 0.11);

  const leafCount = Math.max(14, Math.min(36, Math.round(15 + (phys.size + phys.shootBoost) * 12)));
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.055, 0.04, 0.085, 0.14, 0.055, 0.22);
  shape.quadraticCurveTo(0, 0.27, -0.055, 0.22);
  shape.bezierCurveTo(-0.085, 0.14, -0.055, 0.04, 0, 0);

  const leafGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.008,
    bevelSegments: 2
  });
  leafGeo.translate(0, 0, -0.012);

  const mat = new THREE.MeshStandardMaterial({
    color: '#76A684',
    roughness: 0.50,
    metalness: 0.02,
    envMapIntensity: 0.42
  });
  const inst = new THREE.InstancedMesh(leafGeo, mat, leafCount);
  inst.castShadow = true;
  inst.receiveShadow = true;

  for (let i = 0; i < leafCount; i++) {
    const frac = i / (leafCount - 1);
    const angle = i * 2.39996 + (rand() - 0.5) * 0.08;
    const tilt = 0.22 + frac * (1.02 + phys.droop);
    const scale = (0.42 + frac * 0.78) * (0.85 + phys.size * 0.22);
    dummy.position.set(
      Math.cos(angle) * (0.02 + frac * 0.05),
      0.02 + (1 - frac) * 0.04,
      Math.sin(angle) * (0.02 + frac * 0.05)
    );
    dummy.rotation.set(0, -angle + Math.PI / 2, 0);
    dummy.rotateX(tilt);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);

    tmpColor.setHSL(0.36 - frac * 0.04 - phys.stressShift, 0.28 + frac * 0.06, 0.48 - frac * 0.08);
    inst.setColorAt(i, tmpColor);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.instanceColor.needsUpdate = true;
  g.add(inst);
  return g;
}

export function createHaworthiaMesh(plant) {
  const rand = mulberry32(plant.seed || 202);
  const phys = getPlantPhysiology(plant);
  const g = new THREE.Group();
  addRootCluster(g, rand, 0.11, 0.12);

  const leafCount = Math.max(12, Math.min(26, Math.round(12 + (phys.size + phys.shootBoost) * 8)));
  const leafGeo = createCurvedBladeGeometry(0.085, 0.32, 0.028, 0.055, 6);

  const mat = new THREE.MeshStandardMaterial({
    color: '#528558',
    roughness: 0.36,
    metalness: 0.02,
    envMapIntensity: 0.48
  });
  const inst = new THREE.InstancedMesh(leafGeo, mat, leafCount);
  inst.castShadow = true;
  inst.receiveShadow = true;

  for (let i = 0; i < leafCount; i++) {
    const frac = i / (leafCount - 1);
    const a = i * 2.39996 + (rand() - 0.5) * 0.12;
    const tilt = 0.18 + frac * (0.72 + phys.droop * 0.8);
    dummy.position.set(Math.cos(a) * (0.015 + frac * 0.032), 0.015, Math.sin(a) * (0.015 + frac * 0.032));
    dummy.rotation.set(0, -a + Math.PI / 2, 0);
    dummy.rotateX(tilt);
    dummy.scale.setScalar((0.52 + frac * 0.56) * (0.86 + phys.size * 0.18));
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);

    tmpColor.setHSL(0.31 - phys.stressShift * 0.8, 0.36, 0.33 + (1 - frac) * 0.11);
    inst.setColorAt(i, tmpColor);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.instanceColor.needsUpdate = true;
  g.add(inst);
  return g;
}

export function createFernMesh(plant) {
  const rand = mulberry32(plant.seed || 303);
  const phys = getPlantPhysiology(plant);
  const g = new THREE.Group();
  addRootCluster(g, rand, 0.16, 0.14);

  const frondCount = Math.max(5, Math.min(11, Math.round(5 + (phys.size + phys.shootBoost) * 3.5)));
  const pinnaePerFrond = 8;
  const stemMat = new THREE.MeshStandardMaterial({ color: '#3F6C2E', roughness: 0.7 });
  const leafMat = new THREE.MeshStandardMaterial({
    color: '#579440',
    roughness: 0.52,
    side: THREE.DoubleSide
  });

  // Curved, tapered leaflet geometry instead of flat rectangle
  const pinnaGeo = createArchedPlaneGeometry(0.064, 0.028, 2, 2, 0.008);
  pinnaGeo.translate(0.032, 0, 0);

  const instPinnae = new THREE.InstancedMesh(pinnaGeo, leafMat, frondCount * pinnaePerFrond * 2);
  instPinnae.castShadow = true;
  let idx = 0;

  for (let f = 0; f < frondCount; f++) {
    const az = (f / frondCount) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const length = (0.38 + rand() * 0.18) * (0.78 + phys.size * 0.25);
    const arch = 0.42 + (f % 2) * 0.18 + phys.droop * 0.65;
    const curvePts = [];
    for (let s = 0; s <= 8; s++) {
      const t = s / 8;
      const dist = t * length * 0.84;
      const y = Math.sin(t * Math.PI * 0.78) * length * 0.85 - t * t * arch * 0.25;
      curvePts.push(new THREE.Vector3(Math.cos(az) * dist, Math.max(0.02, y), Math.sin(az) * dist));
    }
    const curve = new THREE.CatmullRomCurve3(curvePts);
    const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.0068, 5, false), stemMat);
    g.add(stem);

    for (let p = 1; p <= pinnaePerFrond; p++) {
      const t = p / (pinnaePerFrond + 1);
      const pt = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const size = Math.sin(t * Math.PI) * 1.15 + 0.22;
      for (const side of [-1, 1]) {
        dummy.position.copy(pt);
        dummy.lookAt(pt.clone().add(tan));
        dummy.rotateY(side * 1.15);
        dummy.rotateZ(0.18 * side + phys.droop * 0.2);
        dummy.scale.setScalar(size);
        dummy.updateMatrix();
        instPinnae.setMatrixAt(idx, dummy.matrix);
        tmpColor.setHSL(0.28 + t * 0.03 - phys.stressShift * 0.9, 0.48, 0.34 + t * 0.13);
        instPinnae.setColorAt(idx, tmpColor);
        idx++;
      }
    }
  }
  instPinnae.count = idx;
  instPinnae.instanceMatrix.needsUpdate = true;
  instPinnae.instanceColor.needsUpdate = true;
  g.add(instPinnae);

  // Emerging fiddlehead shoot when plant is healthy/growing
  if (phys.size >= 0.85 || phys.ageDays >= 1) {
    const shootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.01, 0),
      new THREE.Vector3(0.015, 0.09, 0.01),
      new THREE.Vector3(0.035, 0.14, 0.02),
      new THREE.Vector3(0.018, 0.155, 0.015)
    ]);
    const shoot = new THREE.Mesh(new THREE.TubeGeometry(shootCurve, 8, 0.0055, 5, false), stemMat);
    g.add(shoot);
  }
  return g;
}

export function createFitoniaMesh(plant, leafTex) {
  const rand = mulberry32(plant.seed || 404);
  const phys = getPlantPhysiology(plant);
  const g = new THREE.Group();
  addRootCluster(g, rand, 0.11, 0.09);

  const leafGeo = createArchedPlaneGeometry(0.13, 0.16, 2, 3, 0.024);
  leafGeo.rotateX(-Math.PI / 2);
  leafGeo.translate(0.06, 0, 0);

  const mat = new THREE.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.25,
    side: THREE.DoubleSide,
    roughness: 0.46
  });

  const count = Math.max(8, Math.min(20, Math.round(9 + (phys.size + phys.shootBoost) * 5.5)));
  const inst = new THREE.InstancedMesh(leafGeo, mat, count);
  inst.castShadow = true;

  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + (rand() - 0.5) * 0.2;
    const h = 0.04 + (i / count) * 0.18;
    dummy.position.set(Math.cos(a) * 0.03, h, Math.sin(a) * 0.03);
    dummy.rotation.set(0.25 + phys.droop * 0.7, a, 0.18);
    const sc = (0.65 + (1 - i / count) * 0.55) * (0.85 + phys.size * 0.2);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    tmpColor.setHSL(0.32 - phys.stressShift * 0.5, 0.12, 0.92 - (1 - phys.health) * 0.14);
    inst.setColorAt(i, tmpColor);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  g.add(inst);
  return g;
}

export function createSelaginellaMesh(plant) {
  const rand = mulberry32(plant.seed || 505);
  const phys = getPlantPhysiology(plant);
  const g = new THREE.Group();
  addRootCluster(g, rand, 0.10, 0.07);

  const frondGeo = createArchedPlaneGeometry(0.09, 0.14, 2, 3, 0.022);
  frondGeo.translate(0, 0.07, 0);
  const mat = new THREE.MeshStandardMaterial({ color: '#5E994B', roughness: 0.68, side: THREE.DoubleSide });
  const count = Math.max(14, Math.min(24, Math.round(14 + (phys.size + phys.shootBoost) * 6)));
  const inst = new THREE.InstancedMesh(frondGeo, mat, count);

  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + rand() * 0.4;
    const r = 0.02 + rand() * 0.11;
    dummy.position.set(Math.cos(a) * r, 0.01, Math.sin(a) * r);
    dummy.rotation.set(0.45 + rand() * 0.35 + phys.droop * 0.5, a, (rand() - 0.5) * 0.3);
    dummy.scale.setScalar(0.75 + phys.size * 0.35);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    tmpColor.setHSL(0.27 - phys.stressShift * 0.7, 0.46, 0.36 + rand() * 0.14);
    inst.setColorAt(i, tmpColor);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.instanceColor.needsUpdate = true;
  g.add(inst);
  return g;
}

export function createPeperomiaMesh(plant, leafTex) {
  const rand = mulberry32(plant.seed || 606);
  const phys = getPlantPhysiology(plant);
  const g = new THREE.Group();
  addRootCluster(g, rand, 0.11, 0.09);

  const leafGeo = createArchedPlaneGeometry(0.125, 0.125, 3, 3, 0.018);
  leafGeo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.25,
    color: phys.health < 0.55 ? '#6B995C' : '#4E8F64',
    side: THREE.DoubleSide,
    roughness: 0.36
  });

  const stemMat = new THREE.MeshStandardMaterial({ color: '#784E3B', roughness: 0.75 });
  const count = Math.max(7, Math.min(14, Math.round(7 + (phys.size + phys.shootBoost) * 4)));
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rand() * 0.3;
    const h = (0.11 + rand() * 0.11) * (1 - phys.droop * 0.25);
    const r = 0.06 + rand() * 0.08;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(Math.cos(a) * r * 0.6, h * 0.7, Math.sin(a) * r * 0.6),
      new THREE.Vector3(Math.cos(a) * r, h, Math.sin(a) * r)
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 5, 0.007, 4, false), stemMat));

    const leaf = new THREE.Mesh(leafGeo, mat);
    leaf.position.set(Math.cos(a) * r, h, Math.sin(a) * r);
    leaf.rotation.set(0.22 + phys.droop * 0.4, a, 0.15);
    leaf.castShadow = true;
    g.add(leaf);
  }
  return g;
}

export function createBromeliaMesh(plant) {
  const rand = mulberry32(plant.seed || 707);
  const phys = getPlantPhysiology(plant);
  const g = new THREE.Group();
  addRootCluster(g, rand, 0.10, 0.09);

  const leafGeo = createCurvedBladeGeometry(0.088, 0.28, 0.012, 0.065, 6);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.42, side: THREE.DoubleSide });
  const count = Math.max(14, Math.min(22, Math.round(14 + (phys.size + phys.shootBoost) * 5)));
  const inst = new THREE.InstancedMesh(leafGeo, mat, count);
  inst.castShadow = true;

  for (let i = 0; i < count; i++) {
    const frac = i / (count - 1);
    const a = i * 2.39996;
    dummy.position.set(0, 0.01, 0);
    dummy.rotation.set(0, a, 0);
    dummy.rotateX(0.25 + frac * (0.85 + phys.droop * 0.4));
    dummy.scale.setScalar((0.6 + frac * 0.62) * (0.88 + phys.size * 0.14));
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);

    if (frac < 0.38) tmpColor.setHex(phys.health < 0.5 ? 0xb56252 : 0xc94f48);
    else tmpColor.setHex(phys.health < 0.5 ? 0x5c7c41 : 0x3a6e3e);
    inst.setColorAt(i, tmpColor);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.instanceColor.needsUpdate = true;
  g.add(inst);
  return g;
}

export function buildPlantMesh(plant, leafTex) {
  let mesh;
  switch (plant.type) {
    case 'haworthia':
      mesh = createHaworthiaMesh(plant);
      break;
    case 'samambaia':
      mesh = createFernMesh(plant);
      break;
    case 'fitonia':
      mesh = createFitoniaMesh(plant, leafTex);
      break;
    case 'selaginela':
      mesh = createSelaginellaMesh(plant);
      break;
    case 'peperomia':
      mesh = createPeperomiaMesh(plant, leafTex);
      break;
    case 'bromelia':
      mesh = createBromeliaMesh(plant);
      break;
    default:
      mesh = createEcheveriaMesh(plant);
      break;
  }
  mesh.userData = { entityType: 'plant', entityId: plant.id };
  return mesh;
}
