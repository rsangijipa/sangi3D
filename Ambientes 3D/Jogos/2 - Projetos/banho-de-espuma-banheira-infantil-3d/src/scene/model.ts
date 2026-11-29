import * as THREE from 'three';

/**
 * Exact shared mathematical specification of the cozy freestanding children's bathtub.
 * Used identically by the ceramic tub geometry, the water wave heightfield,
 * the foam clusters, and floating toy collision boundaries so nothing ever clips.
 */
export const TUB_SPEC = {
  floorY: 0.0,
  innerBottomY: 0.14,
  rimTopY: 0.86,
  minWaterY: 0.23,
  maxWaterY: 0.76,
  // Semi-axes of the oval interior at bottom vs. rim
  bottomRx: 0.92,
  bottomRz: 0.56,
  topRx: 1.18,
  topRz: 0.72,
  wallThickness: 0.085,
  rimRollRadius: 0.068,
  // Faucet nozzle drop point inside the tub
  faucetDropX: -0.88,
  faucetDropZ: 0.0,
  faucetSpoutY: 1.07,
} as const;

/**
 * Returns the oval interior semi-axes (rx, rz) at any world height y inside the tub.
 */
export function getTubInnerRadiiAtY(y: number): { rx: number; rz: number } {
  const t = THREE.MathUtils.clamp(
    (y - TUB_SPEC.innerBottomY) / (TUB_SPEC.rimTopY - TUB_SPEC.innerBottomY),
    0,
    1,
  );
  // Smooth ergonomic curved basin profile (wider as it goes up)
  const curve = Math.pow(t, 0.58);
  return {
    rx: THREE.MathUtils.lerp(TUB_SPEC.bottomRx, TUB_SPEC.topRx, curve),
    rz: THREE.MathUtils.lerp(TUB_SPEC.bottomRz, TUB_SPEC.topRz, curve),
  };
}

/**
 * Converts normalized water level (0..1) into world Y height.
 */
export function waterLevelToY(level: number): number {
  return THREE.MathUtils.lerp(TUB_SPEC.minWaterY, TUB_SPEC.maxWaterY, THREE.MathUtils.clamp(level, 0, 1));
}

/**
 * Builds a tapered organic tube along a 3D CatmullRomCurve3 (spouts, tails, stems, handles).
 */
export function createTaperedTube(
  points: THREE.Vector3[],
  radiusFn: (t: number) => number,
  tubularSegments = 28,
  radialSegments = 16,
  capEnds = true,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const p = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, p);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = Math.max(0.001, radiusFn(t));

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const cos = Math.cos(v);
      const sin = Math.sin(v);
      n.set(
        cos * N.x + sin * B.x,
        cos * N.y + sin * B.y,
        cos * N.z + sin * B.z,
      ).normalize();

      positions.push(p.x + r * n.x, p.y + r * n.y, p.z + r * n.z);
      normals.push(n.x, n.y, n.z);
      uvs.push(j / radialSegments, t);
    }
  }

  const ring = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * ring + j;
      const b = (i + 1) * ring + j;
      const c = (i + 1) * ring + j + 1;
      const d = i * ring + j + 1;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  if (capEnds) {
    // Start cap
    const startCenterIdx = positions.length / 3;
    const p0 = curve.getPointAt(0);
    const t0 = frames.tangents[0].clone().negate();
    positions.push(p0.x, p0.y, p0.z);
    normals.push(t0.x, t0.y, t0.z);
    uvs.push(0.5, 0.5);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(startCenterIdx, j + 1, j);
    }

    // End cap
    const endCenterIdx = positions.length / 3;
    const p1 = curve.getPointAt(1);
    const t1 = frames.tangents[tubularSegments];
    positions.push(p1.x, p1.y, p1.z);
    normals.push(t1.x, t1.y, t1.z);
    uvs.push(0.5, 0.5);
    const base = tubularSegments * ring;
    for (let j = 0; j < radialSegments; j++) {
      indices.push(endCenterIdx, base + j, base + j + 1);
    }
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
 * Creates a rounded chamfered box geometry using ExtrudeGeometry for cozy furniture/props.
 */
export function createRoundedBox(
  width: number,
  height: number,
  depth: number,
  radius = 0.03,
  bevelSegments = 4,
): THREE.BufferGeometry {
  const r = Math.min(radius, width * 0.45, height * 0.45, depth * 0.45);
  const w = width - r * 2;
  const h = height - r * 2;
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -h / 2);
  shape.lineTo(w / 2, -h / 2);
  shape.quadraticCurveTo(w / 2 + r, -h / 2, w / 2 + r, -h / 2 + r);
  shape.lineTo(w / 2 + r, h / 2 - r);
  shape.quadraticCurveTo(w / 2 + r, h / 2, w / 2, h / 2);
  shape.lineTo(-w / 2, h / 2);
  shape.quadraticCurveTo(-w / 2 - r, h / 2, -w / 2 - r, h / 2 - r);
  shape.lineTo(-w / 2 - r, -h / 2 + r);
  shape.quadraticCurveTo(-w / 2 - r, -h / 2, -w / 2, -h / 2);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.002, depth - r * 2),
    bevelEnabled: true,
    bevelThickness: r,
    bevelSize: r * 0.5,
    bevelSegments,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

/**
 * Builds the oval freestanding glazed ceramic bathtub shell directly from TUB_SPEC,
 * with smooth curved inner basin, rolled ergonomic rim, outer contoured skirt, and recessed base.
 */
export function createBathtubGeometry(radialSegments = 72): THREE.BufferGeometry {
  // Profile points [scaleFactor (relative to topRx/topRz), worldY]
  // Goes from inner center bottom -> inner wall -> rolled top rim -> outer wall -> outer base -> bottom center
  const profile: Array<[number, number]> = [];

  // Inner bottom floor (gently dished toward center drain)
  profile.push([0.001, TUB_SPEC.innerBottomY - 0.015]);
  profile.push([0.32, TUB_SPEC.innerBottomY - 0.01]);
  profile.push([0.62, TUB_SPEC.innerBottomY - 0.002]);

  // Curved inner wall matching getTubInnerRadiiAtY()
  const wallSteps = 14;
  for (let i = 0; i <= wallSteps; i++) {
    const t = i / wallSteps;
    const y = THREE.MathUtils.lerp(TUB_SPEC.innerBottomY, TUB_SPEC.rimTopY, t);
    const curve = Math.pow(t, 0.58);
    const scale = THREE.MathUtils.lerp(TUB_SPEC.bottomRx / TUB_SPEC.topRx, 1.0, curve);
    profile.push([scale, y]);
  }

  // Ergonomic thick rolled rim
  const rimSteps = 9;
  const rimCenterScale = 1.0 + TUB_SPEC.rimRollRadius / TUB_SPEC.topRx;
  const rimCenterY = TUB_SPEC.rimTopY - 0.006;
  for (let i = 1; i <= rimSteps; i++) {
    const a = Math.PI - (i / rimSteps) * Math.PI * 1.15;
    const rxOffset = Math.cos(a) * (TUB_SPEC.rimRollRadius / TUB_SPEC.topRx);
    const yOffset = Math.sin(a) * TUB_SPEC.rimRollRadius * 0.92;
    profile.push([rimCenterScale + rxOffset, rimCenterY + yOffset]);
  }

  // Outer sleek curved porcelain skirt tapering gently toward the cozy pedestal base
  profile.push([1.05, 0.72]);
  profile.push([1.03, 0.54]);
  profile.push([0.97, 0.32]);
  profile.push([0.89, 0.14]);
  profile.push([0.85, 0.05]);
  profile.push([0.83, 0.008]);
  profile.push([0.001, 0.008]);

  const rings = profile.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rings; r++) {
    const [scale, y] = profile[r];
    const rx = scale * TUB_SPEC.topRx;
    const rz = scale * TUB_SPEC.topRz;
    const v = r / (rings - 1);

    for (let s = 0; s <= radialSegments; s++) {
      const u = s / radialSegments;
      const theta = u * Math.PI * 2;
      const x = Math.cos(theta) * rx;
      const z = Math.sin(theta) * rz;
      positions.push(x, y, z);
      uvs.push(u * 4, v * 2);
    }
  }

  const stride = radialSegments + 1;
  for (let r = 0; r < rings - 1; r++) {
    for (let s = 0; s < radialSegments; s++) {
      const a = r * stride + s;
      const b = (r + 1) * stride + s;
      const c = (r + 1) * stride + s + 1;
      const d = r * stride + s + 1;
      indices.push(a, d, b);
      indices.push(b, d, c);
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
 * Helper to create a radial organic displaced sphere/teardrop (ducks, whale, bubbles, pillows).
 */
export function createSculptedBody(
  radius: number,
  widthSegs: number,
  heightSegs: number,
  deform: (v: THREE.Vector3, u: number, phi: number) => void,
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, widthSegs, heightSegs);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    deform(v, uv.getX(i), uv.getY(i));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}
