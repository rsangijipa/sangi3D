import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * Creates a rounded box with consistent chamfered edges and meter-scaled UVs.
 */
export function createRoundedBox(
  w: number,
  h: number,
  d: number,
  segments = 3,
  radius = 0.025,
): THREE.BufferGeometry {
  const safeR = Math.min(radius, w * 0.45, h * 0.45, d * 0.45);
  const geom = new RoundedBoxGeometry(w, h, d, segments, safeR);
  return geom;
}

/**
 * Generates an organic tapered tube along a 3D curve with variable radius.
 */
export function createTaperedTube(
  curve: THREE.Curve<THREE.Vector3>,
  tubularSegments: number,
  radialSegments: number,
  radiusFn: (t: number) => number,
  closedEnds = false,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const vertex = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, P);
    const r = radiusFn(t);
    const normal = frames.normals[i];
    const binormal = frames.binormals[i];

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);

      N.x = cos * normal.x + sin * binormal.x;
      N.y = cos * normal.y + sin * binormal.y;
      N.z = cos * normal.z + sin * binormal.z;
      N.normalize();

      vertex.x = P.x + r * N.x;
      vertex.y = P.y + r * N.y;
      vertex.z = P.z + r * N.z;

      positions.push(vertex.x, vertex.y, vertex.z);
      normals.push(N.x, N.y, N.z);
      uvs.push(j / radialSegments, t);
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

  if (closedEnds) {
    // End cap
    const endCenterIdx = positions.length / 3;
    const endPt = curve.getPointAt(1);
    const endTan = curve.getTangentAt(1);
    positions.push(endPt.x, endPt.y, endPt.z);
    normals.push(endTan.x, endTan.y, endTan.z);
    uvs.push(0.5, 1);
    const ringStart = tubularSegments * (radialSegments + 1);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(ringStart + j, endCenterIdx, ringStart + j + 1);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  return geom;
}

/**
 * Creates a LatheGeometry with optional radial pleating or ribbing displacement
 * (ideal for pleated lampshades, ribbed ceramic vases, paper lanterns, and cushions).
 */
export function createLatheRadial(
  profile: Array<[number, number]>,
  segments = 40,
  pleatCount = 0,
  pleatDepth = 0,
): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geom = new THREE.LatheGeometry(pts, segments);

  if (pleatCount > 0 && pleatDepth !== 0) {
    const pos = geom.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const radius = Math.hypot(x, z);
      if (radius > 0.002) {
        const angle = Math.atan2(z, x);
        const wave = Math.sin(angle * pleatCount) * pleatDepth;
        const scale = (radius + wave) / radius;
        pos.setXYZ(i, x * scale, y, z * scale);
      }
    }
    pos.needsUpdate = true;
    geom.computeVertexNormals();
  }

  return geom;
}

/**
 * Anchors a soft radial contact shadow decal beneath furniture or fixtures.
 * Marked with userData.noAO so AO passes never darken it artificially.
 */
export function createContactShadow(
  texture: THREE.Texture,
  width: number,
  depth: number,
  opacity = 0.5,
): THREE.Mesh {
  const geom = new THREE.PlaneGeometry(width, depth);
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
  mesh.position.y = 0.004;
  mesh.renderOrder = 1;
  mesh.userData.noAO = true;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * Recursively applies shadow flags and optional interaction metadata.
 */
export function markShadowed(
  obj: THREE.Object3D,
  cast = true,
  receive = true,
): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

export function tagInteractive(
  obj: THREE.Object3D,
  actionType: string,
  targetId: string,
  label: string,
): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.userData.interactive = { actionType, targetId, label };
    }
  });
}
