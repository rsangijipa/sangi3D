import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MATERIAL_SPECS } from '../config/materialsConfig';
import type { MaterialId } from '../types/experience';
import type { PbrTextureSet } from './pbr';

export interface ReactiveSurfaceUniforms {
  uHitPoint: { value: THREE.Vector3 };
  uRippleAge: { value: number };
  uRippleAmp: { value: number };
  uHover: { value: number };
  uSelected: { value: number };
  uScrapeHeat: { value: number };
  uAccentColor: { value: THREE.Color };
}

export interface MaterialStationRig {
  id: MaterialId;
  root: THREE.Group;
  springGroup: THREE.Group;
  collider: THREE.Mesh;
  surfaceMesh: THREE.Mesh;
  selectionRing: THREE.Mesh;
  uniforms: ReactiveSurfaceUniforms;
  springPos: number;
  springVel: number;
  rippleAge: number;
  rippleAmp: number;
  scrapeHeat: number;
  hoverTarget: number;
  hoverVal: number;
  selectedVal: number;
  baseY: number;
}

export interface RoomAssets {
  group: THREE.Group;
  windowGlowMat: THREE.MeshStandardMaterial;
  lampBulbMat: THREE.MeshStandardMaterial;
  lampLight: THREE.PointLight;
}

/**
 * Generates a tapered organic tube along a CatmullRomCurve3.
 */
export function createTaperedTube(
  points: THREE.Vector3[],
  radiusStart: number,
  radiusEnd: number,
  tubularSegments = 20,
  radialSegments = 12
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
    const r = THREE.MathUtils.lerp(radiusStart, radiusEnd, t);

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);

      normal.x = cos * N.x + sin * B.x;
      normal.y = cos * N.y + sin * B.y;
      normal.z = cos * N.z + sin * B.z;
      normal.normalize();

      vertex.x = p.x + r * normal.x;
      vertex.y = p.y + r * normal.y;
      vertex.z = p.z + r * normal.z;

      positions.push(vertex.x, vertex.y, vertex.z);
      normals.push(normal.x, normal.y, normal.z);
      uvs.push(j / radialSegments, t);
    }
  }

  for (let j = 1; j <= tubularSegments; j++) {
    for (let i = 1; i <= radialSegments; i++) {
      const a = (radialSegments + 1) * (j - 1) + (i - 1);
      const b = (radialSegments + 1) * j + (i - 1);
      const c = (radialSegments + 1) * j + i;
      const d = (radialSegments + 1) * (j - 1) + i;
      indices.push(a, b, d);
      indices.push(b, c, d);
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
 * Generates a chiseled natural stone / slate geometry from a subdivided rounded prism.
 */
export function createRockSlabGeometry(
  width: number,
  height: number,
  depth: number,
  seed = 17
): THREE.BufferGeometry {
  const geo = new RoundedBoxGeometry(width, height, depth, 6, 0.018);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const edgeFactor = Math.max(
      Math.abs(x) / (width * 0.5),
      Math.abs(z) / (depth * 0.5)
    );
    const n1 = Math.sin(x * 23 + seed) * Math.cos(z * 19 - seed);
    const n2 = Math.sin(x * 41 - z * 37 + seed * 2);
    // Keep top relatively flat for tactile interaction while chiseling bevels/edges
    const yFactor = y > 0 ? 0.0025 * (n1 + 0.5 * n2) : 0.003 * n1;
    const radialFactor = edgeFactor > 0.72 ? 0.014 * n1 : 0;
    pos.setXYZ(
      i,
      x + radialFactor * Math.sign(x),
      y + yFactor,
      z + radialFactor * Math.sign(z)
    );
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Injects tactile ripple, scrape trail, and selection highlight into a MeshStandard/PhysicalMaterial.
 */
export function attachReactiveSurfaceShader(
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  accentHex: string,
  deformAmplitude = 0.009
): ReactiveSurfaceUniforms {
  const uniforms: ReactiveSurfaceUniforms = {
    uHitPoint: { value: new THREE.Vector3(0, 0, 0) },
    uRippleAge: { value: 99.0 },
    uRippleAmp: { value: 0.0 },
    uHover: { value: 0.0 },
    uSelected: { value: 0.0 },
    uScrapeHeat: { value: 0.0 },
    uAccentColor: { value: new THREE.Color(accentHex) },
  };

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHitPoint = uniforms.uHitPoint;
    shader.uniforms.uRippleAge = uniforms.uRippleAge;
    shader.uniforms.uRippleAmp = uniforms.uRippleAmp;
    shader.uniforms.uHover = uniforms.uHover;
    shader.uniforms.uSelected = uniforms.uSelected;
    shader.uniforms.uScrapeHeat = uniforms.uScrapeHeat;
    shader.uniforms.uAccentColor = uniforms.uAccentColor;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uHitPoint;
        uniform float uRippleAge;
        uniform float uRippleAmp;
        varying vec3 vLocalPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vLocalPos = position;
        float distHit = length(position.xz - uHitPoint.xz);
        float waveEnv = exp(-uRippleAge * 4.2) * exp(-distHit * 5.5);
        float wave = sin(distHit * 38.0 - uRippleAge * 26.0) * waveEnv * uRippleAmp * ${deformAmplitude.toFixed(4)};
        transformed.y += wave;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uHitPoint;
        uniform float uRippleAge;
        uniform float uRippleAmp;
        uniform float uHover;
        uniform float uSelected;
        uniform float uScrapeHeat;
        uniform vec3 uAccentColor;
        varying vec3 vLocalPos;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float dFrag = length(vLocalPos.xz - uHitPoint.xz);
        float ringRadius = uRippleAge * 0.55;
        float ringBand = exp(-pow((dFrag - ringRadius) * 24.0, 2.0)) * exp(-uRippleAge * 2.8) * uRippleAmp;
        float scrapeGlow = exp(-dFrag * 14.0) * uScrapeHeat;
        float focusGlow = uHover * 0.08 + uSelected * 0.06;
        totalEmissiveRadiance += uAccentColor * (ringBand * 0.95 + scrapeGlow * 0.85 + focusGlow);`
      );
  };
  material.customProgramCacheKey = () =>
    `reactive-surface-${accentHex}-${deformAmplitude.toFixed(4)}`;

  return uniforms;
}

export function buildStudioRoom(
  oakTex: PbrTextureSet,
  plasterTex: PbrTextureSet,
  walnutTex: PbrTextureSet
): RoomAssets {
  const group = new THREE.Group();
  group.name = 'env_sala_atelier';

  const floorMat = new THREE.MeshStandardMaterial({
    map: oakTex.map,
    normalMap: oakTex.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: oakTex.roughnessMap,
    roughness: 0.76,
    metalness: 0.0,
    color: new THREE.Color('#7a624c'),
  });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9.0, 8.0), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -0.4);
  floor.receiveShadow = true;
  group.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({
    map: plasterTex.map,
    normalMap: plasterTex.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: plasterTex.roughnessMap,
    roughness: 0.9,
    metalness: 0.0,
    color: new THREE.Color('#3b352f'),
  });

  // Back wall
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(9.0, 4.5, 0.2), wallMat);
  backWall.position.set(0, 2.25, -3.2);
  backWall.receiveShadow = true;
  group.add(backWall);

  // Right wall
  const rightWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 4.5, 8.0),
    wallMat
  );
  rightWall.position.set(4.1, 2.25, -0.4);
  rightWall.receiveShadow = true;
  group.add(rightWall);

  // Left wall with tall clerestory window opening
  const leftParts: THREE.BufferGeometry[] = [];
  const addWallBox = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    leftParts.push(g);
  };
  addWallBox(0.24, 1.25, 8.0, -3.9, 0.625, -0.4); // below window
  addWallBox(0.24, 0.9, 8.0, -3.9, 4.05, -0.4); // above window
  addWallBox(0.24, 2.35, 2.1, -3.9, 2.42, -2.55); // rear pier
  addWallBox(0.24, 2.35, 3.1, -3.9, 2.42, 2.15); // front pier

  const mergedLeftWall = mergeGeometries(leftParts);
  leftParts.forEach((g) => g.dispose());
  const leftWallMesh = new THREE.Mesh(mergedLeftWall, wallMat);
  leftWallMesh.castShadow = true;
  leftWallMesh.receiveShadow = true;
  group.add(leftWallMesh);

  // Window wooden lattice / mullions (casts crisp atmospheric shadows across the room)
  const frameMat = new THREE.MeshStandardMaterial({
    map: walnutTex.map,
    normalMap: walnutTex.normalMap,
    roughness: 0.65,
    color: new THREE.Color('#4a3525'),
  });
  const mullionGeos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const bar = new RoundedBoxGeometry(0.12, 2.35, 0.055, 2, 0.008);
    bar.translate(-3.84, 2.42, -1.35 + i * 0.65);
    mullionGeos.push(bar);
  }
  for (let j = 0; j < 3; j++) {
    const crossbar = new RoundedBoxGeometry(0.12, 0.055, 2.15, 2, 0.008);
    crossbar.translate(-3.84, 1.55 + j * 0.85, -0.45);
    mullionGeos.push(crossbar);
  }
  const mergedMullions = mergeGeometries(mullionGeos);
  mullionGeos.forEach((g) => g.dispose());
  const mullions = new THREE.Mesh(mergedMullions, frameMat);
  mullions.castShadow = true;
  mullions.receiveShadow = true;
  group.add(mullions);

  // Emissive sky window backing panel outside the mullions
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffd39c'),
    emissive: new THREE.Color('#ffd39c'),
    emissiveIntensity: 2.2,
    roughness: 0.9,
  });
  const windowGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 2.5),
    windowGlowMat
  );
  windowGlow.rotation.y = Math.PI / 2;
  windowGlow.position.set(-4.12, 2.42, -0.45);
  windowGlow.userData.noAO = true;
  group.add(windowGlow);

  // Acoustic vertical wood diffuser slats on the back wall (merged static)
  const slatGeos: THREE.BufferGeometry[] = [];
  for (let i = -14; i <= 14; i++) {
    const slat = new RoundedBoxGeometry(0.055, 2.6, 0.075, 2, 0.006);
    slat.translate(i * 0.16, 1.7, -3.05);
    slatGeos.push(slat);
  }
  const mergedSlats = mergeGeometries(slatGeos);
  slatGeos.forEach((g) => g.dispose());
  const slatsMesh = new THREE.Mesh(mergedSlats, frameMat);
  slatsMesh.castShadow = true;
  slatsMesh.receiveShadow = true;
  group.add(slatsMesh);

  // Decorative studio lamp & acoustic tuning reference shelf on back-right corner (non-interactive)
  const lampGroup = new THREE.Group();
  lampGroup.position.set(1.92, 0.92, -0.95);
  const brassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#c79753'),
    metalness: 0.88,
    roughness: 0.28,
  });
  const lampBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.12, 0.03, 24),
    brassMat
  );
  lampBase.position.y = 0.015;
  lampBase.castShadow = true;
  lampGroup.add(lampBase);

  const armGeo = createTaperedTube(
    [
      new THREE.Vector3(0, 0.03, 0),
      new THREE.Vector3(0.03, 0.28, -0.02),
      new THREE.Vector3(-0.08, 0.44, 0.05),
    ],
    0.012,
    0.009,
    16,
    10
  );
  const lampArm = new THREE.Mesh(armGeo, brassMat);
  lampArm.castShadow = true;
  lampGroup.add(lampArm);

  const shadePoints = [
    new THREE.Vector2(0.01, 0.09),
    new THREE.Vector2(0.055, 0.07),
    new THREE.Vector2(0.11, 0.0),
    new THREE.Vector2(0.105, -0.005),
    new THREE.Vector2(0.05, 0.062),
  ];
  const shadeGeo = new THREE.LatheGeometry(shadePoints, 24);
  const shadeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#272320'),
    roughness: 0.52,
    metalness: 0.25,
  });
  const shade = new THREE.Mesh(shadeGeo, shadeMat);
  shade.position.set(-0.09, 0.41, 0.06);
  shade.rotation.z = 0.35;
  shade.castShadow = true;
  lampGroup.add(shade);

  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffdfa8'),
    emissive: new THREE.Color('#ffcf85'),
    emissiveIntensity: 1.6,
  });
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.026, 12, 12),
    lampBulbMat
  );
  bulb.position.set(-0.09, 0.39, 0.06);
  bulb.userData.noAO = true;
  lampGroup.add(bulb);

  const lampLight = new THREE.PointLight('#ffca80', 0.45, 2.8, 2);
  lampLight.position.set(-0.09, 0.35, 0.06);
  lampGroup.add(lampLight);

  group.add(lampGroup);

  return { group, windowGlowMat, lampBulbMat, lampLight };
}

export interface WorkbenchAssets {
  group: THREE.Group;
  slotAnchorA: THREE.Vector3;
  slotAnchorB: THREE.Vector3;
  slotRingA: THREE.Mesh;
  slotRingB: THREE.Mesh;
  slotColliderA: THREE.Mesh;
  slotColliderB: THREE.Mesh;
}

export function buildWorkbenchAndComparisonMesa(
  travertineTex: PbrTextureSet,
  oakTex: PbrTextureSet,
  contactTex: THREE.Texture
): WorkbenchAssets {
  const group = new THREE.Group();
  group.name = 'furn_bancada_central';

  const benchMat = new THREE.MeshStandardMaterial({
    map: travertineTex.map,
    normalMap: travertineTex.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: travertineTex.roughnessMap,
    roughness: 0.62,
    metalness: 0.0,
    color: new THREE.Color('#b6aa98'),
  });

  const oakMat = new THREE.MeshStandardMaterial({
    map: oakTex.map,
    normalMap: oakTex.normalMap,
    roughnessMap: oakTex.roughnessMap,
    roughness: 0.7,
    metalness: 0.0,
    color: new THREE.Color('#5a422f'),
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#c89550'),
    metalness: 0.85,
    roughness: 0.3,
  });

  // Main tabletop (top surface sits cleanly at Y = 0.92m)
  const topSlab = new THREE.Mesh(
    new RoundedBoxGeometry(4.1, 0.09, 2.15, 4, 0.018),
    benchMat
  );
  topSlab.position.set(0, 0.875, -0.35);
  topSlab.castShadow = true;
  topSlab.receiveShadow = true;
  group.add(topSlab);

  // Under-apron & 4 chamfered oak legs + brass ferrules
  const apron = new THREE.Mesh(
    new RoundedBoxGeometry(3.82, 0.09, 1.86, 3, 0.012),
    oakMat
  );
  apron.position.set(0, 0.79, -0.35);
  apron.castShadow = true;
  apron.receiveShadow = true;
  group.add(apron);

  const legPositions: [number, number][] = [
    [-1.78, -1.18],
    [1.78, -1.18],
    [-1.78, 0.48],
    [1.78, 0.48],
  ];
  const legGeos: THREE.BufferGeometry[] = [];
  const ferruleGeos: THREE.BufferGeometry[] = [];
  for (const [lx, lz] of legPositions) {
    const leg = new RoundedBoxGeometry(0.11, 0.74, 0.11, 3, 0.014);
    leg.translate(lx, 0.41, lz);
    legGeos.push(leg);

    const ferrule = new THREE.CylinderGeometry(0.062, 0.058, 0.06, 16);
    ferrule.translate(lx, 0.03, lz);
    ferruleGeos.push(ferrule);
  }
  const legsMesh = new THREE.Mesh(mergeGeometries(legGeos), oakMat);
  legsMesh.castShadow = true;
  legsMesh.receiveShadow = true;
  legGeos.forEach((g) => g.dispose());
  group.add(legsMesh);

  const ferrulesMesh = new THREE.Mesh(mergeGeometries(ferruleGeos), brassMat);
  ferruleGeos.forEach((g) => g.dispose());
  group.add(ferrulesMesh);

  // Workbench floor contact shadow
  const benchFloorShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 2.65),
    new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
  );
  benchFloorShadow.rotation.x = -Math.PI / 2;
  benchFloorShadow.position.set(0, 0.004, -0.35);
  benchFloorShadow.userData.noAO = true;
  group.add(benchFloorShadow);

  // Foreground Comparison Mesa inlay plinth (A / B slots)
  const mesaPlinth = new THREE.Mesh(
    new RoundedBoxGeometry(1.42, 0.034, 0.64, 4, 0.012),
    oakMat
  );
  mesaPlinth.position.set(0, 0.937, 0.24);
  mesaPlinth.castShadow = true;
  mesaPlinth.receiveShadow = true;
  group.add(mesaPlinth);

  const mesaShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.58, 0.78),
    new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  mesaShadow.rotation.x = -Math.PI / 2;
  mesaShadow.position.set(0, 0.921, 0.24);
  mesaShadow.userData.noAO = true;
  group.add(mesaShadow);

  const feltMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#282420'),
    roughness: 0.95,
    metalness: 0.0,
  });

  const makeSlotPedestal = (x: number, slot: 'A' | 'B') => {
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.22, 0.014, 32),
      feltMat
    );
    pad.position.set(x, 0.961, 0.24);
    pad.receiveShadow = true;
    group.add(pad);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.225, 0.24, 40),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#d49b54'),
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.956, 0.24);
    ring.userData.noAO = true;
    group.add(ring);

    const collider = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.14, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    collider.position.set(x, 1.01, 0.24);
    collider.layers.set(1);
    collider.userData = {
      stationKind: slot === 'A' ? 'slotA' : 'slotB',
      slot,
    };
    group.add(collider);

    return { ring, collider };
  };

  const slotA = makeSlotPedestal(-0.36, 'A');
  const slotB = makeSlotPedestal(0.36, 'B');

  // Small brass divider bar between Slot A and Slot B
  const divider = new THREE.Mesh(
    new RoundedBoxGeometry(0.018, 0.012, 0.42, 2, 0.004),
    brassMat
  );
  divider.position.set(0, 0.96, 0.24);
  group.add(divider);

  return {
    group,
    slotAnchorA: new THREE.Vector3(-0.36, 0.968, 0.24),
    slotAnchorB: new THREE.Vector3(0.36, 0.968, 0.24),
    slotRingA: slotA.ring,
    slotRingB: slotB.ring,
    slotColliderA: slotA.collider,
    slotColliderB: slotB.collider,
  };
}

export interface TextureBundle {
  walnut: PbrTextureSet;
  oak: PbrTextureSet;
  bronze: PbrTextureSet;
  basalt: PbrTextureSet;
  travertine: PbrTextureSet;
  glass: PbrTextureSet;
  linen: PbrTextureSet;
  plaster: PbrTextureSet;
  contactShadow: THREE.Texture;
}

export function buildMaterialStation(
  id: MaterialId,
  textures: TextureBundle,
  isMiniSlot = false
): MaterialStationRig {
  const spec = MATERIAL_SPECS[id];
  const scale = isMiniSlot ? 0.62 : 1.0;

  const root = new THREE.Group();
  root.name = isMiniSlot ? `slot_${id}` : `station_${id}`;
  const baseY = isMiniSlot ? 0.968 : 0.92;
  if (!isMiniSlot) {
    root.position.set(spec.stationPos[0], baseY, spec.stationPos[2]);
    root.rotation.y = spec.stationYaw;
  }

  // Contact shadow decal directly beneath station
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62 * scale, 0.56 * scale),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.002;
  contact.userData.noAO = true;
  root.add(contact);

  // Subtle selection indicator ring around base
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(0.27 * scale, 0.288 * scale, 48),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(spec.accentHex),
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    })
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.004;
  selectionRing.userData.noAO = true;
  root.add(selectionRing);

  const springGroup = new THREE.Group();
  springGroup.scale.setScalar(scale);
  root.add(springGroup);

  const feltMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#24201c'),
    roughness: 0.95,
    metalness: 0.0,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cfa05a'),
    metalness: 0.88,
    roughness: 0.25,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2b2c30'),
    metalness: 0.82,
    roughness: 0.42,
  });

  let surfaceMesh: THREE.Mesh;
  let uniforms: ReactiveSurfaceUniforms;

  if (id === 'madeira') {
    // Felt feet
    const footPositions: [number, number][] = [
      [-0.18, -0.11],
      [0.18, -0.11],
      [-0.18, 0.11],
      [0.18, 0.11],
    ];
    for (const [fx, fz] of footPositions) {
      const foot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.028, 0.016, 12),
        feltMat
      );
      foot.position.set(fx, 0.008, fz);
      springGroup.add(foot);
    }

    // Subdivided soundboard slab for crisp ripple waves
    const slabGeo = new RoundedBoxGeometry(0.48, 0.075, 0.34, 6, 0.014);
    const woodMat = new THREE.MeshPhysicalMaterial({
      map: textures.walnut.map,
      normalMap: textures.walnut.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: textures.walnut.roughnessMap,
      roughness: 0.56,
      metalness: 0.0,
      clearcoat: 0.28,
      clearcoatRoughness: 0.38,
    });
    uniforms = attachReactiveSurfaceShader(woodMat, spec.accentHex, 0.007);
    surfaceMesh = new THREE.Mesh(slabGeo, woodMat);
    surfaceMesh.position.y = 0.054;
    surfaceMesh.castShadow = true;
    surfaceMesh.receiveShadow = true;
    springGroup.add(surfaceMesh);

    // Carved resonance slot & twin brass acoustic bridges
    const cavity = new THREE.Mesh(
      new RoundedBoxGeometry(0.28, 0.014, 0.036, 2, 0.005),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#1c120b'),
        roughness: 0.88,
      })
    );
    cavity.position.set(0, 0.09, 0.06);
    springGroup.add(cavity);

    for (const bx of [-0.19, 0.19]) {
      const bridge = new THREE.Mesh(
        new RoundedBoxGeometry(0.018, 0.014, 0.24, 2, 0.004),
        brassMat
      );
      bridge.position.set(bx, 0.094, 0);
      bridge.castShadow = true;
      springGroup.add(bridge);
    }
  } else if (id === 'metal') {
    // Steel isolation base ring
    const cradle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.175, 0.028, 32),
      darkSteelMat
    );
    cradle.position.y = 0.014;
    cradle.castShadow = true;
    cradle.receiveShadow = true;
    springGroup.add(cradle);

    const rubberMount = new THREE.Mesh(
      new THREE.TorusGeometry(0.135, 0.012, 10, 32),
      feltMat
    );
    rubberMount.rotation.x = Math.PI / 2;
    rubberMount.position.y = 0.032;
    springGroup.add(rubberMount);

    // Hammered bronze disc built via LatheGeometry with subtle curvature
    const profile = [
      new THREE.Vector2(0.001, 0.018),
      new THREE.Vector2(0.06, 0.022),
      new THREE.Vector2(0.16, 0.014),
      new THREE.Vector2(0.225, 0.006),
      new THREE.Vector2(0.23, 0.0),
      new THREE.Vector2(0.16, 0.006),
      new THREE.Vector2(0.001, 0.008),
    ];
    const discGeo = new THREE.LatheGeometry(profile, 48);
    const bronzeMat = new THREE.MeshPhysicalMaterial({
      map: textures.bronze.map,
      normalMap: textures.bronze.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: textures.bronze.roughnessMap,
      metalness: 0.92,
      roughness: 0.24,
      anisotropy: 0.75,
      anisotropyRotation: Math.PI / 4,
    });
    uniforms = attachReactiveSurfaceShader(bronzeMat, spec.accentHex, 0.008);
    surfaceMesh = new THREE.Mesh(discGeo, bronzeMat);
    surfaceMesh.position.y = 0.042;
    surfaceMesh.castShadow = true;
    surfaceMesh.receiveShadow = true;
    springGroup.add(surfaceMesh);

    // Central brass acoustic boss + 4 perimeter rivets
    const boss = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.028, 0.016, 20),
      brassMat
    );
    boss.position.y = 0.064;
    boss.castShadow = true;
    springGroup.add(boss);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const rivet = new THREE.Mesh(
        new THREE.SphereGeometry(0.009, 10, 8),
        brassMat
      );
      rivet.position.set(Math.cos(a) * 0.145, 0.058, Math.sin(a) * 0.145);
      springGroup.add(rivet);
    }
  } else if (id === 'pedra') {
    // Cork / felt damper plinth
    const cork = new THREE.Mesh(
      new RoundedBoxGeometry(0.38, 0.024, 0.3, 3, 0.008),
      feltMat
    );
    cork.position.y = 0.012;
    cork.castShadow = true;
    springGroup.add(cork);

    // Chiseled basalt slab
    const rockGeo = createRockSlabGeometry(0.46, 0.09, 0.36, 33);
    const basaltMat = new THREE.MeshStandardMaterial({
      map: textures.basalt.map,
      normalMap: textures.basalt.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: textures.basalt.roughnessMap,
      roughness: 0.86,
      metalness: 0.04,
    });
    uniforms = attachReactiveSurfaceShader(basaltMat, spec.accentHex, 0.003);
    surfaceMesh = new THREE.Mesh(rockGeo, basaltMat);
    surfaceMesh.position.y = 0.068;
    surfaceMesh.castShadow = true;
    surfaceMesh.receiveShadow = true;
    springGroup.add(surfaceMesh);

    // Subtle brass mineral calibration pin on corner
    const pin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.01, 14),
      brassMat
    );
    pin.position.set(0.16, 0.114, 0.11);
    springGroup.add(pin);
  } else if (id === 'vidro') {
    // Brushed aluminum base ring + silicone pads
    const alumMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#9ea4aa'),
      metalness: 0.85,
      roughness: 0.32,
    });
    const baseRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.2, 0.022, 36),
      alumMat
    );
    baseRing.position.y = 0.011;
    baseRing.castShadow = true;
    baseRing.receiveShadow = true;
    springGroup.add(baseRing);

    const silicone = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.01, 10, 36),
      feltMat
    );
    silicone.rotation.x = Math.PI / 2;
    silicone.position.y = 0.026;
    springGroup.add(silicone);

    // Optical borosilicate dome + thick beveled plate (no expensive transmission pass!)
    const glassDomeProfile = [
      new THREE.Vector2(0.001, 0.11),
      new THREE.Vector2(0.08, 0.102),
      new THREE.Vector2(0.15, 0.072),
      new THREE.Vector2(0.185, 0.025),
      new THREE.Vector2(0.19, 0.0),
    ];
    const glassGeo = new THREE.LatheGeometry(glassDomeProfile, 44);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#cde6ee'),
      normalMap: textures.glass.normalMap,
      normalScale: new THREE.Vector2(0.2, 0.2),
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      iridescence: 0.65,
      iridescenceIOR: 1.38,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    uniforms = attachReactiveSurfaceShader(glassMat, spec.accentHex, 0.006);
    surfaceMesh = new THREE.Mesh(glassGeo, glassMat);
    surfaceMesh.position.y = 0.026;
    surfaceMesh.renderOrder = 3;
    springGroup.add(surfaceMesh);

    // Internal reflective optical prism core visible inside dome
    const innerPrism = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.085, 0.036, 6),
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#8bb8c9'),
        roughness: 0.14,
        metalness: 0.25,
        clearcoat: 1.0,
        iridescence: 0.4,
      })
    );
    innerPrism.position.y = 0.044;
    innerPrism.castShadow = true;
    springGroup.add(innerPrism);

    // 3 aluminum clamp posts
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.012, 0.042, 12),
        alumMat
      );
      post.position.set(Math.cos(a) * 0.182, 0.036, Math.sin(a) * 0.182);
      post.castShadow = true;
      springGroup.add(post);
    }
  } else {
    // Tecido: Turned oak embroidery/acoustic hoop + woven linen membrane
    const oakMat = new THREE.MeshStandardMaterial({
      map: textures.oak.map,
      normalMap: textures.oak.normalMap,
      roughnessMap: textures.oak.roughnessMap,
      roughness: 0.68,
      color: new THREE.Color('#825c3c'),
    });

    const outerHoop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.225, 0.225, 0.075, 44, 1, true),
      oakMat
    );
    outerHoop.position.y = 0.042;
    outerHoop.castShadow = true;
    outerHoop.receiveShadow = true;
    springGroup.add(outerHoop);

    const rimTop = new THREE.Mesh(
      new THREE.TorusGeometry(0.218, 0.014, 12, 44),
      oakMat
    );
    rimTop.rotation.x = Math.PI / 2;
    rimTop.position.y = 0.076;
    rimTop.castShadow = true;
    springGroup.add(rimTop);

    // Subdivided circular linen membrane for tactile depression & wave ripples
    const memGeo = new THREE.CircleGeometry(0.212, 44);
    memGeo.rotateX(-Math.PI / 2);
    // Add radial rings by using Ring/Plane? Let's use high-segment Plane clipped? Wait: Cylinder cap or Lathe disc has radial rings!
    const discRingsGeo = new THREE.CylinderGeometry(0.214, 0.214, 0.008, 44, 1);
    // Better: custom polar grid disc for rich radial wave vertices!
    discRingsGeo.dispose();
    const polarGeo = createPolarDiscGeometry(0.214, 18, 44);

    const linenMat = new THREE.MeshPhysicalMaterial({
      map: textures.linen.map,
      normalMap: textures.linen.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: textures.linen.roughnessMap,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.85,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color('#ece4d6'),
      side: THREE.DoubleSide,
    });
    uniforms = attachReactiveSurfaceShader(linenMat, spec.accentHex, 0.016);
    surfaceMesh = new THREE.Mesh(polarGeo, linenMat);
    surfaceMesh.position.y = 0.074;
    surfaceMesh.castShadow = true;
    surfaceMesh.receiveShadow = true;
    springGroup.add(surfaceMesh);

    // 4 brass tension pegs around the oak hoop
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.35;
      const peg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.008, 0.036, 12),
        brassMat
      );
      peg.rotation.z = Math.PI / 2;
      peg.rotation.y = -a;
      peg.position.set(Math.cos(a) * 0.236, 0.045, Math.sin(a) * 0.236);
      springGroup.add(peg);
    }
  }

  // Layer 1 invisible simplified collider for fast raycasting
  const collider = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26 * scale, 0.26 * scale, 0.16 * scale, 16),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  collider.position.y = 0.08 * scale;
  collider.layers.set(1);
  collider.userData = {
    materialId: id,
    stationKind: isMiniSlot ? 'slot' : 'station',
  };
  root.add(collider);

  return {
    id,
    root,
    springGroup,
    collider,
    surfaceMesh,
    selectionRing,
    uniforms,
    springPos: 0,
    springVel: 0,
    rippleAge: 99,
    rippleAmp: 0,
    scrapeHeat: 0,
    hoverTarget: 0,
    hoverVal: 0,
    selectedVal: 0,
    baseY,
  };
}

function createPolarDiscGeometry(
  radius: number,
  rings: number,
  segments: number
): THREE.BufferGeometry {
  const positions: number[] = [0, 0, 0];
  const normals: number[] = [0, 1, 0];
  const uvs: number[] = [0.5, 0.5];
  const indices: number[] = [];

  for (let r = 1; r <= rings; r++) {
    const rad = (r / rings) * radius;
    for (let s = 0; s <= segments; s++) {
      const theta = (s / segments) * Math.PI * 2;
      const x = Math.cos(theta) * rad;
      const z = Math.sin(theta) * rad;
      positions.push(x, 0, z);
      normals.push(0, 1, 0);
      uvs.push(0.5 + (x / radius) * 0.5, 0.5 + (z / radius) * 0.5);
    }
  }

  // Center fan
  for (let s = 0; s < segments; s++) {
    indices.push(0, 1 + s + 1, 1 + s);
  }
  // Outer rings
  const stride = segments + 1;
  for (let r = 1; r < rings; r++) {
    const rowStart = 1 + (r - 1) * stride;
    const nextStart = 1 + r * stride;
    for (let s = 0; s < segments; s++) {
      const a = rowStart + s;
      const b = rowStart + s + 1;
      const c = nextStart + s;
      const d = nextStart + s + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export interface ToolActuatorRig {
  group: THREE.Group;
  malletHead: THREE.Mesh;
  scraperTip: THREE.Mesh;
  probeTip: THREE.Mesh;
}

export function buildToolActuator(): ToolActuatorRig {
  const group = new THREE.Group();
  group.name = 'tool_baqueta_sensorial';
  group.visible = false;

  const handleMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#4a3120'),
    roughness: 0.52,
    metalness: 0.05,
  });
  const feltHeadMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e6dfd2'),
    roughness: 0.92,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d49b54'),
    metalness: 0.88,
    roughness: 0.25,
  });

  const handle = new THREE.Mesh(
    createTaperedTube(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.06, 0.14, 0.04),
        new THREE.Vector3(0.14, 0.28, 0.09),
      ],
      0.008,
      0.011,
      14,
      10
    ),
    handleMat
  );
  handle.castShadow = true;
  group.add(handle);

  const malletHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.024, 16, 14),
    feltHeadMat
  );
  malletHead.scale.set(1, 0.85, 1);
  malletHead.castShadow = true;
  group.add(malletHead);

  const scraperTip = new THREE.Mesh(
    new RoundedBoxGeometry(0.014, 0.045, 0.036, 2, 0.004),
    brassMat
  );
  scraperTip.visible = false;
  scraperTip.castShadow = true;
  group.add(scraperTip);

  const probeTip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.009, 0.016, 0.028, 16),
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d49b54'),
      emissive: new THREE.Color('#d49b54'),
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.4,
    })
  );
  probeTip.visible = false;
  group.add(probeTip);

  return { group, malletHead, scraperTip, probeTip };
}
