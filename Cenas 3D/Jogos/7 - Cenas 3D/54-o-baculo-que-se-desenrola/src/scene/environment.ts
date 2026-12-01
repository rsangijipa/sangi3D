import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SceneTextureLibrary } from './pbrTextures';
import { createRng, fbm2D, SCENE_SEED } from './prng';
import type { MoistureStateId, ResolvedQualityTier, StructureId } from '../types/botany';

export interface EnvironmentController {
  group: THREE.Group;
  barrancoProxy: THREE.Mesh;
  updateAtmosphere: (dt: number, elapsed: number, reducedMotion: boolean) => void;
  setMoisture: (moisture: MoistureStateId, wetnessFactor: number) => void;
  setQuality: (tier: ResolvedQualityTier) => void;
  setDimmed: (dimmed: boolean) => void;
  dispose: () => void;
}

export function embankmentHeightAt(x: number, z: number): number {
  const backRise = Math.max(0, -z - 0.14) * 0.56 + Math.pow(Math.max(0, -z - 0.35), 1.45) * 0.28;
  const frontDip = -Math.max(0, z - 0.18) * 0.24;
  const sideBanks = Math.pow(Math.abs(x) * 0.38, 1.65) * 0.32;

  const macroNoise = (fbm2D(x * 0.65 + 4.1, z * 0.65 + 7.3, 4, SCENE_SEED + 55) - 0.5) * 0.24;
  const microNoise = (fbm2D(x * 2.8 + 11.0, z * 2.8 + 3.2, 3, SCENE_SEED + 99) - 0.5) * 0.045;

  const distAnchor = Math.hypot(x, z + 0.09);
  const anchorBlend = THREE.MathUtils.smoothstep(distAnchor, 0.06, 0.35);

  return (backRise + frontDip + sideBanks + macroNoise + microNoise) * anchorBlend - 0.015;
}

function embankmentNormalAt(x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
  const eps = 0.04;
  const hL = embankmentHeightAt(x - eps, z);
  const hR = embankmentHeightAt(x + eps, z);
  const hD = embankmentHeightAt(x, z - eps);
  const hU = embankmentHeightAt(x, z + eps);
  return out.set(hL - hR, 2 * eps, hD - hU).normalize();
}

function createEmbankmentGeometry(segments: number): THREE.BufferGeometry {
  const width = 6.2;
  const depth = 5.4;
  const geo = new THREE.PlaneGeometry(width, depth, segments, segments);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -0.75);

  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const colClay = new THREE.Color(0x463120);
  const colHumus = new THREE.Color(0x231a11);
  const colMoss = new THREE.Color(0x324d21);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = embankmentHeightAt(x, z);
    pos.setY(i, y);

    const mossMask = THREE.MathUtils.smoothstep(
      fbm2D(x * 1.45 + 2.0, z * 1.45 + 5.0, 3, SCENE_SEED + 211),
      0.44,
      0.66,
    );
    const humusMask = fbm2D(x * 2.2 + 9.0, z * 2.2 + 1.0, 3, SCENE_SEED + 313);

    tmp.copy(colClay).lerp(colHumus, humusMask * 0.72).lerp(colMoss, mossMask * 0.68);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * 5.5, uv.getY(i) * 5.5);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSculptedRockGeometry(seedOffset: number): THREE.BufferGeometry {
  // High-subdivision smooth weathered boulder (no low-poly facets)
  const geo = new THREE.IcosahedronGeometry(1, 4);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n1 = fbm2D(vx * 1.4 + seedOffset, vz * 1.4 + vy * 1.1, 3, SCENE_SEED + seedOffset);
    const n2 = fbm2D(vx * 3.8 + seedOffset * 0.3, vy * 3.2 - vz * 2.5, 2, SCENE_SEED + seedOffset + 77);
    const scale = 0.74 + n1 * 0.36 + n2 * 0.08;
    // Flatten underside gently so rocks sit organically embedded in soil
    const flatY = vy < 0 ? vy * 0.55 : vy * 0.72;
    pos.setXYZ(i, vx * scale * 1.22, flatY * scale, vz * scale);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createMossClusterGeometry(): THREE.BufferGeometry {
  // Irregular lumpy bryophyte tuft cluster (never a smooth pancake)
  const rng = createRng(SCENE_SEED + 615);
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 6; k++) {
    const puff = new THREE.IcosahedronGeometry(0.024 + rng() * 0.018, 2);
    const pos = puff.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const jitter = 0.85 + rng() * 0.3;
      pos.setY(i, y < 0 ? y * 0.25 : y * 0.62 * jitter);
    }
    puff.computeVertexNormals();
    const ang = (k / 6) * Math.PI * 2 + rng() * 0.5;
    const rad = k === 0 ? 0 : 0.018 + rng() * 0.016;
    puff.translate(Math.cos(ang) * rad, 0, Math.sin(ang) * rad);
    parts.push(puff);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

function createBackgroundPinnaGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  const lobes = 7;
  for (let i = 1; i <= lobes; i++) {
    const t0 = (i - 0.75) / lobes;
    const t1 = (i - 0.35) / lobes;
    const t2 = i / lobes;
    const w = Math.sin(Math.pow(t1, 0.7) * Math.PI) * 0.13 * (1 - t1 * 0.45);
    shape.quadraticCurveTo(t0, w * 0.52, t1, w);
    shape.quadraticCurveTo(t2 - 0.02, w * 0.22, t2, 0.014 * (1 - t2));
  }
  for (let i = lobes; i >= 1; i--) {
    const t0 = (i - 0.35) / lobes;
    const t1 = (i - 0.75) / lobes;
    const t2 = (i - 1) / lobes;
    const w = -Math.sin(Math.pow(t0, 0.7) * Math.PI) * 0.13 * (1 - t0 * 0.45);
    shape.quadraticCurveTo(t0, w, t1, w * 0.48);
    shape.quadraticCurveTo(t2 + 0.02, -0.012, t2, 0);
  }
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.003,
    bevelEnabled: false,
    curveSegments: 3,
  });
  geo.computeVertexNormals();
  return geo;
}

export function createEnvironment(
  textures: SceneTextureLibrary,
  initialQuality: ResolvedQualityTier,
): EnvironmentController {
  const rng = createRng(SCENE_SEED + 888);
  const group = new THREE.Group();
  group.name = 'barranco_environment';

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  // 1. Sculpted Damp Embankment (Barranco)
  const terrainGeo = createEmbankmentGeometry(initialQuality === 'baixa' ? 54 : 82);
  disposableGeos.push(terrainGeo);

  const terrainMat = new THREE.MeshStandardMaterial({
    map: textures.soil.map,
    normalMap: textures.soil.normalMap,
    roughnessMap: textures.soil.roughnessMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.0,
  });
  disposableMats.push(terrainMat);

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = false;
  group.add(terrainMesh);

  // Contact shadow grounding plane beneath hero rhizome
  const contactGeo = new THREE.PlaneGeometry(0.46, 0.46);
  contactGeo.rotateX(-Math.PI / 2);
  disposableGeos.push(contactGeo);
  const contactMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  disposableMats.push(contactMat);
  const heroContact = new THREE.Mesh(contactGeo, contactMat);
  heroContact.position.set(0.0, embankmentHeightAt(0, -0.09) + 0.005, -0.09);
  group.add(heroContact);

  // Raycast proxy for barranco
  const proxyGeo = new THREE.BoxGeometry(1.5, 0.25, 1.3);
  disposableGeos.push(proxyGeo);
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  disposableMats.push(proxyMat);
  const barrancoProxy = new THREE.Mesh(proxyGeo, proxyMat);
  barrancoProxy.position.set(0, -0.08, 0.12);
  barrancoProxy.layers.set(1);
  barrancoProxy.userData.structureId = 'barranco' as StructureId;
  group.add(barrancoProxy);

  // 2. Smooth Embedded Weathered Stones
  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.soil.map,
    normalMap: textures.soil.normalMap,
    roughnessMap: textures.soil.roughnessMap,
    color: new THREE.Color(0x56544c),
    roughness: 0.82,
    metalness: 0.02,
    normalScale: new THREE.Vector2(1.4, 1.4),
  });
  disposableMats.push(rockMat);

  const rockGeos: THREE.BufferGeometry[] = [];
  const rockPlacements = [
    [-0.36, -0.26, 0.12],
    [0.39, -0.22, 0.14],
    [-0.68, -0.62, 0.24],
    [0.72, -0.72, 0.26],
    [0.28, 0.30, 0.07],
    [-0.30, 0.24, 0.08],
    [0.14, -0.46, 0.15],
  ];
  for (let i = 0; i < rockPlacements.length; i++) {
    const [rx, rz, rScale] = rockPlacements[i];
    const rg = createSculptedRockGeometry(i * 41 + 17);
    rg.scale(rScale, rScale, rScale);
    rg.rotateY(rng() * Math.PI * 2);
    // Sink rocks firmly into slope so none float
    rg.translate(rx, embankmentHeightAt(rx, rz) - rScale * 0.04, rz);
    rockGeos.push(rg);
  }
  const mergedRocks = mergeGeometries(rockGeos, false);
  rockGeos.forEach((g) => g.dispose());
  disposableGeos.push(mergedRocks);
  const rockMesh = new THREE.Mesh(mergedRocks, rockMat);
  rockMesh.castShadow = true;
  rockMesh.receiveShadow = true;
  group.add(rockMesh);

  // 3. Organic Bryophyte Moss Clusters aligned to embankment slope normal
  const mossCount = 68;
  const mossGeo = createMossClusterGeometry();
  disposableGeos.push(mossGeo);
  const mossMat = new THREE.MeshPhysicalMaterial({
    map: textures.moss.map,
    normalMap: textures.moss.normalMap,
    roughnessMap: textures.moss.roughnessMap,
    color: new THREE.Color(0x3b5d22),
    roughness: 0.88,
    sheen: 0.35,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color(0x7ca34b),
  });
  disposableMats.push(mossMat);

  const mossInstanced = new THREE.InstancedMesh(mossGeo, mossMat, mossCount);
  mossInstanced.castShadow = false;
  mossInstanced.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const mossColor = new THREE.Color();
  const slopeNorm = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);
  const alignQuat = new THREE.Quaternion();
  const spinQuat = new THREE.Quaternion();

  for (let i = 0; i < mossCount; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = 0.14 + Math.pow(rng(), 0.75) * 1.18;
    const mx = Math.cos(angle) * dist * 1.25;
    const mz = -0.20 + Math.sin(angle) * dist * 0.95;
    const my = embankmentHeightAt(mx, mz) - 0.002;

    embankmentNormalAt(mx, mz, slopeNorm);
    alignQuat.setFromUnitVectors(upVec, slopeNorm);
    spinQuat.setFromAxisAngle(upVec, rng() * Math.PI * 2);

    dummy.position.set(mx, my, mz);
    dummy.quaternion.copy(alignQuat).multiply(spinQuat);
    const sc = 0.72 + rng() * 1.35;
    dummy.scale.set(sc, sc * (0.75 + rng() * 0.45), sc);
    dummy.updateMatrix();
    mossInstanced.setMatrixAt(i, dummy.matrix);

    mossColor.setHSL(0.24 + (rng() - 0.5) * 0.05, 0.42 + rng() * 0.14, 0.22 + rng() * 0.10);
    mossInstanced.setColorAt(i, mossColor);
  }
  mossInstanced.instanceMatrix.needsUpdate = true;
  if (mossInstanced.instanceColor) mossInstanced.instanceColor.needsUpdate = true;
  mossInstanced.computeBoundingSphere();
  group.add(mossInstanced);

  // 4. Slope-aligned Leaf Litter (never floating)
  const litterCount = 72;
  const litterShape = new THREE.Shape();
  litterShape.moveTo(0, 0);
  litterShape.quadraticCurveTo(0.025, 0.02, 0.064, 0.004);
  litterShape.quadraticCurveTo(0.025, -0.016, 0, 0);
  const litterGeo = new THREE.ExtrudeGeometry(litterShape, {
    depth: 0.0014,
    bevelEnabled: false,
    curveSegments: 4,
  });
  // Lay flat in XZ plane by default so aligning +Y to slope normal lays it flush on terrain
  litterGeo.rotateX(-Math.PI / 2);
  disposableGeos.push(litterGeo);

  const litterMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x5b3f23),
    roughness: 0.86,
    metalness: 0.0,
  });
  disposableMats.push(litterMat);
  const litterInstanced = new THREE.InstancedMesh(litterGeo, litterMat, litterCount);
  litterInstanced.receiveShadow = true;

  for (let i = 0; i < litterCount; i++) {
    const lx = (rng() - 0.5) * 2.3;
    const lz = -1.05 + rng() * 1.85;
    const ly = embankmentHeightAt(lx, lz) + 0.002;
    embankmentNormalAt(lx, lz, slopeNorm);
    alignQuat.setFromUnitVectors(upVec, slopeNorm);
    spinQuat.setFromAxisAngle(upVec, rng() * Math.PI * 2);

    dummy.position.set(lx, ly, lz);
    dummy.quaternion.copy(alignQuat).multiply(spinQuat);
    const s = 0.6 + rng() * 0.95;
    dummy.scale.set(s, 1, s);
    dummy.updateMatrix();
    litterInstanced.setMatrixAt(i, dummy.matrix);

    mossColor.setHSL(0.07 + rng() * 0.04, 0.34 + rng() * 0.14, 0.17 + rng() * 0.11);
    litterInstanced.setColorAt(i, mossColor);
  }
  litterInstanced.instanceMatrix.needsUpdate = true;
  if (litterInstanced.instanceColor) litterInstanced.instanceColor.needsUpdate = true;
  litterInstanced.computeBoundingSphere();
  group.add(litterInstanced);

  // 5. Layered Background Ferns (framed laterally so center behind hero crozier stays clear)
  const bgFrondsGroup = new THREE.Group();
  bgFrondsGroup.name = 'background_fronds';
  group.add(bgFrondsGroup);

  const bgRachisMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x35501e),
    roughness: 0.65,
  });
  const bgPinnaMat = new THREE.MeshPhysicalMaterial({
    map: textures.pinna.map,
    normalMap: textures.pinna.normalMap,
    color: new THREE.Color(0x416627),
    roughness: 0.58,
    sheen: 0.18,
    sheenColor: new THREE.Color(0x8db362),
  });
  disposableMats.push(bgRachisMat, bgPinnaMat);

  const bgPinnaGeo = createBackgroundPinnaGeometry();
  disposableGeos.push(bgPinnaGeo);

  // Lateral & deep layered fronds so central hero crozier silhouette stands clean against misty backdrop
  const frondSpecs = [
    { x: -0.92, z: -1.15, yaw: 0.55, arch: 0.98, len: 1.32 },
    { x: 0.96, z: -1.10, yaw: -0.58, arch: 0.92, len: 1.36 },
    { x: -1.25, z: -1.55, yaw: 0.72, arch: 1.05, len: 1.55 },
    { x: 1.28, z: -1.52, yaw: -0.74, arch: 1.02, len: 1.50 },
    { x: -0.56, z: -1.78, yaw: 0.25, arch: 0.85, len: 1.48 },
    { x: 0.64, z: -1.82, yaw: -0.28, arch: 0.88, len: 1.46 },
  ];

  const bgRachisParts: THREE.BufferGeometry[] = [];
  const bgPinnaTransforms: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];

  for (const spec of frondSpecs) {
    const baseY = embankmentHeightAt(spec.x, spec.z);
    const pts: THREE.Vector3[] = [];
    const segs = 14;
    for (let k = 0; k <= segs; k++) {
      const t = k / segs;
      const forward = Math.sin(t * Math.PI * 0.56) * spec.len * 0.72 * spec.arch;
      const height = Math.pow(t, 0.78) * spec.len * 0.82 - Math.pow(t, 2.2) * spec.len * 0.24;
      const localX = Math.sin(spec.yaw) * forward;
      const localZ = Math.cos(spec.yaw) * forward;
      pts.push(new THREE.Vector3(spec.x + localX, baseY + height, spec.z + localZ));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const rGeo = new THREE.TubeGeometry(curve, 14, 0.007, 6, false);
    bgRachisParts.push(rGeo);

    const pairs = 13;
    for (let p = 0; p < pairs; p++) {
      const pt = 0.26 + (p / (pairs - 1)) * 0.70;
      const center = curve.getPointAt(pt);
      const tangent = curve.getTangentAt(pt).normalize();
      const right = new THREE.Vector3().crossVectors(tangent, upVec).normalize();
      const normal = new THREE.Vector3().crossVectors(right, tangent).normalize();

      const env = Math.sin(((p + 0.5) / pairs) * Math.PI) * (1 - pt * 0.35);
      const pLen = (0.20 + env * 0.44) * (spec.len / 1.35);

      for (const side of [-1, 1] as const) {
        const dir = right
          .clone()
          .multiplyScalar(side)
          .addScaledVector(tangent, 0.30 + (rng() - 0.5) * 0.08)
          .addScaledVector(normal, -0.09 + (rng() - 0.5) * 0.08)
          .normalize();
        const binorm = new THREE.Vector3().crossVectors(dir, normal).normalize();
        const basis = new THREE.Matrix4().makeBasis(dir, normal, binorm);
        const q = new THREE.Quaternion().setFromRotationMatrix(basis);
        const pos = center.clone().addScaledVector(right, side * 0.005);
        const sc = new THREE.Vector3(pLen, pLen * 0.92, 1);
        const m = new THREE.Matrix4().compose(pos, q, sc);
        const col = new THREE.Color().setHSL(0.25 + (rng() - 0.5) * 0.04, 0.44, 0.24 + rng() * 0.09);
        bgPinnaTransforms.push({ matrix: m, color: col });
      }
    }
  }

  const mergedBgRachis = mergeGeometries(bgRachisParts, false);
  bgRachisParts.forEach((g) => g.dispose());
  disposableGeos.push(mergedBgRachis);
  const bgRachisMesh = new THREE.Mesh(mergedBgRachis, bgRachisMat);
  bgRachisMesh.castShadow = false;
  bgRachisMesh.receiveShadow = true;
  bgFrondsGroup.add(bgRachisMesh);

  const bgPinnaInstanced = new THREE.InstancedMesh(bgPinnaGeo, bgPinnaMat, bgPinnaTransforms.length);
  bgPinnaInstanced.castShadow = false;
  bgPinnaInstanced.receiveShadow = true;
  for (let i = 0; i < bgPinnaTransforms.length; i++) {
    bgPinnaInstanced.setMatrixAt(i, bgPinnaTransforms[i].matrix);
    bgPinnaInstanced.setColorAt(i, bgPinnaTransforms[i].color);
  }
  bgPinnaInstanced.instanceMatrix.needsUpdate = true;
  if (bgPinnaInstanced.instanceColor) bgPinnaInstanced.instanceColor.needsUpdate = true;
  bgPinnaInstanced.computeBoundingSphere();
  bgFrondsGroup.add(bgPinnaInstanced);

  // 6. Floating Forest Spores / Mist Motes + Rain Streaks
  const MOTE_COUNT = 120;
  const motePositions = new Float32Array(MOTE_COUNT * 3);
  const motePhases = new Float32Array(MOTE_COUNT);
  for (let i = 0; i < MOTE_COUNT; i++) {
    motePositions[i * 3] = (rng() - 0.5) * 2.2;
    motePositions[i * 3 + 1] = 0.08 + rng() * 1.35;
    motePositions[i * 3 + 2] = -0.7 + rng() * 1.4;
    motePhases[i] = rng() * Math.PI * 2;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  disposableGeos.push(moteGeo);

  const moteMat = new THREE.PointsMaterial({
    map: textures.particleSoft,
    color: new THREE.Color(0xdeebd4),
    size: 0.016,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  disposableMats.push(moteMat);
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  group.add(motes);

  const RAIN_COUNT = 140;
  const rainPositions = new Float32Array(RAIN_COUNT * 3);
  const rainSpeeds = new Float32Array(RAIN_COUNT);
  for (let i = 0; i < RAIN_COUNT; i++) {
    rainPositions[i * 3] = (rng() - 0.5) * 2.2;
    rainPositions[i * 3 + 1] = rng() * 1.8;
    rainPositions[i * 3 + 2] = -0.8 + rng() * 1.6;
    rainSpeeds[i] = 1.6 + rng() * 1.2;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  disposableGeos.push(rainGeo);
  const rainMat = new THREE.PointsMaterial({
    map: textures.particleSoft,
    color: new THREE.Color(0xcce4e6),
    size: 0.012,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    sizeAttenuation: true,
  });
  disposableMats.push(rainMat);
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.visible = false;
  rainPoints.frustumCulled = false;
  group.add(rainPoints);

  let activeMoisture: MoistureStateId = 'umido';

  function updateAtmosphere(dt: number, elapsed: number, reducedMotion: boolean): void {
    if (reducedMotion) return;

    const mAttr = moteGeo.getAttribute('position') as THREE.BufferAttribute;
    const mArr = mAttr.array as Float32Array;
    for (let i = 0; i < MOTE_COUNT; i++) {
      const ph = motePhases[i];
      mArr[i * 3] += Math.sin(elapsed * 0.4 + ph) * dt * 0.014;
      mArr[i * 3 + 1] += Math.cos(elapsed * 0.35 + ph * 1.3) * dt * 0.012;
      if (mArr[i * 3 + 1] > 1.5) mArr[i * 3 + 1] = 0.08;
      if (mArr[i * 3 + 1] < 0.05) mArr[i * 3 + 1] = 1.4;
    }
    mAttr.needsUpdate = true;

    if (activeMoisture === 'apos_chuva' && rainPoints.visible) {
      const rAttr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
      const rArr = rAttr.array as Float32Array;
      for (let i = 0; i < RAIN_COUNT; i++) {
        rArr[i * 3 + 1] -= rainSpeeds[i] * dt;
        if (rArr[i * 3 + 1] < -0.1) {
          rArr[i * 3 + 1] = 1.75;
        }
      }
      rAttr.needsUpdate = true;
    }
  }

  function setMoisture(moisture: MoistureStateId, wetnessFactor: number): void {
    activeMoisture = moisture;
    terrainMat.roughness = THREE.MathUtils.lerp(0.95, 0.36, wetnessFactor);
    const soilTint = THREE.MathUtils.lerp(1.0, 0.62, wetnessFactor);
    terrainMat.color.setRGB(soilTint, soilTint * 0.98, soilTint * 0.96);

    rockMat.roughness = THREE.MathUtils.lerp(0.88, 0.28, wetnessFactor);
    const rockTint = THREE.MathUtils.lerp(1.0, 0.65, wetnessFactor);
    rockMat.color.setRGB(rockTint, rockTint, rockTint);

    mossMat.roughness = THREE.MathUtils.lerp(0.92, 0.46, wetnessFactor);
    litterMat.roughness = THREE.MathUtils.lerp(0.94, 0.44, wetnessFactor);
    bgPinnaMat.roughness = THREE.MathUtils.lerp(0.72, 0.28, wetnessFactor);

    moteMat.opacity = THREE.MathUtils.lerp(0.22, 0.46, wetnessFactor);
    rainPoints.visible = moisture === 'apos_chuva';
    rainMat.opacity = moisture === 'apos_chuva' ? 0.38 : 0.0;
  }

  function setQuality(tier: ResolvedQualityTier): void {
    bgFrondsGroup.visible = true;
    mossInstanced.count = tier === 'alta' ? mossCount : tier === 'media' ? 48 : 28;
    litterInstanced.count = tier === 'alta' ? litterCount : tier === 'media' ? 48 : 24;
    motes.visible = tier !== 'baixa';
  }

  function setDimmed(dimmed: boolean): void {
    bgFrondsGroup.visible = !dimmed;
    mossInstanced.visible = !dimmed;
    litterInstanced.visible = !dimmed;
    rockMesh.visible = !dimmed;
    terrainMesh.visible = !dimmed;
    heroContact.visible = !dimmed;
    motes.visible = !dimmed;
  }

  return {
    group,
    barrancoProxy,
    updateAtmosphere,
    setMoisture,
    setQuality,
    setDimmed,
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
    },
  };
}
