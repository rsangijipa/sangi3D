import * as THREE from 'three';

/**
 * Builds an organically tapered, gnarled tubular mesh along a CatmullRomCurve3.
 * Computes smooth Frenet frames, metric-consistent UV coordinates, and organic bark cross-section irregularity.
 */
export function createTaperedTube(
  curve: THREE.CatmullRomCurve3,
  options: {
    tubularSegments: number;
    radialSegments: number;
    radiusStart: number;
    radiusEnd: number;
    bumpAmplitude?: number;
    seed?: number;
    capEnd?: boolean;
  }
): THREE.BufferGeometry {
  const {
    tubularSegments,
    radialSegments,
    radiusStart,
    radiusEnd,
    bumpAmplitude = 0.08,
    seed = 1,
    capEnd = true,
  } = options;

  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const curveLength = curve.getLength();

  const ringCount = tubularSegments + 1;
  const vertsPerRing = radialSegments + 1;
  const totalVerts = ringCount * vertsPerRing + (capEnd ? 1 : 0);

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices: number[] = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  const vertex = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, P);
    N.copy(frames.normals[i]);
    B.copy(frames.binormals[i]);

    // Natural woody taper with slight knot swells along the stem
    const baseRadius = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t, 0.85));
    const knotSwell =
      1 +
      Math.sin(t * 17.0 + seed * 3.1) * 0.055 +
      Math.sin(t * 37.0 + seed * 7.4) * 0.025;

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Subtle bark fluting / organic cross-section irregularity
      const radialBump =
        1 +
        bumpAmplitude *
          (Math.sin(theta * 3 + t * 9 + seed) * 0.55 +
            Math.cos(theta * 5 - t * 14 + seed * 2.1) * 0.45);

      const r = baseRadius * knotSwell * radialBump;

      normal.set(
        cosT * N.x + sinT * B.x,
        cosT * N.y + sinT * B.y,
        cosT * N.z + sinT * B.z
      ).normalize();

      vertex.copy(P).addScaledVector(normal, r);

      const idx = i * vertsPerRing + j;
      positions[idx * 3] = vertex.x;
      positions[idx * 3 + 1] = vertex.y;
      positions[idx * 3 + 2] = vertex.z;

      normals[idx * 3] = normal.x;
      normals[idx * 3 + 1] = normal.y;
      normals[idx * 3 + 2] = normal.z;

      // Metric UV along branch length so bark grain density stays uniform
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = t * curveLength * 2.4;
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * vertsPerRing + j;
      const b = (i + 1) * vertsPerRing + j;
      const c = (i + 1) * vertsPerRing + (j + 1);
      const d = i * vertsPerRing + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  if (capEnd) {
    const tipIndex = ringCount * vertsPerRing;
    const tipPos = curve.getPointAt(1);
    const tipTan = frames.tangents[tubularSegments];
    positions[tipIndex * 3] = tipPos.x + tipTan.x * radiusEnd * 0.5;
    positions[tipIndex * 3 + 1] = tipPos.y + tipTan.y * radiusEnd * 0.5;
    positions[tipIndex * 3 + 2] = tipPos.z + tipTan.z * radiusEnd * 0.5;
    normals[tipIndex * 3] = tipTan.x;
    normals[tipIndex * 3 + 1] = tipTan.y;
    normals[tipIndex * 3 + 2] = tipTan.z;
    uvs[tipIndex * 2] = 0.5;
    uvs[tipIndex * 2 + 1] = curveLength * 2.4;

    const lastRingStart = tubularSegments * vertsPerRing;
    for (let j = 0; j < radialSegments; j++) {
      indices.push(lastRingStart + j, tipIndex, lastRingStart + j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a real 3D curved, folded botanical leaf blade with a slender petiole.
 * Pivoted at the base of the petiole (0, 0, 0) growing along +Y so instancing attaches cleanly to twigs.
 */
export function createBotanicalLeafGeometry(
  length = 0.24,
  maxWidth = 0.095
): THREE.BufferGeometry {
  const segL = 10;
  const segW = 4; // -2..+2 across width so midrib has a crisp V-fold
  const cols = segW + 1;
  const rows = segL + 1;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r <= segL; r++) {
    const v = r / segL; // 0 = petiole base, 1 = pointed apex
    // Petiole transitions smoothly into lance-ovate leaf blade
    const petioleBlend = THREE.MathUtils.smoothstep(v, 0.05, 0.22);
    const silhouette =
      Math.sin(Math.pow(Math.max(0, (v - 0.08) / 0.92), 0.78) * Math.PI) *
      petioleBlend;
    const halfWidth = Math.max(0.0025, silhouette * maxWidth * 0.5);

    // Gentle downward botanical droop along length
    const droopZ = -Math.pow(v, 1.85) * length * 0.26 + Math.sin(v * Math.PI) * 0.012;
    const y = v * length;

    for (let c = 0; c <= segW; c++) {
      const u = c / segW; // 0..1
      const s = (u - 0.5) * 2; // -1..+1
      const x = s * halfWidth;

      // Subtle V-fold along midrib + slight edge cup
      const vFold = Math.abs(s) * halfWidth * 0.24;
      const edgeRipple = Math.sin(v * Math.PI * 3.0) * 0.0025 * Math.abs(s);
      const z = droopZ + vFold + edgeRipple;

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let r = 0; r < segL; r++) {
    for (let c = 0; c < segW; c++) {
      const a = r * cols + c;
      const b = (r + 1) * cols + c;
      const d = r * cols + (c + 1);
      const e = (r + 1) * cols + (c + 1);
      indices.push(a, b, d);
      indices.push(b, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an organic spring twig bud using LatheGeometry.
 */
export function createTwigBudGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.008, 0.004),
    new THREE.Vector2(0.011, 0.014),
    new THREE.Vector2(0.0085, 0.025),
    new THREE.Vector2(0.0035, 0.035),
    new THREE.Vector2(0.0, 0.041),
  ];
  const geo = new THREE.LatheGeometry(pts, 8);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a small, delicate silk attachment pad (piriform silk disc) anchoring web lines to bark.
 */
export function createSilkAnchorPadGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.018, 0.0),
    new THREE.Vector2(0.013, 0.003),
    new THREE.Vector2(0.006, 0.009),
    new THREE.Vector2(0.0025, 0.02),
    new THREE.Vector2(0.001, 0.028),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a curved grass blade for layered botanical meadow depth.
 */
export function createGrassBladeGeometry(height = 1.1, baseWidth = 0.036): THREE.BufferGeometry {
  const segs = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const w = baseWidth * (1 - Math.pow(t, 1.3)) * 0.5;
    const y = t * height;
    const bend = Math.pow(t, 2.0) * height * 0.24;
    positions.push(-w, y, bend);
    positions.push(w, y, bend);
    uvs.push(0, t);
    uvs.push(1, t);
  }

  for (let i = 0; i < segs; i++) {
    const k = i * 2;
    indices.push(k, k + 2, k + 1);
    indices.push(k + 1, k + 2, k + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
