import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng, smoothstep } from './prng';
import { attachLeafDeformation, SharedLeafUniforms } from './deformShader';
import {
  createContactShadowTexture,
  createLeafUndersidePbr,
  createLeafUpperPbr,
  disposePbrMaps,
  ProceduralPbrMaps,
} from './pbr';
import { QualityTier, SCENE_SEED } from '../data/botanicalData';

export const LEAF_RADIUS = 0.90;
export const RIM_HEIGHT = 0.118;
export const NOTCH_ANGLES: [number, number] = [0.36, 0.36 + Math.PI - 0.14];

/**
 * Deterministic leaf boundary radius with natural organic asymmetry (~±3%).
 */
export function getLeafRadiusAtAngle(theta: number): number {
  const wobble =
    0.018 * Math.sin(theta * 3 + 0.4) +
    0.011 * Math.cos(theta * 5 - 0.9) +
    0.006 * Math.sin(theta * 8 + 1.7);
  return LEAF_RADIUS + wobble;
}

/**
 * Angular notch depth factor in [0, 1] where 1 = full upturned rim, 0 = dipped drainage notch.
 */
export function getRimNotchFactor(theta: number): number {
  let factor = 1.0;
  for (const nAngle of NOTCH_ANGLES) {
    let diff = Math.abs(Math.atan2(Math.sin(theta - nAngle), Math.cos(theta - nAngle)));
    const notchHalfWidth = 0.135;
    if (diff < notchHalfWidth) {
      const t = smoothstep(0.018, notchHalfWidth, diff);
      factor = Math.min(factor, 0.08 + 0.92 * t);
    }
  }
  return factor;
}

/**
 * Evaluates exact 3D position on the leaf's upper surface for normalized radius s in [0, 1.0]
 * and angle theta. Used to anchor ribs, spines, and droplets flush against the blade with zero gaps.
 */
export function evaluateLeafSurface(
  s: number,
  theta: number,
  isUpper: boolean
): { x: number; y: number; z: number; rimFactor: number } {
  const outerR = getLeafRadiusAtAngle(theta);
  const notchFactor = getRimNotchFactor(theta);
  const rimH = RIM_HEIGHT * notchFactor;

  // Basin ends around s = 0.90, then curves smoothly 90 degrees upward to rim lip at s = 1.0
  const rimStart = 0.89;
  const thickness = isUpper ? 0.0055 : -0.0042;
  const organicRipple =
    0.0038 * Math.sin(s * Math.PI * 3.0 + theta * 2.0) * smoothstep(0.1, 0.8, s) * (1 - smoothstep(0.85, 0.96, s));

  let r: number;
  let y: number;

  if (s <= rimStart) {
    const t = s / rimStart;
    r = outerR * (0.935 * t);
    // Gentle meniscus dish: slightly lower at center (0.006), subtle rise near rim transition
    const dish = 0.005 + 0.007 * Math.pow(t, 3.0);
    y = dish + organicRipple + thickness;
  } else {
    const u = (s - rimStart) / (1.0 - rimStart); // 0 -> 1 up the rim wall
    const angle = u * (Math.PI * 0.5);
    const filletR = outerR * (0.015 + 0.050 * notchFactor);
    const baseR = outerR * 0.935;
    r = baseR + Math.sin(angle) * filletR + (isUpper ? -0.0028 * u : 0.0028 * u);
    const filletH = (1 - Math.cos(angle)) * filletR;
    const wallRise = Math.max(0, rimH - filletR) * smoothstep(0.25, 1.0, u);
    y = 0.012 + filletH + wallRise + (isUpper ? 0.0035 : -0.0035) * (1 - u * 0.5);
  }

  return {
    x: Math.cos(theta) * r,
    y,
    z: Math.sin(theta) * r,
    rimFactor: smoothstep(rimStart, 1.0, s),
  };
}

/**
 * Builds a closed volumetric double-walled leaf shell (top lamina, upturned rim wall,
 * rolled outer lip, and bottom lamina) with vertex colors for natural margin tinting.
 */
function createVolumetricLeafGeometry(radialSegs: number, angularSegs: number): THREE.BufferGeometry {
  // Cross-section loop around the margin:
  // 0..radialSegs: upper surface from center (s=0) to rim lip top (s=1)
  // radialSegs+1: outer lip bevel
  // radialSegs+2..2*radialSegs+2: lower surface from rim outer wall (s=1) back to center (s=0)
  const ringCount = radialSegs * 2 + 3;
  const cols = angularSegs + 1;
  const vertCount = ringCount * cols;

  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);

  const upperColor = new THREE.Color('#ffffff');
  const rimTipColor = new THREE.Color('#c76452');
  const lowerColor = new THREE.Color('#ffffff');
  const tmpColor = new THREE.Color();

  for (let a = 0; a < cols; a++) {
    const theta = (a / angularSegs) * Math.PI * 2;
    const outerR = getLeafRadiusAtAngle(theta);

    for (let rIdx = 0; rIdx < ringCount; rIdx++) {
      const vIdx = rIdx * cols + a;
      let px = 0;
      let py = 0;
      let pz = 0;
      let uCoord = 0.5;
      let vCoord = 0.5;

      if (rIdx <= radialSegs) {
        // Upper face from center -> lip
        const s = rIdx / radialSegs;
        const pt = evaluateLeafSurface(s, theta, true);
        px = pt.x;
        py = pt.y;
        pz = pt.z;
        uCoord = 0.5 + (px / (outerR * 2.1));
        vCoord = 0.5 + (pz / (outerR * 2.1));

        // Subtle warm bronze-burgundy tint near the upturned rim lip
        const lipBlend = smoothstep(0.90, 1.0, s);
        tmpColor.copy(upperColor).lerp(rimTipColor, lipBlend * 0.72);
      } else if (rIdx === radialSegs + 1) {
        // Rolled lip cap (between upper and lower rim edge)
        const ptTop = evaluateLeafSurface(1.0, theta, true);
        const ptBot = evaluateLeafSurface(1.0, theta, false);
        px = (ptTop.x + ptBot.x) * 0.5 + Math.cos(theta) * 0.0022;
        py = Math.max(ptTop.y, ptBot.y) + 0.0025;
        pz = (ptTop.z + ptBot.z) * 0.5 + Math.sin(theta) * 0.0022;
        uCoord = 0.5 + (px / (outerR * 2.1));
        vCoord = 0.5 + (pz / (outerR * 2.1));
        tmpColor.copy(rimTipColor);
      } else {
        // Lower face from rim lip (s=1) back to center (s=0)
        const backIdx = rIdx - (radialSegs + 2);
        const s = 1.0 - backIdx / radialSegs;
        const pt = evaluateLeafSurface(s, theta, false);
        px = pt.x;
        py = pt.y;
        pz = pt.z;
        uCoord = 0.5 + (px / (outerR * 2.1));
        vCoord = 0.5 + (pz / (outerR * 2.1));
        tmpColor.copy(lowerColor);
      }

      positions[vIdx * 3] = px;
      positions[vIdx * 3 + 1] = py;
      positions[vIdx * 3 + 2] = pz;

      uvs[vIdx * 2] = uCoord * 2.2;
      uvs[vIdx * 2 + 1] = vCoord * 2.2;

      colors[vIdx * 3] = tmpColor.r;
      colors[vIdx * 3 + 1] = tmpColor.g;
      colors[vIdx * 3 + 2] = tmpColor.b;
    }
  }

  // Split into two material groups:
  // Group 0: Upper adaxial face + rolled lip (rIdx 0 .. radialSegs+1)
  // Group 1: Lower abaxial face + outer rim wall (rIdx radialSegs+1 .. ringCount-1)
  const upperIndices: number[] = [];
  const lowerIndices: number[] = [];

  for (let rIdx = 0; rIdx < ringCount - 1; rIdx++) {
    const isUpperGroup = rIdx <= radialSegs;
    const target = isUpperGroup ? upperIndices : lowerIndices;

    for (let a = 0; a < angularSegs; a++) {
      const i0 = rIdx * cols + a;
      const i1 = i0 + 1;
      const i2 = (rIdx + 1) * cols + a;
      const i3 = i2 + 1;

      target.push(i0, i1, i2);
      target.push(i1, i3, i2);
    }
  }

  const allIndices = new Uint32Array(upperIndices.length + lowerIndices.length);
  allIndices.set(upperIndices, 0);
  allIndices.set(lowerIndices, upperIndices.length);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(allIndices, 1));
  geo.addGroup(0, upperIndices.length, 0);
  geo.addGroup(upperIndices.length, lowerIndices.length, 1);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper to create a continuous tapered arched rib segment flush under the leaf underside.
 */
function buildTaperedRibSegment(
  points: THREE.Vector3[],
  radii: number[],
  radialSides = 7
): THREE.BufferGeometry {
  const len = points.length;
  const vertCount = len * radialSides;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const tangent = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i < len; i++) {
    const p = points[i];
    if (i === 0) {
      tangent.subVectors(points[1], p).normalize();
    } else if (i === len - 1) {
      tangent.subVectors(p, points[i - 1]).normalize();
    } else {
      tangent.subVectors(points[i + 1], points[i - 1]).normalize();
    }

    side.crossVectors(tangent, up);
    if (side.lengthSq() < 1e-5) side.set(1, 0, 0);
    side.normalize();
    normal.crossVectors(side, tangent).normalize();
    if (normal.y > 0) normal.negate(); // point downward into water

    const r = radii[i];
    const vCoord = (i / (len - 1)) * 2.0;

    for (let j = 0; j < radialSides; j++) {
      // Semi-elliptical arch embedded into leaf underside (-0.15 to +1.15*PI downward)
      const phi = (j / (radialSides - 1)) * Math.PI * 1.16 - Math.PI * 0.08;
      const sx = Math.cos(phi) * r * 0.85;
      const sy = Math.sin(phi) * r * 1.32; // deeper downward rib profile

      const vIdx = i * radialSides + j;
      positions[vIdx * 3] = p.x + side.x * sx + normal.x * sy;
      positions[vIdx * 3 + 1] = p.y + side.y * sx + normal.y * sy;
      positions[vIdx * 3 + 2] = p.z + side.z * sx + normal.z * sy;

      uvs[vIdx * 2] = j / (radialSides - 1);
      uvs[vIdx * 2 + 1] = vCoord;
    }
  }

  for (let i = 0; i < len - 1; i++) {
    for (let j = 0; j < radialSides - 1; j++) {
      const a = i * radialSides + j;
      const b = a + 1;
      const c = (i + 1) * radialSides + j;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

interface SpinePlacement {
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  scale: number;
  tint: number;
}

/**
 * Builds the radial + dichotomously branching + concentric cross-rib underside lattice,
 * central peltate vascular hub, and deterministic spine attachment transforms.
 */
function createUndersideRibsAndSpines(
  quality: QualityTier
): { ribGeometry: THREE.BufferGeometry; spines: SpinePlacement[] } {
  const rng = createRng(SCENE_SEED + 101);
  const ribGeos: THREE.BufferGeometry[] = [];
  const spines: SpinePlacement[] = [];

  // Central peltate vascular hub dome
  const hubPts: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const rad = Math.sin(t * Math.PI * 0.5) * 0.082;
    const y = -0.044 + (1 - Math.cos(t * Math.PI * 0.5)) * 0.044;
    hubPts.push(new THREE.Vector2(rad, y));
  }
  const hubGeo = new THREE.LatheGeometry(hubPts, 24);
  ribGeos.push(hubGeo);

  const primaryCount = 11;
  const primaryAngles: number[] = [];
  for (let k = 0; k < primaryCount; k++) {
    const base = (k / primaryCount) * Math.PI * 2 + (rng() - 0.5) * 0.11;
    primaryAngles.push(base);
  }

  const stepsPrimary = quality === 'baixa' ? 14 : 20;
  const radialRibPaths: { sMin: number; sMax: number; thetaFn: (s: number) => number; rBase: number }[] = [];

  // Primary ribs (s: 0.05 -> 0.52) branching into two secondary ribs (0.50 -> 0.94)
  for (let k = 0; k < primaryCount; k++) {
    const a0 = primaryAngles[k];
    const curveWobble = (rng() - 0.5) * 0.08;
    radialRibPaths.push({
      sMin: 0.05,
      sMax: 0.52,
      thetaFn: (s) => a0 + Math.sin(s * 5.0) * curveWobble,
      rBase: 0.023,
    });

    // Two dichotomous branches per primary rib
    const branchAngleA = a0 - 0.145 + (rng() - 0.5) * 0.03;
    const branchAngleB = a0 + 0.145 + (rng() - 0.5) * 0.03;
    for (const targetA of [branchAngleA, branchAngleB]) {
      radialRibPaths.push({
        sMin: 0.49,
        sMax: 0.955,
        thetaFn: (s) => {
          const u = smoothstep(0.49, 0.72, s);
          const rootA = a0 + Math.sin(0.49 * 5.0) * curveWobble;
          return rootA + (targetA - rootA) * u;
        },
        rBase: 0.015,
      });

      // Outer tertiary fork near s = 0.73 -> 0.97
      const tertA = targetA + (rng() > 0.5 ? 0.068 : -0.068);
      radialRibPaths.push({
        sMin: 0.73,
        sMax: 0.975,
        thetaFn: (s) => {
          const u = smoothstep(0.73, 0.92, s);
          return targetA + (tertA - targetA) * u;
        },
        rBase: 0.0095,
      });
    }
  }

  const spineDensity = quality === 'alta' ? 1.0 : quality === 'media' ? 0.68 : 0.38;

  for (const path of radialRibPaths) {
    const pts: THREE.Vector3[] = [];
    const rads: number[] = [];
    for (let i = 0; i <= stepsPrimary; i++) {
      const t = i / stepsPrimary;
      const s = path.sMin + (path.sMax - path.sMin) * t;
      const th = path.thetaFn(s);
      const surf = evaluateLeafSurface(s, th, false);
      pts.push(new THREE.Vector3(surf.x, surf.y + 0.002, surf.z));
      const ribR = path.rBase * (1 - 0.52 * t);
      rads.push(ribR);

      // Spines along underside crest
      if (i > 0 && i < stepsPrimary && rng() < 0.55 * spineDensity) {
        const dir = new THREE.Vector3(
          (rng() - 0.5) * 0.42,
          -1.0,
          (rng() - 0.5) * 0.42
        ).normalize();
        spines.push({
          pos: new THREE.Vector3(surf.x, surf.y - ribR * 1.15, surf.z),
          dir,
          scale: 0.8 + rng() * 0.65,
          tint: rng(),
        });
      }
    }
    ribGeos.push(buildTaperedRibSegment(pts, rads, quality === 'baixa' ? 5 : 7));
  }

  // Concentric / transverse cross-ribs creating the iconic floating waffle chambers
  const concentricRings = [0.19, 0.31, 0.44, 0.57, 0.70, 0.82];
  const ringSegs = quality === 'baixa' ? 52 : 84;
  for (let rIdx = 0; rIdx < concentricRings.length; rIdx++) {
    const sRing = concentricRings[rIdx];
    const pts: THREE.Vector3[] = [];
    const rads: number[] = [];
    const ringThick = 0.011 * (1 - rIdx * 0.085);

    for (let i = 0; i <= ringSegs; i++) {
      const theta = (i / ringSegs) * Math.PI * 2;
      const sJitter = sRing + 0.012 * Math.sin(theta * 11 + rIdx * 1.7);
      const surf = evaluateLeafSurface(sJitter, theta, false);
      pts.push(new THREE.Vector3(surf.x, surf.y + 0.0015, surf.z));
      rads.push(ringThick * (0.85 + 0.25 * Math.sin(theta * 7 + rIdx)));

      if (i % 3 === 0 && rng() < 0.38 * spineDensity) {
        spines.push({
          pos: new THREE.Vector3(surf.x, surf.y - ringThick * 1.05, surf.z),
          dir: new THREE.Vector3((rng() - 0.5) * 0.5, -1.0, (rng() - 0.5) * 0.5).normalize(),
          scale: 0.65 + rng() * 0.55,
          tint: rng(),
        });
      }
    }
    ribGeos.push(buildTaperedRibSegment(pts, rads, 5));
  }

  // Spines on outer vertical upturned rim wall
  const rimSpinesCount = Math.round(210 * spineDensity);
  for (let i = 0; i < rimSpinesCount; i++) {
    const theta = rng() * Math.PI * 2;
    const notch = getRimNotchFactor(theta);
    if (notch < 0.35) continue;
    const s = 0.92 + rng() * 0.072;
    const surf = evaluateLeafSurface(s, theta, false);
    const outDir = new THREE.Vector3(
      Math.cos(theta),
      (rng() - 0.3) * 0.35,
      Math.sin(theta)
    ).normalize();
    spines.push({
      pos: new THREE.Vector3(surf.x, surf.y, surf.z),
      dir: outDir,
      scale: 0.6 + rng() * 0.5,
      tint: 0.35 + rng() * 0.65,
    });
  }

  // Ensure non-indexed or consistent attributes for mergeGeometries
  const normalized = ribGeos.map((g) => {
    const clone = g.index ? g.toNonIndexed() : g;
    if (!clone.attributes.uv) {
      const count = clone.attributes.position.count;
      clone.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return clone;
  });

  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  ribGeos.forEach((g) => g.dispose());

  return { ribGeometry: merged, spines };
}

/**
 * Curved tapered botanical needle-prickle geometry (length ~1.25 cm).
 */
function createSpineGeometry(): THREE.BufferGeometry {
  const segs = 5;
  const radial = 5;
  const length = 0.0135;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const y = t * length;
    const curveZ = t * t * 0.0022;
    // Swollen base collar tapering to needle tip
    const r = 0.0021 * Math.pow(1 - t, 1.35) + (t < 0.18 ? 0.0007 * (1 - t / 0.18) : 0);

    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      positions.push(Math.cos(a) * r, y, Math.sin(a) * r + curveZ);
      uvs.push(j / radial, t);
    }
  }

  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radial; j++) {
      const next = (j + 1) % radial;
      const a = i * radial + j;
      const b = i * radial + next;
      const c = (i + 1) * radial + j;
      const d = (i + 1) * radial + next;
      indices.push(a, c, b);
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
 * Glistening water droplet shape with realistic hydrophobic contact angle.
 */
function createDropletGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = t * Math.PI * 0.72; // truncated sphere ~130deg contact angle
    const r = Math.sin(angle) * 0.009;
    const y = (Math.cos(angle) + 0.55) * 0.0068;
    pts.push(new THREE.Vector2(Math.max(0.0001, r), Math.max(0, y)));
  }
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.computeVertexNormals();
  return geo;
}

export interface VictoriaLeafController {
  group: THREE.Group;
  laminaMesh: THREE.Mesh;
  ribsMesh: THREE.Mesh;
  spinesInstanced: THREE.InstancedMesh;
  petioleMesh: THREE.Mesh;
  petioleSpines: THREE.InstancedMesh;
  dropletsInstanced: THREE.InstancedMesh;
  loadWeightMesh: THREE.Mesh;
  interactables: { object: THREE.Object3D; structureId: string }[];
  setStructureDimming: (isolatedId: string | null) => void;
  setLoadActive: (active: boolean) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

export function buildVictoriaLeaf(
  quality: QualityTier,
  anisotropy: number,
  sharedUniforms: SharedLeafUniforms
): VictoriaLeafController {
  const group = new THREE.Group();
  group.name = 'victoria_leaf_assembly';

  const texSize = quality === 'alta' ? 1024 : quality === 'media' ? 512 : 256;
  const upperMaps: ProceduralPbrMaps = createLeafUpperPbr(texSize, SCENE_SEED, anisotropy);
  const lowerMaps: ProceduralPbrMaps = createLeafUndersidePbr(
    Math.min(512, texSize),
    SCENE_SEED + 19,
    anisotropy,
    false
  );
  const ribMaps: ProceduralPbrMaps = createLeafUndersidePbr(
    Math.min(512, texSize),
    SCENE_SEED + 37,
    anisotropy,
    true
  );
  const shadowTex = createContactShadowTexture(128);

  const dimLamina = { value: 1.0 };
  const dimRibs = { value: 1.0 };
  const dimSpines = { value: 1.0 };
  const dimPeciolo = { value: 1.0 };
  const dimGotas = { value: 1.0 };
  const dimCarga = { value: 1.0 };

  // Materials
  const upperMat = new THREE.MeshPhysicalMaterial({
    map: upperMaps.map,
    normalMap: upperMaps.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: upperMaps.roughnessMap,
    roughness: 0.85,
    metalness: 0.0,
    clearcoat: quality === 'baixa' ? 0.0 : 0.24,
    clearcoatRoughness: 0.36,
    vertexColors: true,
    envMapIntensity: 0.9,
  });
  attachLeafDeformation(upperMat, sharedUniforms, {
    macroNormalBoost: 0.24,
    dimFactor: dimLamina,
  });

  const lowerMat = new THREE.MeshStandardMaterial({
    map: lowerMaps.map,
    normalMap: lowerMaps.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: lowerMaps.roughnessMap,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.75,
  });
  attachLeafDeformation(lowerMat, sharedUniforms, {
    macroNormalBoost: 0.16,
    dimFactor: dimLamina,
  });

  const ribMat = new THREE.MeshStandardMaterial({
    map: ribMaps.map,
    normalMap: ribMaps.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: ribMaps.roughnessMap,
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.7,
  });
  attachLeafDeformation(ribMat, sharedUniforms, {
    macroNormalBoost: 0.18,
    dimFactor: dimRibs,
  });

  const spineMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#c7b99b'),
    roughness: 0.42,
    metalness: 0.0,
    envMapIntensity: 0.85,
  });
  attachLeafDeformation(spineMat, sharedUniforms, { dimFactor: dimSpines });

  const petioleMat = new THREE.MeshStandardMaterial({
    map: ribMaps.map,
    normalMap: ribMaps.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: ribMaps.roughnessMap,
    color: new THREE.Color('#8f6f63'),
    roughness: 0.72,
    metalness: 0.0,
  });
  attachLeafDeformation(petioleMat, sharedUniforms, {
    petioleAnchor: true,
    dimFactor: dimPeciolo,
  });

  const dropletMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dff2ec'),
    roughness: 0.04,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: 0.25,
    transparent: true,
    opacity: 0.78,
    envMapIntensity: 1.75,
  });
  attachLeafDeformation(dropletMat, sharedUniforms, { dimFactor: dimGotas });

  // 1. Leaf Blade + Rim + Drainage Notches
  const rSegs = quality === 'alta' ? 62 : quality === 'media' ? 48 : 34;
  const aSegs = quality === 'alta' ? 168 : quality === 'media' ? 128 : 90;
  const laminaGeo = createVolumetricLeafGeometry(rSegs, aSegs);
  const laminaMesh = new THREE.Mesh(laminaGeo, [upperMat, lowerMat]);
  laminaMesh.castShadow = true;
  laminaMesh.receiveShadow = true;
  laminaMesh.userData.structureId = 'lamina';
  group.add(laminaMesh);

  // Invisible hit proxies for specific rim/notch picking
  const notchProxyGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.14, 14);
  const notchProxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const notchProxy = new THREE.Mesh(notchProxyGeo, notchProxyMat);
  const nSurf = evaluateLeafSurface(0.95, NOTCH_ANGLES[0], true);
  notchProxy.position.set(nSurf.x, 0.06, nSurf.z);
  notchProxy.userData.structureId = 'borda';
  notchProxy.userData.noAO = true;
  group.add(notchProxy);

  // 2. Underside Ribs
  const { ribGeometry, spines } = createUndersideRibsAndSpines(quality);
  const ribsMesh = new THREE.Mesh(ribGeometry, ribMat);
  ribsMesh.castShadow = true;
  ribsMesh.receiveShadow = true;
  ribsMesh.userData.structureId = 'nervuras';
  group.add(ribsMesh);

  // 3. Instanced Spines on ribs & rim
  const spineGeo = createSpineGeometry();
  const spinesInstanced = new THREE.InstancedMesh(spineGeo, spineMat, spines.length);
  spinesInstanced.castShadow = quality === 'alta';
  spinesInstanced.receiveShadow = true;
  spinesInstanced.userData.structureId = 'espinhos';

  const dummy = new THREE.Object3D();
  const upVec = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion();
  const cBase = new THREE.Color('#69232c');
  const cTip = new THREE.Color('#d2c598');
  const tmpColor = new THREE.Color();

  for (let i = 0; i < spines.length; i++) {
    const sp = spines[i];
    quat.setFromUnitVectors(upVec, sp.dir);
    dummy.position.copy(sp.pos);
    dummy.quaternion.copy(quat);
    dummy.scale.setScalar(sp.scale);
    dummy.updateMatrix();
    spinesInstanced.setMatrixAt(i, dummy.matrix);
    tmpColor.copy(cBase).lerp(cTip, 0.3 + sp.tint * 0.7);
    spinesInstanced.setColorAt(i, tmpColor);
  }
  spinesInstanced.instanceMatrix.needsUpdate = true;
  if (spinesInstanced.instanceColor) spinesInstanced.instanceColor.needsUpdate = true;
  spinesInstanced.computeBoundingSphere();
  group.add(spinesInstanced);

  // 4. Submerged Petiole + Rhizome Roots
  const petioleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, -0.025, 0.0),
    new THREE.Vector3(0.035, -0.28, -0.02),
    new THREE.Vector3(-0.04, -0.68, 0.05),
    new THREE.Vector3(0.02, -1.12, -0.03),
    new THREE.Vector3(-0.05, -1.55, 0.04),
  ]);
  const petioleGeo = new THREE.TubeGeometry(petioleCurve, 36, 0.021, 12, false);
  const petioleMesh = new THREE.Mesh(petioleGeo, petioleMat);
  petioleMesh.castShadow = true;
  petioleMesh.receiveShadow = true;
  petioleMesh.userData.structureId = 'peciolo';
  group.add(petioleMesh);

  // Petiole Spines (Instanced)
  const rngP = createRng(SCENE_SEED + 555);
  const petioleSpineCount = quality === 'alta' ? 140 : quality === 'media' ? 95 : 55;
  const petioleSpines = new THREE.InstancedMesh(spineGeo, spineMat, petioleSpineCount);
  petioleSpines.userData.structureId = 'espinhos';
  for (let i = 0; i < petioleSpineCount; i++) {
    const t = 0.04 + (i / petioleSpineCount) * 0.90;
    const center = petioleCurve.getPointAt(t);
    const angle = rngP() * Math.PI * 2;
    const dir = new THREE.Vector3(Math.cos(angle), (rngP() - 0.5) * 0.4, Math.sin(angle)).normalize();
    quat.setFromUnitVectors(upVec, dir);
    dummy.position.copy(center).addScaledVector(dir, 0.019);
    dummy.quaternion.copy(quat);
    dummy.scale.setScalar(0.7 + rngP() * 0.55);
    dummy.updateMatrix();
    petioleSpines.setMatrixAt(i, dummy.matrix);
    tmpColor.copy(cBase).lerp(cTip, 0.4 + rngP() * 0.5);
    petioleSpines.setColorAt(i, tmpColor);
  }
  petioleSpines.instanceMatrix.needsUpdate = true;
  if (petioleSpines.instanceColor) petioleSpines.instanceColor.needsUpdate = true;
  petioleSpines.computeBoundingSphere();
  group.add(petioleSpines);

  // 5. Hydrophobic Water Droplets + Radial Contact Shadows
  const rngD = createRng(SCENE_SEED + 777);
  const dropletGeo = createDropletGeometry();
  const dropletCount = quality === 'baixa' ? 16 : 28;
  const dropletsInstanced = new THREE.InstancedMesh(dropletGeo, dropletMat, dropletCount);
  dropletsInstanced.userData.structureId = 'gotas';
  dropletsInstanced.userData.noAO = true;

  const dropletShadowGeo = new THREE.PlaneGeometry(0.026, 0.026);
  dropletShadowGeo.rotateX(-Math.PI / 2);
  const dropletShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.42,
  });
  attachLeafDeformation(dropletShadowMat as unknown as THREE.MeshStandardMaterial, sharedUniforms, {
    dimFactor: dimGotas,
  });
  const dropletShadows = new THREE.InstancedMesh(dropletShadowGeo, dropletShadowMat, dropletCount);
  dropletShadows.userData.noAO = true;

  for (let i = 0; i < dropletCount; i++) {
    // Cluster several hero droplets near the Macro camera focus (theta ~ 0.3..0.6, r ~ 0.45..0.80)
    const isMacroCluster = i < 10;
    const theta = isMacroCluster ? 0.25 + rngD() * 0.45 : rngD() * Math.PI * 2;
    const s = isMacroCluster ? 0.55 + rngD() * 0.30 : 0.14 + rngD() * 0.72;
    const surf = evaluateLeafSurface(s, theta, true);
    const sc = isMacroCluster ? 0.85 + rngD() * 0.75 : 0.6 + rngD() * 0.8;

    dummy.position.set(surf.x, surf.y - 0.0005, surf.z);
    dummy.rotation.set(0, rngD() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.85 + rngD() * 0.2), sc);
    dummy.updateMatrix();
    dropletsInstanced.setMatrixAt(i, dummy.matrix);

    dummy.position.set(surf.x, surf.y + 0.0006, surf.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    dropletShadows.setMatrixAt(i, dummy.matrix);
  }
  dropletsInstanced.instanceMatrix.needsUpdate = true;
  dropletsInstanced.computeBoundingSphere();
  dropletShadows.instanceMatrix.needsUpdate = true;
  dropletShadows.computeBoundingSphere();
  group.add(dropletShadows);
  group.add(dropletsInstanced);

  // 6. Illustrative Calibration Load Weight (◐)
  // Built as a museum-grade weighted brass/basalt calibration cylinder-bell (LatheGeometry)
  const weightPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.068, 0.0),
    new THREE.Vector2(0.072, 0.008),
    new THREE.Vector2(0.068, 0.045),
    new THREE.Vector2(0.056, 0.058),
    new THREE.Vector2(0.022, 0.065),
    new THREE.Vector2(0.028, 0.082),
    new THREE.Vector2(0.018, 0.095),
    new THREE.Vector2(0.0, 0.098),
  ];
  const loadGeo = new THREE.LatheGeometry(weightPts, 28);
  const loadMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#9f7e48'),
    roughness: 0.34,
    metalness: 0.78,
    clearcoat: 0.25,
    envMapIntensity: 1.25,
  });
  attachLeafDeformation(loadMat, sharedUniforms, { dimFactor: dimCarga });

  const loadWeightMesh = new THREE.Mesh(loadGeo, loadMat);
  loadWeightMesh.position.set(0.06, 0.008, -0.05);
  loadWeightMesh.castShadow = true;
  loadWeightMesh.receiveShadow = true;
  loadWeightMesh.visible = false;
  loadWeightMesh.userData.structureId = 'carga';
  group.add(loadWeightMesh);

  // Contact shadow under calibration weight
  const loadShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  attachLeafDeformation(loadShadowMat as unknown as THREE.MeshStandardMaterial, sharedUniforms, {
    dimFactor: dimCarga,
  });
  const loadShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), loadShadowMat);
  loadShadow.rotation.x = -Math.PI / 2;
  loadShadow.position.set(0.06, 0.011, -0.05);
  loadShadow.visible = false;
  loadShadow.userData.noAO = true;
  group.add(loadShadow);

  let loadActive = false;
  let loadCurrent = 0;

  const interactables = [
    { object: laminaMesh, structureId: 'lamina' },
    { object: notchProxy, structureId: 'borda' },
    { object: ribsMesh, structureId: 'nervuras' },
    { object: spinesInstanced, structureId: 'espinhos' },
    { object: petioleMesh, structureId: 'peciolo' },
    { object: dropletsInstanced, structureId: 'gotas' },
    { object: loadWeightMesh, structureId: 'carga' },
  ];

  const setStructureDimming = (isolatedId: string | null) => {
    const dim = isolatedId ? 0.26 : 1.0;
    dimLamina.value = !isolatedId || isolatedId === 'lamina' || isolatedId === 'borda' ? 1.0 : dim;
    dimRibs.value = !isolatedId || isolatedId === 'nervuras' ? 1.0 : dim;
    dimSpines.value = !isolatedId || isolatedId === 'espinhos' ? 1.0 : dim;
    dimPeciolo.value = !isolatedId || isolatedId === 'peciolo' ? 1.0 : dim;
    dimGotas.value = !isolatedId || isolatedId === 'gotas' ? 1.0 : dim;
    dimCarga.value = !isolatedId || isolatedId === 'carga' ? 1.0 : dim;
  };

  const setLoadActive = (active: boolean) => {
    loadActive = active;
    if (active) {
      loadWeightMesh.visible = true;
      loadShadow.visible = true;
    }
  };

  const update = (dt: number, _elapsed: number) => {
    const target = loadActive ? 1.0 : 0.0;
    loadCurrent = THREE.MathUtils.damp(loadCurrent, target, 6.5, dt);
    sharedUniforms.uLoadAmount.value = loadCurrent;

    if (loadActive || loadCurrent > 0.01) {
      // Smooth drop-in onto leaf center
      loadWeightMesh.position.y = 0.008 + (1.0 - loadCurrent) * 0.16;
      loadShadow.material.opacity = 0.52 * loadCurrent;
    } else {
      loadWeightMesh.visible = false;
      loadShadow.visible = false;
    }
  };

  const dispose = () => {
    laminaGeo.dispose();
    notchProxyGeo.dispose();
    notchProxyMat.dispose();
    ribGeometry.dispose();
    spineGeo.dispose();
    petioleGeo.dispose();
    dropletGeo.dispose();
    dropletShadowGeo.dispose();
    loadGeo.dispose();
    loadShadow.geometry.dispose();

    upperMat.dispose();
    lowerMat.dispose();
    ribMat.dispose();
    spineMat.dispose();
    petioleMat.dispose();
    dropletMat.dispose();
    dropletShadowMat.dispose();
    loadMat.dispose();
    loadShadowMat.dispose();

    disposePbrMaps(upperMaps);
    disposePbrMaps(lowerMaps);
    disposePbrMaps(ribMaps);
    shadowTex.dispose();
  };

  return {
    group,
    laminaMesh,
    ribsMesh,
    spinesInstanced,
    petioleMesh,
    petioleSpines,
    dropletsInstanced,
    loadWeightMesh,
    interactables,
    setStructureDimming,
    setLoadActive,
    update,
    dispose,
  };
}
