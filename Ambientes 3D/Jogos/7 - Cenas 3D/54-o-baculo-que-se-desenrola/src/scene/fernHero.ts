import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  evaluatePinnaPose,
  evaluateRachisCurve,
  PINNA_SEEDS,
  PinnaPose,
  PinnaSeed,
  RACHIS_SAMPLES,
  RachisSample,
  sampleRachisAt,
} from './crozierMath';
import type { SceneTextureLibrary } from './pbrTextures';
import { createRng, SCENE_SEED } from './prng';
import type { MoistureStateId, ResolvedQualityTier, StructureId } from '../types/botany';

interface ScaleAnchor {
  s: number;
  angle: number;
  length: number;
  width: number;
  tilt: number;
  color: THREE.Color;
}

interface HairAnchor {
  s: number;
  angle: number;
  length: number;
  tilt: number;
}

interface DropletAnchor {
  kind: 'rachis' | 'pinna';
  s: number;
  angle: number;
  pinnaIdx: number;
  pinnaT: number;
  radius: number;
}

interface SorusSlot {
  pinnaIndex: number;
  t: number;
  sideSign: -1 | 1;
  offsetFrac: number;
  scaleJitter: number;
  rotJitter: number;
}

interface PinnaRuntime {
  seed: PinnaSeed;
  pose: PinnaPose;
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshPhysicalMaterial;
  // Local costa frame cache for placing sori & droplets without allocations
  costaPos: THREE.Vector3[];
  costaTan: THREE.Vector3[];
  costaNorm: THREE.Vector3[];
  costaBinorm: THREE.Vector3[];
  proxyMesh: THREE.Mesh;
}

const PINNA_SEG_U = 28;
const PINNA_RING_VERTS = 12; // 6 top (adaxial) + 6 bottom (abaxial)
const RACHIS_RADIAL = 14;

// Pre-allocated scratch math helpers (zero GC in animation loop)
const _v0 = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _norm = new THREE.Vector3();
const _binorm = new THREE.Vector3();
const _pTan = new THREE.Vector3();
const _pNorm = new THREE.Vector3();
const _pBinorm = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _quat2 = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _scaleVec = new THREE.Vector3();
const _basisMat = new THREE.Matrix4();

export interface FernHeroController {
  group: THREE.Group;
  raycastProxies: THREE.Mesh[];
  updateDevelopment: (
    u: number,
    windPhase: number,
    windStrength: number,
    forceGeometry?: boolean,
  ) => void;
  setMoisture: (moisture: MoistureStateId, wetnessFactor: number) => void;
  setQuality: (tier: ResolvedQualityTier) => void;
  setMacroDetail: (macroBoost: number) => void;
  setIsolatedStructure: (id: StructureId | null) => void;
  setHighlightedStructure: (id: StructureId | null) => void;
  getStructureFocusPoint: (id: StructureId, out: THREE.Vector3) => void;
  dispose: () => void;
}

function createPinnaGeometry(seed: PinnaSeed): THREE.BufferGeometry {
  const rings = PINNA_SEG_U + 1;
  const vertCount = rings * PINNA_RING_VERTS;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  const baseHue = 0.25 + seed.colorShift * 0.045;
  const colMidrib = new THREE.Color().setHSL(baseHue - 0.02, 0.56, 0.34);
  const colBlade = new THREE.Color().setHSL(baseHue, 0.62, 0.26);
  const colTip = new THREE.Color().setHSL(baseHue + 0.02, 0.64, 0.36);
  const tmpCol = new THREE.Color();

  // Closed cross-section profile fractions across width [-1..1]
  // Top (0..5): -1.0, -0.62, -0.14, +0.14, +0.62, +1.0
  // Bottom (6..11): +1.0, +0.62, +0.14, -0.14, -0.62, -1.0
  const xFracs = [-1.0, -0.62, -0.14, 0.14, 0.62, 1.0, 1.0, 0.62, 0.14, -0.14, -0.62, -1.0];

  for (let i = 0; i < rings; i++) {
    const t = i / PINNA_SEG_U;
    for (let j = 0; j < PINNA_RING_VERTS; j++) {
      const idx = i * PINNA_RING_VERTS + j;
      const uCoord = t;
      const vCoord = xFracs[j] * 0.5 + 0.5;
      uvs[idx * 2] = uCoord;
      uvs[idx * 2 + 1] = vCoord;

      const isMidrib = Math.abs(xFracs[j]) < 0.2;
      tmpCol.copy(isMidrib ? colMidrib : colBlade).lerp(colTip, t * 0.45);
      colors[idx * 3] = tmpCol.r;
      colors[idx * 3 + 1] = tmpCol.g;
      colors[idx * 3 + 2] = tmpCol.b;
    }
  }

  for (let i = 0; i < PINNA_SEG_U; i++) {
    const row0 = i * PINNA_RING_VERTS;
    const row1 = (i + 1) * PINNA_RING_VERTS;
    for (let j = 0; j < PINNA_RING_VERTS; j++) {
      const jNext = (j + 1) % PINNA_RING_VERTS;
      const a = row0 + j;
      const b = row0 + jNext;
      const c = row1 + j;
      const d = row1 + jNext;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

function updatePinnaGeometry(runtime: PinnaRuntime): void {
  const { seed, pose, geometry, costaPos, costaTan, costaNorm, costaBinorm } = runtime;
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  const posArr = posAttr.array as Float32Array;

  // Base direction of pinna:
  // When splay = 0 (folded): aligns distally along rachis tangent (+pose.tangent) and slightly inward (+pose.normal)
  // When splay = 1 (open): sweeps laterally along side * pose.binormal with gentle acropetal forward angle
  const forwardSweep = 0.24 + seed.yawJitter;
  const lateralDir = _v0
    .copy(pose.binormal)
    .multiplyScalar(seed.side)
    .addScaledVector(pose.tangent, forwardSweep)
    .addScaledVector(pose.normal, -0.06 + seed.pitchJitter)
    .normalize();

  const foldedDir = _v1
    .copy(pose.tangent)
    .multiplyScalar(0.92)
    .addScaledVector(pose.normal, 0.28)
    .addScaledVector(pose.binormal, seed.side * 0.22)
    .normalize();

  _pTan.lerpVectors(foldedDir, lateralDir, pose.splay).normalize();

  // Pinna adaxial up vector rotates smoothly with splay
  _pNorm.lerpVectors(pose.normal, pose.normal, pose.splay);
  _pNorm.addScaledVector(_pTan, -_pNorm.dot(_pTan)).normalize();
  _pBinorm.crossVectors(_pTan, _pNorm).normalize();

  // Apply slight seeded twist around costa axis
  const twistAngle = seed.twistJitter * pose.splay;
  if (Math.abs(twistAngle) > 0.001) {
    _quat.setFromAxisAngle(_pTan, twistAngle);
    _pNorm.applyQuaternion(_quat);
    _pBinorm.applyQuaternion(_quat);
  }

  // Integrate pinna's own costa curve (compact inward curl when coiled, graceful droop when open)
  const effectiveLen = seed.length * (0.56 + 0.44 * pose.costaUncoil);
  const segLen = effectiveLen / PINNA_SEG_U;
  let cx = pose.anchor.x;
  let cy = pose.anchor.y;
  let cz = pose.anchor.z;

  const xFracs = [-1.0, -0.62, -0.14, 0.14, 0.62, 1.0, 1.0, 0.62, 0.14, -0.14, -0.62, -1.0];
  const yTopOffsets = [0.0002, 0.0007, 0.0015, 0.0015, 0.0007, 0.0002];
  const yBotOffsets = [-0.0002, -0.0006, -0.0018, -0.0018, -0.0006, -0.0002];

  const foldAngle = THREE.MathUtils.lerp(1.22, 0.12, pose.lobeOpen);
  const cosFold = Math.cos(foldAngle);
  const sinFold = Math.sin(foldAngle);

  const curTan = _v2.copy(_pTan);
  const curNorm = _v3.copy(_pNorm);
  const curBinorm = new THREE.Vector3().copy(_pBinorm);

  for (let i = 0; i <= PINNA_SEG_U; i++) {
    const t = i / PINNA_SEG_U;

    if (i > 0) {
      const coiledBend = (8.5 + 18.0 * t) * (1 - pose.costaUncoil);
      const openDroop = -(0.62 * t + 0.25) * pose.costaUncoil;
      const dAngle = (coiledBend + openDroop) * segLen * 2.2;
      _quat.setFromAxisAngle(curBinorm, -dAngle);
      curTan.applyQuaternion(_quat).normalize();
      curNorm.applyQuaternion(_quat).normalize();
    }

    costaPos[i].set(cx, cy, cz);
    costaTan[i].copy(curTan);
    costaNorm[i].copy(curNorm);
    costaBinorm[i].copy(curBinorm);

    // Botanical pinnate-lobed half-width envelope
    const taper = Math.sin(Math.pow(t, 0.62) * Math.PI * 0.96) * (1 - t * 0.35) + (1 - t) * 0.16;
    const lobeWave = Math.abs(Math.sin(t * seed.lobeCount * Math.PI));
    const lobeFactor = 0.34 + 0.66 * Math.pow(lobeWave, 0.65);
    const halfWidth =
      seed.width * 0.5 * taper * (t > 0.92 ? (1 - t) / 0.08 : 1) * lobeFactor * (0.62 + 0.38 * pose.lobeOpen);

    // Thickness scales down cleanly toward tip
    const thickScale = (1 - t * 0.72) * (0.85 + 0.35 * (seed.length / 0.32));

    for (let j = 0; j < PINNA_RING_VERTS; j++) {
      const xf = xFracs[j];
      const absX = Math.abs(xf);
      const sideSign = xf < 0 ? -1 : 1;
      const isTop = j < 6;
      const localThick = (isTop ? yTopOffsets[j] : yBotOffsets[j - 6]) * thickScale;

      // Apply V-fold on blade wings outside the central costa (|xf| > 0.14)
      const wingDist = Math.max(0, absX - 0.14) * halfWidth;
      const midDist = Math.min(absX, 0.14) * halfWidth;

      const latOffset = sideSign * (midDist + wingDist * cosFold);
      const normOffset = wingDist * sinFold + localThick;

      const vIdx = (i * PINNA_RING_VERTS + j) * 3;
      posArr[vIdx] = cx + curBinorm.x * latOffset + curNorm.x * normOffset;
      posArr[vIdx + 1] = cy + curBinorm.y * latOffset + curNorm.y * normOffset;
      posArr[vIdx + 2] = cz + curBinorm.z * latOffset + curNorm.z * normOffset;
    }

    if (i < PINNA_SEG_U) {
      cx += curTan.x * segLen;
      cy += curTan.y * segLen;
      cz += curTan.z * segLen;
    }
  }

  posAttr.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  // Update proxy sphere at mid-pinna
  const midIdx = Math.floor(PINNA_SEG_U * 0.55);
  runtime.proxyMesh.position.copy(costaPos[midIdx]);
  runtime.proxyMesh.scale.setScalar(Math.max(0.035, seed.length * 0.42));
}

function createRamentaScaleGeometry(): THREE.BufferGeometry {
  // Tapered curved lanceolate papery scale with subtle central ridge thickness
  const segs = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const width = Math.sin(Math.pow(1 - t, 0.65) * Math.PI * 0.5) * (1 - t * 0.72) * 0.5;
    const archY = t;
    const archZ = Math.pow(t, 1.7) * 0.24; // gentle outward curl at scale tip
    const ridge = (1 - t) * 0.035;

    // 3 vertices across width: left margin, central ridge, right margin
    positions.push(-width, archY, archZ);
    uvs.push(0, t);

    positions.push(0, archY, archZ + ridge);
    uvs.push(0.5, t);

    positions.push(width, archY, archZ);
    uvs.push(1, t);
  }

  for (let i = 0; i < segs; i++) {
    const r0 = i * 3;
    const r1 = (i + 1) * 3;
    indices.push(r0, r1, r0 + 1);
    indices.push(r0 + 1, r1, r1 + 1);
    indices.push(r0 + 1, r1 + 1, r0 + 2);
    indices.push(r0 + 2, r1 + 1, r1 + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createTrichomeGeometry(): THREE.BufferGeometry {
  // Delicate curved tapering multicellular hair filament
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.06, 0.35, 0.04),
    new THREE.Vector3(0.14, 0.72, 0.14),
    new THREE.Vector3(0.18, 1.0, 0.28),
  ]);
  const geo = new THREE.TubeGeometry(curve, 6, 0.045, 5, false);
  // Taper radius toward tip
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = THREE.MathUtils.clamp(pos.getY(i), 0, 1);
    const center = curve.getPointAt(y);
    const taper = 1 - y * 0.85;
    pos.setXYZ(
      i,
      center.x + (pos.getX(i) - center.x) * taper,
      center.y + (pos.getY(i) - center.y) * taper,
      center.z + (pos.getZ(i) - center.z) * taper,
    );
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createSorusClusterGeometry(): THREE.BufferGeometry {
  // Composite sorus: indusium cushion + 6 clustered sporangia domes
  const parts: THREE.BufferGeometry[] = [];
  const cushion = new THREE.CylinderGeometry(0.75, 0.92, 0.24, 10);
  cushion.translate(0, 0.12, 0);
  parts.push(cushion);

  const sporangiumOffsets = [
    [0, 0.34, 0, 0.38],
    [0.42, 0.27, 0.18, 0.31],
    [-0.4, 0.28, 0.22, 0.31],
    [0.16, 0.28, -0.44, 0.3],
    [-0.22, 0.27, -0.4, 0.3],
    [0.45, 0.25, -0.22, 0.28],
    [-0.46, 0.25, -0.15, 0.28],
  ];
  for (const [ox, oy, oz, r] of sporangiumOffsets) {
    const dome = new THREE.SphereGeometry(r, 8, 6);
    dome.scale(1, 0.82, 1);
    dome.translate(ox, oy, oz);
    parts.push(dome);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

function createDropletGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 14, 10);
  // Flattened sessile water drop on plant cuticle
  geo.scale(1.0, 0.72, 1.0);
  geo.translate(0, 0.56, 0);
  geo.computeVertexNormals();
  return geo;
}

function createRhizomeGroup(
  textures: SceneTextureLibrary,
  raycastProxies: THREE.Mesh[],
): {
  group: THREE.Group;
  materials: THREE.Material[];
  geometries: THREE.BufferGeometry[];
} {
  const group = new THREE.Group();
  group.name = 'rizoma_group';
  const rng = createRng(SCENE_SEED + 1409);

  const rhizomeMat = new THREE.MeshStandardMaterial({
    map: textures.ramenta.map,
    normalMap: textures.ramenta.normalMap,
    roughnessMap: textures.ramenta.roughnessMap,
    color: new THREE.Color(0x4a3420),
    roughness: 0.78,
    metalness: 0.0,
    normalScale: new THREE.Vector2(1.2, 1.2),
  });

  const rootMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x3a2a1a),
    roughness: 0.86,
    metalness: 0.0,
  });

  // Main creeping rhizome body anchored & tapered smoothly into the embankment slope
  const rhizomeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.20, -0.09, -0.24),
    new THREE.Vector3(-0.09, -0.025, -0.15),
    new THREE.Vector3(0.0, -0.002, -0.085),
    new THREE.Vector3(0.09, -0.03, -0.11),
    new THREE.Vector3(0.17, -0.09, -0.15),
  ]);
  const rSegs = 28;
  const rRadSegs = 10;
  const rhizomeGeo = new THREE.TubeGeometry(rhizomeCurve, rSegs, 0.036, rRadSegs, false);
  const posAttr = rhizomeGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let ring = 0; ring <= rSegs; ring++) {
    const t = ring / rSegs;
    const center = rhizomeCurve.getPointAt(t);
    const taper = Math.sin(Math.pow(t, 0.85) * Math.PI);
    const scaleR = 0.16 + 0.92 * taper;
    for (let j = 0; j <= rRadSegs; j++) {
      const idx = ring * (rRadSegs + 1) + j;
      const vx = posAttr.getX(idx) - center.x;
      const vy = posAttr.getY(idx) - center.y;
      const vz = posAttr.getZ(idx) - center.z;
      const bump = 1 + Math.sin(t * 28 + j * 1.9) * 0.11;
      posAttr.setXYZ(
        idx,
        center.x + vx * scaleR * bump,
        center.y + vy * scaleR * bump,
        center.z + vz * scaleR * bump,
      );
    }
  }
  posAttr.needsUpdate = true;
  rhizomeGeo.computeVertexNormals();

  const rhizomeMesh = new THREE.Mesh(rhizomeGeo, rhizomeMat);
  rhizomeMesh.castShadow = true;
  rhizomeMesh.receiveShadow = true;
  group.add(rhizomeMesh);

  // Old persistent stipe stubs + creeping fibrous rootlets
  const geos: THREE.BufferGeometry[] = [rhizomeGeo];
  const rootParts: THREE.BufferGeometry[] = [];
  for (let r = 0; r < 11; r++) {
    const startX = -0.12 + rng() * 0.22;
    const startZ = -0.16 + rng() * 0.11;
    const dirX = (rng() - 0.5) * 0.24;
    const dirZ = (rng() - 0.35) * 0.22;
    const rootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(startX, 0.0, startZ),
      new THREE.Vector3(startX + dirX * 0.45, -0.025 - rng() * 0.02, startZ + dirZ * 0.45),
      new THREE.Vector3(startX + dirX, -0.07 - rng() * 0.04, startZ + dirZ),
    ]);
    const rGeo = new THREE.TubeGeometry(rootCurve, 8, 0.006 + rng() * 0.004, 5, false);
    rootParts.push(rGeo);
  }
  const mergedRoots = mergeGeometries(rootParts, false);
  rootParts.forEach((g) => g.dispose());
  geos.push(mergedRoots);

  const rootsMesh = new THREE.Mesh(mergedRoots, rootMat);
  rootsMesh.castShadow = true;
  rootsMesh.receiveShadow = true;
  group.add(rootsMesh);

  // Raycast proxy for rhizome
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const proxyGeo = new THREE.SphereGeometry(0.11, 8, 6);
  geos.push(proxyGeo);
  const proxy = new THREE.Mesh(proxyGeo, proxyMat);
  proxy.position.set(0.0, 0.0, -0.11);
  proxy.layers.set(1);
  proxy.userData.structureId = 'rizoma' as StructureId;
  group.add(proxy);
  raycastProxies.push(proxy);

  return {
    group,
    materials: [rhizomeMat, rootMat, proxyMat],
    geometries: geos,
  };
}

export function createFernHero(
  textures: SceneTextureLibrary,
  initialQuality: ResolvedQualityTier,
): FernHeroController {
  const rng = createRng(SCENE_SEED + 333);
  const group = new THREE.Group();
  group.name = 'fern_hero';

  const raycastProxies: THREE.Mesh[] = [];
  const samples: RachisSample[] = Array.from({ length: RACHIS_SAMPLES }, () => ({
    s: 0,
    position: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    normal: new THREE.Vector3(),
    binormal: new THREE.Vector3(),
    radius: 0.01,
    theta: 0,
    uncoil: 0,
  }));

  // 1. Rachis + Stipe Geometry (closed tubular mesh with sculpted adaxial sulcus)
  const rachisRings = RACHIS_SAMPLES;
  const vertsPerRing = RACHIS_RADIAL + 1; // +1 for UV seam wrap
  const totalRachisVerts = rachisRings * vertsPerRing + 1; // +1 apical tip vertex
  const rPositions = new Float32Array(totalRachisVerts * 3);
  const rNormals = new Float32Array(totalRachisVerts * 3);
  const rUvs = new Float32Array(totalRachisVerts * 2);
  const rColors = new Float32Array(totalRachisVerts * 3);
  const rIndices: number[] = [];

  const colStipeBase = new THREE.Color(0x3a2b17);
  const colRachisMid = new THREE.Color(0x557e2d);
  const colCrozierTip = new THREE.Color(0x88b848);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < rachisRings; i++) {
    const s = i / (rachisRings - 1);
    const stipeMix = THREE.MathUtils.smoothstep(s, 0.0, 0.30);
    const tipMix = THREE.MathUtils.smoothstep(s, 0.55, 1.0);
    tmpCol.copy(colStipeBase).lerp(colRachisMid, stipeMix).lerp(colCrozierTip, tipMix);

    for (let j = 0; j <= RACHIS_RADIAL; j++) {
      const idx = i * vertsPerRing + j;
      rUvs[idx * 2] = j / RACHIS_RADIAL;
      rUvs[idx * 2 + 1] = s * 5.0; // meter-proportional UV scale

      // Slightly darker inside adaxial groove
      const angle = (j / RACHIS_RADIAL) * Math.PI * 2;
      const grooveShade = 1.0 - 0.12 * Math.exp(-Math.pow(Math.sin(angle * 0.5), 2) * 10);
      rColors[idx * 3] = tmpCol.r * grooveShade;
      rColors[idx * 3 + 1] = tmpCol.g * grooveShade;
      rColors[idx * 3 + 2] = tmpCol.b * grooveShade;
    }
  }
  const tipVertIdx = rachisRings * vertsPerRing;
  rUvs[tipVertIdx * 2] = 0.5;
  rUvs[tipVertIdx * 2 + 1] = 5.05;
  rColors[tipVertIdx * 3] = colCrozierTip.r;
  rColors[tipVertIdx * 3 + 1] = colCrozierTip.g;
  rColors[tipVertIdx * 3 + 2] = colCrozierTip.b;

  for (let i = 0; i < rachisRings - 1; i++) {
    for (let j = 0; j < RACHIS_RADIAL; j++) {
      const a = i * vertsPerRing + j;
      const b = i * vertsPerRing + j + 1;
      const c = (i + 1) * vertsPerRing + j;
      const d = (i + 1) * vertsPerRing + j + 1;
      rIndices.push(a, c, b);
      rIndices.push(b, c, d);
    }
  }
  // Cap apical tip
  const lastRingStart = (rachisRings - 1) * vertsPerRing;
  for (let j = 0; j < RACHIS_RADIAL; j++) {
    rIndices.push(lastRingStart + j, tipVertIdx, lastRingStart + j + 1);
  }

  const rachisGeo = new THREE.BufferGeometry();
  rachisGeo.setAttribute('position', new THREE.BufferAttribute(rPositions, 3));
  rachisGeo.setAttribute('normal', new THREE.BufferAttribute(rNormals, 3));
  rachisGeo.setAttribute('uv', new THREE.BufferAttribute(rUvs, 2));
  rachisGeo.setAttribute('color', new THREE.BufferAttribute(rColors, 3));
  rachisGeo.setIndex(rIndices);

  const rachisMat = new THREE.MeshPhysicalMaterial({
    map: textures.rachis.map,
    normalMap: textures.rachis.normalMap,
    roughnessMap: textures.rachis.roughnessMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    vertexColors: true,
    roughness: 0.54,
    metalness: 0.0,
    clearcoat: 0.14,
    clearcoatRoughness: 0.42,
    sheen: 0.18,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xcde39e),
  });

  const rachisMesh = new THREE.Mesh(rachisGeo, rachisMat);
  rachisMesh.castShadow = true;
  rachisMesh.receiveShadow = true;
  rachisMesh.name = 'raque_mesh';
  group.add(rachisMesh);

  // 2. Pinnae Meshes (26 unique non-cloned asymmetric pinnae)
  const pinnaeGroup = new THREE.Group();
  pinnaeGroup.name = 'pinnae_group';
  group.add(pinnaeGroup);

  const basePinnaMat = new THREE.MeshPhysicalMaterial({
    map: textures.pinna.map,
    normalMap: textures.pinna.normalMap,
    roughnessMap: textures.pinna.roughnessMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    vertexColors: true,
    roughness: 0.48,
    metalness: 0.0,
    clearcoat: 0.16,
    clearcoatRoughness: 0.36,
    sheen: 0.25,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xd7ebaa),
  });

  const sharedProxyGeo = new THREE.SphereGeometry(1, 8, 6);
  const sharedProxyMat = new THREE.MeshBasicMaterial({ visible: false });

  const pinnaeRuntimes: PinnaRuntime[] = PINNA_SEEDS.map((seed) => {
    const geo = createPinnaGeometry(seed);
    const mat = basePinnaMat.clone();
    // Per-pinna subtle hue/brightness shift
    const tint = 0.92 + seed.colorShift * 0.55;
    mat.color.setRGB(tint, 0.96 + seed.colorShift * 0.3, tint * 0.92);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    pinnaeGroup.add(mesh);

    const proxy = new THREE.Mesh(sharedProxyGeo, sharedProxyMat);
    proxy.layers.set(1);
    proxy.userData.structureId = 'pina' as StructureId;
    group.add(proxy);
    raycastProxies.push(proxy);

    return {
      seed,
      pose: {
        seed,
        anchor: new THREE.Vector3(),
        tangent: new THREE.Vector3(),
        normal: new THREE.Vector3(),
        binormal: new THREE.Vector3(),
        unfold: 0,
        splay: 0,
        costaUncoil: 0,
        lobeOpen: 0,
        rachisRadius: 0.01,
      },
      mesh,
      geometry: geo,
      material: mat,
      costaPos: Array.from({ length: PINNA_SEG_U + 1 }, () => new THREE.Vector3()),
      costaTan: Array.from({ length: PINNA_SEG_U + 1 }, () => new THREE.Vector3()),
      costaNorm: Array.from({ length: PINNA_SEG_U + 1 }, () => new THREE.Vector3()),
      costaBinorm: Array.from({ length: PINNA_SEG_U + 1 }, () => new THREE.Vector3()),
      proxyMesh: proxy,
    };
  });

  // 3. Ramenta Scales (InstancedMesh)
  const MAX_SCALES = 420;
  const scaleAnchors: ScaleAnchor[] = [];
  for (let i = 0; i < MAX_SCALES; i++) {
    // Biased denser toward stipe & outer crozier coil
    const r = rng();
    const s = r < 0.52 ? Math.pow(rng(), 1.35) * 0.34 : 0.30 + rng() * 0.67;
    // Prefer lateral & abaxial faces (angle PI is abaxial outer curve)
    const angle = Math.PI + (rng() - 0.5) * 2.55;
    const isBasal = s < 0.28;
    const length = isBasal ? 0.028 + rng() * 0.024 : 0.014 + rng() * 0.016 * (1 - s * 0.55);
    const width = length * (0.28 + rng() * 0.14);
    const tilt = 0.35 + rng() * 0.55;

    const shade = 0.72 + rng() * 0.45;
    const col = new THREE.Color().setRGB(
      shade * (isBasal ? 0.85 : 1.05),
      shade * (isBasal ? 0.68 : 0.88),
      shade * (isBasal ? 0.55 : 0.72),
    );
    scaleAnchors.push({ s, angle, length, width, tilt, color: col });
  }

  const scaleGeo = createRamentaScaleGeometry();
  const scaleMat = new THREE.MeshStandardMaterial({
    map: textures.ramenta.map,
    normalMap: textures.ramenta.normalMap,
    roughnessMap: textures.ramenta.roughnessMap,
    color: new THREE.Color(0xb87b42),
    roughness: 0.74,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const scaleInstanced = new THREE.InstancedMesh(scaleGeo, scaleMat, MAX_SCALES);
  scaleInstanced.castShadow = true;
  scaleInstanced.receiveShadow = true;
  scaleInstanced.frustumCulled = false;
  for (let i = 0; i < MAX_SCALES; i++) {
    scaleInstanced.setColorAt(i, scaleAnchors[i].color);
  }
  if (scaleInstanced.instanceColor) scaleInstanced.instanceColor.needsUpdate = true;
  group.add(scaleInstanced);

  // 4. Multicellular Hairs / Trichomes (InstancedMesh)
  const MAX_HAIRS = 480;
  const hairAnchors: HairAnchor[] = [];
  for (let i = 0; i < MAX_HAIRS; i++) {
    const s = 0.22 + rng() * 0.76;
    const angle = (rng() - 0.5) * Math.PI * 1.9;
    const length = 0.010 + rng() * 0.014 * (0.6 + 0.5 * s);
    const tilt = 0.55 + rng() * 0.65;
    hairAnchors.push({ s, angle, length, tilt });
  }

  const hairGeo = createTrichomeGeometry();
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xe9dfc0),
    roughness: 0.55,
    metalness: 0.0,
    sheen: 0.85,
    sheenRoughness: 0.35,
    sheenColor: new THREE.Color(0xfff5d6),
  });
  const hairInstanced = new THREE.InstancedMesh(hairGeo, hairMat, MAX_HAIRS);
  hairInstanced.castShadow = false;
  hairInstanced.receiveShadow = false;
  hairInstanced.frustumCulled = false;
  group.add(hairInstanced);

  // 5. Abaxial Sori (InstancedMesh strictly on underside center of each mature pinnule lobe)
  const soriSlots: SorusSlot[] = [];
  for (let pIdx = 0; pIdx < pinnaeRuntimes.length; pIdx++) {
    const seed = pinnaeRuntimes[pIdx].seed;
    if (!seed.hasSori) continue;
    const lobePairs = Math.min(seed.lobeCount - 1, 6);
    for (let l = 1; l <= lobePairs; l++) {
      // (l - 0.5) hits exact peak of each pinnule lobe sin(t * lobeCount * PI)
      const t = THREE.MathUtils.clamp((l - 0.5) / seed.lobeCount, 0.10, 0.80);
      for (const sideSign of [-1, 1] as const) {
        soriSlots.push({
          pinnaIndex: pIdx,
          t,
          sideSign,
          offsetFrac: 0.44 + (rng() - 0.5) * 0.06,
          scaleJitter: 0.85 + rng() * 0.30,
          rotJitter: rng() * Math.PI * 2,
        });
      }
    }
  }
  const sorusGeo = createSorusClusterGeometry();
  const sorusMat = new THREE.MeshStandardMaterial({
    map: textures.sorus.map,
    normalMap: textures.sorus.normalMap,
    roughnessMap: textures.sorus.roughnessMap,
    color: new THREE.Color(0x9d5e1e),
    roughness: 0.58,
    metalness: 0.0,
  });
  const sorusInstanced = new THREE.InstancedMesh(sorusGeo, sorusMat, soriSlots.length);
  sorusInstanced.castShadow = false;
  sorusInstanced.receiveShadow = true;
  sorusInstanced.frustumCulled = false;
  group.add(sorusInstanced);

  // 6. Water Droplets (InstancedMesh, visible in Úmido / Após chuva)
  const MAX_DROPS = 96;
  const dropletAnchors: DropletAnchor[] = [];
  for (let i = 0; i < MAX_DROPS; i++) {
    if (i < 38) {
      dropletAnchors.push({
        kind: 'rachis',
        s: 0.15 + rng() * 0.82,
        angle: Math.PI + (rng() - 0.5) * 1.4,
        pinnaIdx: -1,
        pinnaT: 0,
        radius: 0.0022 + rng() * 0.0036,
      });
    } else {
      dropletAnchors.push({
        kind: 'pinna',
        s: 0,
        angle: 0,
        pinnaIdx: Math.floor(rng() * pinnaeRuntimes.length),
        pinnaT: 0.25 + rng() * 0.72,
        radius: 0.0018 + rng() * 0.0032,
      });
    }
  }
  const dropletGeo = createDropletGeometry();
  const dropletMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xdff0ea),
    roughness: 0.04,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 0.35,
    iridescenceIOR: 1.33,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  const dropletInstanced = new THREE.InstancedMesh(dropletGeo, dropletMat, MAX_DROPS);
  dropletInstanced.frustumCulled = false;
  group.add(dropletInstanced);

  // 7. Rhizome Base
  const rhizome = createRhizomeGroup(textures, raycastProxies);
  group.add(rhizome.group);

  // 8. Raycast Proxies for dynamic rachis parts (estipe, raque, baculo, escamas, pelos, soros)
  const makeProxy = (id: StructureId, radius: number) => {
    const m = new THREE.Mesh(sharedProxyGeo, sharedProxyMat);
    m.scale.setScalar(radius);
    m.layers.set(1);
    m.userData.structureId = id;
    group.add(m);
    raycastProxies.push(m);
    return m;
  };
  const proxyEstipe = makeProxy('estipe', 0.065);
  const proxyRaque = makeProxy('raque', 0.075);
  const proxyBaculo = makeProxy('baculo', 0.14);
  const proxyEscamas = makeProxy('escamas', 0.07);
  const proxyPelos = makeProxy('pelos', 0.07);
  const proxySoros = makeProxy('soros', 0.09);

  // Active state tracking
  let currentQuality: ResolvedQualityTier = initialQuality;
  let currentWetness = 0.5;
  let lastU = -1;
  let lastWindPhase = -1;

  function applyQualityCounts(): void {
    scaleInstanced.count =
      currentQuality === 'alta' ? MAX_SCALES : currentQuality === 'media' ? 280 : 150;
    hairInstanced.count =
      currentQuality === 'alta' ? MAX_HAIRS : currentQuality === 'media' ? 260 : 90;
    dropletInstanced.count =
      currentQuality === 'alta' ? MAX_DROPS : currentQuality === 'media' ? 60 : 28;
  }
  applyQualityCounts();

  function updateRachisMesh(): void {
    const posAttr = rachisGeo.getAttribute('position') as THREE.BufferAttribute;
    const posArr = posAttr.array as Float32Array;

    for (let i = 0; i < rachisRings; i++) {
      const sample = samples[i];
      const { position, normal, binormal, radius } = sample;
      for (let j = 0; j <= RACHIS_RADIAL; j++) {
        const angle = (j / RACHIS_RADIAL) * Math.PI * 2;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);

        // Sculpt adaxial groove (sulcus) centered around angle = 0 (+normal)
        const groove = 1.0 - 0.19 * Math.exp(-Math.pow(Math.sin(angle * 0.5), 2) * 14);
        // Subtle lateral ridge shoulders at sinA = +-0.85
        const ridge = 1.0 + 0.07 * Math.exp(-Math.pow(cosA - 0.45, 2) * 18);
        const r = radius * groove * ridge;

        const vIdx = (i * vertsPerRing + j) * 3;
        posArr[vIdx] = position.x + normal.x * (cosA * r) + binormal.x * (sinA * r);
        posArr[vIdx + 1] = position.y + normal.y * (cosA * r) + binormal.y * (sinA * r);
        posArr[vIdx + 2] = position.z + normal.z * (cosA * r) + binormal.z * (sinA * r);
      }
    }

    const last = samples[rachisRings - 1];
    posArr[tipVertIdx * 3] = last.position.x + last.tangent.x * 0.004;
    posArr[tipVertIdx * 3 + 1] = last.position.y + last.tangent.y * 0.004;
    posArr[tipVertIdx * 3 + 2] = last.position.z + last.tangent.z * 0.004;

    posAttr.needsUpdate = true;
    rachisGeo.computeVertexNormals();
    rachisGeo.computeBoundingSphere();
  }

  function updateInstances(): void {
    // 1. Update Scales
    for (let i = 0; i < scaleInstanced.count; i++) {
      const sa = scaleAnchors[i];
      const { radius } = sampleRachisAt(samples, sa.s, _v0, _tan, _norm, _binorm);
      const cosA = Math.cos(sa.angle);
      const sinA = Math.sin(sa.angle);

      // Surface normal at angle
      _v1.copy(_norm).multiplyScalar(cosA).addScaledVector(_binorm, sinA).normalize();
      // Anchor on rachis surface
      _v0.addScaledVector(_v1, radius * 0.94);

      // Scale Y points along rachis tangent (+tan) tilted outward along surface normal (_v1)
      const upDir = _v2.copy(_tan).multiplyScalar(Math.cos(sa.tilt)).addScaledVector(_v1, Math.sin(sa.tilt)).normalize();
      const rightDir = _v3.crossVectors(upDir, _v1).normalize();
      const fwdDir = _v1.crossVectors(rightDir, upDir).normalize();

      _basisMat.makeBasis(rightDir, upDir, fwdDir);
      _quat.setFromRotationMatrix(_basisMat);
      _scaleVec.set(sa.width, sa.length, sa.width);
      _mat4.compose(_v0, _quat, _scaleVec);
      scaleInstanced.setMatrixAt(i, _mat4);
    }
    scaleInstanced.instanceMatrix.needsUpdate = true;

    // 2. Update Trichome Hairs
    for (let i = 0; i < hairInstanced.count; i++) {
      const ha = hairAnchors[i];
      const { radius } = sampleRachisAt(samples, ha.s, _v0, _tan, _norm, _binorm);
      const cosA = Math.cos(ha.angle);
      const sinA = Math.sin(ha.angle);
      _v1.copy(_norm).multiplyScalar(cosA).addScaledVector(_binorm, sinA).normalize();
      _v0.addScaledVector(_v1, radius * 0.92);

      const upDir = _v2.copy(_v1).multiplyScalar(Math.sin(ha.tilt)).addScaledVector(_tan, Math.cos(ha.tilt)).normalize();
      const rightDir = _v3.crossVectors(upDir, _tan).normalize();
      const fwdDir = _v1.crossVectors(rightDir, upDir).normalize();

      _basisMat.makeBasis(rightDir, upDir, fwdDir);
      _quat.setFromRotationMatrix(_basisMat);
      _scaleVec.setScalar(ha.length);
      _mat4.compose(_v0, _quat, _scaleVec);
      hairInstanced.setMatrixAt(i, _mat4);
    }
    hairInstanced.instanceMatrix.needsUpdate = true;

    // 3. Update Abaxial Sori on underside of pinnae
    for (let i = 0; i < soriSlots.length; i++) {
      const slot = soriSlots[i];
      const rt = pinnaeRuntimes[slot.pinnaIndex];
      const cIdx = THREE.MathUtils.clamp(Math.round(slot.t * PINNA_SEG_U), 1, PINNA_SEG_U - 1);

      const cPos = rt.costaPos[cIdx];
      const cNorm = rt.costaNorm[cIdx];
      const cBinorm = rt.costaBinorm[cIdx];
      const cTan = rt.costaTan[cIdx];

      const maturity = THREE.MathUtils.smoothstep(
        rt.pose.lobeOpen + rt.seed.soriMaturityBias,
        0.58,
        0.95,
      );

      if (maturity <= 0.03) {
        _scaleVec.setScalar(0.00001);
        _mat4.compose(cPos, _quat.identity(), _scaleVec);
        sorusInstanced.setMatrixAt(i, _mat4);
        continue;
      }

      const taper = Math.sin(Math.pow(slot.t, 0.62) * Math.PI * 0.96) * (1 - slot.t * 0.35) + (1 - slot.t) * 0.16;
      const lobeWave = Math.abs(Math.sin(slot.t * rt.seed.lobeCount * Math.PI));
      const lobeFactor = 0.34 + 0.66 * Math.pow(lobeWave, 0.65);
      const halfWidth =
        rt.seed.width * 0.5 * taper * lobeFactor * (0.62 + 0.38 * rt.pose.lobeOpen);
      const foldAngle = THREE.MathUtils.lerp(1.22, 0.12, rt.pose.lobeOpen);
      const wingDist = Math.max(0, slot.offsetFrac - 0.14) * halfWidth;
      const midDist = Math.min(slot.offsetFrac, 0.14) * halfWidth;

      const latOffset = slot.sideSign * (midDist + wingDist * Math.cos(foldAngle));
      const normOffset = wingDist * Math.sin(foldAngle) - 0.0014;

      // Strictly flush on abaxial underside (-cNorm) so sori never poke through top surface
      _v0
        .copy(cPos)
        .addScaledVector(cBinorm, latOffset)
        .addScaledVector(cNorm, normOffset);

      const abaxialNormal = _v1.copy(cNorm).negate();
      _basisMat.makeBasis(cBinorm, abaxialNormal, cTan);
      _quat.setFromRotationMatrix(_basisMat);
      _quat2.setFromAxisAngle(abaxialNormal, slot.rotJitter);
      _quat.premultiply(_quat2);

      const sorusRadius = (0.0018 + rt.seed.width * 0.026) * slot.scaleJitter * maturity;
      _scaleVec.setScalar(sorusRadius);
      _mat4.compose(_v0, _quat, _scaleVec);
      sorusInstanced.setMatrixAt(i, _mat4);
    }
    sorusInstanced.instanceMatrix.needsUpdate = true;

    // 4. Update Water Droplets
    const dropScaleMult =
      currentWetness > 0.72
        ? 1.0
        : currentWetness > 0.3
          ? 0.42
          : 0.0001;

    for (let i = 0; i < dropletInstanced.count; i++) {
      const da = dropletAnchors[i];
      if (da.kind === 'rachis') {
        const { radius } = sampleRachisAt(samples, da.s, _v0, _tan, _norm, _binorm);
        const cosA = Math.cos(da.angle);
        const sinA = Math.sin(da.angle);
        _v1.copy(_norm).multiplyScalar(cosA).addScaledVector(_binorm, sinA).normalize();
        _v0.addScaledVector(_v1, radius * 0.96);

        _quat.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, _v1);
        _scaleVec.setScalar(da.radius * dropScaleMult);
        _mat4.compose(_v0, _quat, _scaleVec);
      } else {
        const rt = pinnaeRuntimes[da.pinnaIdx];
        const cIdx = THREE.MathUtils.clamp(Math.round(da.pinnaT * PINNA_SEG_U), 1, PINNA_SEG_U);
        const cPos = rt.costaPos[cIdx];
        const cNorm = rt.costaNorm[cIdx];
        _v0.copy(cPos).addScaledVector(cNorm, 0.0014);
        _quat.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, cNorm);
        _scaleVec.setScalar(da.radius * dropScaleMult * (0.4 + 0.6 * rt.pose.unfold));
        _mat4.compose(_v0, _quat, _scaleVec);
      }
      dropletInstanced.setMatrixAt(i, _mat4);
    }
    dropletInstanced.instanceMatrix.needsUpdate = true;
  }

  function updateProxies(): void {
    sampleRachisAt(samples, 0.13, proxyEstipe.position, _tan, _norm, _binorm);
    sampleRachisAt(samples, 0.50, proxyRaque.position, _tan, _norm, _binorm);
    sampleRachisAt(samples, 0.86, proxyBaculo.position, _tan, _norm, _binorm);
    sampleRachisAt(samples, 0.21, proxyEscamas.position, _tan, _norm, _binorm);
    sampleRachisAt(samples, 0.72, proxyPelos.position, _tan, _norm, _binorm);
    // Sori proxy under the 3rd basal pinna
    const basalPinna = pinnaeRuntimes[3];
    if (basalPinna) {
      proxySoros.position
        .copy(basalPinna.costaPos[Math.floor(PINNA_SEG_U * 0.48)])
        .addScaledVector(basalPinna.costaNorm[Math.floor(PINNA_SEG_U * 0.48)], -0.025);
    }
  }

  function updateDevelopment(
    u: number,
    windPhase: number,
    windStrength: number,
    forceGeometry = false,
  ): void {
    if (
      !forceGeometry &&
      Math.abs(u - lastU) < 0.0004 &&
      Math.abs(windPhase - lastWindPhase) < 0.002
    ) {
      return;
    }
    lastU = u;
    lastWindPhase = windPhase;

    evaluateRachisCurve(u, samples, windPhase, windStrength);
    updateRachisMesh();

    for (let i = 0; i < pinnaeRuntimes.length; i++) {
      evaluatePinnaPose(samples, pinnaeRuntimes[i].seed, pinnaeRuntimes[i].pose);
      updatePinnaGeometry(pinnaeRuntimes[i]);
    }

    updateInstances();
    updateProxies();
  }

  function setMoisture(moisture: MoistureStateId, wetnessFactor: number): void {
    currentWetness = wetnessFactor;
    const isRain = moisture === 'apos_chuva';

    // Continuous PBR material response: darker wet pigment + glossy cuticle (lower roughness, higher clearcoat)
    const roughRachis = THREE.MathUtils.lerp(0.76, 0.20, wetnessFactor);
    const roughPinna = THREE.MathUtils.lerp(0.68, 0.17, wetnessFactor);
    const roughScale = THREE.MathUtils.lerp(0.86, 0.38, wetnessFactor);

    rachisMat.roughness = roughRachis;
    rachisMat.clearcoat = THREE.MathUtils.lerp(0.02, 0.68, wetnessFactor);
    rachisMat.clearcoatRoughness = isRain ? 0.08 : 0.34;

    for (const rt of pinnaeRuntimes) {
      rt.material.roughness = roughPinna;
      rt.material.clearcoat = THREE.MathUtils.lerp(0.03, 0.72, wetnessFactor);
      rt.material.clearcoatRoughness = isRain ? 0.07 : 0.3;
    }

    scaleMat.roughness = roughScale;
    sorusMat.roughness = THREE.MathUtils.lerp(0.74, 0.34, wetnessFactor);
    dropletInstanced.visible = wetnessFactor > 0.18;

    updateInstances();
  }

  function setQuality(tier: ResolvedQualityTier): void {
    if (currentQuality === tier) return;
    currentQuality = tier;
    applyQualityCounts();
    updateInstances();
  }

  function setMacroDetail(macroBoost: number): void {
    const scale = 0.85 + macroBoost * 0.55;
    rachisMat.normalScale.set(scale, scale);
    for (const rt of pinnaeRuntimes) {
      rt.material.normalScale.set(scale * 1.05, scale * 1.05);
    }
    scaleMat.normalScale.set(scale, scale);
  }

  function applyVisibilityAndEmissive(
    isolated: StructureId | null,
    highlighted: StructureId | null,
  ): void {
    const setMatHighlight = (mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial, active: boolean) => {
      mat.emissive.setHex(active ? 0x2d4a1e : 0x000000);
      mat.emissiveIntensity = active ? 0.55 : 0;
    };

    const showAll = isolated === null;
    rachisMesh.visible = showAll || isolated === 'raque' || isolated === 'estipe' || isolated === 'baculo';
    setMatHighlight(
      rachisMat,
      highlighted === 'raque' || highlighted === 'estipe' || highlighted === 'baculo',
    );

    for (const rt of pinnaeRuntimes) {
      rt.mesh.visible = showAll || isolated === 'pina' || isolated === 'soros';
      setMatHighlight(rt.material, highlighted === 'pina');
    }

    scaleInstanced.visible = showAll || isolated === 'escamas' || isolated === 'baculo' || isolated === 'estipe';
    setMatHighlight(scaleMat, highlighted === 'escamas');

    hairInstanced.visible = showAll || isolated === 'pelos' || isolated === 'baculo';
    setMatHighlight(hairMat, highlighted === 'pelos');

    sorusInstanced.visible = showAll || isolated === 'soros';
    setMatHighlight(sorusMat, highlighted === 'soros');

    rhizome.group.visible = showAll || isolated === 'rizoma';
    dropletInstanced.visible = (showAll || isolated === 'baculo' || isolated === 'pina') && currentWetness > 0.18;
  }

  let isolatedState: StructureId | null = null;
  let highlightedState: StructureId | null = null;

  function setIsolatedStructure(id: StructureId | null): void {
    isolatedState = id;
    applyVisibilityAndEmissive(isolatedState, highlightedState);
  }

  function setHighlightedStructure(id: StructureId | null): void {
    highlightedState = id;
    applyVisibilityAndEmissive(isolatedState, highlightedState);
  }

  function getStructureFocusPoint(id: StructureId, out: THREE.Vector3): void {
    switch (id) {
      case 'estipe':
        sampleRachisAt(samples, 0.13, out, _tan, _norm, _binorm);
        break;
      case 'raque':
        sampleRachisAt(samples, 0.50, out, _tan, _norm, _binorm);
        break;
      case 'baculo':
        sampleRachisAt(samples, 0.84, out, _tan, _norm, _binorm);
        break;
      case 'escamas':
        sampleRachisAt(samples, 0.22, out, _tan, _norm, _binorm);
        break;
      case 'pelos':
        sampleRachisAt(samples, 0.72, out, _tan, _norm, _binorm);
        break;
      case 'pina':
        out.copy(pinnaeRuntimes[4].costaPos[Math.floor(PINNA_SEG_U * 0.55)]);
        break;
      case 'soros':
        out.copy(proxySoros.position);
        break;
      case 'rizoma':
        out.set(0.0, 0.01, -0.11);
        break;
      case 'barranco':
        out.set(0.0, 0.18, -0.04);
        break;
    }
  }

  // Initial evaluation
  updateDevelopment(0.38, 0, 0, true);

  return {
    group,
    raycastProxies,
    updateDevelopment,
    setMoisture,
    setQuality,
    setMacroDetail,
    setIsolatedStructure,
    setHighlightedStructure,
    getStructureFocusPoint,
    dispose: () => {
      rachisGeo.dispose();
      rachisMat.dispose();
      basePinnaMat.dispose();
      sharedProxyGeo.dispose();
      sharedProxyMat.dispose();
      for (const rt of pinnaeRuntimes) {
        rt.geometry.dispose();
        rt.material.dispose();
      }
      scaleGeo.dispose();
      scaleMat.dispose();
      hairGeo.dispose();
      hairMat.dispose();
      sorusGeo.dispose();
      sorusMat.dispose();
      dropletGeo.dispose();
      dropletMat.dispose();
      rhizome.geometries.forEach((g) => g.dispose());
      rhizome.materials.forEach((m) => m.dispose());
    },
  };
}
