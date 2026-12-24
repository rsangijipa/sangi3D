import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SCENE_SEED } from '../types/botany';
import { SeededRandom } from './prng';
import { SceneTextureLibrary } from './textures';
import {
  SOIL_SURFACE_Y,
  VESSEL_DEPTH,
  VESSEL_HEIGHT,
  VESSEL_WIDTH,
} from './tropismSolver';

export const PIVOT_Y = 9.45; // Guarantees full 360 deg clearance above bench y = 0

interface CrumbRecord {
  baseX: number;
  baseY: number;
  baseZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  sx: number;
  sy: number;
  sz: number;
  baseColor: THREE.Color;
  isQuartz: boolean;
  nearEmergence: boolean;
}

export interface VesselAndSoilRig {
  rootGroup: THREE.Group;
  rotatableGroup: THREE.Group;
  updateMoisture: (moisture: number) => void;
  updateSoilHeave: (heave: number) => void;
  setTilt: (tiltRad: number) => void;
  setStructureHighlight: (dimmed: boolean) => void;
  setDetail: (grainCount: number) => void;
  dispose: () => void;
}

/**
 * Creates a perturbed organic mineral/humus grain geometry (never a raw sphere).
 */
function createOrganicGrainGeometry(seed: number, detail = 1): THREE.BufferGeometry {
  const rng = new SeededRandom(seed);
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const pos = geo.attributes.position;
  // Perturb vertices deterministically by spatial hash so identical vertex positions stay welded
  const axes = [
    rng.range(0.75, 1.25),
    rng.range(0.65, 1.15),
    rng.range(0.75, 1.25),
  ];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n =
      0.84 +
      0.16 * Math.sin(x * 3.7 + y * 2.3 + seed) +
      0.11 * Math.cos(z * 4.1 - x * 1.9);
    pos.setXYZ(i, x * axes[0] * n, y * axes[1] * n, z * axes[2] * n);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the displaced volumetric soil block inside the cutaway glass vessel
 * with natural horizon undulations and top surface micro-relief.
 */
function createSoilBlockGeometry(
  width: number,
  height: number,
  depth: number,
  seed: number,
): { geometry: THREE.BufferGeometry; topVertexIndices: number[]; topBasePos: Float32Array } {
  const geo = new THREE.BoxGeometry(width, height, depth, 24, 18, 6);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const topVertexIndices: number[] = [];

  const halfH = height * 0.5;
  const halfD = depth * 0.5;
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ny = (y + halfH) / height; // 0 at bottom, 1 at top

    // Top surface organic undulation (subtle ridges & crumbs)
    if (ny > 0.96) {
      topVertexIndices.push(i);
      const ridge =
        Math.sin(x * 1.3 + seed) * 0.08 +
        Math.cos(z * 2.1 + x * 0.7) * 0.06 +
        Math.sin(x * 4.7 - z * 3.2) * 0.03;
      y += ridge;
    } else if (Math.abs(z - halfD) < 0.05) {
      // Subtle micro-relief along cutaway glass face
      y += Math.sin(x * 2.2 + y * 1.8) * 0.03;
    }

    pos.setXYZ(i, x, y, z);

    // Horizon coloration: bottom mineral subsoil -> dark rich loam -> aerated top mulch
    if (ny < 0.17) {
      c.setRGB(0.35, 0.28, 0.21);
    } else if (ny < 0.78) {
      const m = 0.85 + 0.15 * Math.sin(x * 1.1 + y * 2.3);
      c.setRGB(0.24 * m, 0.17 * m, 0.11 * m);
    } else {
      c.setRGB(0.29, 0.21, 0.14);
    }

    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const topBasePos = new Float32Array(topVertexIndices.length * 3);
  for (let k = 0; k < topVertexIndices.length; k++) {
    const idx = topVertexIndices[k];
    topBasePos[k * 3] = pos.getX(idx);
    topBasePos[k * 3 + 1] = pos.getY(idx);
    topBasePos[k * 3 + 2] = pos.getZ(idx);
  }

  return { geometry: geo, topVertexIndices, topBasePos };
}

export function createVesselAndSoil(
  textures: SceneTextureLibrary,
  grainCount: number,
): VesselAndSoilRig {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'ConjuntoRecipiente';

  const disposables: { dispose: () => void }[] = [];

  // ------------------------------------------------------------------
  // 1. GROUNDED OAK & BRASS LABORATORY GIMBAL CRADLE (y = 0..PIVOT_Y)
  // ------------------------------------------------------------------
  const cradleGroup = new THREE.Group();
  rootGroup.add(cradleGroup);

  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.wood.map,
    normalMap: textures.wood.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: textures.wood.roughnessMap,
    roughness: 0.62,
    metalness: 0.0,
    color: 0x9b7a58,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    map: textures.brass.map,
    normalMap: textures.brass.normalMap,
    roughnessMap: textures.brass.roughnessMap,
    roughness: 0.3,
    metalness: 0.88,
    color: 0xd4b26f,
  });
  const darkRubberMat = new THREE.MeshStandardMaterial({
    color: 0x1d1e1c,
    roughness: 0.86,
    metalness: 0.04,
  });
  disposables.push(woodMat, brassMat, darkRubberMat);

  // Soft radial contact shadow directly beneath cradle at y = 0.015
  const shadowPlaneGeo = new THREE.PlaneGeometry(18.5, 11.5);
  const shadowPlaneMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.015, 0);
  contactShadow.userData.noAO = true;
  cradleGroup.add(contactShadow);
  disposables.push(shadowPlaneGeo, shadowPlaneMat);

  // 4 rubber feet flush at y = 0
  const footGeo = new THREE.CylinderGeometry(0.42, 0.48, 0.22, 20);
  disposables.push(footGeo);
  const footOffsets = [
    [-6.1, -2.5],
    [6.1, -2.5],
    [-6.1, 2.5],
    [6.1, 2.5],
  ];
  for (const [fx, fz] of footOffsets) {
    const foot = new THREE.Mesh(footGeo, darkRubberMat);
    foot.position.set(fx, 0.11, fz);
    foot.castShadow = true;
    foot.receiveShadow = true;
    cradleGroup.add(foot);
  }

  // Beveled oak plinth base (y: 0.22 .. 0.82)
  const plinthGeo = new RoundedBoxGeometry(14.4, 0.65, 6.6, 4, 0.12);
  const plinth = new THREE.Mesh(plinthGeo, woodMat);
  plinth.position.set(0, 0.54, 0);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  cradleGroup.add(plinth);
  disposables.push(plinthGeo);

  // Brass inlay rim & front degree plaque
  const brassBaseBarGeo = new RoundedBoxGeometry(13.2, 0.16, 1.4, 3, 0.05);
  const brassBaseBar = new THREE.Mesh(brassBaseBarGeo, brassMat);
  brassBaseBar.position.set(0, 0.91, 0);
  brassBaseBar.castShadow = true;
  brassBaseBar.receiveShadow = true;
  cradleGroup.add(brassBaseBar);
  disposables.push(brassBaseBarGeo);

  // Left & Right Brass Uprights supporting PIVOT_Y
  const uprightHeight = PIVOT_Y - 0.85;
  const uprightGeo = new RoundedBoxGeometry(0.44, uprightHeight, 0.92, 3, 0.09);
  disposables.push(uprightGeo);

  const leftUpright = new THREE.Mesh(uprightGeo, brassMat);
  leftUpright.position.set(-6.35, 0.85 + uprightHeight * 0.5, 0);
  leftUpright.castShadow = true;
  leftUpright.receiveShadow = true;
  cradleGroup.add(leftUpright);

  const rightUpright = new THREE.Mesh(uprightGeo, brassMat);
  rightUpright.position.set(6.35, 0.85 + uprightHeight * 0.5, 0);
  rightUpright.castShadow = true;
  rightUpright.receiveShadow = true;
  cradleGroup.add(rightUpright);

  // Pivot axle collars & knurled adjustment knob on right upright
  const collarGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.62, 24);
  collarGeo.rotateZ(Math.PI / 2);
  const knobGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.44, 24);
  knobGeo.rotateZ(Math.PI / 2);
  disposables.push(collarGeo, knobGeo);

  const leftCollar = new THREE.Mesh(collarGeo, brassMat);
  leftCollar.position.set(-6.1, PIVOT_Y, 0);
  leftCollar.castShadow = true;
  cradleGroup.add(leftCollar);

  const rightCollar = new THREE.Mesh(collarGeo, brassMat);
  rightCollar.position.set(6.1, PIVOT_Y, 0);
  rightCollar.castShadow = true;
  cradleGroup.add(rightCollar);

  const rightKnob = new THREE.Mesh(knobGeo, brassMat);
  rightKnob.position.set(6.85, PIVOT_Y, 0);
  rightKnob.castShadow = true;
  cradleGroup.add(rightKnob);

  // ------------------------------------------------------------------
  // 2. ROTATABLE GLASS RHIZOTRON VESSEL & VOLUMETRIC SOIL CROSS-SECTION
  // ------------------------------------------------------------------
  const rotatableGroup = new THREE.Group();
  rotatableGroup.position.set(0, PIVOT_Y, 0);
  rootGroup.add(rotatableGroup);

  // Brass mounting brackets clasping the glass chamber at pivot height
  const clampGeo = new RoundedBoxGeometry(0.42, 2.1, VESSEL_DEPTH + 0.36, 3, 0.08);
  disposables.push(clampGeo);
  for (const side of [-1, 1]) {
    const clamp = new THREE.Mesh(clampGeo, brassMat);
    clamp.position.set(side * (VESSEL_WIDTH * 0.5 + 0.14), 0, 0);
    clamp.castShadow = true;
    clamp.receiveShadow = true;
    rotatableGroup.add(clamp);
  }

  // Volumetric soil block cutaway (back wall -1.85 up to cutaway plane +1.12)
  const soilBottomY = -VESSEL_HEIGHT * 0.5 + 0.35;
  const soilHeight = SOIL_SURFACE_Y - soilBottomY;
  const soilCenterY = (SOIL_SURFACE_Y + soilBottomY) * 0.5;
  const soilW = VESSEL_WIDTH - 0.55;
  const soilD = 2.95;

  const { geometry: soilGeo, topVertexIndices, topBasePos } = createSoilBlockGeometry(
    soilW,
    soilHeight,
    soilD,
    SCENE_SEED,
  );
  const soilMat = new THREE.MeshStandardMaterial({
    map: textures.soil.map,
    normalMap: textures.soil.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: textures.soil.roughnessMap,
    roughness: 0.9,
    metalness: 0.0,
    vertexColors: true,
  });
  const soilBlock = new THREE.Mesh(soilGeo, soilMat);
  soilBlock.position.set(0, soilCenterY, -0.35);
  soilBlock.castShadow = false;
  soilBlock.receiveShadow = true;
  rotatableGroup.add(soilBlock);
  disposables.push(soilGeo, soilMat);

  // Instanced Soil Grains & Mineral Pebbles (No flat brown plane!)
  const grainGeo = createOrganicGrainGeometry(SCENE_SEED + 77, 1);
  const grainMat = new THREE.MeshStandardMaterial({
    roughness: 0.85,
    metalness: 0.04,
    normalMap: textures.soil.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
  });
  const BASE_GRAINS = 1450;
  const totalGrains = Math.max(BASE_GRAINS, grainCount);
  const grainMesh = new THREE.InstancedMesh(grainGeo, grainMat, totalGrains);
  grainMesh.castShadow = false;
  grainMesh.receiveShadow = true;
  rotatableGroup.add(grainMesh);
  disposables.push(grainGeo, grainMat);

  const rng = new SeededRandom(SCENE_SEED + 888);
  const crumbs: CrumbRecord[] = new Array(totalGrains);
  const dummy = new THREE.Object3D();

  // Embaralha os índices base para que qualquer prefixo (mesh.count) cubra os três horizontes
  const slots: number[] = new Array(BASE_GRAINS);
  Array.from({ length: BASE_GRAINS }, (_, i) => i)
    .sort((a, b) => ((a * 0.618034) % 1) - ((b * 0.618034) % 1))
    .forEach((i, slot) => {
      slots[i] = slot;
    });
  const extraRng = new SeededRandom(SCENE_SEED + 1888);

  for (let i = 0; i < totalGrains; i++) {
    // Grãos extras (ultra): menores, com sorteio próprio, sem alterar a composição base
    const extra = i >= BASE_GRAINS;
    const r = extra ? extraRng : rng;
    const k = extra ? ((i - BASE_GRAINS) % 50) * (BASE_GRAINS / 50) : i;
    let bx = 0;
    let by = 0;
    let bz = 0;
    let scaleBase = 0.1;
    let isQuartz = false;

    if (k < Math.floor(BASE_GRAINS * 0.16)) {
      // Bottom mineral drainage gravel horizon
      bx = r.range(-soilW * 0.47, soilW * 0.47);
      by = r.range(soilBottomY + 0.12, soilBottomY + 1.35);
      bz = r.range(0.85, 1.25);
      scaleBase = r.range(0.13, 0.25);
      isQuartz = r.next() > 0.35;
    } else if (k < Math.floor(BASE_GRAINS * 0.48)) {
      // Top aerated soil surface crumbs (creates rich macro relief on surface)
      bx = r.range(-soilW * 0.47, soilW * 0.47);
      by = SOIL_SURFACE_Y + r.range(-0.08, 0.16);
      bz = r.range(-1.65, 1.35);
      scaleBase = r.range(0.08, 0.19);
      isQuartz = r.next() > 0.88;
    } else {
      // Front cutaway face crumbs framing the exposed root corridor
      bx = r.range(-soilW * 0.47, soilW * 0.47);
      by = r.range(soilBottomY + 1.25, SOIL_SURFACE_Y - 0.05);
      // Extras não entram no corredor das raízes, para não encobri-las
      if (extra && Math.abs(bx) < 1.85 && by < 1.85) {
        bx = (bx < 0 ? -1 : 1) * r.range(1.85, soilW * 0.47);
      }
      const inRootCorridor = Math.abs(bx) < 1.85 && by < 1.85;
      bz = inRootCorridor ? r.range(1.04, 1.14) : r.range(1.08, 1.32);
      scaleBase = r.range(0.06, 0.16);
      isQuartz = r.next() > 0.85;
    }
    if (extra) scaleBase *= 0.55;

    const baseColor = new THREE.Color();
    if (isQuartz) {
      const v = r.range(0.48, 0.72);
      baseColor.setRGB(v, v * 0.94, v * 0.82);
    } else {
      const dark = r.range(0.14, 0.36);
      baseColor.setRGB(dark * 1.15, dark * 0.82, dark * 0.55);
    }

    const sx = scaleBase * r.range(0.75, 1.35);
    const sy = scaleBase * r.range(0.6, 1.15);
    const sz = scaleBase * r.range(0.7, 1.25);

    const rec: CrumbRecord = {
      baseX: bx,
      baseY: by,
      baseZ: bz,
      rotX: r.range(0, Math.PI * 2),
      rotY: r.range(0, Math.PI * 2),
      rotZ: r.range(0, Math.PI * 2),
      sx,
      sy,
      sz,
      baseColor,
      isQuartz,
      nearEmergence: by > SOIL_SURFACE_Y - 0.35 && Math.abs(bx) < 1.35 && bz > 0.2,
    };
    const slot = extra ? i : slots[i];
    crumbs[slot] = rec;

    dummy.position.set(bx, by, bz);
    dummy.rotation.set(rec.rotX, rec.rotY, rec.rotZ);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    grainMesh.setMatrixAt(slot, dummy.matrix);
    grainMesh.setColorAt(slot, baseColor);
  }
  grainMesh.instanceMatrix.needsUpdate = true;
  if (grainMesh.instanceColor) grainMesh.instanceColor.needsUpdate = true;
  grainMesh.computeBoundingSphere();
  grainMesh.count = grainCount;

  // Glass Vessel Shell (front optical cross-section pane + beveled sides/back/base)
  // Using clearcoat + Fresnel transparency instead of expensive transmission pass
  const glassWallMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbe9e2,
    roughness: 0.06,
    metalness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.52,
    reflectivity: 0.9,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const glassFrontMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f2ec,
    roughness: 0.04,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    ior: 1.52,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
  });
  disposables.push(glassWallMat, glassFrontMat);

  // Back, left, right, and bottom thick glass walls
  const wallT = 0.24;
  const backWallGeo = new RoundedBoxGeometry(VESSEL_WIDTH, VESSEL_HEIGHT, wallT, 2, 0.08);
  const backWall = new THREE.Mesh(backWallGeo, glassWallMat);
  backWall.position.set(0, 0, -VESSEL_DEPTH * 0.5 + wallT * 0.5);
  backWall.renderOrder = 11;
  rotatableGroup.add(backWall);

  const sideWallGeo = new RoundedBoxGeometry(wallT, VESSEL_HEIGHT, VESSEL_DEPTH, 2, 0.08);
  const leftWall = new THREE.Mesh(sideWallGeo, glassWallMat);
  leftWall.position.set(-VESSEL_WIDTH * 0.5 + wallT * 0.5, 0, 0);
  leftWall.renderOrder = 11;
  rotatableGroup.add(leftWall);

  const rightWall = new THREE.Mesh(sideWallGeo, glassWallMat);
  rightWall.position.set(VESSEL_WIDTH * 0.5 - wallT * 0.5, 0, 0);
  rightWall.renderOrder = 11;
  rotatableGroup.add(rightWall);

  const bottomWallGeo = new RoundedBoxGeometry(VESSEL_WIDTH, 0.36, VESSEL_DEPTH, 2, 0.09);
  const bottomWall = new THREE.Mesh(bottomWallGeo, glassWallMat);
  bottomWall.position.set(0, -VESSEL_HEIGHT * 0.5 + 0.18, 0);
  bottomWall.renderOrder = 11;
  rotatableGroup.add(bottomWall);

  // Front optical cutaway glass pane
  const frontWallGeo = new RoundedBoxGeometry(VESSEL_WIDTH - 0.1, VESSEL_HEIGHT, 0.14, 2, 0.05);
  const frontWall = new THREE.Mesh(frontWallGeo, glassFrontMat);
  frontWall.position.set(0, 0, VESSEL_DEPTH * 0.5 - 0.07);
  frontWall.renderOrder = 12;
  rotatableGroup.add(frontWall);

  // Polished top glass rim collar + perforated soil-retaining clips (justifies tilting 90 deg!)
  const rimFrameGeo = new RoundedBoxGeometry(VESSEL_WIDTH + 0.14, 0.24, VESSEL_DEPTH + 0.14, 3, 0.08);
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: 0xcfe4da,
    roughness: 0.14,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const rimMesh = new THREE.Mesh(rimFrameGeo, rimMat);
  rimMesh.position.set(0, VESSEL_HEIGHT * 0.5 + 0.02, 0);
  rimMesh.renderOrder = 13;
  rotatableGroup.add(rimMesh);

  // Slim side soil-retaining clips holding substrate when tilted (leaves center clear)
  const retainerGeo = new RoundedBoxGeometry(1.75, 0.08, 3.1, 2, 0.03);
  const retainerMat = new THREE.MeshStandardMaterial({
    color: 0x3b4038,
    roughness: 0.6,
    metalness: 0.35,
    transparent: true,
    opacity: 0.6,
  });
  for (const side of [-1, 1]) {
    const ret = new THREE.Mesh(retainerGeo, retainerMat);
    ret.position.set(side * 4.25, SOIL_SURFACE_Y + 0.2, -0.2);
    rotatableGroup.add(ret);
  }

  // Engraved Centimeter Ruler Scale on left-front glass edge
  const rulerGeo = new THREE.PlaneGeometry(1.5, 11.4);
  const rulerMat = new THREE.MeshBasicMaterial({
    map: textures.ruler,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const rulerMesh = new THREE.Mesh(rulerGeo, rulerMat);
  rulerMesh.position.set(-VESSEL_WIDTH * 0.5 + 1.05, -0.1, VESSEL_DEPTH * 0.5 + 0.015);
  rulerMesh.renderOrder = 14;
  rulerMesh.userData.noAO = true;
  rotatableGroup.add(rulerMesh);

  disposables.push(
    backWallGeo,
    sideWallGeo,
    bottomWallGeo,
    frontWallGeo,
    rimFrameGeo,
    rimMat,
    retainerGeo,
    retainerMat,
    rulerGeo,
    rulerMat,
  );

  // Reusable scratch color for moisture update
  const _tmpColor = new THREE.Color();

  const updateMoisture = (moisture: number) => {
    // Moist soil becomes noticeably darker and less matte (wet sheen)
    const darken = THREE.MathUtils.lerp(1.22, 0.56, moisture);
    soilMat.color.setRGB(darken, darken * 0.98, darken * 0.95);
    soilMat.roughness = THREE.MathUtils.lerp(0.95, 0.52, moisture);

    grainMat.roughness = THREE.MathUtils.lerp(0.94, 0.48, moisture);
    for (let i = 0; i < crumbs.length; i++) {
      const rec = crumbs[i];
      const factor = rec.isQuartz
        ? THREE.MathUtils.lerp(1.06, 0.78, moisture)
        : THREE.MathUtils.lerp(1.28, 0.58, moisture);
      _tmpColor.copy(rec.baseColor).multiplyScalar(factor);
      grainMesh.setColorAt(i, _tmpColor);
    }
    if (grainMesh.instanceColor) grainMesh.instanceColor.needsUpdate = true;
  };

  let lastHeave = -1;
  const updateSoilHeave = (heave: number) => {
    if (Math.abs(heave - lastHeave) < 0.004) return;
    lastHeave = heave;

    // Displace top surface vertices locally around x = 0, z = +1.05 where hypocotyl hook emerges
    const pos = soilGeo.attributes.position;
    for (let k = 0; k < topVertexIndices.length; k++) {
      const idx = topVertexIndices[k];
      const bx = topBasePos[k * 3];
      const by = topBasePos[k * 3 + 1];
      const bz = topBasePos[k * 3 + 2];
      const distSq = bx * bx + (bz - 1.28) * (bz - 1.28);
      const lift = heave * 0.34 * Math.exp(-distSq * 1.35);
      pos.setY(idx, by + lift);
    }
    pos.needsUpdate = true;

    // Push soil surface crumbs near emergence mound outward and slightly upward
    for (let i = 0; i < crumbs.length; i++) {
      const rec = crumbs[i];
      if (!rec.nearEmergence) continue;
      const dx = rec.baseX;
      const dz = rec.baseZ - 1.28;
      const dist = Math.sqrt(dx * dx + dz * dz) + 0.05;
      const influence = heave * Math.exp(-dist * dist * 1.4);
      dummy.position.set(
        rec.baseX + (dx / dist) * influence * 0.45,
        rec.baseY + influence * 0.32,
        rec.baseZ + (dz / dist) * influence * 0.25,
      );
      dummy.rotation.set(
        rec.rotX + influence * 0.6,
        rec.rotY,
        rec.rotZ - (dx / dist) * influence * 0.7,
      );
      dummy.scale.set(rec.sx, rec.sy, rec.sz);
      dummy.updateMatrix();
      grainMesh.setMatrixAt(i, dummy.matrix);
    }
    grainMesh.instanceMatrix.needsUpdate = true;
  };

  const setTilt = (tiltRad: number) => {
    rotatableGroup.rotation.z = tiltRad;
  };

  const setStructureHighlight = (dimmed: boolean) => {
    soilBlock.visible = !dimmed;
    grainMesh.visible = !dimmed;
  };

  return {
    rootGroup,
    rotatableGroup,
    updateMoisture,
    updateSoilHeave,
    setTilt,
    setStructureHighlight,
    setDetail: (count: number) => {
      grainMesh.count = Math.min(count, totalGrains);
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
