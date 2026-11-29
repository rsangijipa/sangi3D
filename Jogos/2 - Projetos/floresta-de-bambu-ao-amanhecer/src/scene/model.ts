import * as THREE from 'three';
import { createRng } from './noise';
import type { BambooTextureLibrary } from './pbr';
import type { BridgeSpec } from './terrain';
import type { CraftType } from '../types';

/**
 * Procedural displaced rock geometry with organic facets.
 */
export function createRockGeometry(radius: number, seed: number, detail = 2): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const rng = createRng(seed);
  const p1 = rng() * 10;
  const p2 = rng() * 10;
  const p3 = rng() * 10;

  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n =
      Math.sin(v.x * 2.4 + p1) * 0.14 +
      Math.cos(v.y * 2.9 + p2) * 0.12 +
      Math.sin(v.z * 2.1 + p3) * 0.14;
    v.multiplyScalar(1 + n);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Nodal tapered bamboo culm built via LatheGeometry so each stalk has authentic
 * raised nodal rings, subtle internode waists, and upward tapering (zero raw cylinders).
 */
export function createNodalBambooGeometry(highDetail: boolean): THREE.BufferGeometry {
  const height = 1.0; // Normalized height 0..1; scaled per instance (9m..18m)
  const nodes = highDetail ? 9 : 4;
  const radialSegments = highDetail ? 10 : 5;
  const pts: THREE.Vector2[] = [];

  for (let n = 0; n < nodes; n++) {
    const y0 = (n / nodes) * height;
    const y1 = ((n + 1) / nodes) * height;
    const taper0 = 1.0 - (n / nodes) * 0.48;
    const taper1 = 1.0 - ((n + 1) / nodes) * 0.48;
    const rBase = 0.058;

    if (n === 0) {
      pts.push(new THREE.Vector2(rBase * taper0 * 1.14, y0));
    }
    // Lower internode curve
    pts.push(new THREE.Vector2(rBase * taper0 * 0.96, y0 + (y1 - y0) * 0.18));
    // Mid internode slight waist
    pts.push(new THREE.Vector2(rBase * ((taper0 + taper1) * 0.5) * 0.93, (y0 + y1) * 0.5));
    // Upper internode before node
    pts.push(new THREE.Vector2(rBase * taper1 * 0.97, y1 - (y1 - y0) * 0.12));
    // Raised nodal ridge
    pts.push(new THREE.Vector2(rBase * taper1 * 1.15, y1 - (y1 - y0) * 0.035));
    if (highDetail) {
      pts.push(new THREE.Vector2(rBase * taper1 * 1.09, y1));
    }
  }
  // Tapered tip closure
  pts.push(new THREE.Vector2(0.012, height));

  const geo = new THREE.LatheGeometry(pts, radialSegments);
  // Tile vertical UV for nodal rings
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setY(i, uv.getY(i) * (highDetail ? 2.25 : 1.0));
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Multi-plane curved bamboo foliage cluster for dense canopy cards.
 */
export function createLeafClusterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const cards = [
    { rotY: 0, tilt: 0.42, scale: 1.0, offsetY: 0.0 },
    { rotY: 2.09, tilt: 0.52, scale: 0.92, offsetY: -0.14 },
    { rotY: 4.18, tilt: 0.48, scale: 0.88, offsetY: 0.12 },
  ];

  let vOffset = 0;
  for (const c of cards) {
    const w = 0.82 * c.scale;
    const h = 1.18 * c.scale;
    const cosY = Math.cos(c.rotY);
    const sinY = Math.sin(c.rotY);

    // 2x2 subdivided curved drooping frond card
    for (let iy = 0; iy <= 2; iy++) {
      const ty = iy / 2;
      for (let ix = 0; ix <= 1; ix++) {
        const tx = ix;
        const lx = (tx - 0.5) * w;
        const ly = ty * h;
        // Graceful outward droop along frond length
        const droop = ty * ty * 0.38 * c.scale;
        const lz = Math.sin(c.tilt) * ly + droop;
        const py = Math.cos(c.tilt) * ly - droop * 0.45 + c.offsetY;

        const wx = lx * cosY - lz * sinY;
        const wz = lx * sinY + lz * cosY;

        positions.push(wx, py, wz);
        normals.push(-sinY * 0.35, 0.85, cosY * 0.35);
        uvs.push(tx, ty);
      }
    }

    for (let iy = 0; iy < 2; iy++) {
      const a = vOffset + iy * 2;
      const b = a + 1;
      const d = a + 2;
      const e = a + 3;
      indices.push(a, b, d, b, e, d);
    }
    vOffset += 6;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Ground fern / bamboo shoot clump geometry (6 arched blades).
 */
export function createFernGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const frondCount = 6;
  let baseIdx = 0;

  for (let f = 0; f < frondCount; f++) {
    const angle = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.25;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const len = 0.65 + (f % 3) * 0.14;
    const maxW = 0.14;

    const segs = 4;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const dist = t * len;
      const height = Math.sin(t * Math.PI * 0.78) * 0.38;
      const halfW = maxW * Math.sin(t * Math.PI) * (1 - t * 0.3);

      for (const side of [-1, 1]) {
        const px = cos * dist - sin * halfW * side;
        const pz = sin * dist + cos * halfW * side;
        positions.push(px, height, pz);
        uvs.push(side < 0 ? 0 : 1, t);
      }
    }

    for (let s = 0; s < segs; s++) {
      const r0 = baseIdx + s * 2;
      const r1 = r0 + 2;
      indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
    }
    baseIdx += (segs + 1) * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Soft radial contact shadow decal anchored flush just above the ground.
 */
export function createContactShadow(
  texture: THREE.Texture,
  width: number,
  depth: number,
  opacity = 0.55
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, depth);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.025;
  mesh.userData.noAO = true;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * Helper to create a curved bamboo pole between points via TubeGeometry.
 */
function createCurvedPole(
  points: THREE.Vector3[],
  radius: number,
  tubularSegs: number,
  radialSegs: number
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
}

/**
 * Composite 10+ part handcrafted arched bamboo & timber bridge crossing the creek.
 */
export function createArchedBridge(
  spec: BridgeSpec,
  textures: BambooTextureLibrary
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(spec.centerX, spec.deckBaseY, spec.centerZ);
  group.rotation.y = spec.angle;

  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.wood.map,
    normalMap: textures.wood.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: textures.wood.roughnessMap,
    roughness: 0.72,
    metalness: 0.0,
  });

  const bambooMat = new THREE.MeshStandardMaterial({
    map: textures.culm.map,
    normalMap: textures.culm.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: textures.culm.roughnessMap,
    color: new THREE.Color('#c8be82'),
    roughness: 0.48,
    metalness: 0.0,
  });

  const twineMat = new THREE.MeshStandardMaterial({
    map: textures.twine.map,
    normalMap: textures.twine.normalMap,
    roughnessMap: textures.twine.roughnessMap,
    roughness: 0.92,
    metalness: 0.0,
  });

  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stone.map,
    normalMap: textures.stone.normalMap,
    roughnessMap: textures.stone.roughnessMap,
    roughness: 0.85,
  });

  const halfL = spec.length * 0.5;
  const halfW = spec.width * 0.5;
  const archAt = (x: number) => Math.cos((x / halfL) * Math.PI * 0.5) * spec.archHeight;

  // 1. Stone abutments at both ends
  const abutGeo = createRockGeometry(0.55, 88, 1);
  for (const sx of [-1, 1]) {
    for (const sz of [-0.65, 0.65]) {
      const abut = new THREE.Mesh(abutGeo, stoneMat);
      abut.scale.set(1.2, 0.7, 1.1);
      abut.position.set(sx * (halfL - 0.15), -0.18, sz * halfW);
      abut.castShadow = true;
      abut.receiveShadow = true;
      group.add(abut);
    }
  }

  // 2. Three curved longitudinal load-bearing bamboo beams
  for (const zOff of [-halfW * 0.76, 0, halfW * 0.76]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const x = -halfL + (i / 10) * spec.length;
      pts.push(new THREE.Vector3(x, archAt(x) - 0.05, zOff));
    }
    const beam = new THREE.Mesh(createCurvedPole(pts, 0.085, 20, 8), woodMat);
    beam.castShadow = true;
    beam.receiveShadow = true;
    group.add(beam);
  }

  // 3. Individual rounded cross-planks lashed across the arch
  const plankCount = Math.floor(spec.length / 0.24);
  const plankGeo = new THREE.CylinderGeometry(0.055, 0.058, spec.width, 8);
  plankGeo.rotateX(Math.PI / 2);
  const rng = createRng(spec.id.length * 91);

  for (let i = 0; i <= plankCount; i++) {
    const u = i / plankCount;
    const x = -halfL + u * spec.length;
    const y = archAt(x) + 0.04;
    const slope = -Math.sin((x / halfL) * Math.PI * 0.5) * (spec.archHeight / halfL) * (Math.PI * 0.5);

    const plank = new THREE.Mesh(plankGeo, i % 3 === 0 ? bambooMat : woodMat);
    plank.position.set(x, y, (rng() - 0.5) * 0.03);
    plank.scale.set(1.15, 0.68, 1.0 + (rng() - 0.5) * 0.04);
    plank.rotation.z = slope;
    plank.castShadow = true;
    plank.receiveShadow = true;
    group.add(plank);
  }

  // 4. Vertical handrail posts + hemp twine lashings
  const postXs = [-halfL + 0.2, -halfL * 0.45, 0, halfL * 0.45, halfL - 0.2];
  const postGeo = new THREE.CylinderGeometry(0.042, 0.048, 0.96, 8);
  const knotGeo = new THREE.TorusGeometry(0.058, 0.02, 6, 12);

  for (const side of [-1, 1]) {
    const zRail = side * (halfW - 0.06);
    const topPts: THREE.Vector3[] = [];
    const midPts: THREE.Vector3[] = [];

    for (const px of postXs) {
      const py = archAt(px);
      const post = new THREE.Mesh(postGeo, bambooMat);
      post.position.set(px, py + 0.46, zRail);
      post.castShadow = true;
      group.add(post);

      // Base and upper twine lashing rings
      for (const ky of [0.1, 0.5, 0.88]) {
        const knot = new THREE.Mesh(knotGeo, twineMat);
        knot.rotation.x = Math.PI / 2;
        knot.position.set(px, py + ky, zRail);
        group.add(knot);
      }

      topPts.push(new THREE.Vector3(px, py + 0.88, zRail));
      midPts.push(new THREE.Vector3(px, py + 0.5, zRail));
    }

    const topRail = new THREE.Mesh(createCurvedPole(topPts, 0.038, 18, 7), bambooMat);
    topRail.castShadow = true;
    group.add(topRail);

    const midRail = new THREE.Mesh(createCurvedPole(midPts, 0.026, 16, 6), woodMat);
    midRail.castShadow = true;
    group.add(midRail);
  }

  return group;
}

/**
 * Hand-carved Japanese Stone Lantern (Tōrō) with glowing flame & warm PointLight.
 */
export function createStoneLantern(textures: BambooTextureLibrary): {
  group: THREE.Group;
  flameMesh: THREE.Mesh;
  light: THREE.PointLight;
} {
  const group = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stone.map,
    normalMap: textures.stone.normalMap,
    roughnessMap: textures.stone.roughnessMap,
    color: new THREE.Color('#9ea49b'),
    roughness: 0.86,
  });

  // 1. Hexagonal plinth base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.22, 6), stoneMat);
  base.position.y = 0.11;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  // 2. Sculpted Lathe shaft
  const shaftPts = [
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.18, 0.12),
    new THREE.Vector2(0.15, 0.55),
    new THREE.Vector2(0.22, 0.82),
    new THREE.Vector2(0.36, 0.94),
    new THREE.Vector2(0.34, 1.04),
  ];
  const shaft = new THREE.Mesh(new THREE.LatheGeometry(shaftPts, 8), stoneMat);
  shaft.position.y = 0.2;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  group.add(shaft);

  // 3. Firebox pillars (4 corner stone posts)
  const pillarGeo = new THREE.CylinderGeometry(0.035, 0.038, 0.38, 6);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const p = new THREE.Mesh(pillarGeo, stoneMat);
    p.position.set(Math.cos(a) * 0.21, 1.42, Math.sin(a) * 0.21);
    p.castShadow = true;
    group.add(p);
  }

  // 4. Curved pagoda umbrella roof
  const roofPts = [
    new THREE.Vector2(0.56, 0.0),
    new THREE.Vector2(0.52, 0.08),
    new THREE.Vector2(0.34, 0.22),
    new THREE.Vector2(0.14, 0.36),
    new THREE.Vector2(0.08, 0.44),
    new THREE.Vector2(0.12, 0.52),
    new THREE.Vector2(0.01, 0.62),
  ];
  const roof = new THREE.Mesh(new THREE.LatheGeometry(roofPts, 6), stoneMat);
  roof.position.y = 1.6;
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  // 5. Warm translucent paper core + glowing flame (emissive > 1.2 for subtle bloom)
  const flameMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffda96'),
    emissive: new THREE.Color('#ff9d3b'),
    emissiveIntensity: 1.65,
    roughness: 0.25,
  });
  const flameMesh = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 8), flameMat);
  flameMesh.position.y = 1.38;
  flameMesh.userData.noAO = true;
  group.add(flameMesh);

  const light = new THREE.PointLight('#ffaa55', 2.4, 9.5, 1.8);
  light.position.set(0, 1.44, 0);
  light.castShadow = false;
  group.add(light);

  // Contact shadow
  group.add(createContactShadow(textures.contactShadow, 1.4, 1.4, 0.6));

  return { group, flameMesh, light };
}

/**
 * Animated Shishi-Odoshi (Japanese bamboo deer-scarer water fountain).
 */
export function createShishiOdoshi(textures: BambooTextureLibrary): {
  group: THREE.Group;
  rockerPivot: THREE.Group;
  waterStream: THREE.Mesh;
} {
  const group = new THREE.Group();

  const bambooMat = new THREE.MeshStandardMaterial({
    map: textures.culm.map,
    normalMap: textures.culm.normalMap,
    roughnessMap: textures.culm.roughnessMap,
    color: new THREE.Color('#9fb86f'),
    roughness: 0.42,
  });

  const agedMat = new THREE.MeshStandardMaterial({
    map: textures.wood.map,
    normalMap: textures.wood.normalMap,
    roughnessMap: textures.wood.roughnessMap,
    roughness: 0.68,
  });

  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stone.map,
    normalMap: textures.stone.normalMap,
    roughnessMap: textures.stone.roughnessMap,
    roughness: 0.82,
  });

  const twineMat = new THREE.MeshStandardMaterial({
    map: textures.twine.map,
    roughness: 0.92,
  });

  // 1. Hollowed mossy stone catch basin
  const basinPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.46, 0.0),
    new THREE.Vector2(0.52, 0.18),
    new THREE.Vector2(0.48, 0.3),
    new THREE.Vector2(0.38, 0.3),
    new THREE.Vector2(0.35, 0.14),
    new THREE.Vector2(0.0, 0.12),
  ];
  const basin = new THREE.Mesh(new THREE.LatheGeometry(basinPts, 14), stoneMat);
  basin.castShadow = true;
  basin.receiveShadow = true;
  group.add(basin);

  // Water pool inside basin
  const poolMat = new THREE.MeshPhysicalMaterial({
    color: '#2c544b',
    roughness: 0.12,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.86,
  });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(0.36, 16), poolMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.24;
  group.add(pool);

  // 2. Water spout upright + angled spout pipe
  const upright = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.95, 10), bambooMat);
  upright.position.set(-0.46, 0.47, 0);
  upright.castShadow = true;
  group.add(upright);

  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.48, 8), bambooMat);
  spout.rotation.z = -1.28;
  spout.position.set(-0.28, 0.86, 0);
  spout.castShadow = true;
  group.add(spout);

  // Twine collar
  const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.015, 6, 12), twineMat);
  wrap.rotation.x = Math.PI / 2;
  wrap.position.set(-0.46, 0.86, 0);
  group.add(wrap);

  // Trickling water arc
  const streamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.07, 0.8, 0),
    new THREE.Vector3(0.02, 0.68, 0),
    new THREE.Vector3(0.07, 0.42, 0),
  ]);
  const streamMat = new THREE.MeshStandardMaterial({
    color: '#c9e8e0',
    emissive: '#648f85',
    emissiveIntensity: 0.25,
    roughness: 0.1,
    transparent: true,
    opacity: 0.65,
  });
  const waterStream = new THREE.Mesh(new THREE.TubeGeometry(streamCurve, 10, 0.012, 6, false), streamMat);
  waterStream.userData.noAO = true;
  group.add(waterStream);

  // 3. Twin pivot posts
  const postGeo = new THREE.CylinderGeometry(0.028, 0.032, 0.56, 8);
  for (const z of [-0.14, 0.14]) {
    const p = new THREE.Mesh(postGeo, agedMat);
    p.position.set(0.24, 0.28, z);
    p.castShadow = true;
    group.add(p);
  }

  // Resting knock stone under rear end
  const knockStone = new THREE.Mesh(createRockGeometry(0.11, 55, 1), stoneMat);
  knockStone.scale.set(1.2, 0.7, 1.1);
  knockStone.position.set(0.56, 0.08, 0);
  group.add(knockStone);

  // 4. Pivoting hollow bamboo rocker arm
  const rockerPivot = new THREE.Group();
  rockerPivot.position.set(0.24, 0.48, 0);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.84, 10), bambooMat);
  arm.rotation.z = Math.PI / 2;
  arm.position.x = -0.06;
  arm.castShadow = true;
  rockerPivot.add(arm);

  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 6), agedMat);
  pin.rotation.x = Math.PI / 2;
  rockerPivot.add(pin);
  group.add(rockerPivot);

  group.add(createContactShadow(textures.contactShadow, 1.5, 1.3, 0.52));

  return { group, rockerPivot, waterStream };
}

export interface CraftModelInstance {
  group: THREE.Group;
  chimeTubes?: THREE.Mesh[];
  rockerPivot?: THREE.Group;
  flameMesh?: THREE.Mesh;
  pointLight?: THREE.PointLight;
}

/**
 * Builds composite 5–12 part artisanal bamboo structures for player crafting.
 */
export function buildCraftModel(
  type: CraftType,
  textures: BambooTextureLibrary
): CraftModelInstance {
  const bambooMat = new THREE.MeshStandardMaterial({
    map: textures.culm.map,
    normalMap: textures.culm.normalMap,
    roughnessMap: textures.culm.roughnessMap,
    color: new THREE.Color('#c8c188'),
    roughness: 0.46,
    metalness: 0.0,
  });

  const greenBambooMat = new THREE.MeshStandardMaterial({
    map: textures.culm.map,
    normalMap: textures.culm.normalMap,
    roughnessMap: textures.culm.roughnessMap,
    color: new THREE.Color('#86ad62'),
    roughness: 0.42,
    metalness: 0.0,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.wood.map,
    normalMap: textures.wood.normalMap,
    roughnessMap: textures.wood.roughnessMap,
    roughness: 0.68,
    metalness: 0.0,
  });

  const twineMat = new THREE.MeshStandardMaterial({
    map: textures.twine.map,
    normalMap: textures.twine.normalMap,
    roughnessMap: textures.twine.roughnessMap,
    roughness: 0.92,
  });

  if (type === 'fonte') {
    const built = createShishiOdoshi(textures);
    return { group: built.group, rockerPivot: built.rockerPivot };
  }

  const group = new THREE.Group();

  if (type === 'torii') {
    // Hand-tied bamboo Torii archway (11 parts)
    const pillarGeo = new THREE.CylinderGeometry(0.068, 0.082, 3.15, 10);
    for (const sx of [-1, 1]) {
      const col = new THREE.Mesh(pillarGeo, bambooMat);
      col.position.set(sx * 1.12, 1.54, 0);
      col.rotation.z = sx * 0.045;
      col.castShadow = true;
      col.receiveShadow = true;
      group.add(col);

      // Base stone collar
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.24, 8), woodMat);
      collar.position.set(sx * 1.18, 0.12, 0);
      collar.castShadow = true;
      group.add(collar);

      // Twine lashing knots
      for (const y of [2.52, 2.95]) {
        const knot = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.026, 6, 12), twineMat);
        knot.rotation.y = Math.PI / 2;
        knot.position.set(sx * 1.05, y, 0);
        group.add(knot);
      }
    }

    // Gently upturned curved top lintel (Kasagi)
    const topCurve = [
      new THREE.Vector3(-1.68, 3.18, 0),
      new THREE.Vector3(-0.85, 3.04, 0),
      new THREE.Vector3(0, 3.01, 0),
      new THREE.Vector3(0.85, 3.04, 0),
      new THREE.Vector3(1.68, 3.18, 0),
    ];
    const topBeam = new THREE.Mesh(createCurvedPole(topCurve, 0.075, 20, 8), greenBambooMat);
    topBeam.castShadow = true;
    group.add(topBeam);

    // Secondary lower crossbeam (Nuki)
    const midBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.055, 2.86, 8), woodMat);
    midBeam.rotation.z = Math.PI / 2;
    midBeam.position.y = 2.52;
    midBeam.castShadow = true;
    group.add(midBeam);

    // Center tie strut
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.52, 8), bambooMat);
    strut.position.y = 2.76;
    strut.castShadow = true;
    group.add(strut);

    group.add(createContactShadow(textures.contactShadow, 3.1, 1.3, 0.52));
    return { group };
  }

  if (type === 'lanterna') {
    // Artisanal slatted bamboo lantern with glowing wick
    const legGeo = new THREE.CylinderGeometry(0.024, 0.028, 0.92, 7);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const leg = new THREE.Mesh(legGeo, bambooMat);
      leg.position.set(Math.cos(a) * 0.16, 0.44, Math.sin(a) * 0.16);
      leg.rotation.z = Math.cos(a) * 0.14;
      leg.rotation.x = -Math.sin(a) * 0.14;
      leg.castShadow = true;
      group.add(leg);
    }

    // Platform ring & slatted lantern cage
    const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.05, 10), woodMat);
    tray.position.y = 0.88;
    tray.castShadow = true;
    group.add(tray);

    const slatGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.44, 6);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const slat = new THREE.Mesh(slatGeo, greenBambooMat);
      slat.position.set(Math.cos(a) * 0.17, 1.1, Math.sin(a) * 0.17);
      slat.castShadow = true;
      group.add(slat);
    }

    // Conical woven bamboo hood
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 10), woodMat);
    hood.position.y = 1.42;
    hood.castShadow = true;
    group.add(hood);

    const lashing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.016, 6, 14), twineMat);
    lashing.rotation.x = Math.PI / 2;
    lashing.position.y = 0.9;
    group.add(lashing);

    // Warm translucent washi core + flame
    const flameMat = new THREE.MeshStandardMaterial({
      color: '#ffe3ad',
      emissive: '#ff9d3b',
      emissiveIntensity: 1.75,
      roughness: 0.35,
    });
    const flameMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.32, 10), flameMat);
    flameMesh.position.y = 1.08;
    flameMesh.userData.noAO = true;
    group.add(flameMesh);

    const pointLight = new THREE.PointLight('#ffaa55', 2.2, 8.5, 1.8);
    pointLight.position.y = 1.12;
    group.add(pointLight);

    group.add(createContactShadow(textures.contactShadow, 1.0, 1.0, 0.55));
    return { group, flameMesh, pointLight };
  }

  if (type === 'banco') {
    // Hand-lashed slatted bamboo garden bench
    const legGeo = new THREE.CylinderGeometry(0.036, 0.042, 0.52, 8);
    const knotGeo = new THREE.TorusGeometry(0.048, 0.016, 6, 10);
    for (const sx of [-0.66, 0.66]) {
      for (const sz of [-0.2, 0.2]) {
        const leg = new THREE.Mesh(legGeo, bambooMat);
        leg.position.set(sx, 0.24, sz);
        leg.rotation.x = sz > 0 ? -0.14 : 0.14;
        leg.castShadow = true;
        group.add(leg);
      }
      // Cross stretcher
      const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.54, 7), woodMat);
      cross.rotation.x = Math.PI / 2;
      cross.position.set(sx, 0.42, 0);
      cross.castShadow = true;
      group.add(cross);

      const knot = new THREE.Mesh(knotGeo, twineMat);
      knot.position.set(sx, 0.42, 0.2);
      group.add(knot);
    }

    // 5 parallel smooth bamboo seat slats
    const slatGeo = new THREE.CylinderGeometry(0.034, 0.036, 1.76, 8);
    slatGeo.rotateZ(Math.PI / 2);
    for (let i = 0; i < 5; i++) {
      const z = -0.22 + i * 0.11;
      const slat = new THREE.Mesh(slatGeo, i % 2 === 0 ? bambooMat : greenBambooMat);
      slat.position.set(0, 0.48, z);
      slat.scale.set(1, 0.72, 1);
      slat.castShadow = true;
      slat.receiveShadow = true;
      group.add(slat);
    }

    group.add(createContactShadow(textures.contactShadow, 2.0, 0.9, 0.52));
    return { group };
  }

  if (type === 'sino') {
    // Bamboo Wind Chime stand (Fūrin) with physically swaying hollow chime tubes
    const poleCurve = [
      new THREE.Vector3(-0.35, 0.0, 0),
      new THREE.Vector3(-0.32, 1.2, 0),
      new THREE.Vector3(-0.18, 2.05, 0),
      new THREE.Vector3(0.18, 2.18, 0),
      new THREE.Vector3(0.32, 2.05, 0),
    ];
    const mainArc = new THREE.Mesh(createCurvedPole(poleCurve, 0.036, 20, 8), bambooMat);
    mainArc.castShadow = true;
    group.add(mainArc);

    // Support tripod base legs
    const footGeo = new THREE.CylinderGeometry(0.025, 0.03, 0.78, 7);
    for (const z of [-0.26, 0.26]) {
      const brace = new THREE.Mesh(footGeo, woodMat);
      brace.position.set(-0.32, 0.34, z * 0.5);
      brace.rotation.x = z > 0 ? 0.38 : -0.38;
      brace.castShadow = true;
      group.add(brace);
    }

    // Hanging wooden crown ring
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 6, 14), woodMat);
    crown.rotation.x = Math.PI / 2;
    crown.position.set(0.26, 1.9, 0);
    group.add(crown);

    // 5 graduated hollow bamboo chime tubes
    const chimeTubes: THREE.Mesh[] = [];
    const lengths = [0.46, 0.41, 0.36, 0.32, 0.28];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const len = lengths[i];
      const tubeGeo = new THREE.CylinderGeometry(0.022, 0.024, len, 8);
      tubeGeo.translate(0, -len * 0.5, 0); // pivot at top cord!
      const tube = new THREE.Mesh(tubeGeo, i % 2 === 0 ? bambooMat : greenBambooMat);
      tube.position.set(0.26 + Math.cos(a) * 0.11, 1.88, Math.sin(a) * 0.11);
      tube.castShadow = true;
      group.add(tube);
      chimeTubes.push(tube);
    }

    group.add(createContactShadow(textures.contactShadow, 1.1, 1.0, 0.45));
    return { group, chimeTubes };
  }

  // 'passarela': modular hand-tied bamboo walkway
  const length = 2.6;
  const width = 1.25;
  for (const z of [-0.46, 0.46]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, length, 8), woodMat);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(0, 0.08, z);
    rail.castShadow = true;
    group.add(rail);
  }
  const slatGeo = new THREE.CylinderGeometry(0.042, 0.044, width, 8);
  slatGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 12; i++) {
    const x = -length * 0.46 + (i / 11) * (length * 0.92);
    const slat = new THREE.Mesh(slatGeo, i % 2 === 0 ? bambooMat : greenBambooMat);
    slat.position.set(x, 0.13, 0);
    slat.scale.set(1.1, 0.65, 1);
    slat.castShadow = true;
    slat.receiveShadow = true;
    group.add(slat);
  }
  for (const sx of [-1.05, 1.05]) {
    for (const sz of [-0.52, 0.52]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.55, 7), bambooMat);
      post.position.set(sx, 0.28, sz);
      post.castShadow = true;
      group.add(post);
      const knot = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.016, 6, 10), twineMat);
      knot.rotation.x = Math.PI / 2;
      knot.position.set(sx, 0.15, sz);
      group.add(knot);
    }
  }
  group.add(createContactShadow(textures.contactShadow, 2.8, 1.5, 0.45));
  return { group };
}
