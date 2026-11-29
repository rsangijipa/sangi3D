import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Generates a continuous tapered organic tube along a 3D CatmullRom curve.
 * Supports variable radius, organic bark/root fluting, and metric UV mapping.
 */
export function taperedTube(
  points: THREE.Vector3[],
  radiusFn: (t: number) => number,
  tubularSegments = 28,
  radialSegments = 10,
  fluteAmp = 0.0,
  fluteFreq = 5,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const length = curve.getLength();

  const vertCount = (tubularSegments + 1) * (radialSegments + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  const v = new THREE.Vector3();

  let ptr = 0;
  let uvPtr = 0;

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, P);
    N.copy(frames.normals[i]);
    B.copy(frames.binormals[i]);
    const baseR = Math.max(0.004, radiusFn(t));
    // Root fluting strongest near base (t near 0)
    const rootFlare = fluteAmp > 0 ? Math.pow(1 - t, 2.2) * fluteAmp : 0;

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      const flute = rootFlare > 0 ? 1 + Math.sin(theta * fluteFreq) * rootFlare : 1;
      const r = baseR * flute;

      const nx = cos * N.x + sin * B.x;
      const ny = cos * N.y + sin * B.y;
      const nz = cos * N.z + sin * B.z;

      v.set(P.x + r * nx, P.y + r * ny, P.z + r * nz);
      positions[ptr] = v.x;
      positions[ptr + 1] = v.y;
      positions[ptr + 2] = v.z;

      normals[ptr] = nx;
      normals[ptr + 1] = ny;
      normals[ptr + 2] = nz;
      ptr += 3;

      uvs[uvPtr] = u * Math.max(1, Math.round(baseR * 6));
      uvs[uvPtr + 1] = t * Math.max(1, length * 0.45);
      uvPtr += 2;
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * (radialSegments + 1) + j;
      const b = (i + 1) * (radialSegments + 1) + j;
      const c = (i + 1) * (radialSegments + 1) + (j + 1);
      const d = i * (radialSegments + 1) + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Displaces a lathe or sphere geometry radially for organic moss pillows, rocks, and pseudobulbs.
 */
export function displaceRadial(
  geom: THREE.BufferGeometry,
  amp: number,
  freqX: number,
  freqY: number,
  freqZ: number,
  seed = 1,
): THREE.BufferGeometry {
  const pos = geom.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n =
      Math.sin(v.x * freqX + seed) *
      Math.cos(v.y * freqY + seed * 1.7) *
      Math.sin(v.z * freqZ + seed * 2.3);
    const n2 = Math.cos((v.x + v.z) * freqX * 1.9 + seed * 3.1) * 0.45;
    const scale = 1 + (n + n2) * amp;
    v.multiplyScalar(scale);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

/**
 * Chamfered architectural timber plank or beam with metric box-projected UVs.
 */
export function createRoundedPlank(
  width: number,
  height: number,
  depth: number,
  radius = 0.018,
  segments = 2,
): THREE.BufferGeometry {
  const geom = new RoundedBoxGeometry(width, height, depth, segments, Math.min(radius, height * 0.4));
  boxUV(geom, 0.85);
  return geom;
}

/**
 * Metric box UV projection so wood planks, beams, and stonework maintain consistent texel density.
 */
export function boxUV(geom: THREE.BufferGeometry, metersPerTile = 1.0): void {
  const pos = geom.attributes.position;
  const norm = geom.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  const inv = 1 / metersPerTile;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));

    if (ay >= ax && ay >= az) {
      uvs[i * 2] = x * inv;
      uvs[i * 2 + 1] = z * inv;
    } else if (ax >= ay && ax >= az) {
      uvs[i * 2] = z * inv;
      uvs[i * 2 + 1] = y * inv;
    } else {
      uvs[i * 2] = x * inv;
      uvs[i * 2 + 1] = y * inv;
    }
  }
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/**
 * Builds an authentic channeled bromeliad strap leaf (U-shaped trough that funnels water into the tank)
 * with graceful outward arch, pointed apex, and vertex colors for base-to-tip botanical gradients.
 */
export function createChanneledLeafGeometry(options: {
  length: number;
  width: number;
  archHeight: number;
  droopTip: number;
  channelDepth: number;
  baseColor: THREE.Color;
  midColor: THREE.Color;
  tipColor: THREE.Color;
  lengthSegs?: number;
  widthSegs?: number;
}): THREE.BufferGeometry {
  const {
    length,
    width,
    archHeight,
    droopTip,
    channelDepth,
    baseColor,
    midColor,
    tipColor,
    lengthSegs = 14,
    widthSegs = 6,
  } = options;

  const vertCount = (lengthSegs + 1) * (widthSegs + 1);
  const positions = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];
  const tmpColor = new THREE.Color();

  let p = 0;
  let u = 0;

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs; // 0 = tank sheath base, 1 = pointed tip
    // Broad cupping sheath at base, slight waist, wide strap, tapering to acute point
    const widthProfile =
      t < 0.22
        ? 0.85 + 0.25 * Math.sin((t / 0.22) * Math.PI * 0.5)
        : Math.sin(Math.pow(1 - (t - 0.22) / 0.78, 0.65) * Math.PI * 0.5) * 1.05;
    const halfW = width * 0.5 * Math.max(0.015, widthProfile);

    // Centerline arch rising out of rosette then cascading gracefully
    const zDist = length * Math.pow(t, 0.94);
    const yArch = Math.sin(t * Math.PI * 0.88) * archHeight - Math.pow(t, 2.6) * droopTip;

    // Color blend: tank sheath (baseColor) -> mid blade (midColor) -> vivid tip/bract (tipColor)
    if (t < 0.45) {
      tmpColor.lerpColors(baseColor, midColor, t / 0.45);
    } else {
      tmpColor.lerpColors(midColor, tipColor, (t - 0.45) / 0.55);
    }

    // Channel trough is deeper near the base to form the watertight rosette cup
    const trough = channelDepth * (1 - t * 0.65);

    for (let j = 0; j <= widthSegs; j++) {
      const s = j / widthSegs; // 0..1 across width
      const side = (s - 0.5) * 2; // -1..1
      const x = side * halfW;
      // U-shaped channel raises margins relative to midrib
      const yCross = side * side * trough;

      positions[p] = x;
      positions[p + 1] = yArch + yCross;
      positions[p + 2] = zDist;

      // Subtle margin darkening/highlight
      const edgeTint = 0.92 + Math.abs(side) * 0.12;
      colors[p] = Math.min(1, tmpColor.r * edgeTint);
      colors[p + 1] = Math.min(1, tmpColor.g * edgeTint);
      colors[p + 2] = Math.min(1, tmpColor.b * edgeTint);
      p += 3;

      uvs[u] = s;
      uvs[u + 1] = t;
      u += 2;
    }
  }

  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < widthSegs; j++) {
      const a = i * (widthSegs + 1) + j;
      const b = (i + 1) * (widthSegs + 1) + j;
      const c = (i + 1) * (widthSegs + 1) + (j + 1);
      const d = i * (widthSegs + 1) + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Curved teardrop petal geometry for orchids and bromeliad bracts — never flat spheres!
 */
export function createSculptedPetalGeometry(
  length: number,
  width: number,
  cupDepth = 0.012,
  ruffle = 0.0,
): THREE.BufferGeometry {
  const lSegs = 10;
  const wSegs = 6;
  const count = (lSegs + 1) * (wSegs + 1);
  const pos = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const indices: number[] = [];

  let p = 0;
  let u = 0;
  for (let i = 0; i <= lSegs; i++) {
    const t = i / lSegs;
    const wEnv = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const halfW = width * 0.5 * Math.max(0.02, wEnv);
    const z = t * length;
    const archY = Math.sin(t * Math.PI) * cupDepth * 1.4 - t * t * cupDepth * 0.8;

    for (let j = 0; j <= wSegs; j++) {
      const s = j / wSegs;
      const side = (s - 0.5) * 2;
      const x = side * halfW;
      const cup = (1 - side * side) * -cupDepth * wEnv;
      const frill = ruffle > 0 ? Math.sin(t * 22 + side * 6) * ruffle * Math.abs(side) * t : 0;

      pos[p] = x;
      pos[p + 1] = archY + cup + frill;
      pos[p + 2] = z;
      p += 3;

      uvs[u] = s;
      uvs[u + 1] = t;
      u += 2;
    }
  }

  for (let i = 0; i < lSegs; i++) {
    for (let j = 0; j < wSegs; j++) {
      const a = i * (wSegs + 1) + j;
      const b = (i + 1) * (wSegs + 1) + j;
      const c = (i + 1) * (wSegs + 1) + (j + 1);
      const d = i * (wSegs + 1) + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Curved fern frond card geometry (for instancing with alpha-tested pinnate texture & wind shader).
 */
export function createArchedFrondGeometry(length = 1.15, width = 0.52, arch = 0.34): THREE.BufferGeometry {
  const segL = 8;
  const segW = 2;
  const count = (segL + 1) * (segW + 1);
  const pos = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const idx: number[] = [];

  let p = 0;
  let u = 0;
  for (let i = 0; i <= segL; i++) {
    const t = i / segL;
    const z = t * length;
    const y = Math.sin(t * Math.PI * 0.85) * arch - Math.pow(t, 2.2) * arch * 0.85;
    for (let j = 0; j <= segW; j++) {
      const s = j / segW;
      const side = (s - 0.5) * 2;
      const x = side * width * 0.5;
      const vFold = Math.abs(side) * 0.04 * (1 - t * 0.5);
      pos[p] = x;
      pos[p + 1] = y + vFold;
      pos[p + 2] = z;
      p += 3;

      uvs[u] = s;
      uvs[u + 1] = t;
      u += 2;
    }
  }

  for (let i = 0; i < segL; i++) {
    for (let j = 0; j < segW; j++) {
      const a = i * (segW + 1) + j;
      const b = (i + 1) * (segW + 1) + j;
      const c = (i + 1) * (segW + 1) + (j + 1);
      const d = i * (segW + 1) + (j + 1);
      idx.push(a, b, d);
      idx.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(idx);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Merges static geometries sharing the same material to keep draw calls well under budget.
 */
export function mergeStatic(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = geometries.map((g) => {
    const nonIndexed = g.index ? g.toNonIndexed() : g.clone();
    if (!nonIndexed.attributes.normal) nonIndexed.computeVertexNormals();
    if (!nonIndexed.attributes.uv) {
      const count = nonIndexed.attributes.position.count;
      nonIndexed.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return nonIndexed;
  });
  const merged = BufferGeometryUtils.mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  if (!merged) {
    throw new Error('Failed to merge static geometries');
  }
  return merged;
}

/**
 * Contact shadow decal plane anchored slightly above surface (no Z-fighting, userData.noAO).
 */
export function createContactShadow(
  texture: THREE.Texture,
  radius: number,
  opacity = 0.52,
): THREE.Mesh {
  const geom = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geom.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.userData.noAO = true;
  mesh.renderOrder = 1;
  return mesh;
}
