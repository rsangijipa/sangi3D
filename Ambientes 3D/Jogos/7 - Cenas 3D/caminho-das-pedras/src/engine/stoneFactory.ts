import * as THREE from 'three';
import { ConvexHull } from 'three/addons/math/ConvexHull.js';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { createSeededRandom, generateSurfacePbr, type ProceduralPbrMaps } from './pbr.ts';
import type { StoneArchetype } from './types.ts';

export interface StoneAssetBundle {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  pbrMaps: ProceduralPbrMaps;
  /** Vertices centered around local center-of-mass (0,0,0) for CANNON.ConvexPolyhedron */
  hullVertices: THREE.Vector3[];
  /** Outward-facing face index lists for CANNON.ConvexPolyhedron */
  hullFaces: number[][];
  /** Computed bounding box in local COM-centered space */
  boundingBox: THREE.Box3;
  /** Approximate stone mass in kg */
  massKg: number;
  /** Approximate support footprint radius on XZ plane */
  footprintRadius: number;
  dispose: () => void;
}

/**
 * 3D trigonometric pseudo-noise for smooth organic stone shaping
 */
function stoneField(x: number, y: number, z: number, seed: number): number {
  const s1 = seed * 0.137;
  const s2 = seed * 0.293;
  const a = Math.sin(x * 2.4 + s1) * Math.cos(z * 2.1 - s2);
  const b = Math.sin(y * 3.1 + z * 1.9 + s2) * 0.55;
  const c = Math.cos(x * 4.7 - y * 2.8 + s1) * 0.28;
  return (a + b + c) / 1.83;
}

/**
 * Generates a natural river stone with matching visual BufferGeometry and convex physics hull,
 * centered strictly at its geometric/mass centroid so rotation & balance behave accurately.
 */
export function buildStoneAsset(
  archetype: StoneArchetype,
  seed: number,
  anisotropy = 4,
): StoneAssetBundle {
  const rand = createSeededRandom(seed);
  const [rx, ry, rz] = archetype.radii;

  // Build candidate point cloud on a Fibonacci sphere for even, clean convex facets
  const pointCount = 96;
  const rawPoints: THREE.Vector3[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  const asymX = (rand() - 0.5) * archetype.asymmetry;
  const asymZ = (rand() - 0.5) * archetype.asymmetry;
  const tiltBias = (rand() - 0.5) * 0.08;

  for (let i = 0; i < pointCount; i++) {
    const t = i / (pointCount - 1);
    const y = 1 - 2 * t;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    const x = Math.cos(theta) * radiusAtY;
    const z = Math.sin(theta) * radiusAtY;

    // Flatten top and bottom gently so river stones can actually balance on one another
    const flatExp = 1.0 - archetype.flatness * 0.36;
    const signedY = Math.sign(y) * Math.pow(Math.abs(y), flatExp);

    const n = stoneField(x, y, z, seed);
    const facet = 1 + n * archetype.facetStrength;

    const px = (x + asymX * (1 - Math.abs(y))) * rx * facet;
    const py = signedY * ry * (1 + n * archetype.facetStrength * 0.45) + x * tiltBias * rx;
    const pz = (z + asymZ * (1 - Math.abs(y))) * rz * facet;

    rawPoints.push(new THREE.Vector3(px, py, pz));
  }

  // Compute exact 3D convex hull
  const hull = new ConvexHull().setFromPoints(rawPoints);

  // Extract unique hull vertices & outward faces
  const vertexMap = new Map<THREE.Vector3, number>();
  const hullVertices: THREE.Vector3[] = [];
  const hullFaces: number[][] = [];

  for (const face of hull.faces) {
    const faceIndices: number[] = [];
    let edge = face.edge;
    const startEdge = edge;
    let safety = 0;
    do {
      const pt = edge.head().point;
      let idx = vertexMap.get(pt);
      if (idx === undefined) {
        idx = hullVertices.length;
        vertexMap.set(pt, idx);
        hullVertices.push(pt.clone());
      }
      faceIndices.push(idx);
      edge = edge.next;
      safety++;
    } while (edge !== startEdge && safety < 64);

    if (faceIndices.length >= 3) {
      hullFaces.push(faceIndices);
    }
  }

  // Center vertices strictly at centroid (center of mass for uniform density)
  const centroid = new THREE.Vector3();
  for (const v of hullVertices) {
    centroid.add(v);
  }
  centroid.divideScalar(Math.max(1, hullVertices.length));

  for (const v of hullVertices) {
    v.sub(centroid);
  }

  // Build visual ConvexGeometry from centered hull points
  const visualGeometry = new ConvexGeometry(hullVertices);
  visualGeometry.computeVertexNormals();

  // Compute spherical/triplanar-like UVs so procedural stone strata wrap seamlessly
  const posAttr = visualGeometry.attributes.position;
  const normAttr = visualGeometry.attributes.normal;
  const uvs = new Float32Array(posAttr.count * 2);
  const invSpanX = 1 / Math.max(0.08, rx * 2.2);
  const invSpanY = 1 / Math.max(0.08, ry * 2.2);
  const invSpanZ = 1 / Math.max(0.08, rz * 2.2);

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    const nx = Math.abs(normAttr.getX(i));
    const ny = Math.abs(normAttr.getY(i));
    const nz = Math.abs(normAttr.getZ(i));

    let u = 0;
    let v = 0;
    if (ny >= nx && ny >= nz) {
      u = vx * invSpanX + 0.5;
      v = vz * invSpanZ + 0.5;
    } else if (nx >= nz) {
      u = vz * invSpanZ + 0.5;
      v = vy * invSpanY + 0.5;
    } else {
      u = vx * invSpanX + 0.5;
      v = vy * invSpanY + 0.5;
    }
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }
  visualGeometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  visualGeometry.computeBoundingBox();
  visualGeometry.computeBoundingSphere();

  const boundingBox = visualGeometry.boundingBox!.clone();
  const sizeVec = new THREE.Vector3();
  boundingBox.getSize(sizeVec);

  // Ellipsoid volume approximation -> realistic kg mass
  const approxVolumeDm3 = (4 / 3) * Math.PI * (sizeVec.x * 5) * (sizeVec.y * 5) * (sizeVec.z * 5) * 0.72;
  const massKg = Number(Math.max(0.28, approxVolumeDm3 * archetype.density).toFixed(2));
  const footprintRadius = Math.min(sizeVec.x, sizeVec.z) * 0.42;

  const pbrMaps = generateSurfacePbr({
    size: 512,
    seed,
    baseHex: archetype.baseColorHex,
    secondaryHex: archetype.veinColorHex,
    roughnessBase: archetype.roughness,
    roughnessSpread: 0.24,
    normalStrength: 2.2,
    pattern: archetype.id === 'laje_rio' || archetype.id === 'disco_xisto' ? 'slate' : 'stone_strata',
    anisotropy,
  });

  const material = new THREE.MeshStandardMaterial({
    map: pbrMaps.map,
    normalMap: pbrMaps.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: pbrMaps.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
    envMapIntensity: 0.75,
  });

  return {
    geometry: visualGeometry,
    material,
    pbrMaps,
    hullVertices,
    hullFaces,
    boundingBox,
    massKg,
    footprintRadius,
    dispose: () => {
      visualGeometry.dispose();
      material.dispose();
      pbrMaps.dispose();
    },
  };
}
