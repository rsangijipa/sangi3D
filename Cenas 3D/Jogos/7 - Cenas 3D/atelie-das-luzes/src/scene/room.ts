import * as THREE from 'three';
import {
  createContactShadow,
  createLatheRadial,
  createRoundedBox,
  createTaperedTube,
  markShadowed,
} from './model';
import type { PBRMaterialLibrary } from './pbr';

export interface CozyRoomBuild {
  group: THREE.Group;
  windowPaneMat: THREE.MeshPhysicalMaterial;
  treeWindUniform: { value: number };
  dispose: () => void;
}

/**
 * Builds the grounded cozy atelier room shell, mullioned arched window,
 * exterior landscape silhouette + swaying tree, and tactile cozy furniture.
 */
export function buildCozyRoom(mats: PBRMaterialLibrary): CozyRoomBuild {
  const group = new THREE.Group();
  group.name = 'CozyAtelierRoom';

  const geometries: THREE.BufferGeometry[] = [];
  const localMaterials: THREE.Material[] = [];

  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMaterials.push(m);
    return m;
  };

  const W = 6.4;
  const D = 5.6;
  const H = 3.35;

  // --- FLOOR (grounded at y = 0) ---
  const floorGeom = trackGeom(new THREE.PlaneGeometry(W, D));
  floorGeom.rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(floorGeom, mats.oakFloor);
  floor.receiveShadow = true;
  floor.castShadow = false;
  group.add(floor);

  // --- CEILING & EXPOSED WOOD BEAMS ---
  const ceilGeom = trackGeom(new THREE.PlaneGeometry(W, D));
  ceilGeom.rotateX(Math.PI / 2);
  const ceiling = new THREE.Mesh(ceilGeom, mats.creamPlaster);
  ceiling.position.y = H;
  ceiling.receiveShadow = true;
  group.add(ceiling);

  const beamGeom = trackGeom(createRoundedBox(0.16, 0.18, D - 0.08, 2, 0.02));
  for (const bx of [-2.1, -0.7, 0.7, 2.1]) {
    const beam = new THREE.Mesh(beamGeom, mats.warmWood);
    beam.position.set(bx, H - 0.09, 0);
    beam.castShadow = true;
    beam.receiveShadow = true;
    group.add(beam);
  }

  // --- BACK WALL (z = -D/2 = -2.8) ---
  const backWallGeom = trackGeom(new THREE.BoxGeometry(W + 0.24, H, 0.18));
  const backWall = new THREE.Mesh(backWallGeom, mats.plasterWall);
  backWall.position.set(0, H / 2, -D / 2 - 0.09);
  backWall.receiveShadow = true;
  backWall.castShadow = true;
  group.add(backWall);

  // --- RIGHT WALL (x = +W/2 = +3.2) ---
  const rightWallGeom = trackGeom(new THREE.BoxGeometry(0.18, H, D + 0.24));
  const rightWall = new THREE.Mesh(rightWallGeom, mats.plasterWall);
  rightWall.position.set(W / 2 + 0.09, H / 2, 0);
  rightWall.receiveShadow = true;
  rightWall.castShadow = true;
  group.add(rightWall);

  // --- LEFT WALL WITH DEEP WINDOW OPENING (x = -3.2) ---
  // Window spans z in [-1.55, 0.85], y in [0.78, 2.68]
  const leftWallGroup = new THREE.Group();
  const makeWallSeg = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
  ) => {
    const g = trackGeom(new THREE.BoxGeometry(w, h, d));
    const m = new THREE.Mesh(g, mats.plasterWall);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    leftWallGroup.add(m);
  };
  const lwX = -W / 2 - 0.1;
  // Below window
  makeWallSeg(0.24, 0.78, D + 0.24, lwX, 0.39, 0);
  // Above window
  makeWallSeg(0.24, H - 2.68, D + 0.24, lwX, 2.68 + (H - 2.68) / 2, 0);
  // Back pier (z: -2.92 to -1.55)
  makeWallSeg(0.24, 1.9, 1.37, lwX, 0.78 + 0.95, -2.235);
  // Front pier (z: 0.85 to 2.92)
  makeWallSeg(0.24, 1.9, 2.07, lwX, 0.78 + 0.95, 1.885);
  group.add(leftWallGroup);

  // --- WINDOW WOODEN FRAME, SILL, AND MULLIONS (projects crisp shadows!) ---
  const winGroup = new THREE.Group();
  winGroup.position.set(-W / 2, 0, -0.35);

  // Thick rounded wooden window sill
  const sill = new THREE.Mesh(
    trackGeom(createRoundedBox(0.36, 0.07, 2.62, 3, 0.02)),
    mats.warmWood,
  );
  sill.position.set(0.02, 0.78, 0);
  winGroup.add(sill);

  // Outer frame stiles & top header
  const topFrame = new THREE.Mesh(
    trackGeom(createRoundedBox(0.26, 0.08, 2.48, 2, 0.015)),
    mats.darkWalnut,
  );
  topFrame.position.set(-0.08, 2.66, 0);
  winGroup.add(topFrame);

  for (const sz of [-1.2, 1.2]) {
    const stile = new THREE.Mesh(
      trackGeom(createRoundedBox(0.26, 1.92, 0.08, 2, 0.015)),
      mats.darkWalnut,
    );
    stile.position.set(-0.08, 1.72, sz);
    winGroup.add(stile);
  }

  // Mullions (lattice casting warm cozy patterns into the room)
  for (const mz of [-0.4, 0.4]) {
    const vBar = new THREE.Mesh(
      trackGeom(createRoundedBox(0.05, 1.88, 0.045, 2, 0.008)),
      mats.darkWalnut,
    );
    vBar.position.set(-0.08, 1.72, mz);
    winGroup.add(vBar);
  }
  for (const my of [1.42, 2.08]) {
    const hBar = new THREE.Mesh(
      trackGeom(createRoundedBox(0.05, 0.045, 2.38, 2, 0.008)),
      mats.darkWalnut,
    );
    hBar.position.set(-0.08, my, 0);
    winGroup.add(hBar);
  }
  markShadowed(winGroup, true, true);
  group.add(winGroup);

  // Subtle clearcoat glass pane (NO transmission — avoids extra full scene render!)
  const windowPaneMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#eef6ff'),
      roughness: 0.12,
      metalness: 0.0,
      transparent: true,
      opacity: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const glassPane = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(2.34, 1.84)),
    windowPaneMat,
  );
  glassPane.rotation.y = Math.PI / 2;
  glassPane.position.set(-W / 2 - 0.11, 1.72, -0.35);
  glassPane.userData.noAO = true;
  glassPane.castShadow = false;
  glassPane.receiveShadow = false;
  group.add(glassPane);

  // --- BASEBOARDS ---
  const backBase = new THREE.Mesh(
    trackGeom(createRoundedBox(W, 0.11, 0.035, 2, 0.008)),
    mats.warmWood,
  );
  backBase.position.set(0, 0.055, -D / 2 + 0.018);
  backBase.receiveShadow = true;
  group.add(backBase);

  const rightBase = new THREE.Mesh(
    trackGeom(createRoundedBox(0.035, 0.11, D, 2, 0.008)),
    mats.warmWood,
  );
  rightBase.position.set(W / 2 - 0.018, 0.055, 0);
  rightBase.receiveShadow = true;
  group.add(rightBase);

  const leftBase = new THREE.Mesh(
    trackGeom(createRoundedBox(0.035, 0.11, D, 2, 0.008)),
    mats.warmWood,
  );
  leftBase.position.set(-W / 2 + 0.018, 0.055, 0);
  leftBase.receiveShadow = true;
  group.add(leftBase);

  // --- EXTERIOR DEPTH OUTSIDE WINDOW (layered hills + swaying stylized tree) ---
  const treeWindUniform = { value: 0 };
  const outsideGroup = new THREE.Group();
  const hillMat1 = trackMat(
    new THREE.MeshStandardMaterial({ color: '#39463e', roughness: 0.95 }),
  );
  const hillMat2 = trackMat(
    new THREE.MeshStandardMaterial({ color: '#273138', roughness: 0.96 }),
  );
  const hill1 = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(7.5, 24, 14)), hillMat1);
  hill1.scale.set(0.65, 0.34, 1.45);
  hill1.position.set(-10.5, -0.8, -1.8);
  outsideGroup.add(hill1);

  const hill2 = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(11.0, 24, 14)), hillMat2);
  hill2.scale.set(0.55, 0.42, 1.8);
  hill2.position.set(-15.5, -0.5, 1.5);
  outsideGroup.add(hill2);

  // Exterior tree trunk (taperedTube) + instanced foliage cards with synchronized wind in depth material
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-4.65, -0.4, -0.75),
    new THREE.Vector3(-4.58, 0.85, -0.72),
    new THREE.Vector3(-4.48, 2.05, -0.62),
    new THREE.Vector3(-4.35, 2.85, -0.48),
  ]);
  const trunkGeom = trackGeom(
    createTaperedTube(trunkCurve, 14, 8, (t) => 0.15 * (1 - t * 0.65), true),
  );
  const trunkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#4d3a2c', roughness: 0.92 }),
  );
  const trunkMesh = new THREE.Mesh(trunkGeom, trunkMat);
  trunkMesh.castShadow = true;
  outsideGroup.add(trunkMesh);

  // Branch + foliage cluster with wind shader
  const leafCardGeom = trackGeom(new THREE.PlaneGeometry(0.36, 0.42));
  const applyWindToShader = (shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uWindTime = treeWindUniform;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>\nuniform float uWindTime;`,
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float sway = sin(uWindTime * 1.35 + instanceMatrix[3].y * 1.4 + instanceMatrix[3].z * 1.8) * 0.075;
       transformed.x += sway * uv.y;
       transformed.z += sway * 0.6 * uv.y;`,
    );
  };

  const leafMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: mats.leafTex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.0,
    }),
  );
  leafMat.onBeforeCompile = applyWindToShader;

  const leafDepthMat = trackMat(
    new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: mats.leafTex,
      alphaTest: 0.42,
    }),
  );
  leafDepthMat.onBeforeCompile = applyWindToShader;

  const leafCount = 64;
  const foliageInst = new THREE.InstancedMesh(leafCardGeom, leafMat, leafCount);
  foliageInst.customDepthMaterial = leafDepthMat;
  foliageInst.castShadow = true;
  foliageInst.receiveShadow = false;
  foliageInst.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const leafTint = new THREE.Color();
  for (let i = 0; i < leafCount; i++) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / leafCount);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const rad = 0.55 + (i % 5) * 0.14;
    dummy.position.set(
      -4.38 + Math.sin(phi) * Math.cos(theta) * rad * 0.85,
      2.38 + Math.cos(phi) * rad * 0.72,
      -0.52 + Math.sin(phi) * Math.sin(theta) * rad * 1.1,
    );
    dummy.rotation.set(
      (Math.random() - 0.5) * 1.1,
      Math.random() * Math.PI * 2,
      (Math.random() - 0.5) * 0.9,
    );
    const sc = 0.82 + Math.random() * 0.42;
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    foliageInst.setMatrixAt(i, dummy.matrix);

    leafTint.setHSL(0.28 + (Math.random() - 0.5) * 0.06, 0.36, 0.45 + Math.random() * 0.14);
    foliageInst.setColorAt(i, leafTint);
  }
  foliageInst.instanceMatrix.needsUpdate = true;
  if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;
  outsideGroup.add(foliageInst);
  group.add(outsideGroup);

  // --- WOVEN CIRCULAR RUG (y = 0.012, no z-fighting) ---
  const rugGeom = trackGeom(
    createLatheRadial(
      [
        [0.001, 0.016],
        [1.48, 0.016],
        [1.58, 0.012],
        [1.62, 0.0],
      ],
      48,
    ),
  );
  const rug = new THREE.Mesh(rugGeom, mats.rugFabric);
  rug.position.set(0.2, 0.004, 0.15);
  rug.receiveShadow = true;
  rug.castShadow = false;
  group.add(rug);

  // --- COZY ROUNDED READING ARMCHAIR (composite 10-part assembly) ---
  const chairGroup = new THREE.Group();
  chairGroup.position.set(1.52, 0, -0.78);
  chairGroup.rotation.y = -0.68;

  // Tapered oak legs
  const legGeom = trackGeom(new THREE.CylinderGeometry(0.028, 0.018, 0.24, 12));
  for (const [lx, lz, rx, rz] of [
    [-0.36, -0.32, -0.08, 0.08],
    [0.36, -0.32, -0.08, -0.08],
    [-0.36, 0.32, 0.08, 0.08],
    [0.36, 0.32, 0.08, -0.08],
  ] as const) {
    const leg = new THREE.Mesh(legGeom, mats.warmWood);
    leg.position.set(lx, 0.12, lz);
    leg.rotation.set(rx, 0, rz);
    chairGroup.add(leg);
  }
  // Wooden base apron
  const apron = new THREE.Mesh(
    trackGeom(createRoundedBox(0.84, 0.08, 0.78, 3, 0.025)),
    mats.warmWood,
  );
  apron.position.set(0, 0.24, 0);
  chairGroup.add(apron);

  // Plush seat cushion
  const seat = new THREE.Mesh(
    trackGeom(createRoundedBox(0.76, 0.2, 0.72, 4, 0.085)),
    mats.upholsteryFabric,
  );
  seat.position.set(0, 0.36, 0.02);
  chairGroup.add(seat);

  // Rounded backrest
  const backrest = new THREE.Mesh(
    trackGeom(createRoundedBox(0.78, 0.54, 0.2, 4, 0.085)),
    mats.upholsteryFabric,
  );
  backrest.position.set(0, 0.66, -0.28);
  backrest.rotation.x = -0.16;
  chairGroup.add(backrest);

  // Curved side armrests
  for (const ax of [-0.42, 0.42]) {
    const arm = new THREE.Mesh(
      trackGeom(createRoundedBox(0.14, 0.32, 0.72, 4, 0.06)),
      mats.upholsteryFabric,
    );
    arm.position.set(ax, 0.48, -0.02);
    chairGroup.add(arm);
  }

  // Soft terracotta throw pillow
  const pillow = new THREE.Mesh(
    trackGeom(createRoundedBox(0.36, 0.32, 0.12, 4, 0.055)),
    mats.pillowFabric,
  );
  pillow.position.set(-0.14, 0.56, -0.12);
  pillow.rotation.set(-0.24, 0.22, 0.14);
  chairGroup.add(pillow);

  markShadowed(chairGroup, true, true);
  chairGroup.add(createContactShadow(mats.contactShadowTex, 1.35, 1.35, 0.55));
  group.add(chairGroup);

  // --- ROUND OAK SIDE TABLE (hosts Ceramic Table Lamp) ---
  const sideTable = new THREE.Group();
  sideTable.position.set(2.22, 0, -1.65);

  const stTop = new THREE.Mesh(
    trackGeom(
      createLatheRadial(
        [
          [0.001, 0.62],
          [0.34, 0.62],
          [0.36, 0.605],
          [0.36, 0.58],
          [0.33, 0.565],
          [0.001, 0.565],
        ],
        36,
      ),
    ),
    mats.warmWood,
  );
  sideTable.add(stTop);

  // Lower shelf
  const stShelf = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.24, 0.24, 0.025, 28)),
    mats.warmWood,
  );
  stShelf.position.y = 0.22;
  sideTable.add(stShelf);

  const stLegGeom = trackGeom(new THREE.CylinderGeometry(0.022, 0.015, 0.58, 10));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const leg = new THREE.Mesh(stLegGeom, mats.warmWood);
    leg.position.set(Math.cos(a) * 0.21, 0.29, Math.sin(a) * 0.21);
    leg.rotation.z = -Math.cos(a) * 0.08;
    leg.rotation.x = Math.sin(a) * 0.08;
    sideTable.add(leg);
  }
  markShadowed(sideTable, true, true);
  sideTable.add(createContactShadow(mats.contactShadowTex, 0.9, 0.9, 0.5));
  group.add(sideTable);

  // --- LOW ROUNDED COFFEE TABLE (center-left, hosts Wooden Lantern + mug + sketchbook) ---
  const coffeeTable = new THREE.Group();
  coffeeTable.position.set(-0.35, 0, 0.35);

  const ctTop = new THREE.Mesh(
    trackGeom(createRoundedBox(1.18, 0.055, 0.72, 4, 0.026)),
    mats.warmWood,
  );
  ctTop.position.y = 0.41;
  coffeeTable.add(ctTop);

  const ctLegGeom = trackGeom(new THREE.CylinderGeometry(0.026, 0.018, 0.4, 12));
  for (const [lx, lz] of [
    [-0.46, -0.25],
    [0.46, -0.25],
    [-0.46, 0.25],
    [0.46, 0.25],
  ] as const) {
    const leg = new THREE.Mesh(ctLegGeom, mats.warmWood);
    leg.position.set(lx, 0.2, lz);
    coffeeTable.add(leg);
  }

  // Ceramic teacup on coffee table
  const mugBody = new THREE.Mesh(
    trackGeom(
      createLatheRadial(
        [
          [0.001, 0.0],
          [0.036, 0.0],
          [0.044, 0.02],
          [0.045, 0.085],
          [0.039, 0.088],
          [0.036, 0.015],
          [0.001, 0.015],
        ],
        24,
      ),
    ),
    mats.ceramicCream,
  );
  mugBody.position.set(0.32, 0.438, 0.12);
  coffeeTable.add(mugBody);

  // Open cozy sketchbook
  const bookMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#f2eadc', roughness: 0.9 }),
  );
  const coverMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#7a5443', roughness: 0.78 }),
  );
  const bookCover = new THREE.Mesh(
    trackGeom(createRoundedBox(0.32, 0.012, 0.23, 2, 0.004)),
    coverMat,
  );
  bookCover.position.set(0.16, 0.443, -0.09);
  bookCover.rotation.y = 0.22;
  coffeeTable.add(bookCover);

  const bookPages = new THREE.Mesh(
    trackGeom(createRoundedBox(0.29, 0.016, 0.2, 2, 0.003)),
    bookMat,
  );
  bookPages.position.set(0.16, 0.453, -0.09);
  bookPages.rotation.y = 0.22;
  coffeeTable.add(bookPages);

  markShadowed(coffeeTable, true, true);
  coffeeTable.add(createContactShadow(mats.contactShadowTex, 1.45, 0.98, 0.48));
  group.add(coffeeTable);

  // --- OAK SIDEBOARD CREDENZA ALONG BACK WALL (hosts Rotary Brass Dimmer & potted plant) ---
  const sideboard = new THREE.Group();
  sideboard.position.set(0.32, 0, -2.28);

  const sbBody = new THREE.Mesh(
    trackGeom(createRoundedBox(1.88, 0.5, 0.5, 3, 0.025)),
    mats.warmWood,
  );
  sbBody.position.y = 0.46;
  sideboard.add(sbBody);

  // Three carved drawer fronts with brass knobs
  const drawerGeom = trackGeom(createRoundedBox(0.56, 0.38, 0.03, 2, 0.01));
  const knobGeom = trackGeom(new THREE.SphereGeometry(0.018, 12, 10));
  for (const dx of [-0.6, 0, 0.6]) {
    const door = new THREE.Mesh(drawerGeom, mats.darkWalnut);
    door.position.set(dx, 0.46, 0.25);
    sideboard.add(door);
    const knob = new THREE.Mesh(knobGeom, mats.brushedBrass);
    knob.position.set(dx, 0.5, 0.275);
    sideboard.add(knob);
  }

  // Sideboard legs
  const sbLegGeom = trackGeom(new THREE.CylinderGeometry(0.026, 0.018, 0.22, 10));
  for (const [lx, lz] of [
    [-0.82, -0.18],
    [0.82, -0.18],
    [-0.82, 0.18],
    [0.82, 0.18],
  ] as const) {
    const leg = new THREE.Mesh(sbLegGeom, mats.darkWalnut);
    leg.position.set(lx, 0.11, lz);
    sideboard.add(leg);
  }

  // Decorative ceramic vessel on sideboard right
  const vase = new THREE.Mesh(
    trackGeom(
      createLatheRadial(
        [
          [0.001, 0],
          [0.065, 0],
          [0.105, 0.08],
          [0.095, 0.18],
          [0.052, 0.24],
          [0.06, 0.27],
          [0.048, 0.27],
        ],
        28,
        14,
        0.003,
      ),
    ),
    mats.ceramicTerracotta,
  );
  vase.position.set(0.68, 0.71, -0.02);
  sideboard.add(vase);

  // Indoor potted plant on sideboard left-center
  const potGroup = new THREE.Group();
  potGroup.position.set(-0.62, 0.71, 0.02);
  const pot = new THREE.Mesh(
    trackGeom(
      createLatheRadial(
        [
          [0.001, 0],
          [0.08, 0],
          [0.108, 0.16],
          [0.115, 0.18],
          [0.095, 0.18],
          [0.09, 0.15],
        ],
        24,
      ),
    ),
    mats.ceramicCream,
  );
  potGroup.add(pot);

  const soil = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.092, 0.092, 0.02, 16)),
    trunkMat,
  );
  soil.position.y = 0.15;
  potGroup.add(soil);

  // Instanced indoor plant leaves sprouting on gracefully arched stems
  const indoorLeafGeom = trackGeom(new THREE.PlaneGeometry(0.15, 0.22));
  const indoorLeafMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: mats.leafTex,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.65,
    }),
  );
  const indoorLeaves = new THREE.InstancedMesh(indoorLeafGeom, indoorLeafMat, 14);
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2 + (i % 3) * 0.25;
    const tier = i < 6 ? 0.22 : 0.34;
    const spread = i < 6 ? 0.1 : 0.14;
    dummy.position.set(
      Math.cos(ang) * spread,
      tier + (i % 3) * 0.04,
      Math.sin(ang) * spread,
    );
    dummy.rotation.set(0.55 + (i % 2) * 0.25, -ang + Math.PI / 2, 0.12);
    dummy.scale.setScalar(0.85 + (i % 4) * 0.12);
    dummy.updateMatrix();
    indoorLeaves.setMatrixAt(i, dummy.matrix);
  }
  indoorLeaves.instanceMatrix.needsUpdate = true;
  indoorLeaves.castShadow = true;
  potGroup.add(indoorLeaves);
  sideboard.add(potGroup);

  markShadowed(sideboard, true, true);
  sideboard.add(createContactShadow(mats.contactShadowTex, 2.2, 0.78, 0.56));
  group.add(sideboard);

  // --- FLOATING WALNUT WALL SHELVES WITH BOOKS (back wall right) ---
  const shelfGroup = new THREE.Group();
  const shelfGeom = trackGeom(createRoundedBox(1.15, 0.04, 0.24, 2, 0.01));
  for (const sy of [1.55, 2.02]) {
    const sh = new THREE.Mesh(shelfGeom, mats.darkWalnut);
    sh.position.set(1.38, sy, -D / 2 + 0.13);
    shelfGroup.add(sh);
  }

  // Instanced cozy books on the shelves
  const bookGeom = trackGeom(createRoundedBox(0.042, 0.22, 0.16, 2, 0.005));
  const bookBaseMat = trackMat(new THREE.MeshStandardMaterial({ roughness: 0.82 }));
  const bookPalette = ['#b86a52', '#5f7a68', '#d4a66a', '#53687e', '#8f5e6e', '#c9b498'];
  const bookInst = new THREE.InstancedMesh(bookGeom, bookBaseMat, 18);
  const bCol = new THREE.Color();
  for (let i = 0; i < 18; i++) {
    const row = i < 10 ? 0 : 1;
    const colIdx = row === 0 ? i : i - 10;
    const sx = 0.92 + colIdx * 0.052 + (row === 1 ? 0.18 : 0);
    const sy = row === 0 ? 1.57 : 2.04;
    const hScale = 0.8 + ((i * 7) % 5) * 0.09;
    dummy.position.set(sx, sy + 0.11 * hScale, -D / 2 + 0.14);
    dummy.rotation.set(0, (Math.random() - 0.5) * 0.04, colIdx === 9 ? -0.18 : 0);
    dummy.scale.set(0.85 + (i % 3) * 0.15, hScale, 0.9 + (i % 2) * 0.12);
    dummy.updateMatrix();
    bookInst.setMatrixAt(i, dummy.matrix);
    bCol.set(bookPalette[i % bookPalette.length]);
    bookInst.setColorAt(i, bCol);
  }
  bookInst.instanceMatrix.needsUpdate = true;
  if (bookInst.instanceColor) bookInst.instanceColor.needsUpdate = true;
  bookInst.castShadow = true;
  bookInst.receiveShadow = true;
  shelfGroup.add(bookInst);

  markShadowed(shelfGroup, true, true);
  group.add(shelfGroup);

  // --- WINDOW BENCH CUSHION UNDER WINDOW ---
  const bench = new THREE.Group();
  bench.position.set(-2.78, 0, -0.35);
  const benchBase = new THREE.Mesh(
    trackGeom(createRoundedBox(0.56, 0.36, 1.95, 3, 0.025)),
    mats.warmWood,
  );
  benchBase.position.y = 0.24;
  bench.add(benchBase);
  const benchCushion = new THREE.Mesh(
    trackGeom(createRoundedBox(0.52, 0.1, 1.88, 4, 0.045)),
    mats.pillowFabric,
  );
  benchCushion.position.y = 0.46;
  bench.add(benchCushion);
  for (const bz of [-0.82, 0.82]) {
    for (const bx of [-0.18, 0.18]) {
      const bLeg = new THREE.Mesh(
        trackGeom(new THREE.CylinderGeometry(0.022, 0.018, 0.08, 10)),
        mats.darkWalnut,
      );
      bLeg.position.set(bx, 0.04, bz);
      bench.add(bLeg);
    }
  }
  markShadowed(bench, true, true);
  bench.add(createContactShadow(mats.contactShadowTex, 0.85, 2.25, 0.5));
  group.add(bench);

  // --- FRAMED BOTANICAL / ABSTRACT COZY ARTWORK ON BACK WALL ---
  const artGroup = new THREE.Group();
  artGroup.position.set(-0.22, 1.88, -D / 2 + 0.025);
  const artFrame = new THREE.Mesh(
    trackGeom(createRoundedBox(0.84, 0.64, 0.035, 2, 0.008)),
    mats.warmWood,
  );
  artGroup.add(artFrame);

  // Procedural cozy sunrise canvas painting
  const artCanvas = document.createElement('canvas');
  artCanvas.width = 256;
  artCanvas.height = 192;
  const actx = artCanvas.getContext('2d')!;
  const ag = actx.createLinearGradient(0, 0, 0, 192);
  ag.addColorStop(0, '#f3e5cf');
  ag.addColorStop(0.55, '#e8be92');
  ag.addColorStop(1, '#c5815c');
  actx.fillStyle = ag;
  actx.fillRect(0, 0, 256, 192);
  actx.fillStyle = '#fff1d1';
  actx.beginPath();
  actx.arc(158, 74, 34, 0, Math.PI * 2);
  actx.fill();
  actx.fillStyle = '#53685c';
  actx.beginPath();
  actx.moveTo(0, 192);
  actx.quadraticCurveTo(85, 112, 175, 155);
  actx.quadraticCurveTo(222, 134, 256, 162);
  actx.lineTo(256, 192);
  actx.closePath();
  actx.fill();
  actx.fillStyle = '#384742';
  actx.beginPath();
  actx.moveTo(0, 192);
  actx.quadraticCurveTo(130, 140, 256, 178);
  actx.lineTo(256, 192);
  actx.closePath();
  actx.fill();

  const artTex = new THREE.CanvasTexture(artCanvas);
  artTex.colorSpace = THREE.SRGBColorSpace;
  const artMat = trackMat(
    new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.85 }),
  );
  const artPlane = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(0.74, 0.54)), artMat);
  artPlane.position.z = 0.019;
  artGroup.add(artPlane);
  markShadowed(artGroup, true, true);
  group.add(artGroup);

  return {
    group,
    windowPaneMat,
    treeWindUniform,
    dispose: () => {
      artTex.dispose();
      for (const g of geometries) g.dispose();
      for (const m of localMaterials) m.dispose();
    },
  };
}
