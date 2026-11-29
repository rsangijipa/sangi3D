import * as THREE from 'three';
import { mulberry32 } from '../core/prng.js';

const dummy = new THREE.Object3D();
const tmpColor = new THREE.Color();

function addRootCluster(group, rand, spread = 0.14, depth = 0.12) {
  const rootMat = new THREE.MeshStandardMaterial({ color: '#9E8568', roughness: 0.9 });
  for (let r = 0; r < 4; r++) {
    const ang = (r / 4) * Math.PI * 2 + rand() * 0.5;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.01, 0),
      new THREE.Vector3(Math.cos(ang) * spread * 0.5, -depth * 0.5, Math.sin(ang) * spread * 0.5),
      new THREE.Vector3(Math.cos(ang) * spread, -depth, Math.sin(ang) * spread)
    ]);
    const root = new THREE.Mesh(new THREE.TubeGeometry(curve, 6, 0.008, 5, false), rootMat);
    group.add(root);
  }
}

export function createEcheveriaMesh(plant) {
  const rand = mulberry32(plant.seed || 101);
  const g = new THREE.Group();
  addRootCluster(g, rand, 0.12, 0.10);

  const leafCount = Math.max(14, Math.min(34, Math.round(16 + (plant.size || 1) * 12)));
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
    roughness: 0.52,
    metalness: 0.02,
    envMapIntensity: 0.4
  });
  const inst = new THREE.InstancedMesh(leafGeo, mat, leafCount);
  inst.castShadow = true;
  inst.receiveShadow = true;

  for (let i = 0; i < leafCount; i++) {
    const frac = i / (leafCount - 1);
    const angle = i * 2.39996 + (rand() - 0.5) * 0.08;
    const tilt = 0.22 + frac * 1.05;
    const scale = (0.42 + frac * 0.78) * (0.85 + (plant.size || 1) * 0.22);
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

    const healthShift = (1 - (plant.health ?? 1)) * 0.12;
    tmpColor.setHSL(0.36 - frac * 0.04 - healthShift, 0.28 + frac * 0.06, 0.48 - frac * 0.08);
    inst.setColorAt(i, tmpColor);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.instanceColor.needsUpdate = true;
  g.add(inst);
  return g;
}

export function createHaworthiaMesh(plant) {
  const rand = mulberry32(plant.seed || 202);
  const g = new THREE.Group();
  addRootCluster(g, rand, 0.11, 0.11);

  const leafCount = Math.max(10, Math.min(22, Math.round(12 + (plant.size || 1) * 7)));
  const leafGeo = new THREE.ConeGeometry(0.046, 0.34, 5);
  leafGeo.translate(0, 0.17, 0);
  const mat = new THREE.MeshStandardMaterial({ color: '#4E7D52', roughness: 0.42, metalness: 0.02 });
  const inst = new THREE.InstancedMesh(leafGeo, mat, leafCount);
  inst.castShadow = true;

  for (let i = 0; i < leafCount; i++) {
    const frac = i / (leafCount - 1);
    const angle = i * 2.39996 + (rand() - 0.5) * 0.1;
    dummy.position.set(0, 0.01, 0);
    dummy.rotation.set(0, angle, 0);
    dummy.rotateX(0.18 + frac * 0.85);
    const sc = (0.55 + frac * 0.65) * (0.85 + (plant.size || 1) * 0.2);
    dummy.scale.set(sc, sc, sc * 0.65);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    tmpColor.setHSL(0.34, 0.38, 0.32 + (1 - frac) * 0.14);
    inst.setColorAt(i, tmpColor);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.instanceColor.needsUpdate = true;
  g.add(inst);
  return g;
}

export function createFernMesh(plant) {
  const rand = mulberry32(plant.seed || 303);
  const g = new THREE.Group();
  addRootCluster(g, rand, 0.15, 0.10);

  const stemMat = new THREE.MeshStandardMaterial({ color: '#3F6C2E', roughness: 0.72 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#538E3E', roughness: 0.58, side: THREE.DoubleSide });
  const pinnaGeo = new THREE.PlaneGeometry(0.058, 0.024);
  pinnaGeo.translate(0.029, 0, 0);

  const frondCount = Math.max(5, Math.min(10, Math.round(5 + (plant.size || 1) * 3)));
  const pinnaePerFrond = 14;
  const instPinnae = new THREE.InstancedMesh(pinnaGeo, leafMat, frondCount * pinnaePerFrond * 2);
  instPinnae.castShadow = true;
  let idx = 0;

  for (let f = 0; f < frondCount; f++) {
    const az = (f / frondCount) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const length = (0.40 + rand() * 0.18) * (0.8 + (plant.size || 1) * 0.25);
    const arch = 0.42 + (f % 2) * 0.18;
    const curvePts = [];
    for (let s = 0; s <= 8; s++) {
      const t = s / 8;
      const dist = t * length * 0.82;
      const y = Math.sin(t * Math.PI * 0.78) * length * 0.85 - t * t * arch * 0.25;
      curvePts.push(new THREE.Vector3(Math.cos(az) * dist, Math.max(0.02, y), Math.sin(az) * dist));
    }
    const curve = new THREE.CatmullRomCurve3(curvePts);
    const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.007, 5, false), stemMat);
    g.add(stem);

    for (let p = 1; p <= pinnaePerFrond; p++) {
      const t = p / (pinnaePerFrond + 1);
      const pt = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const size = Math.sin(t * Math.PI) * 1.15 + 0.2;
      for (const side of [-1, 1]) {
        dummy.position.copy(pt);
        dummy.lookAt(pt.clone().add(tan));
        dummy.rotateY(side * 1.15);
        dummy.rotateZ(0.18 * side);
        dummy.scale.setScalar(size);
        dummy.updateMatrix();
        instPinnae.setMatrixAt(idx, dummy.matrix);
        tmpColor.setHSL(0.28 + t * 0.03, 0.48, 0.34 + t * 0.14);
        instPinnae.setColorAt(idx, tmpColor);
        idx++;
      }
    }
  }
  instPinnae.count = idx;
  instPinnae.instanceMatrix.needsUpdate = true;
  instPinnae.instanceColor.needsUpdate = true;
  g.add(instPinnae);
  return g;
}

export function createFitoniaMesh(plant, leafTex) {
  const rand = mulberry32(plant.seed || 404);
  const g = new THREE.Group();
  addRootCluster(g, rand, 0.11, 0.08);

  const leafGeo = new THREE.PlaneGeometry(0.13, 0.16);
  leafGeo.rotateX(-Math.PI / 2);
  leafGeo.translate(0.06, 0, 0);

  const mat = new THREE.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.25,
    side: THREE.DoubleSide,
    roughness: 0.48
  });

  const count = Math.max(8, Math.min(18, Math.round(9 + (plant.size || 1) * 5)));
  const inst = new THREE.InstancedMesh(leafGeo, mat, count);
  inst.castShadow = true;

  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + (rand() - 0.5) * 0.2;
    const h = 0.04 + (i / count) * 0.18;
    dummy.position.set(Math.cos(a) * 0.03, h, Math.sin(a) * 0.03);
    dummy.rotation.set(0.25, a, 0.18);
    const sc = (0.65 + (1 - i / count) * 0.55) * (0.85 + (plant.size || 1) * 0.2);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  g.add(inst);
  return g;
}

export function createSelaginellaMesh(plant) {
  const rand = mulberry32(plant.seed || 505);
  const g = new THREE.Group();
  addRootCluster(g, rand, 0.10, 0.06);

  const frondGeo = new THREE.PlaneGeometry(0.09, 0.14);
  frondGeo.translate(0, 0.07, 0);
  const mat = new THREE.MeshStandardMaterial({ color: '#5E994B', roughness: 0.72, side: THREE.DoubleSide });
  const count = 18;
  const inst = new THREE.InstancedMesh(frondGeo, mat, count);

  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + rand() * 0.4;
    const r = 0.02 + rand() * 0.11;
    dummy.position.set(Math.cos(a) * r, 0.01, Math.sin(a) * r);
    dummy.rotation.set(0.45 + rand() * 0.35, a, (rand() - 0.5) * 0.3);
    dummy.scale.setScalar(0.75 + (plant.size || 1) * 0.35);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    tmpColor.setHSL(0.27, 0.46, 0.36 + rand() * 0.14);
    inst.setColorAt(i, tmpColor);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.instanceColor.needsUpdate = true;
  g.add(inst);
  return g;
}

export function createPeperomiaMesh(plant, leafTex) {
  const rand = mulberry32(plant.seed || 606);
  const g = new THREE.Group();
  addRootCluster(g, rand, 0.11, 0.08);

  const leafGeo = new THREE.CircleGeometry(0.065, 10);
  leafGeo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.25,
    color: '#4E8F64',
    side: THREE.DoubleSide,
    roughness: 0.38
  });

  const stemMat = new THREE.MeshStandardMaterial({ color: '#784E3B', roughness: 0.75 });
  const count = 9;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rand() * 0.3;
    const h = 0.12 + rand() * 0.12;
    const r = 0.06 + rand() * 0.08;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(Math.cos(a) * r * 0.6, h * 0.7, Math.sin(a) * r * 0.6),
      new THREE.Vector3(Math.cos(a) * r, h, Math.sin(a) * r)
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 5, 0.007, 4, false), stemMat));

    const leaf = new THREE.Mesh(leafGeo, mat);
    leaf.position.set(Math.cos(a) * r, h, Math.sin(a) * r);
    leaf.rotation.set(0.22, a, 0.15);
    leaf.castShadow = true;
    g.add(leaf);
  }
  return g;
}

export function createBromeliaMesh(plant) {
  const rand = mulberry32(plant.seed || 707);
  const g = new THREE.Group();
  addRootCluster(g, rand, 0.10, 0.08);

  const leafGeo = new THREE.ConeGeometry(0.055, 0.28, 4);
  leafGeo.scale(1.2, 1, 0.25);
  leafGeo.translate(0, 0.14, 0);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.45, side: THREE.DoubleSide });
  const count = 16;
  const inst = new THREE.InstancedMesh(leafGeo, mat, count);
  inst.castShadow = true;

  for (let i = 0; i < count; i++) {
    const frac = i / (count - 1);
    const a = i * 2.39996;
    dummy.position.set(0, 0.01, 0);
    dummy.rotation.set(0, a, 0);
    dummy.rotateX(0.25 + frac * 0.85);
    dummy.scale.setScalar(0.6 + frac * 0.65);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);

    // Inner bracts are crimson/coral, outer leaves are deep green
    if (frac < 0.38) tmpColor.setHex(0xc94f48);
    else tmpColor.setHex(0x3a6e3e);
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
