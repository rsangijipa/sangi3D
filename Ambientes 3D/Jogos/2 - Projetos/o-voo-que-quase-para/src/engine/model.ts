import * as THREE from 'three';

/**
 * Creates a smooth tapered tube along a 3D Catmull-Rom curve.
 * Essential for branches, stems, curved hummingbird beak, roots, and ropes.
 */
export function createTaperedTubeGeometry(
  curve: THREE.Curve<THREE.Vector3>,
  tubularSegments: number,
  radialSegments: number,
  radiusFn: (t: number, angle: number) => number,
  closedEnds = true,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, P);
    N.copy(frames.normals[i]);
    B.copy(frames.binormals[i]);

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const angle = u * Math.PI * 2;
      const r = Math.max(0.0002, radiusFn(t, angle));
      const sin = Math.sin(angle);
      const cos = -Math.cos(angle);

      v.copy(P)
        .addScaledVector(N, cos * r)
        .addScaledVector(B, sin * r);

      positions.push(v.x, v.y, v.z);
      uvs.push(u, t);
    }
  }

  const ring = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * ring + j;
      const b = (i + 1) * ring + j;
      const c = (i + 1) * ring + (j + 1);
      const d = i * ring + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  if (closedEnds) {
    // Cap start
    const startCenterIdx = positions.length / 3;
    curve.getPointAt(0, P);
    positions.push(P.x, P.y, P.z);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(startCenterIdx, j + 1, j);
    }

    // Cap end
    const endCenterIdx = positions.length / 3;
    curve.getPointAt(1, P);
    positions.push(P.x, P.y, P.z);
    uvs.push(0.5, 1);
    const lastRing = tubularSegments * ring;
    for (let j = 0; j < radialSegments; j++) {
      indices.push(endCenterIdx, lastRing + j, lastRing + j + 1);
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
 * Creates a rounded chamfered box using ExtrudeGeometry with smooth bevels (never raw BoxGeometry).
 */
export function createRoundedBoxGeometry(
  width: number,
  height: number,
  depth: number,
  radius = 0.008,
  bevelSegments = 3,
): THREE.BufferGeometry {
  const r = Math.min(radius, width * 0.25, height * 0.25, depth * 0.25);
  const w = width - r * 2;
  const h = height - r * 2;
  const d = Math.max(0.001, depth - r * 2);

  const shape = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: true,
    bevelThickness: r,
    bevelSize: r,
    bevelSegments,
    curveSegments: 6,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a LatheGeometry with optional radial organic displacement (for pots, cups, bird torso).
 */
export function createSculptedLatheGeometry(
  profile: THREE.Vector2[],
  segments: number,
  radialModifier?: (u: number, v: number, x: number, y: number, z: number) => { scaleX?: number; scaleZ?: number; offsetY?: number },
): THREE.BufferGeometry {
  const geo = new THREE.LatheGeometry(profile, segments);
  if (radialModifier) {
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const u = uv ? uv.getX(i) : 0;
      const v = uv ? uv.getY(i) : 0;
      const mod = radialModifier(u, v, x, y, z);
      pos.setXYZ(
        i,
        x * (mod.scaleX ?? 1),
        y + (mod.offsetY ?? 0),
        z * (mod.scaleZ ?? 1),
      );
    }
    pos.needsUpdate = true;
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a curved, pointed organic flower petal (never a flattened sphere).
 */
export function createOrganicPetalGeometry(
  length: number,
  width: number,
  curl: number,
  cup: number,
): THREE.BufferGeometry {
  const segL = 10;
  const segW = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segL; i++) {
    const t = i / segL; // 0 base -> 1 pointed tip
    // Tapered teardrop width profile
    const wProfile = Math.sin(Math.pow(t, 0.72) * Math.PI) * width * 0.5;
    const y = t * length;
    const zCurl = Math.pow(t, 1.8) * curl;

    for (let j = 0; j <= segW; j++) {
      const s = (j / segW) * 2 - 1; // -1..1
      const x = s * wProfile;
      const zCup = (1 - s * s) * cup * Math.sin(t * Math.PI);
      positions.push(x, y, zCurl + zCup);
      uvs.push(j / segW, t);
    }
  }

  const row = segW + 1;
  for (let i = 0; i < segL; i++) {
    for (let j = 0; j < segW; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + (j + 1);
      const d = i * row + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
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
 * Creates a subtly arched leaf card plane for instanced tropical foliage.
 */
export function createCurvedLeafCardGeometry(width = 0.16, length = 0.28): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, length, 3, 5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) + length * 0.5; // pivot at base stem
    const t = y / length;
    const archZ = -Math.pow(t, 1.85) * length * 0.26 + Math.abs(x) * 0.12;
    pos.setXYZ(i, x, y, archZ);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a contact shadow decal plane anchored just above a surface.
 */
export function createContactShadowMesh(
  radius: number,
  texture: THREE.Texture,
  opacity = 0.55,
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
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
  mesh.userData.noAO = true;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}
