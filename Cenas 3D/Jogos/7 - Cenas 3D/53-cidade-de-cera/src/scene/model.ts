import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ResolvedQuality, SCENE_SEED, StructureId } from '../data/nestData';
import { NestMaterialLibrary } from './pbr';
import { createRng, fbm3 } from './seed';

export interface BeeAgent {
  role: 'hover_guard' | 'standing_guard' | 'worker_comb' | 'worker_pot' | 'forager';
  basePos: THREE.Vector3;
  baseRotY: number;
  phase: number;
  speed: number;
  radius: number;
  orbitCenter: THREE.Vector3;
  scale: number;
}

export interface NestModelHandle {
  root: THREE.Group;
  groups: {
    tronco: THREE.Group;
    batume: THREE.Group;
    involucro: THREE.Group;
    favos: THREE.Group;
    potes: THREE.Group;
    tubo: THREE.Group;
    abelhas: THREE.Group;
    plinth: THREE.Group;
    backdrop: THREE.Group;
  };
  structureRoots: Record<StructureId, THREE.Object3D[]>;
  pickables: THREE.Object3D[];
  beeBodyInstanced: THREE.InstancedMesh;
  beeWingLeftInstanced: THREE.InstancedMesh;
  beeWingRightInstanced: THREE.InstancedMesh;
  beeAgents: BeeAgent[];
  entranceTipWorld: THREE.Vector3;
  entranceDirWorld: THREE.Vector3;
  stats: {
    triangles: number;
    beeCount: number;
  };
  dispose: () => void;
}

function tagStructure(obj: THREE.Object3D, id: StructureId, pickable = true) {
  obj.traverse((child) => {
    child.userData.structureId = id;
    if (pickable && (child as THREE.Mesh).isMesh) {
      child.layers.enable(1);
    }
  });
}

function ensureNonIndexedOrCompatible(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  // Remove tangent or extra attributes that might differ before merging
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      g.deleteAttribute(key);
    }
  }
  return g;
}

function safeMerge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const clean = geos.map(ensureNonIndexedOrCompatible);
  const merged = mergeGeometries(clean, false);
  clean.forEach((g) => g.dispose());
  geos.forEach((g) => g.dispose());
  return merged;
}

/**
 * Builds the cutaway host trunk as a closed thick-walled solid with:
 * - Outer bark (with gnarled ridges, root flare, and moss pockets)
 * - Inner hollow cavity (wider in the middle nest chamber, narrower above/below)
 * - Two organic radial cut walls exposing the interior (thetaStart -> thetaEnd)
 * - Top & bottom annular cut rings
 */
function buildCutawayTrunk(
  mats: NestMaterialLibrary,
  quality: ResolvedQuality,
): { group: THREE.Group; entranceAnchor: THREE.Vector3; entranceNormal: THREE.Vector3 } {
  const group = new THREE.Group();
  group.name = 'tronco';

  const height = 25.0;
  const ySegs = quality === 'baixa' ? 28 : 42;
  const tSegs = quality === 'baixa' ? 44 : 68;

  // Cutaway wedge open from theta = -0.36 to +1.58 (front-right facing camera)
  const cutMin = -0.36;
  const cutMax = 1.58;
  const arcStart = cutMax;
  const arcEnd = cutMin + Math.PI * 2;
  const arcSpan = arcEnd - arcStart;

  const entranceTheta = 2.66;
  const entranceY = 12.3;

  const outerRadiusAt = (theta: number, y: number): number => {
    const rootFlare = Math.exp(-y * 0.34) * 2.1;
    const crownTaper = Math.max(0, (y - 19) * 0.04);
    const n1 = fbm3(Math.cos(theta) * 1.4, y * 0.14, Math.sin(theta) * 1.4, 3, SCENE_SEED + 201);
    const ridge = Math.sin(theta * 9 + n1 * 3.0) * 0.24 + (n1 - 0.5) * 1.15;
    // Slight gnarl collar around entrance
    const dTheta = Math.atan2(Math.sin(theta - entranceTheta), Math.cos(theta - entranceTheta));
    const dEnt = Math.hypot(dTheta * 9.5, y - entranceY);
    const collar = Math.exp(-(dEnt * dEnt) / 3.8) * 0.42;
    return 9.35 + rootFlare - crownTaper + ridge + collar;
  };

  const innerRadiusAt = (theta: number, y: number): number => {
    // Wider nest chamber between Y = 4.6 and Y = 20.4, narrower hollow shaft above/below
    const chamber =
      1 / (1 + Math.exp(-(y - 4.5) * 1.4)) - 1 / (1 + Math.exp(-(y - 20.5) * 1.4));
    const n = fbm3(Math.cos(theta) * 1.8, y * 0.22, Math.sin(theta) * 1.8, 3, SCENE_SEED + 307);
    const base = 2.9 + chamber * 3.15 + (n - 0.5) * 0.55;
    return base;
  };

  // Helper to build indexed grid patch
  const buildPatch = (
    uSteps: number,
    vSteps: number,
    posFn: (u: number, v: number) => [number, number, number],
    uvFn: (u: number, v: number) => [number, number],
    flipWinding = false,
  ): THREE.BufferGeometry => {
    const verts: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let iv = 0; iv <= vSteps; iv++) {
      const v = iv / vSteps;
      for (let iu = 0; iu <= uSteps; iu++) {
        const u = iu / uSteps;
        const p = posFn(u, v);
        const t = uvFn(u, v);
        verts.push(p[0], p[1], p[2]);
        uvs.push(t[0], t[1]);
      }
    }
    const stride = uSteps + 1;
    for (let iv = 0; iv < vSteps; iv++) {
      for (let iu = 0; iu < uSteps; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        if (!flipWinding) {
          indices.push(a, b, d, a, d, c);
        } else {
          indices.push(a, d, b, a, c, d);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  // Outer bark shell
  const barkGeo = buildPatch(
    tSegs,
    ySegs,
    (u, v) => {
      const theta = arcStart + u * arcSpan;
      const y = v * height;
      const r = outerRadiusAt(theta, y);
      return [Math.cos(theta) * r, y, Math.sin(theta) * r];
    },
    (u, v) => [u * 3.0, v * 2.2],
    true,
  );
  const barkMesh = new THREE.Mesh(barkGeo, mats.bark);
  barkMesh.castShadow = true;
  barkMesh.receiveShadow = true;
  group.add(barkMesh);

  // Inner cavity wood shell
  const innerGeo = buildPatch(
    tSegs,
    ySegs,
    (u, v) => {
      const theta = arcStart + u * arcSpan;
      const y = v * height;
      const r = innerRadiusAt(theta, y);
      return [Math.cos(theta) * r, y, Math.sin(theta) * r];
    },
    (u, v) => [u * 2.4, v * 2.0],
    false,
  );

  // Cutaway wall A (theta = arcStart) and wall B (theta = arcEnd)
  const wallAGeo = buildPatch(
    8,
    ySegs,
    (u, v) => {
      const y = v * height;
      const rIn = innerRadiusAt(arcStart, y);
      const rOut = outerRadiusAt(arcStart, y);
      const r = rIn + u * (rOut - rIn);
      const grainWobble =
        Math.sin(y * 1.1 + u * 4.0) * 0.08 * Math.sin(u * Math.PI);
      const th = arcStart + grainWobble / Math.max(4, r);
      return [Math.cos(th) * r, y, Math.sin(th) * r];
    },
    (u, v) => [u * 0.55, v * 2.2],
    false,
  );

  const wallBGeo = buildPatch(
    8,
    ySegs,
    (u, v) => {
      const y = v * height;
      const rIn = innerRadiusAt(arcEnd, y);
      const rOut = outerRadiusAt(arcEnd, y);
      const r = rIn + u * (rOut - rIn);
      const grainWobble =
        Math.sin(y * 1.05 + u * 3.5) * 0.08 * Math.sin(u * Math.PI);
      const th = arcEnd + grainWobble / Math.max(4, r);
      return [Math.cos(th) * r, y, Math.sin(th) * r];
    },
    (u, v) => [u * 0.55, v * 2.2],
    true,
  );

  const cutWoodGeo = safeMerge([innerGeo, wallAGeo, wallBGeo]);
  const cutWoodMesh = new THREE.Mesh(cutWoodGeo, mats.cutWood);
  cutWoodMesh.castShadow = true;
  cutWoodMesh.receiveShadow = true;
  group.add(cutWoodMesh);

  // Top & Bottom annular ring faces (wood growth rings)
  const topRingGeo = buildPatch(
    tSegs,
    8,
    (u, v) => {
      const theta = arcStart + u * arcSpan;
      const rIn = innerRadiusAt(theta, height);
      const rOut = outerRadiusAt(theta, height);
      const r = rIn + v * (rOut - rIn);
      const yWobble =
        (fbm3(Math.cos(theta) * 1.2, 3.0, Math.sin(theta) * 1.2, 2, SCENE_SEED + 409) - 0.5) *
        0.35;
      return [Math.cos(theta) * r, height + yWobble, Math.sin(theta) * r];
    },
    (u, v) => {
      const theta = arcStart + u * arcSpan;
      const rNorm = 0.25 + v * 0.25;
      return [0.5 + Math.cos(theta) * rNorm, 0.5 + Math.sin(theta) * rNorm];
    },
    true,
  );

  const bottomRingGeo = buildPatch(
    tSegs,
    6,
    (u, v) => {
      const theta = arcStart + u * arcSpan;
      const rIn = innerRadiusAt(theta, 0);
      const rOut = outerRadiusAt(theta, 0);
      const r = rIn + v * (rOut - rIn);
      return [Math.cos(theta) * r, 0.0, Math.sin(theta) * r];
    },
    (u, v) => {
      const theta = arcStart + u * arcSpan;
      const rNorm = 0.25 + v * 0.25;
      return [0.5 + Math.cos(theta) * rNorm, 0.5 + Math.sin(theta) * rNorm];
    },
    false,
  );

  const ringsGeo = safeMerge([topRingGeo, bottomRingGeo]);
  const ringsMesh = new THREE.Mesh(ringsGeo, mats.cutRings);
  ringsMesh.castShadow = true;
  ringsMesh.receiveShadow = true;
  group.add(ringsMesh);

  // Moss cushions nestled organically around the trunk root collar
  const rng = createRng(SCENE_SEED + 555);
  const mossGeos: THREE.BufferGeometry[] = [];
  const mossCount = quality === 'baixa' ? 14 : 26;
  for (let i = 0; i < mossCount; i++) {
    const th = arcStart + 0.08 + rng() * (arcSpan - 0.16);
    const y = 0.25 + rng() * 1.6;
    const r = outerRadiusAt(th, y) - 0.12;
    const tuft = new THREE.IcosahedronGeometry(0.45 + rng() * 0.45, 2);
    const pos = tuft.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const px = pos.getX(k);
      const py = pos.getY(k);
      const pz = pos.getZ(k);
      const n = fbm3(px * 2.5 + i, py * 2.5, pz * 2.5, 2, SCENE_SEED + 601);
      pos.setXYZ(k, px * (0.85 + n * 0.45), py * 0.52, pz * (0.85 + n * 0.45));
    }
    tuft.computeVertexNormals();
    tuft.translate(Math.cos(th) * r, y, Math.sin(th) * r);
    mossGeos.push(tuft);
  }
  const mossMesh = new THREE.Mesh(safeMerge(mossGeos), mats.moss);
  mossMesh.castShadow = true;
  mossMesh.receiveShadow = true;
  group.add(mossMesh);

  // Compute exact anchor on outer bark for entrance tube
  const entR = outerRadiusAt(entranceTheta, entranceY);
  const entranceAnchor = new THREE.Vector3(
    Math.cos(entranceTheta) * (entR - 0.35),
    entranceY,
    Math.sin(entranceTheta) * (entR - 0.35),
  );
  const entranceNormal = new THREE.Vector3(
    Math.cos(entranceTheta),
    0.16,
    Math.sin(entranceTheta),
  ).normalize();

  return { group, entranceAnchor, entranceNormal };
}

/**
 * Builds the dark hardened batumen:
 * - Upper sealing plate (Y ~ 18.8)
 * - Lower sealing plate (Y ~ 5.6)
 * - Inner resinous wall coating inside the intact back/left cavity
 */
function buildBatumen(
  mats: NestMaterialLibrary,
  quality: ResolvedQuality,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'batume';

  const geos: THREE.BufferGeometry[] = [];
  const segs = quality === 'baixa' ? 28 : 44;

  // Upper and lower batumen sealing plates (thick organic discs with cut front wedge)
  const makePlate = (yBase: number, thickness: number, radius: number, seedOff: number) => {
    const cutMin = -0.36;
    const cutMax = 1.58;
    const arcStart = cutMax - 0.04;
    const arcEnd = cutMin + Math.PI * 2 + 0.04;
    const span = arcEnd - arcStart;

    const rSteps = 8;
    const tSteps = segs;
    const verts: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    // Build top + bottom + inner perimeter + cut edges via cylindrical grid
    // Simple approach: deformed CylinderGeometry wedge + noise displacement
    const cyl = new THREE.CylinderGeometry(radius, radius * 1.03, thickness, tSteps, 3, false, arcStart + Math.PI * 0.5, span);
    //Wait: CylinderGeometry thetaStart=0 is +Z, whereas our cos/sin uses theta=0 at +X. Let's build explicit wedge plate so alignment is 100% exact!
    cyl.dispose();

    const addRingLayer = (yLevel: number, rScale: number) => {
      for (let ir = 0; ir <= rSteps; ir++) {
        const rf = ir / rSteps;
        for (let it = 0; it <= tSteps; it++) {
          const tf = it / tSteps;
          const th = arcStart + tf * span;
          const rr = rf * radius * rScale;
          const x = Math.cos(th) * rr;
          const z = Math.sin(th) * rr;
          const n = fbm3(x * 0.45, yLevel * 0.5, z * 0.45, 3, SCENE_SEED + seedOff);
          const dome = Math.cos(rf * Math.PI * 0.5) * 0.45;
          verts.push(x, yLevel + (n - 0.5) * 0.55 + dome, z);
          uvs.push(x * 0.15 + 0.5, z * 0.15 + 0.5);
        }
      }
    };

    const ringCount = rSteps + 1;
    const colCount = tSteps + 1;
    const layerVerts = ringCount * colCount;
    addRingLayer(yBase + thickness * 0.5, 1.0); // top
    addRingLayer(yBase - thickness * 0.5, 1.0); // bottom

    for (let ir = 0; ir < rSteps; ir++) {
      for (let it = 0; it < tSteps; it++) {
        const a = ir * colCount + it;
        const b = a + 1;
        const c = a + colCount;
        const d = c + 1;
        indices.push(a, c, b, b, c, d); // top

        const ba = layerVerts + a;
        const bb = layerVerts + b;
        const bc = layerVerts + c;
        const bd = layerVerts + d;
        indices.push(ba, bb, bc, bb, bd, bc); // bottom
      }
    }
    // Outer rim stitching
    for (let it = 0; it < tSteps; it++) {
      const topA = rSteps * colCount + it;
      const topB = topA + 1;
      const botA = layerVerts + topA;
      const botB = layerVerts + topB;
      indices.push(topA, botA, topB, topB, botA, botB);
    }
    // Cutaway edge faces at it=0 and it=tSteps
    for (let ir = 0; ir < rSteps; ir++) {
      const t0 = ir * colCount;
      const t1 = (ir + 1) * colCount;
      const b0 = layerVerts + t0;
      const b1 = layerVerts + t1;
      indices.push(t0, b0, t1, t1, b0, b1);

      const te0 = ir * colCount + tSteps;
      const te1 = (ir + 1) * colCount + tSteps;
      const be0 = layerVerts + te0;
      const be1 = layerVerts + te1;
      indices.push(te0, te1, be0, te1, be1, be0);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  };

  geos.push(makePlate(19.0, 0.95, 6.0, 701));
  geos.push(makePlate(5.6, 0.9, 6.0, 733));

  // Inner cavity wall lining (back/left arc hugging inner trunk wall)
  const cutMin = -0.34;
  const cutMax = 1.56;
  const arcStart = cutMax;
  const arcEnd = cutMin + Math.PI * 2;
  const span = arcEnd - arcStart;
  const ySteps = 18;
  const tSteps = segs;
  const yMin = 5.6;
  const yMax = 19.2;

  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const addLiningWall = (rOffset: number) => {
    for (let iy = 0; iy <= ySteps; iy++) {
      const yf = iy / ySteps;
      const y = yMin + yf * (yMax - yMin);
      for (let it = 0; it <= tSteps; it++) {
        const tf = it / tSteps;
        const th = arcStart + tf * span;
        const n = fbm3(Math.cos(th) * 1.9, y * 0.25, Math.sin(th) * 1.9, 3, SCENE_SEED + 777);
        const r = 5.65 + (n - 0.5) * 0.5 + rOffset;
        verts.push(Math.cos(th) * r, y, Math.sin(th) * r);
        uvs.push(tf * 2.5, yf * 1.8);
      }
    }
  };

  const cols = tSteps + 1;
  const wallVerts = (ySteps + 1) * cols;
  addLiningWall(-0.22); // inner face
  addLiningWall(0.18);  // outer face against wood

  for (let iy = 0; iy < ySteps; iy++) {
    for (let it = 0; it < tSteps; it++) {
      const a = iy * cols + it;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);

      const oa = wallVerts + a;
      const ob = wallVerts + b;
      const oc = wallVerts + c;
      const od = wallVerts + d;
      indices.push(oa, od, ob, oa, oc, od);
    }
  }
  // Cut edges at it=0 and it=tSteps
  for (let iy = 0; iy < ySteps; iy++) {
    const a = iy * cols;
    const c = (iy + 1) * cols;
    const oa = wallVerts + a;
    const oc = wallVerts + c;
    indices.push(a, c, oa, c, oc, oa);

    const ae = iy * cols + tSteps;
    const ce = (iy + 1) * cols + tSteps;
    const oae = wallVerts + ae;
    const oce = wallVerts + ce;
    indices.push(ae, oae, ce, ce, oae, oce);
  }

  const liningGeo = new THREE.BufferGeometry();
  liningGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  liningGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  liningGeo.setIndex(indices);
  liningGeo.computeVertexNormals();
  geos.push(liningGeo);

  const mesh = new THREE.Mesh(safeMerge(geos), mats.batumen);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  return group;
}

/**
 * Builds 3 concentric thin crinkled cerumen involucrum sheets wrapping the horizontal brood column,
 * cut away cleanly in staggered architectural layers on the front-right side.
 */
function buildInvolucrum(
  mats: NestMaterialLibrary,
  quality: ResolvedQuality,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'involucro';

  const geos: THREE.BufferGeometry[] = [];
  const layers = [
    { r: 3.72, yMin: 8.1, yMax: 15.1, cutMin: -0.25, cutMax: 1.55, thick: 0.08, seed: 801 },
    { r: 4.18, yMin: 7.7, yMax: 15.5, cutMin: -0.55, cutMax: 1.85, thick: 0.08, seed: 823 },
    { r: 4.62, yMin: 7.3, yMax: 15.8, cutMin: -0.82, cutMax: 2.15, thick: 0.075, seed: 857 },
  ];

  const tSegs = quality === 'baixa' ? 32 : 48;
  const ySegs = quality === 'baixa' ? 14 : 22;

  for (const l of layers) {
    const arcStart = l.cutMax;
    const arcEnd = l.cutMin + Math.PI * 2;
    const span = arcEnd - arcStart;

    const verts: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const addSurface = (offset: number) => {
      for (let iy = 0; iy <= ySegs; iy++) {
        const yf = iy / ySegs;
        const y = l.yMin + yf * (l.yMax - l.yMin);
        // Ovoid envelope tapering gently at top and bottom poles
        const pole = Math.sin(yf * Math.PI);
        const env = 0.62 + 0.38 * Math.pow(pole, 0.55);
        for (let it = 0; it <= tSegs; it++) {
          const tf = it / tSegs;
          const th = arcStart + tf * span;
          const crinkle =
            fbm3(Math.cos(th) * 2.2, yf * 3.5, Math.sin(th) * 2.2, 3, SCENE_SEED + l.seed) -
            0.5;
          const wave = Math.sin(th * 8 + yf * 6) * 0.09;
          // Organic wavy edge near cutaway
          const edgeDist = Math.min(tf, 1 - tf);
          const edgeR = edgeDist < 0.08 ? Math.sin(yf * 11 + l.seed) * 0.06 : 0;
          const r = l.r * env + crinkle * 0.32 + wave + offset + edgeR;
          verts.push(0.2 + Math.cos(th) * r, y, 0.2 + Math.sin(th) * r);
          uvs.push(tf * 3.0, yf * 2.0);
        }
      }
    };

    const cols = tSegs + 1;
    const surfCount = (ySegs + 1) * cols;
    addSurface(-l.thick * 0.5);
    addSurface(l.thick * 0.5);

    for (let iy = 0; iy < ySegs; iy++) {
      for (let it = 0; it < tSegs; it++) {
        const a = iy * cols + it;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);

        const oa = surfCount + a;
        const ob = surfCount + b;
        const oc = surfCount + c;
        const od = surfCount + d;
        indices.push(oa, od, ob, oa, oc, od);
      }
    }

    // Stitch top, bottom, and both cut edges so every sheet has real volume
    for (let it = 0; it < tSegs; it++) {
      // bottom
      const b0 = it;
      const b1 = it + 1;
      const ob0 = surfCount + b0;
      const ob1 = surfCount + b1;
      indices.push(b0, ob0, b1, b1, ob0, ob1);
      // top
      const t0 = ySegs * cols + it;
      const t1 = t0 + 1;
      const ot0 = surfCount + t0;
      const ot1 = surfCount + t1;
      indices.push(t0, t1, ot0, t1, ot1, ot0);
    }
    for (let iy = 0; iy < ySegs; iy++) {
      const l0 = iy * cols;
      const l1 = (iy + 1) * cols;
      const ol0 = surfCount + l0;
      const ol1 = surfCount + l1;
      indices.push(l0, l1, ol0, l1, ol1, ol0);

      const r0 = iy * cols + tSegs;
      const r1 = (iy + 1) * cols + tSegs;
      const or0 = surfCount + r0;
      const or1 = surfCount + r1;
      indices.push(r0, or0, r1, r1, or0, or1);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    geos.push(g);
  }

  // Cerumen bridge struts connecting involucrum sheets
  const rng = createRng(SCENE_SEED + 888);
  for (let i = 0; i < 14; i++) {
    const th = 2.0 + rng() * 3.2;
    const y = 8.4 + rng() * 6.0;
    const r0 = 3.7 + (i % 2) * 0.45;
    const strut = new THREE.CylinderGeometry(0.05, 0.06, 0.52, 6);
    strut.rotateZ(Math.PI * 0.5);
    strut.rotateY(-th);
    strut.translate(0.2 + Math.cos(th) * r0, y, 0.2 + Math.sin(th) * r0);
    geos.push(strut);
  }

  const mesh = new THREE.Mesh(safeMerge(geos), mats.involucrum);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  return group;
}

/**
 * Builds 7 stacked horizontal brood combs (favos horizontais) of Tetragonisca angustula:
 * - Upright cylindrical cells (~2.5 mm diameter, ~4.2 mm tall) arranged in concentric horizontal discs
 * - Vertical cerumen pillars (~2.5 mm) separating each tier
 * - Capped mature cells + open peripheral cells containing larval food
 */
function buildHorizontalBroodCombs(
  mats: NestMaterialLibrary,
  quality: ResolvedQuality,
): { group: THREE.Group; walkPoints: THREE.Vector3[] } {
  const group = new THREE.Group();
  group.name = 'favos';

  const rng = createRng(SCENE_SEED + 901);
  const cellRadius = 0.132; // ~2.6 mm diameter
  const cellHeight = 0.44;  // ~4.4 mm height
  const tiers = [
    { y: 8.6, r: 2.05 },
    { y: 9.55, r: 2.65 },
    { y: 10.5, r: 3.1 },
    { y: 11.45, r: 3.25 },
    { y: 12.4, r: 3.05 },
    { y: 13.35, r: 2.55 },
    { y: 14.3, r: 1.9 },
  ];

  const cappedPositions: { pos: THREE.Vector3; rotY: number; scale: THREE.Vector3 }[] = [];
  const openPositions: { pos: THREE.Vector3; rotY: number; scale: THREE.Vector3 }[] = [];
  const pillarGeos: THREE.BufferGeometry[] = [];
  const baseDiscGeos: THREE.BufferGeometry[] = [];
  const walkPoints: THREE.Vector3[] = [];

  const spacing = cellRadius * 1.94;
  const rowStep = spacing * 0.866;

  tiers.forEach((tier, tIdx) => {
    const cx = 0.2 + (rng() - 0.5) * 0.14;
    const cz = 0.2 + (rng() - 0.5) * 0.14;

    // Subtle wax base plate supporting each horizontal comb tier
    const plate = new THREE.CylinderGeometry(tier.r * 0.96, tier.r * 0.94, 0.06, 28);
    plate.translate(cx, tier.y - cellHeight * 0.45, cz);
    baseDiscGeos.push(plate);

    // Populate upright cells in staggered hex-like organic grid inside horizontal disc
    const maxN = Math.ceil(tier.r / spacing) + 1;
    for (let row = -maxN; row <= maxN; row++) {
      const zOff = row * rowStep;
      const xShift = (Math.abs(row) % 2) * (spacing * 0.5);
      for (let col = -maxN; col <= maxN; col++) {
        const xOff = col * spacing + xShift;
        const dist = Math.hypot(xOff, zOff);
        const edgeJitter =
          fbm3(xOff * 0.9, tier.y, zOff * 0.9, 2, SCENE_SEED + 940 + tIdx) * 0.35;
        if (dist > tier.r - cellRadius * 0.7 - edgeJitter) continue;

        const wx = cx + xOff + (rng() - 0.5) * 0.025;
        const wz = cz + zOff + (rng() - 0.5) * 0.025;
        const wy = tier.y + (rng() - 0.5) * 0.02;

        // Topmost tier & outer front rim have newly built / open provisioned cells!
        const isFrontRim = wx > 0.4 && wz > 0.2 && dist > tier.r * 0.62;
        const isOpen = (tIdx >= 5 && dist > tier.r * 0.48) || (isFrontRim && rng() > 0.35);

        const s = new THREE.Vector3(
          0.94 + rng() * 0.12,
          0.92 + rng() * 0.16,
          0.94 + rng() * 0.12,
        );

        if (isOpen) {
          openPositions.push({ pos: new THREE.Vector3(wx, wy, wz), rotY: rng() * Math.PI * 2, scale: s });
        } else {
          cappedPositions.push({ pos: new THREE.Vector3(wx, wy, wz), rotY: rng() * Math.PI * 2, scale: s });
        }

        if (dist > tier.r * 0.65 && wx > -0.8 && wz > -0.8 && rng() > 0.72) {
          walkPoints.push(new THREE.Vector3(wx, wy + cellHeight * 0.58, wz));
        }
      }
    }

    // Vertical cerumen pillars connecting this comb to the next tier
    if (tIdx < tiers.length - 1) {
      const nextTier = tiers[tIdx + 1];
      const pCount = 7;
      const pRingR = Math.min(tier.r, nextTier.r) * 0.64;
      for (let p = 0; p < pCount; p++) {
        const ang = (p / pCount) * Math.PI * 2 + tIdx * 0.5;
        const px = cx + Math.cos(ang) * pRingR;
        const pz = cz + Math.sin(ang) * pRingR;
        const pH = nextTier.y - tier.y - cellHeight * 0.35;
        const pillar = new THREE.CylinderGeometry(0.055, 0.075, pH, 6);
        pillar.translate(px, (tier.y + nextTier.y) * 0.5, pz);
        pillarGeos.push(pillar);
      }
    }
  });

  // Base plates + pillars
  const supportMesh = new THREE.Mesh(
    safeMerge([...baseDiscGeos, ...pillarGeos]),
    mats.broodOpen,
  );
  supportMesh.castShadow = true;
  supportMesh.receiveShadow = true;
  group.add(supportMesh);

  // Sculpted capped brood cell geometry (Lathe with domed cap and slight waist)
  const capSegs = quality === 'baixa' ? 6 : 8;
  const cappedProfile = [
    new THREE.Vector2(0.001, -cellHeight * 0.5),
    new THREE.Vector2(cellRadius * 0.78, -cellHeight * 0.45),
    new THREE.Vector2(cellRadius, -cellHeight * 0.1),
    new THREE.Vector2(cellRadius * 0.98, cellHeight * 0.28),
    new THREE.Vector2(cellRadius * 0.72, cellHeight * 0.45),
    new THREE.Vector2(0.001, cellHeight * 0.52),
  ];
  const cappedGeo = new THREE.LatheGeometry(cappedProfile, capSegs);
  cappedGeo.computeVertexNormals();

  const cappedInst = new THREE.InstancedMesh(
    cappedGeo,
    mats.broodCapped,
    Math.max(1, cappedPositions.length),
  );
  cappedInst.castShadow = true;
  cappedInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const cColor = new THREE.Color();
  cappedPositions.forEach((item, idx) => {
    dummy.position.copy(item.pos);
    dummy.rotation.set(0, item.rotY, 0);
    dummy.scale.copy(item.scale);
    dummy.updateMatrix();
    cappedInst.setMatrixAt(idx, dummy.matrix);
    // Subtle organic variation between pale older pupal wax and richer amber wax
    cColor.setHSL(0.095 + (idx % 7) * 0.003, 0.58, 0.52 + (idx % 5) * 0.025);
    cappedInst.setColorAt(idx, cColor);
  });
  cappedInst.instanceMatrix.needsUpdate = true;
  if (cappedInst.instanceColor) cappedInst.instanceColor.needsUpdate = true;
  cappedInst.computeBoundingSphere();
  group.add(cappedInst);

  // Open cell cup geometry (hollow rim!) + larval food meniscus
  const openProfile = [
    new THREE.Vector2(0.001, -cellHeight * 0.5),
    new THREE.Vector2(cellRadius * 0.8, -cellHeight * 0.45),
    new THREE.Vector2(cellRadius, 0.0),
    new THREE.Vector2(cellRadius * 0.94, cellHeight * 0.38),
    new THREE.Vector2(cellRadius * 0.72, cellHeight * 0.38),
    new THREE.Vector2(cellRadius * 0.68, cellHeight * 0.08),
    new THREE.Vector2(0.001, cellHeight * 0.06),
  ];
  const openGeo = new THREE.LatheGeometry(openProfile, capSegs);
  openGeo.computeVertexNormals();

  const foodGeo = new THREE.CylinderGeometry(
    cellRadius * 0.68,
    cellRadius * 0.65,
    cellHeight * 0.14,
    capSegs,
    1,
    false,
  );
  foodGeo.translate(0, cellHeight * 0.14, 0);

  if (openPositions.length > 0) {
    const openInst = new THREE.InstancedMesh(openGeo, mats.broodOpen, openPositions.length);
    const foodInst = new THREE.InstancedMesh(foodGeo, mats.broodLarvalFood, openPositions.length);
    openInst.castShadow = true;
    openInst.receiveShadow = true;

    openPositions.forEach((item, idx) => {
      dummy.position.copy(item.pos);
      dummy.rotation.set(0, item.rotY, 0);
      dummy.scale.copy(item.scale);
      dummy.updateMatrix();
      openInst.setMatrixAt(idx, dummy.matrix);
      foodInst.setMatrixAt(idx, dummy.matrix);
    });
    openInst.instanceMatrix.needsUpdate = true;
    foodInst.instanceMatrix.needsUpdate = true;
    openInst.computeBoundingSphere();
    foodInst.computeBoundingSphere();
    group.add(openInst, foodInst);
  }

  return { group, walkPoints };
}

/**
 * Builds clusters of ovoid honey pots (upper/rear) and pollen pots (lower/periphery),
 * including open pots showing glossy honey and granular pollen inside.
 */
function buildFoodPots(
  mats: NestMaterialLibrary,
  quality: ResolvedQuality,
): { group: THREE.Group; honeyRoots: THREE.Object3D[]; pollenRoots: THREE.Object3D[]; potPoints: THREE.Vector3[] } {
  const group = new THREE.Group();
  group.name = 'potes';

  const rng = createRng(SCENE_SEED + 1021);
  const segs = quality === 'baixa' ? 12 : 18;

  const makePotGeometry = (
    rx: number,
    ry: number,
    isOpen: boolean,
    seedOffset: number,
  ): { wall: THREE.BufferGeometry; fill?: THREE.BufferGeometry } => {
    const pts: THREE.Vector2[] = [];
    if (isOpen) {
      pts.push(new THREE.Vector2(0.001, -ry));
      pts.push(new THREE.Vector2(rx * 0.55, -ry * 0.92));
      pts.push(new THREE.Vector2(rx * 0.98, -ry * 0.3));
      pts.push(new THREE.Vector2(rx * 0.95, ry * 0.35));
      pts.push(new THREE.Vector2(rx * 0.64, ry * 0.82));
      pts.push(new THREE.Vector2(rx * 0.52, ry * 0.82));
      pts.push(new THREE.Vector2(rx * 0.72, ry * 0.25));
      pts.push(new THREE.Vector2(0.001, ry * 0.15));
    } else {
      pts.push(new THREE.Vector2(0.001, -ry));
      pts.push(new THREE.Vector2(rx * 0.6, -ry * 0.92));
      pts.push(new THREE.Vector2(rx, -ry * 0.25));
      pts.push(new THREE.Vector2(rx * 0.96, ry * 0.32));
      pts.push(new THREE.Vector2(rx * 0.58, ry * 0.88));
      pts.push(new THREE.Vector2(0.001, ry));
    }

    const wall = new THREE.LatheGeometry(pts, segs);
    const pos = wall.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const n = fbm3(px * 2.2, py * 2.2, pz * 2.2, 2, SCENE_SEED + seedOffset) - 0.5;
      pos.setXYZ(i, px * (1 + n * 0.16), py * (1 + n * 0.08), pz * (1 + n * 0.16));
    }
    wall.computeVertexNormals();

    if (!isOpen) return { wall };
    const fill = new THREE.CylinderGeometry(rx * 0.7, rx * 0.62, ry * 0.42, segs);
    fill.translate(0, ry * 0.12, 0);
    return { wall, fill };
  };

  const honeyWallGeos: THREE.BufferGeometry[] = [];
  const honeyFillGeos: THREE.BufferGeometry[] = [];
  const pollenWallGeos: THREE.BufferGeometry[] = [];
  const pollenFillGeos: THREE.BufferGeometry[] = [];
  const potPoints: THREE.Vector3[] = [];

  // Upper honey pot cluster (Y = 15.8 .. 18.0, tucked under upper batumen & rear cavity)
  const honeySpecs: [number, number, number, boolean][] = [
    [-2.2, 16.5, -1.8, false],
    [-1.1, 16.9, -2.5, false],
    [0.2, 16.7, -2.8, false],
    [1.4, 16.5, -2.2, true],
    [-2.9, 15.9, -0.5, false],
    [-1.6, 17.6, -1.3, false],
    [-0.3, 17.5, -1.5, true],
    [1.0, 17.4, -0.9, false],
    [2.1, 16.4, -0.8, false],
    [-0.8, 16.1, 1.4, true],
    [0.5, 16.2, 1.1, false],
    [-2.1, 16.3, 1.1, false],
    [-3.4, 16.8, 0.8, false],
    [2.8, 16.9, 0.2, false],
    [-3.8, 14.5, -2.1, false],
    [-4.3, 13.2, -1.4, false],
    [-3.5, 15.6, -2.4, false],
    [0.1, 17.7, 0.3, false],
    [-2.7, 17.4, 0.1, false],
    [1.8, 17.3, 0.6, false],
  ];

  honeySpecs.forEach(([x, y, z, isOpen], idx) => {
    const rx = 0.44 + rng() * 0.14;
    const ry = 0.58 + rng() * 0.18;
    const { wall, fill } = makePotGeometry(rx, ry, isOpen, 1100 + idx * 17);
    const tiltX = (rng() - 0.5) * 0.28;
    const tiltZ = (rng() - 0.5) * 0.28;
    wall.rotateX(tiltX);
    wall.rotateZ(tiltZ);
    wall.translate(x, y, z);
    honeyWallGeos.push(wall);
    if (fill) {
      fill.rotateX(tiltX);
      fill.rotateZ(tiltZ);
      fill.translate(x, y, z);
      honeyFillGeos.push(fill);
    }
    if (idx < 6) potPoints.push(new THREE.Vector3(x, y + ry * 0.9, z));
  });

  // Lower / lateral pollen pot cluster (Y = 6.5 .. 9.0)
  const pollenSpecs: [number, number, number, boolean][] = [
    [2.1, 7.2, -2.2, false],
    [1.0, 7.1, -3.1, false],
    [-0.4, 7.0, -3.5, false],
    [-1.8, 7.1, -3.0, false],
    [-3.1, 7.3, -1.9, false],
    [-3.8, 7.5, -0.5, false],
    [-3.6, 8.6, -1.4, false],
    [2.8, 7.3, -0.9, true],
    [1.8, 7.0, 0.4, true],
    [0.6, 6.9, 1.5, false],
    [-0.7, 6.9, 1.8, false],
    [-2.0, 7.0, 1.6, false],
    [-3.2, 7.2, 1.0, false],
    [1.4, 8.2, -2.8, false],
    [-0.9, 8.1, -3.8, false],
    [-2.6, 8.3, -2.9, false],
  ];

  pollenSpecs.forEach(([x, y, z, isOpen], idx) => {
    const rx = 0.42 + rng() * 0.12;
    const ry = 0.55 + rng() * 0.15;
    const { wall, fill } = makePotGeometry(rx, ry, isOpen, 1400 + idx * 19);
    const tiltX = (rng() - 0.5) * 0.24;
    const tiltZ = (rng() - 0.5) * 0.24;
    wall.rotateX(tiltX);
    wall.rotateZ(tiltZ);
    wall.translate(x, y, z);
    pollenWallGeos.push(wall);
    if (fill) {
      fill.rotateX(tiltX);
      fill.rotateZ(tiltZ);
      fill.translate(x, y, z);
      pollenFillGeos.push(fill);
    }
    if (isOpen) potPoints.push(new THREE.Vector3(x, y + ry * 0.9, z));
  });

  const honeyGroup = new THREE.Group();
  const honeyWallMesh = new THREE.Mesh(safeMerge(honeyWallGeos), mats.honeyPot);
  honeyWallMesh.castShadow = true;
  honeyWallMesh.receiveShadow = true;
  honeyGroup.add(honeyWallMesh);
  if (honeyFillGeos.length > 0) {
    const honeyFillMesh = new THREE.Mesh(safeMerge(honeyFillGeos), mats.liquidHoney);
    honeyGroup.add(honeyFillMesh);
  }
  tagStructure(honeyGroup, 'potes_mel');

  const pollenGroup = new THREE.Group();
  const pollenWallMesh = new THREE.Mesh(safeMerge(pollenWallGeos), mats.pollenPot);
  pollenWallMesh.castShadow = true;
  pollenWallMesh.receiveShadow = true;
  pollenGroup.add(pollenWallMesh);
  if (pollenFillGeos.length > 0) {
    const pollenFillMesh = new THREE.Mesh(safeMerge(pollenFillGeos), mats.pollenMass);
    pollenGroup.add(pollenFillMesh);
  }
  tagStructure(pollenGroup, 'potes_polen');

  group.add(honeyGroup, pollenGroup);
  return { group, honeyRoots: [honeyGroup], pollenRoots: [pollenGroup], potPoints };
}

/**
 * Builds the iconic perforated cerumen entrance tube of Tetragonisca angustula:
 * - Thick-walled hollow flared tube (~5.8 mm inner aperture, ~3.3 cm projection)
 * - Perforated/fenestrated porous lacework collar on the outer third
 */
function buildEntranceTube(
  mats: NestMaterialLibrary,
  anchor: THREE.Vector3,
  normal: THREE.Vector3,
  quality: ResolvedQuality,
): { group: THREE.Group; tipWorld: THREE.Vector3; dirWorld: THREE.Vector3 } {
  const group = new THREE.Group();
  group.name = 'tubo';

  // Local frame: +Z along outward normal
  const dir = normal.clone().normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(up, dir).normalize();
  const orthoUp = new THREE.Vector3().crossVectors(dir, right).normalize();

  const tubeLen = 3.25;
  const rSteps = quality === 'baixa' ? 22 : 34;
  const lSteps = quality === 'baixa' ? 18 : 28;

  // Curve centerline slightly upward toward the mouth
  const centerAt = (t: number): THREE.Vector3 => {
    const p = anchor.clone().addScaledVector(dir, t * tubeLen);
    p.y += Math.pow(t, 1.7) * 0.55;
    return p;
  };

  // Solid base collar + main hollow tube with perforated outer lip
  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const innerRAt = (t: number, th: number): number => {
    const flare = Math.pow(Math.max(0, t - 0.58) / 0.42, 1.5) * 0.24;
    const wobble = Math.sin(th * 5 + t * 8) * 0.03;
    return 0.29 + flare + wobble; // ~5.8 mm inner diameter!
  };

  const outerRAt = (t: number, th: number): number => {
    const baseThick = 0.26 * (1 - t * 0.42);
    const rootCollar = Math.exp(-t * 4.5) * 0.42;
    const n = fbm3(Math.cos(th) * 2.0, t * 4.5, Math.sin(th) * 2.0, 3, SCENE_SEED + 1501);
    return innerRAt(t, th) + baseThick + rootCollar + (n - 0.5) * 0.14;
  };

  const addTubeWall = (isOuter: boolean) => {
    for (let il = 0; il <= lSteps; il++) {
      const t = il / lSteps;
      const c = centerAt(t);
      // Local tangent
      const cNext = centerAt(Math.min(1, t + 0.02));
      const cPrev = centerAt(Math.max(0, t - 0.02));
      const tang = cNext.sub(cPrev).normalize();
      const locRight = new THREE.Vector3().crossVectors(up, tang).normalize();
      const locUp = new THREE.Vector3().crossVectors(tang, locRight).normalize();

      for (let ir = 0; ir <= rSteps; ir++) {
        const th = (ir / rSteps) * Math.PI * 2;
        const r = isOuter ? outerRAt(t, th) : innerRAt(t, th);
        const lipWave = t > 0.85 ? Math.sin(th * 6 + 1.1) * 0.12 * ((t - 0.85) / 0.15) : 0;
        const pt = c
          .clone()
          .addScaledVector(locRight, Math.cos(th) * r)
          .addScaledVector(locUp, Math.sin(th) * r)
          .addScaledVector(tang, lipWave);
        verts.push(pt.x, pt.y, pt.z);
        uvs.push(ir / rSteps, t * 1.6);
      }
    }
  };

  const cols = rSteps + 1;
  const wallVerts = (lSteps + 1) * cols;
  addTubeWall(true);
  addTubeWall(false);

  // Outer & inner triangles, skipping small fenestration pores near the outer third (0.55 < t < 0.92)
  const isPore = (il: number, ir: number): boolean => {
    const t = il / lSteps;
    if (t < 0.54 || t > 0.91) return false;
    const th = (ir / rSteps) * Math.PI * 2;
    const poreField = fbm3(Math.cos(th) * 3.8, t * 7.5, Math.sin(th) * 3.8, 2, SCENE_SEED + 1619);
    return poreField > 0.68;
  };

  for (let il = 0; il < lSteps; il++) {
    for (let ir = 0; ir < rSteps; ir++) {
      if (isPore(il, ir)) continue;
      const a = il * cols + ir;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);

      const ia = wallVerts + a;
      const ib = wallVerts + b;
      const ic = wallVerts + c;
      const id = wallVerts + d;
      indices.push(ia, id, ib, ia, ic, id);
    }
  }

  // Stitch flared mouth rim & base rim
  for (let ir = 0; ir < rSteps; ir++) {
    const o0 = lSteps * cols + ir;
    const o1 = o0 + 1;
    const i0 = wallVerts + o0;
    const i1 = wallVerts + o1;
    indices.push(o0, i0, o1, o1, i0, i1);
  }

  const tubeGeo = new THREE.BufferGeometry();
  tubeGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  tubeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  tubeGeo.setIndex(indices);
  tubeGeo.computeVertexNormals();

  // Add organic cerumen collar ribs / perforated lace droplets around the outer lip
  const rng = createRng(SCENE_SEED + 1666);
  const collarGeos: THREE.BufferGeometry[] = [tubeGeo];
  const tipPos = centerAt(0.95);
  const tipDir = centerAt(1.0).sub(centerAt(0.85)).normalize();
  const tipRight = new THREE.Vector3().crossVectors(up, tipDir).normalize();
  const tipUp = new THREE.Vector3().crossVectors(tipDir, tipRight).normalize();

  for (let i = 0; i < 16; i++) {
    const t = 0.48 + rng() * 0.45;
    const th = rng() * Math.PI * 2;
    const c = centerAt(t);
    const r = outerRAt(t, th) + 0.02;
    const bead = new THREE.IcosahedronGeometry(0.08 + rng() * 0.06, 1);
    bead.scale(1.2, 0.7, 1.0);
    const pos = c
      .clone()
      .addScaledVector(right, Math.cos(th) * r * 0.85)
      .addScaledVector(orthoUp, Math.sin(th) * r * 0.85);
    bead.translate(pos.x, pos.y, pos.z);
    collarGeos.push(bead);
  }

  // Dark inner shadow tunnel plug slightly inside bark so you never see through to emptiness
  const tunnelCap = new THREE.CircleGeometry(0.32, 16);
  tunnelCap.lookAt(dir);
  tunnelCap.translate(anchor.x - dir.x * 0.3, anchor.y - dir.y * 0.3, anchor.z - dir.z * 0.3);

  const tubeMesh = new THREE.Mesh(safeMerge(collarGeos), mats.entranceTube);
  tubeMesh.castShadow = true;
  tubeMesh.receiveShadow = true;
  group.add(tubeMesh);

  const plugMat = mats.batumen;
  const plugMesh = new THREE.Mesh(tunnelCap, plugMat);
  group.add(plugMesh);

  // Subtle rim position reference
  void tipRight;
  void tipUp;

  return {
    group,
    tipWorld: tipPos,
    dirWorld: tipDir,
  };
}

/**
 * Builds articulated Tetragonisca angustula bee body + left/right wings geometries
 * at true anatomical scale (~4.8 mm = 0.48 cm length).
 */
function buildBeeGeometries(): {
  body: THREE.BufferGeometry;
  wingLeft: THREE.BufferGeometry;
  wingRight: THREE.BufferGeometry;
} {
  // Bee faces +Z, center near thorax
  const parts: { geo: THREE.BufferGeometry; color: [number, number, number] }[] = [];

  // Head (dark brownish-black)
  const head = new THREE.SphereGeometry(0.065, 10, 8);
  head.scale(1.05, 0.92, 0.82);
  head.translate(0, 0.015, 0.165);
  parts.push({ geo: head, color: [0.13, 0.10, 0.08] });

  // Compound eyes (subtle glossy dark)
  for (const s of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.026, 7, 6);
    eye.scale(0.6, 1.2, 0.9);
    eye.translate(s * 0.056, 0.02, 0.175);
    parts.push({ geo: eye, color: [0.06, 0.05, 0.05] });

    // Antenna
    const antCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.02, 0.03, 0.21),
      new THREE.Vector3(s * 0.045, 0.06, 0.26),
      new THREE.Vector3(s * 0.07, 0.04, 0.30),
    ]);
    const ant = new THREE.TubeGeometry(antCurve, 4, 0.007, 4, false);
    parts.push({ geo: ant, color: [0.18, 0.13, 0.08] });
  }

  // Thorax (dark amber-brown with golden pubescence)
  const thorax = new THREE.SphereGeometry(0.088, 12, 10);
  thorax.scale(0.95, 0.92, 1.15);
  thorax.translate(0, 0.015, 0.03);
  parts.push({ geo: thorax, color: [0.18, 0.13, 0.08] });

  // Gaster / Abdomen (characteristic slender golden-amber with dark dorsal bands)
  const gaster = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.001, -0.14),
      new THREE.Vector2(0.048, -0.10),
      new THREE.Vector2(0.078, -0.02),
      new THREE.Vector2(0.072, 0.06),
      new THREE.Vector2(0.038, 0.11),
      new THREE.Vector2(0.001, 0.12),
    ],
    12,
  );
  gaster.rotateX(Math.PI * 0.5);
  gaster.translate(0, -0.005, -0.16);
  // Assign golden-amber + dark dorsal tergite bands per vertex
  const gNonIdx = gaster.toNonIndexed();
  gaster.dispose();
  const gPos = gNonIdx.attributes.position;
  const gCols = new Float32Array(gPos.count * 3);
  for (let i = 0; i < gPos.count; i++) {
    const z = gPos.getZ(i);
    const y = gPos.getY(i);
    const band = Math.sin((z + 0.16) * 58) > 0.35 && y > -0.02;
    if (band) {
      gCols[i * 3] = 0.24;
      gCols[i * 3 + 1] = 0.15;
      gCols[i * 3 + 2] = 0.06;
    } else {
      gCols[i * 3] = 0.88;
      gCols[i * 3 + 1] = 0.62;
      gCols[i * 3 + 2] = 0.16;
    }
  }
  gNonIdx.setAttribute('color', new THREE.BufferAttribute(gCols, 3));

  // 6 slender legs (3 pairs)
  for (const s of [-1, 1]) {
    const legSpecs = [
      [0.09, -0.03, 0.11],
      [0.03, -0.04, 0.13],
      [-0.04, -0.05, 0.15],
    ];
    legSpecs.forEach(([z0, y0, spread]) => {
      const legCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.04, y0, z0),
        new THREE.Vector3(s * spread, y0 - 0.04, z0 - 0.02),
        new THREE.Vector3(s * (spread + 0.03), y0 - 0.11, z0 - 0.05),
      ]);
      const leg = new THREE.TubeGeometry(legCurve, 4, 0.008, 4, false);
      parts.push({ geo: leg, color: [0.32, 0.22, 0.10] });
    });
  }

  // Colorize non-gaster parts and merge
  const coloredParts: THREE.BufferGeometry[] = [gNonIdx];
  for (const p of parts) {
    const g = ensureNonIndexedOrCompatible(p.geo);
    p.geo.dispose();
    const count = g.attributes.position.count;
    const cols = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      cols[i * 3] = p.color[0];
      cols[i * 3 + 1] = p.color[1];
      cols[i * 3 + 2] = p.color[2];
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    coloredParts.push(g);
  }
  const body = mergeGeometries(coloredParts, false);
  coloredParts.forEach((g) => g.dispose());

  // Wing shape (pointed teardrop membrane pivoted at thorax attachment)
  const makeWing = (side: -1 | 1): THREE.BufferGeometry => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(side * 0.06, 0.04, side * 0.19, 0.06, side * 0.26, 0.01);
    shape.bezierCurveTo(side * 0.28, -0.02, side * 0.18, -0.06, side * 0.05, -0.03);
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape, 8);
    geo.rotateX(-Math.PI * 0.5);
    geo.computeVertexNormals();
    return geo;
  };

  return {
    body,
    wingLeft: makeWing(-1),
    wingRight: makeWing(1),
  };
}

/**
 * Builds the museum plinth (dark honed slate disc + brass cm inlay ring + contact shadow plane)
 * and distant forest silhouette layers for atmospheric depth.
 */
function buildPlinthAndBackdrop(
  mats: NestMaterialLibrary,
): { plinthGroup: THREE.Group; backdropGroup: THREE.Group; disposeExtra: () => void } {
  const plinthGroup = new THREE.Group();
  plinthGroup.name = 'plinth';

  // Beveled slate turntable disc (top flush at Y = 0.0)
  const baseProfile = [
    new THREE.Vector2(0.001, -1.6),
    new THREE.Vector2(14.8, -1.6),
    new THREE.Vector2(15.0, -1.35),
    new THREE.Vector2(14.6, -0.15),
    new THREE.Vector2(14.35, 0.0),
    new THREE.Vector2(0.001, 0.0),
  ];
  const baseGeo = new THREE.LatheGeometry(baseProfile, 64);
  baseGeo.computeVertexNormals();
  const baseMesh = new THREE.Mesh(baseGeo, mats.plinth);
  baseMesh.receiveShadow = true;
  plinthGroup.add(baseMesh);

  // Brass inlay ring near rim
  const ringGeo = new THREE.RingGeometry(13.85, 14.0, 64);
  ringGeo.rotateX(-Math.PI * 0.5);
  ringGeo.translate(0, 0.01, 0);
  const ringMesh = new THREE.Mesh(ringGeo, mats.plinthBrass);
  ringMesh.receiveShadow = true;
  plinthGroup.add(ringMesh);

  // Soft radial contact shadow directly beneath the trunk on the plinth
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const sctx = shadowCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(128, 128, 18, 128, 128, 122);
  grad.addColorStop(0, 'rgba(6, 7, 5, 0.72)');
  grad.addColorStop(0.55, 'rgba(6, 7, 5, 0.42)');
  grad.addColorStop(1, 'rgba(6, 7, 5, 0.0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 256, 256);

  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), shadowMat);
  shadowPlane.rotation.x = -Math.PI * 0.5;
  shadowPlane.position.y = 0.018;
  shadowPlane.userData.noAO = true;
  plinthGroup.add(shadowPlane);

  // Distant forest silhouette layers (blurred/fog-blended background depth)
  const backdropGroup = new THREE.Group();
  backdropGroup.name = 'backdrop';
  backdropGroup.userData.noAO = true;

  const rng = createRng(SCENE_SEED + 1901);
  const bgMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#192218'),
    roughness: 0.98,
    metalness: 0.0,
  });
  const bgFoliageMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1f2b1c'),
    roughness: 0.96,
    metalness: 0.0,
  });

  const bgTrunks: THREE.BufferGeometry[] = [];
  const bgCrowns: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + rng() * 0.25;
    const dist = 46 + rng() * 34;
    const tx = Math.cos(ang) * dist;
    const tz = Math.sin(ang) * dist;
    const th = 42 + rng() * 26;
    const tr = 1.1 + rng() * 1.6;
    const trunk = new THREE.CylinderGeometry(tr * 0.72, tr * 1.15, th, 8);
    trunk.translate(tx, th * 0.35 - 6, tz);
    bgTrunks.push(trunk);

    const crown = new THREE.DodecahedronGeometry(4.5 + rng() * 4.0, 1);
    crown.scale(1.4, 0.85, 1.4);
    crown.translate(tx, th * 0.72 - 6, tz);
    bgCrowns.push(crown);
  }
  const bgTrunkMesh = new THREE.Mesh(safeMerge(bgTrunks), bgMat);
  const bgCrownMesh = new THREE.Mesh(safeMerge(bgCrowns), bgFoliageMat);
  bgTrunkMesh.userData.noAO = true;
  bgCrownMesh.userData.noAO = true;
  backdropGroup.add(bgTrunkMesh, bgCrownMesh);

  return {
    plinthGroup,
    backdropGroup,
    disposeExtra: () => {
      shadowTex.dispose();
      shadowMat.dispose();
      bgMat.dispose();
      bgFoliageMat.dispose();
    },
  };
}

export function buildNestModel(
  mats: NestMaterialLibrary,
  quality: ResolvedQuality,
): NestModelHandle {
  const root = new THREE.Group();
  root.name = 'cidade-de-cera';

  const { group: troncoGroup, entranceAnchor, entranceNormal } = buildCutawayTrunk(mats, quality);
  tagStructure(troncoGroup, 'tronco');

  const batumeGroup = buildBatumen(mats, quality);
  tagStructure(batumeGroup, 'batume');

  const involucroGroup = buildInvolucrum(mats, quality);
  tagStructure(involucroGroup, 'involucro');

  const { group: favosGroup, walkPoints } = buildHorizontalBroodCombs(mats, quality);
  tagStructure(favosGroup, 'favos');

  const {
    group: potesGroup,
    honeyRoots,
    pollenRoots,
    potPoints,
  } = buildFoodPots(mats, quality);

  const {
    group: tuboGroup,
    tipWorld: entranceTipWorld,
    dirWorld: entranceDirWorld,
  } = buildEntranceTube(mats, entranceAnchor, entranceNormal, quality);
  tagStructure(tuboGroup, 'tubo');

  const { plinthGroup, backdropGroup, disposeExtra } = buildPlinthAndBackdrop(mats);

  // Bees (InstancedMesh with hovering guards, standing guards, comb workers, pot tenders, foragers)
  const abelhasGroup = new THREE.Group();
  abelhasGroup.name = 'abelhas';

  const { body: beeBodyGeo, wingLeft: wingLeftGeo, wingRight: wingRightGeo } = buildBeeGeometries();
  const rng = createRng(SCENE_SEED + 2025);
  const beeAgents: BeeAgent[] = [];

  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(up, entranceDirWorld).normalize();
  const orthoUp = new THREE.Vector3().crossVectors(entranceDirWorld, right).normalize();
  const tubeRotY = Math.atan2(entranceDirWorld.x, entranceDirWorld.z);

  // 1. Hovering guards (8): characteristic stationary hover flanking the entrance corridor!
  for (let i = 0; i < 8; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2);
    const basePos = entranceTipWorld
      .clone()
      .addScaledVector(entranceDirWorld, 0.75 + row * 0.48)
      .addScaledVector(right, side * (0.65 + (row % 2) * 0.35))
      .addScaledVector(orthoUp, (rng() - 0.45) * 0.6);
    beeAgents.push({
      role: 'hover_guard',
      basePos,
      baseRotY: tubeRotY + (side > 0 ? -0.45 : 0.45),
      phase: rng() * Math.PI * 2,
      speed: 2.2 + rng() * 1.0,
      radius: 0.14 + rng() * 0.08,
      orbitCenter: basePos.clone(),
      scale: 1.02 + rng() * 0.08, // Guards slightly larger
    });
  }

  // 2. Standing guards perched on the perforated entrance tube rim (6)
  for (let i = 0; i < 6; i++) {
    const th = (i / 6) * Math.PI * 2 + 0.3;
    const basePos = entranceTipWorld
      .clone()
      .addScaledVector(entranceDirWorld, -0.22 - (i % 2) * 0.25)
      .addScaledVector(right, Math.cos(th) * 0.56)
      .addScaledVector(orthoUp, Math.sin(th) * 0.56);
    beeAgents.push({
      role: 'standing_guard',
      basePos,
      baseRotY: tubeRotY + (rng() - 0.5) * 0.7,
      phase: rng() * Math.PI * 2,
      speed: 1.4 + rng() * 0.8,
      radius: 0.03,
      orbitCenter: basePos.clone(),
      scale: 1.0 + rng() * 0.06,
    });
  }

  // 3. Workers tending horizontal brood combs (14)
  for (let i = 0; i < 14; i++) {
    const anchor =
      walkPoints[i % Math.max(1, walkPoints.length)] ??
      new THREE.Vector3(0.8, 12.2, 0.8);
    beeAgents.push({
      role: 'worker_comb',
      basePos: anchor.clone(),
      baseRotY: rng() * Math.PI * 2,
      phase: rng() * Math.PI * 2,
      speed: 0.45 + rng() * 0.35,
      radius: 0.22 + rng() * 0.16,
      orbitCenter: anchor.clone(),
      scale: 0.92 + rng() * 0.08,
    });
  }

  // 4. Workers tending honey & pollen pots (10)
  for (let i = 0; i < 10; i++) {
    const anchor =
      potPoints[i % Math.max(1, potPoints.length)] ??
      new THREE.Vector3(-0.5, 16.5, 0.5);
    beeAgents.push({
      role: 'worker_pot',
      basePos: anchor.clone(),
      baseRotY: rng() * Math.PI * 2,
      phase: rng() * Math.PI * 2,
      speed: 0.38 + rng() * 0.3,
      radius: 0.2 + rng() * 0.14,
      orbitCenter: anchor.clone(),
      scale: 0.90 + rng() * 0.08,
    });
  }

  // 5. Gentle foragers arriving/departing outside entrance (6)
  for (let i = 0; i < 6; i++) {
    const basePos = entranceTipWorld
      .clone()
      .addScaledVector(entranceDirWorld, 1.8 + rng() * 3.0)
      .addScaledVector(right, (rng() - 0.5) * 2.4)
      .addScaledVector(orthoUp, (rng() - 0.4) * 1.8);
    beeAgents.push({
      role: 'forager',
      basePos,
      baseRotY: tubeRotY + Math.PI,
      phase: rng() * Math.PI * 2,
      speed: 0.95 + rng() * 0.55,
      radius: 0.8 + rng() * 0.7,
      orbitCenter: entranceTipWorld.clone().addScaledVector(entranceDirWorld, 2.5),
      scale: 0.94 + rng() * 0.06,
    });
  }

  const beeCount = beeAgents.length;
  const beeBodyInstanced = new THREE.InstancedMesh(beeBodyGeo, mats.beeBody, beeCount);
  const beeWingLeftInstanced = new THREE.InstancedMesh(wingLeftGeo, mats.beeWing, beeCount);
  const beeWingRightInstanced = new THREE.InstancedMesh(wingRightGeo, mats.beeWing, beeCount);

  beeBodyInstanced.castShadow = quality !== 'baixa';
  beeBodyInstanced.frustumCulled = false;
  beeWingLeftInstanced.frustumCulled = false;
  beeWingRightInstanced.frustumCulled = false;
  beeWingLeftInstanced.userData.noAO = true;
  beeWingRightInstanced.userData.noAO = true;

  abelhasGroup.add(beeBodyInstanced, beeWingLeftInstanced, beeWingRightInstanced);
  tagStructure(abelhasGroup, 'abelhas');

  root.add(
    backdropGroup,
    plinthGroup,
    troncoGroup,
    batumeGroup,
    potesGroup,
    involucroGroup,
    favosGroup,
    tuboGroup,
    abelhasGroup,
  );

  // Collect pickable meshes
  const pickables: THREE.Object3D[] = [];
  [troncoGroup, batumeGroup, potesGroup, involucroGroup, favosGroup, tuboGroup, abelhasGroup].forEach(
    (g) => {
      g.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          pickables.push(obj);
        }
      });
    },
  );

  // Compute approximate triangle count
  let triangles = 0;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      const geo = mesh.geometry;
      const triCount = geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
      if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
        triangles += triCount * (mesh as THREE.InstancedMesh).count;
      } else {
        triangles += triCount;
      }
    }
  });

  const structureRoots: Record<StructureId, THREE.Object3D[]> = {
    tubo: [tuboGroup],
    favos: [favosGroup],
    involucro: [involucroGroup],
    potes_mel: honeyRoots,
    potes_polen: pollenRoots,
    batume: [batumeGroup],
    tronco: [troncoGroup],
    abelhas: [abelhasGroup],
  };

  return {
    root,
    groups: {
      tronco: troncoGroup,
      batume: batumeGroup,
      involucro: involucroGroup,
      favos: favosGroup,
      potes: potesGroup,
      tubo: tuboGroup,
      abelhas: abelhasGroup,
      plinth: plinthGroup,
      backdrop: backdropGroup,
    },
    structureRoots,
    pickables,
    beeBodyInstanced,
    beeWingLeftInstanced,
    beeWingRightInstanced,
    beeAgents,
    entranceTipWorld,
    entranceDirWorld,
    stats: {
      triangles: Math.round(triangles),
      beeCount,
    },
    dispose: () => {
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry) {
          mesh.geometry.dispose();
        }
      });
      disposeExtra();
    },
  };
}
