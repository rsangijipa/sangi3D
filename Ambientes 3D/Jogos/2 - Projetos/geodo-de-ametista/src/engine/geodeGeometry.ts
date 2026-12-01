import * as THREE from 'three';
import { fbm3D, SeededRandom } from './prng';
import type { SpecimenPreset } from '../types/mineralogy';

export interface CrystalInstanceRecord {
  position: THREE.Vector3;
  normal: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: THREE.Vector3;
  archetypeIndex: number;
  baseColor: THREE.Color;
  nucleationDelay: number; // 0..0.35 staggered growth
  sizeMm: number;
}

export interface AccessoryInstanceRecord {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: THREE.Vector3;
  kind: 'calcite' | 'goethite';
  sizeMm: number;
}

export interface GeodeProceduralData {
  shellGeometries: {
    basalt: THREE.BufferGeometry;
    celadonite: THREE.BufferGeometry;
    agate: THREE.BufferGeometry;
    chalcedony: THREE.BufferGeometry;
    milky_quartz: THREE.BufferGeometry;
  };
  crystalArchetypesHigh: THREE.BufferGeometry[];
  crystalArchetypesLow: THREE.BufferGeometry[];
  crystalInstances: CrystalInstanceRecord[];
  calciteGeometry: THREE.BufferGeometry;
  goethiteGeometry: THREE.BufferGeometry;
  accessoryInstances: AccessoryInstanceRecord[];
  dimensionsCm: {
    width: number;
    height: number;
    depth: number;
    massKg: number;
  };
  baseY: number;
}

/**
 * Evaluates the deterministic cathedral-geode organic surface radius
 * in local units (1 unit ≈ 15 cm).
 * Produces an authentic upright Brazilian/Uruguayan cathedral geode silhouette:
 * flat sawn basalt base, slightly tapered domed top, organic irregular flanks.
 */
function evalCathedralPoint(
  theta: number, // polar angle 0..PI (0 = top, PI = bottom)
  phi: number, // azimuth -PI..PI (0 = +Z front opening)
  radialScale: number,
  seed: number,
  aspectY: number,
  isOuterBasalt: boolean
): THREE.Vector3 {
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const dx = sinT * Math.sin(phi);
  const dy = cosT;
  const dz = sinT * Math.cos(phi);

  // Taper slightly toward top like a natural amethyst cathedral
  const topTaper = 1.0 - Math.max(0, dy) * 0.2;
  const baseBroaden = 1.0 + Math.max(0, -dy) * 0.14;

  // Multi-scale organic volcanic bubble deformation
  const nMacro = fbm3D(dx * 1.45, dy * 1.3, dz * 1.45, seed + 17, 3);
  const nMed = fbm3D(dx * 3.1, dy * 2.8, dz * 3.1, seed + 89, 3);
  const nFine = isOuterBasalt ? fbm3D(dx * 7.5, dy * 7.5, dz * 7.5, seed + 233, 2) : 0;

  // Basalt crust has slightly deeper irregular bumps & vesicular pits
  const deform =
    1.0 +
    nMacro * (isOuterBasalt ? 0.15 : 0.115) +
    nMed * (isOuterBasalt ? 0.055 : 0.032) +
    nFine * (isOuterBasalt ? 0.025 : 0.0);

  const rx = 0.72 * topTaper * baseBroaden * radialScale * deform;
  const ry = 0.86 * aspectY * radialScale * deform;
  const rz = 0.64 * topTaper * baseBroaden * radialScale * deform;

  let x = dx * rx;
  let y = dy * ry;
  let z = dz * rz;

  // Flat sawn basalt plinth base (matching reference photo ESP 7.4kg)
  const floorCut = isOuterBasalt ? -0.78 * aspectY : -0.62 * aspectY + (1.0 - radialScale) * 0.16;
  if (y < floorCut) {
    const excess = floorCut - y;
    y = floorCut - excess * 0.08;
    // Slightly widen base skirt on outer basalt so it sits solidly
    if (isOuterBasalt) {
      x *= 1.0 + Math.min(0.12, excess * 0.25);
      z *= 1.0 + Math.min(0.12, excess * 0.25);
    }
  }

  return new THREE.Vector3(x, y, z);
}

/**
 * Generates a watertight volumetric concentric shell with a natural open front cavity
 * and a crisp cross-sectional cut rim connecting outer and inner surfaces.
 *
 * UV convention:
 * - Outer & inner walls: metric-scaled planar/spherical UVs for seamless PBR tiling.
 * - Cross-section rim: U runs 0..1 across radial thickness (perfect for concentric agate bands!),
 *   V runs along the perimeter contour.
 */
function buildConcentricShell(params: {
  rOuter: number;
  rInner: number;
  seed: number;
  aspectY: number;
  isBasalt: boolean;
  isChalcedony?: boolean;
  isMilkyQuartz?: boolean;
  segU: number;
  segV: number;
  openingRadius: number; // angular opening radius on +Z face (radians)
}): THREE.BufferGeometry {
  const {
    rOuter,
    rInner,
    seed,
    aspectY,
    isBasalt,
    isChalcedony,
    isMilkyQuartz,
    segU,
    segV,
    openingRadius,
  } = params;

  // Parameterize the cavity around the +Z axis (the front viewing aperture)
  // alpha = angular distance from +Z axis: alpha in [openingAlpha(beta), PI]
  // beta = polar angle around the +Z opening in [0, 2*PI]
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const ringCount = segV + 1;
  const colCount = segU + 1;

  // Irregular organic rim contour (slight cathedral arch shape like reference photo)
  const rimAlphaAt = (beta: number): number => {
    const cosB = Math.cos(beta);
    const sinB = Math.sin(beta);
    // Cathedral arch: taller vertically, slightly flatter along the bottom lip
    const archFactor =
      1.0 +
      0.13 * Math.max(0, sinB) -
      0.16 * Math.max(0, -sinB) * (0.4 + 0.6 * Math.abs(sinB)) -
      0.06 * Math.abs(cosB);
    const organic =
      fbm3D(cosB * 1.8, sinB * 1.8, 0.5, seed + 511, 3) * 0.085;
    return THREE.MathUtils.clamp(openingRadius * archFactor + organic, 0.36, 1.18);
  };

  // Convert (alpha from +Z, beta around +Z) to standard (theta from +Y, phi from +Z)
  const dirFromAlphaBeta = (alpha: number, beta: number): [number, number] => {
    const sinA = Math.sin(alpha);
    const dz = Math.cos(alpha);
    const dx = sinA * Math.cos(beta);
    const dy = sinA * Math.sin(beta);
    const theta = Math.acos(THREE.MathUtils.clamp(dy, -1, 1));
    const phi = Math.atan2(dx, dz);
    return [theta, phi];
  };

  // Helper to evaluate a point on outer or inner surface
  const sampleSurface = (
    uFrac: number, // 0 at rim, 1 at back pole (-Z)
    beta: number,
    isOuter: boolean
  ): THREE.Vector3 => {
    const alphaMin = rimAlphaAt(beta);
    const alpha = THREE.MathUtils.lerp(alphaMin, Math.PI - 0.002, uFrac);
    const [theta, phi] = dirFromAlphaBeta(alpha, beta);
    let r = isOuter ? rOuter : rInner;

    // Subtle botryoidal mammillary bumps on inner chalcedony
    if (!isOuter && isChalcedony) {
      const bump = Math.abs(fbm3D(Math.sin(theta) * Math.sin(phi) * 7.0, Math.cos(theta) * 7.0, Math.sin(theta) * Math.cos(phi) * 7.0, seed + 777, 2));
      r -= bump * 0.018;
    }
    // Faceted palisade roughness on inner milky quartz
    if (!isOuter && isMilkyQuartz) {
      const bump = fbm3D(Math.sin(theta) * Math.sin(phi) * 9.0, Math.cos(theta) * 9.0, Math.sin(theta) * Math.cos(phi) * 9.0, seed + 881, 2);
      r -= bump * 0.022;
    }

    const pt = evalCathedralPoint(theta, phi, r, seed, aspectY, isOuter && isBasalt);

    // Flatten the front cut face slightly near the opening rim (uFrac < 0.08) so all concentric
    // bands lie flush along the sawn specimen face just like the photograph!
    if (uFrac < 0.06) {
      const blend = 1.0 - uFrac / 0.06;
      const cutPlaneZ = 0.36;
      pt.z = THREE.MathUtils.lerp(pt.z, Math.min(pt.z, cutPlaneZ), blend * 0.65);
    }

    return pt;
  };

  // 1) OUTER SURFACE GRID (vertex offset 0)
  const outerOffset = 0;
  for (let iv = 0; iv <= segV; iv++) {
    const uFrac = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const vFrac = iu / segU;
      const beta = vFrac * Math.PI * 2;
      const p = sampleSurface(uFrac, beta, true);
      positions.push(p.x, p.y, p.z);
      uvs.push(vFrac * 3.0, uFrac * 2.5);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = outerOffset + iv * colCount + iu;
      const b = a + 1;
      const c = a + colCount;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  // 2) INNER SURFACE GRID (reversed winding so normals point inward into the cavity)
  const innerOffset = ringCount * colCount;
  for (let iv = 0; iv <= segV; iv++) {
    const uFrac = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const vFrac = iu / segU;
      const beta = vFrac * Math.PI * 2;
      const p = sampleSurface(uFrac, beta, false);
      positions.push(p.x, p.y, p.z);
      uvs.push(vFrac * 3.0, uFrac * 2.5);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = innerOffset + iv * colCount + iu;
      const b = a + 1;
      const c = a + colCount;
      const d = c + 1;
      indices.push(a, d, b);
      indices.push(a, c, d);
    }
  }

  // 3) FRONT CUT RIM STRIP (connects outer uFrac=0 to inner uFrac=0 with sharp normals)
  // Duplicate vertices so the cut rim gets crisp flat/beveled normals instead of smooth-wrapping
  const rimSubdivs = 3; // slight bevel across cut rim
  const rimOffset = innerOffset + ringCount * colCount;
  for (let ir = 0; ir <= rimSubdivs; ir++) {
    const t = ir / rimSubdivs; // 0 = outer edge, 1 = inner edge
    for (let iu = 0; iu <= segU; iu++) {
      const vFrac = iu / segU;
      const beta = vFrac * Math.PI * 2;
      const pOut = sampleSurface(0, beta, true);
      const pIn = sampleSurface(0, beta, false);
      const p = new THREE.Vector3().lerpVectors(pOut, pIn, t);
      // Slight proud bevel in the middle of the polished cut band
      p.z += Math.sin(t * Math.PI) * 0.008;
      positions.push(p.x, p.y, p.z);
      // U = t (0..1 across radial band thickness -> drives concentric agate banding!), V = perimeter
      uvs.push(t, vFrac * 4.0);
    }
  }

  for (let ir = 0; ir < rimSubdivs; ir++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = rimOffset + ir * colCount + iu;
      const b = a + 1;
      const c = a + colCount;
      const d = c + 1;
      indices.push(a, d, b);
      indices.push(a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds a true 3D trigonal/hexagonal quartz crystal geometry (prism {10-10} +
 * rhombohedral r{10-11} & z{01-11} termination faces) with 4 natural habit archetypes
 * so instanced crystals never look like uniform primitive cones or cylinders.
 *
 * Pivot sits at y = 0 (crystal root) and extends along +Y up to y = 1.0 (tip).
 * UV.y maps 0 (root) -> 1 (tip) for optical absorption, color zoning & striations.
 */
function buildCrystalArchetype(
  archetype: number,
  highDetail: boolean
): THREE.BufferGeometry {
  // Asymmetric trigonal face distances (r faces vs z faces) per archetype
  const faceRadii = [
    [1.04, 0.94, 1.06, 0.92, 1.05, 0.95], // 0: Balanced classic hexagonal cathedral point
    [1.14, 0.84, 1.12, 0.86, 1.15, 0.85], // 1: Strong trigonal r-dominant rhombohedral point
    [0.98, 1.05, 0.88, 1.10, 0.96, 1.02], // 2: Elongated chisel / skewed termination
    [1.08, 0.98, 1.02, 0.90, 1.12, 0.92], // 3: Short broad druzy termination
  ][archetype % 4];

  const prismHeight = [0.64, 0.50, 0.72, 0.36][archetype % 4];
  const tipSkewX = [0.02, -0.05, 0.14, -0.03][archetype % 4];
  const tipSkewZ = [-0.02, 0.04, -0.08, 0.03][archetype % 4];
  const chiselWidth = archetype === 2 ? 0.14 : archetype === 1 ? 0.05 : 0.015;
  const baseRadius = [0.34, 0.38, 0.27, 0.44][archetype % 4];

  const prismRings = highDetail ? 4 : 1;
  const positions: number[] = [];
  const uvs: number[] = [];

  const pushTri = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    uva: [number, number],
    uvb: [number, number],
    uvc: [number, number]
  ) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    uvs.push(uva[0], uva[1], uvb[0], uvb[1], uvc[0], uvc[1]);
  };

  // Precompute ring vertices around the 6 hexagonal faces
  const rings: THREE.Vector3[][] = [];
  for (let r = 0; r <= prismRings; r++) {
    const t = r / prismRings;
    const y = t * prismHeight;
    // Subtle natural taper + micro-striation step on high detail
    const taper = 1.02 - t * 0.06 + (highDetail && r > 0 && r < prismRings ? Math.sin(r * 2.7) * 0.014 : 0);
    const ring: THREE.Vector3[] = [];
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + (archetype * 0.19);
      const rad = baseRadius * faceRadii[i] * taper;
      ring.push(new THREE.Vector3(Math.cos(angle) * rad, y, Math.sin(angle) * rad));
    }
    rings.push(ring);
  }

  // Build crisp non-indexed faces (flat per-face normals = real sharp mineral facet reflections!)
  // 1) Prism faces
  for (let r = 0; r < prismRings; r++) {
    const y0 = (r / prismRings) * prismHeight;
    const y1 = ((r + 1) / prismRings) * prismHeight;
    for (let i = 0; i < 6; i++) {
      const next = (i + 1) % 6;
      const v00 = rings[r][i];
      const v10 = rings[r][next];
      const v01 = rings[r + 1][i];
      const v11 = rings[r + 1][next];

      const u0 = i / 6;
      const u1 = (i + 1) / 6;
      pushTri(v00, v01, v11, [u0, y0], [u0, y1], [u1, y1]);
      pushTri(v00, v11, v10, [u0, y0], [u1, y1], [u1, y0]);
    }
  }

  // 2) Termination faces (rhombohedral pyramid with slight chisel ridge for realism)
  const topRing = rings[prismRings];
  const apexA = new THREE.Vector3(tipSkewX - chiselWidth, 1.0, tipSkewZ);
  const apexB = new THREE.Vector3(tipSkewX + chiselWidth, 0.985, tipSkewZ + chiselWidth * 0.35);

  for (let i = 0; i < 6; i++) {
    const next = (i + 1) % 6;
    const p0 = topRing[i];
    const p1 = topRing[next];
    // Alternate ridge vertices to create natural asymmetric r/z crystal tips
    const useA0 = i === 0 || i === 1 || i === 5;
    const useA1 = next === 0 || next === 1 || next === 5;
    const tip0 = useA0 ? apexA : apexB;
    const tip1 = useA1 ? apexA : apexB;
    const u0 = i / 6;
    const u1 = (i + 1) / 6;

    if (tip0 === tip1) {
      pushTri(p0, tip0, p1, [u0, prismHeight], [(u0 + u1) * 0.5, 1.0], [u1, prismHeight]);
    } else {
      // Quadrilateral rhombohedral face split cleanly across the chisel ridge
      pushTri(p0, tip0, tip1, [u0, prismHeight], [u0, 1.0], [u1, 1.0]);
      pushTri(p0, tip1, p1, [u0, prismHeight], [u1, 1.0], [u1, prismHeight]);
    }
  }

  // 3) Secondary minor bevel facet on high-detail archetypes (simulates s/x trigonal trapezohedron corner)
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds a true cleaved Calcite rhombohedron (acute/obtuse ~75°/105° interfacial angle)
 * for late-stage accessory mineral clusters inside the amethyst cavity.
 */
function buildCalciteRhombohedron(): THREE.BufferGeometry {
  // Basis vectors for a natural rhombohedral cell tilted along the trigonal c-axis
  const a = new THREE.Vector3(0.56, 0.36, 0.0);
  const b = new THREE.Vector3(-0.28, 0.36, 0.485);
  const c = new THREE.Vector3(-0.28, 0.36, -0.485);

  const verts = [
    new THREE.Vector3(0, 0, 0),
    a.clone(),
    b.clone(),
    c.clone(),
    a.clone().add(b),
    b.clone().add(c),
    c.clone().add(a),
    a.clone().add(b).add(c),
  ];

  // Center horizontally, keep bottom near y = 0
  const center = verts[7].clone().multiplyScalar(0.5);
  verts.forEach((v) => {
    v.x -= center.x;
    v.z -= center.z;
    v.y -= 0.1;
  });

  const faces: [number, number, number, number][] = [
    [0, 2, 4, 1],
    [0, 3, 5, 2],
    [0, 1, 6, 3],
    [7, 4, 2, 5],
    [7, 5, 3, 6],
    [7, 6, 1, 4],
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  for (const [i0, i1, i2, i3] of faces) {
    const v0 = verts[i0];
    const v1 = verts[i1];
    const v2 = verts[i2];
    const v3 = verts[i3];
    positions.push(
      v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z,
      v0.x, v0.y, v0.z, v2.x, v2.y, v2.z, v3.x, v3.y, v3.z
    );
    uvs.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds a small radial spray of acicular Goethite needle inclusions.
 */
function buildGoethiteSpray(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const needles = 9;

  for (let n = 0; n < needles; n++) {
    const az = (n / needles) * Math.PI * 2 + (n % 2) * 0.25;
    const tilt = 0.2 + (n % 3) * 0.22;
    const len = 0.55 + ((n * 17) % 10) * 0.05;
    const w = 0.018;

    const dir = new THREE.Vector3(
      Math.sin(tilt) * Math.cos(az),
      Math.cos(tilt),
      Math.sin(tilt) * Math.sin(az)
    ).normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(w);
    const tip = dir.clone().multiplyScalar(len);

    const b0 = side.clone().negate();
    const b1 = side.clone();
    positions.push(b0.x, b0.y, b0.z, b1.x, b1.y, b1.z, tip.x, tip.y, tip.z);
    uvs.push(0, 0, 1, 0, 0.5, 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Samples radial crystal placements along the interior milky-quartz cavity surface,
 * respecting the front aperture and avoiding any artificial grid repetition.
 */
function generateCavityCrystals(
  seed: number,
  preset: SpecimenPreset,
  openingRadius: number,
  rCrystalBed: number,
  targetCount: number
): { crystals: CrystalInstanceRecord[]; accessories: AccessoryInstanceRecord[] } {
  const rng = new SeededRandom(seed + 9001);
  const aspectY = preset.cavityAspect;

  const rimAlphaAt = (beta: number): number => {
    const cosB = Math.cos(beta);
    const sinB = Math.sin(beta);
    const archFactor =
      1.0 +
      0.13 * Math.max(0, sinB) -
      0.16 * Math.max(0, -sinB) * (0.4 + 0.6 * Math.abs(sinB)) -
      0.06 * Math.abs(cosB);
    const organic = fbm3D(cosB * 1.8, sinB * 1.8, 0.5, seed + 511, 3) * 0.085;
    return THREE.MathUtils.clamp(openingRadius * archFactor + organic, 0.36, 1.18);
  };

  const crystals: CrystalInstanceRecord[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  // Generate candidate points using a Fibonacci sphere in the cavity frame, filtered by aperture
  const totalCandidates = Math.round(targetCount * 1.48);
  for (let i = 0; i < totalCandidates && crystals.length < targetCount; i++) {
    const t = (i + 0.5) / totalCandidates;
    // cosAlpha in [-1, 1], where +1 is +Z (aperture) and -1 is -Z (back of cavity)
    const cosA = 1.0 - 2.0 * t;
    const alpha = Math.acos(THREE.MathUtils.clamp(cosA, -1, 1));
    const beta = (i * goldenAngle + rng.range(-0.14, 0.14)) % (Math.PI * 2);
    const alphaMin = rimAlphaAt(beta);

    // Keep crystals strictly inside the cavity and along the inner rim collar
    if (alpha < alphaMin + 0.04) continue;

    // Add organic jitter so there is zero Fibonacci spiral pattern visible
    const jAlpha = THREE.MathUtils.clamp(alpha + rng.range(-0.045, 0.045), alphaMin + 0.03, Math.PI - 0.03);
    const jBeta = beta + rng.range(-0.09, 0.09);

    const sinA = Math.sin(jAlpha);
    const dz = Math.cos(jAlpha);
    const dx = sinA * Math.cos(jBeta);
    const dy = sinA * Math.sin(jBeta);
    const theta = Math.acos(THREE.MathUtils.clamp(dy, -1, 1));
    const phi = Math.atan2(dx, dz);

    const pos = evalCathedralPoint(theta, phi, rCrystalBed, seed, aspectY, false);

    // Estimate true inward surface normal via finite differences on the cavity surface
    const eps = 0.035;
    const pT = evalCathedralPoint(Math.min(Math.PI - 0.01, theta + eps), phi, rCrystalBed, seed, aspectY, false);
    const pP = evalCathedralPoint(theta, phi + eps, rCrystalBed, seed, aspectY, false);
    const tangentT = pT.sub(pos);
    const tangentP = pP.sub(pos);
    const inwardNormal = new THREE.Vector3().crossVectors(tangentP, tangentT).normalize();

    // Ensure normal points inward toward cavity centroid (0, 0.05, -0.05)
    const toCenter = new THREE.Vector3(0, 0.04, -0.04).sub(pos).normalize();
    if (inwardNormal.dot(toCenter) < 0.25) {
      inwardNormal.lerp(toCenter, 0.72).normalize();
    } else {
      inwardNormal.lerp(toCenter, 0.28).normalize();
    }

    // Organic tilt perturbation (±16 deg) for natural competitive growth angles
    const tiltAxis = new THREE.Vector3(rng.signedTriangular(), rng.signedTriangular(), rng.signedTriangular());
    if (tiltAxis.lengthSq() > 0.001) {
      tiltAxis.normalize();
      inwardNormal.applyAxisAngle(tiltAxis, rng.range(-0.28, 0.28)).normalize();
    }

    // Embed root slightly into the milky quartz bed so zero crystals ever float
    const rootedPos = pos.clone().addScaledVector(inwardNormal, -0.035);

    // Size gradation: finer dense druzy near the front rim, dramatic large cathedral points in the lower basin & rear wall!
    const rimDist = THREE.MathUtils.clamp((jAlpha - alphaMin) / 0.55, 0, 1);
    const basinBoost = dy < -0.25 ? 1.24 : 1.0;
    const clusterNoise = fbm3D(pos.x * 3.8, pos.y * 3.8, pos.z * 3.8, seed + 1337, 2) * 0.5 + 0.5;

    const isHeroPoint = rimDist > 0.22 && rng.next() < 0.14;
    const heightScale =
      (0.085 + rimDist * 0.095 + clusterNoise * 0.075) *
      basinBoost *
      (isHeroPoint ? rng.range(1.28, 1.68) : rng.range(0.74, 1.18));
    const widthScale = heightScale * rng.range(0.72, 1.12);

    const quat = new THREE.Quaternion().setFromUnitVectors(up, inwardNormal);
    const spin = new THREE.Quaternion().setFromAxisAngle(up, rng.range(0, Math.PI * 2));
    quat.multiply(spin);

    // Archetype selection weighted by zone (shorter druzy at rim, taller hexagonal points inside)
    let archetypeIndex = 0;
    const roll = rng.next();
    if (rimDist < 0.25) {
      archetypeIndex = roll < 0.55 ? 3 : roll < 0.8 ? 1 : 0;
    } else if (isHeroPoint) {
      archetypeIndex = roll < 0.45 ? 0 : roll < 0.8 ? 2 : 1;
    } else {
      archetypeIndex = Math.floor(roll * 4) % 4;
    }

    // Natural per-crystal amethyst color zoning (deeper royal purple inside cavity, slightly paler lilac at outer rim)
    const hue = 0.765 + preset.violetHueShift + rng.range(-0.025, 0.022);
    const sat = THREE.MathUtils.clamp(0.52 + rimDist * 0.30 + clusterNoise * 0.12 + rng.range(-0.08, 0.08), 0.36, 0.94);
    const light = THREE.MathUtils.clamp(0.52 - rimDist * 0.20 + rng.range(-0.07, 0.09), 0.22, 0.66);
    const baseColor = new THREE.Color().setHSL(((hue % 1) + 1) % 1, sat, light);

    crystals.push({
      position: rootedPos,
      normal: inwardNormal,
      quaternion: quat,
      scale: new THREE.Vector3(widthScale, heightScale, widthScale * rng.range(0.92, 1.08)),
      archetypeIndex,
      baseColor,
      nucleationDelay: rng.range(0, 0.34),
      sizeMm: Math.round(heightScale * 150 * 10) / 10,
    });
  }

  // Generate late-stage accessory minerals: Calcite amber rhombohedra (2-3 clusters) + Goethite needle sprays
  const accessories: AccessoryInstanceRecord[] = [];
  const clusterCount = preset.id === 'calcite_paragenesis' ? 4 : 3;
  const interiorCrystals = crystals.filter((c) => c.position.z < 0.14 && c.position.y > -0.62);

  if (interiorCrystals.length > 10) {
    for (let cl = 0; cl < clusterCount; cl++) {
      const anchor = interiorCrystals[Math.floor(rng.next() * interiorCrystals.length)];
      const clusterSize = preset.id === 'calcite_paragenesis' ? rng.int(4, 7) : rng.int(3, 5);

      for (let k = 0; k < clusterSize; k++) {
        const offset = new THREE.Vector3(
          rng.signedTriangular() * 0.085,
          rng.signedTriangular() * 0.085,
          rng.signedTriangular() * 0.065
        );
        const pos = anchor.position
          .clone()
          .addScaledVector(anchor.normal, anchor.scale.y * 0.55)
          .add(offset);

        const q = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(rng.range(0, Math.PI * 2), rng.range(0, Math.PI * 2), rng.range(0, Math.PI * 2))
        );
        const s = rng.range(0.055, 0.115) * (k === 0 ? 1.3 : 0.85);
        accessories.push({
          position: pos,
          quaternion: q,
          scale: new THREE.Vector3(s, s * rng.range(0.85, 1.15), s),
          kind: 'calcite',
          sizeMm: Math.round(s * 150 * 10) / 10,
        });
      }
    }

    // Add 14 subtle Goethite needle sprays near crystal roots
    for (let g = 0; g < 14; g++) {
      const host = interiorCrystals[Math.floor(rng.next() * interiorCrystals.length)];
      const pos = host.position.clone().addScaledVector(host.normal, 0.02);
      const q = host.quaternion.clone();
      const s = rng.range(0.06, 0.11);
      accessories.push({
        position: pos,
        quaternion: q,
        scale: new THREE.Vector3(s, s, s),
        kind: 'goethite',
        sizeMm: Math.round(s * 110 * 10) / 10,
      });
    }
  }

  return { crystals, accessories };
}

/**
 * Master procedural generator for a complete deterministic Amethyst Geode specimen.
 */
export function buildGeodeProceduralData(
  seed: number,
  preset: SpecimenPreset,
  crystalCountTarget: number
): GeodeProceduralData {
  const aspectY = preset.cavityAspect;
  const openingRadius = 0.78;

  const segU = 56;
  const segV = 28;

  const basalt = buildConcentricShell({
    rOuter: 1.03,
    rInner: 0.90,
    seed,
    aspectY,
    isBasalt: true,
    segU,
    segV,
    openingRadius: openingRadius + 0.02,
  });

  const celadonite = buildConcentricShell({
    rOuter: 0.902,
    rInner: 0.855,
    seed,
    aspectY,
    isBasalt: false,
    segU: 48,
    segV: 24,
    openingRadius: openingRadius + 0.015,
  });

  const agate = buildConcentricShell({
    rOuter: 0.857,
    rInner: 0.775,
    seed,
    aspectY,
    isBasalt: false,
    segU: 48,
    segV: 24,
    openingRadius: openingRadius + 0.008,
  });

  const chalcedony = buildConcentricShell({
    rOuter: 0.777,
    rInner: 0.722,
    seed,
    aspectY,
    isBasalt: false,
    isChalcedony: true,
    segU: 44,
    segV: 22,
    openingRadius: openingRadius + 0.002,
  });

  const milky_quartz = buildConcentricShell({
    rOuter: 0.724,
    rInner: 0.672,
    seed,
    aspectY,
    isBasalt: false,
    isMilkyQuartz: true,
    segU: 40,
    segV: 20,
    openingRadius: openingRadius - 0.004,
  });

  const crystalArchetypesHigh = [0, 1, 2, 3].map((i) => buildCrystalArchetype(i, true));
  const crystalArchetypesLow = [0, 1, 2, 3].map((i) => buildCrystalArchetype(i, false));
  const calciteGeometry = buildCalciteRhombohedron();
  const goethiteGeometry = buildGoethiteSpray();

  const effectiveCount = Math.round(crystalCountTarget * preset.crystalDensity);
  const { crystals, accessories } = generateCavityCrystals(
    seed,
    preset,
    openingRadius,
    0.682,
    effectiveCount
  );

  // Measure real bounding box to ground specimen cleanly on museum pedestal
  basalt.computeBoundingBox();
  const bbox = basalt.boundingBox!;
  const size = new THREE.Vector3();
  bbox.getSize(size);
  const baseY = bbox.min.y;

  // Convert local units (1 unit ≈ 15 cm) to physical cm dimensions
  const cmScale = 15.2;
  const widthCm = Math.round(size.x * cmScale * 10) / 10;
  const heightCm = Math.round(size.y * cmScale * 10) / 10;
  const depthCm = Math.round(size.z * cmScale * 10) / 10;
  const massKg = Math.round(((widthCm * heightCm * depthCm) / 1380) * 10) / 10;

  return {
    shellGeometries: {
      basalt,
      celadonite,
      agate,
      chalcedony,
      milky_quartz,
    },
    crystalArchetypesHigh,
    crystalArchetypesLow,
    crystalInstances: crystals,
    calciteGeometry,
    goethiteGeometry,
    accessoryInstances: accessories,
    dimensionsCm: {
      width: widthCm,
      height: heightCm,
      depth: depthCm,
      massKg,
    },
    baseY,
  };
}
