import * as THREE from 'three';
import {
  createContactShadowTexture,
  createDriftwoodPBR,
  createRockPBR,
  createShellPBR,
  createStarfishPBR,
  PBRTextureSet,
} from './pbr';
import { SPECIMEN_LIST, SPECIMENS, SpecimenTypeId } from './types';

/**
 * Procedural organic modeling library for Enseada Serena.
 * Every beach specimen, boulder, palm, and grass clump is built from continuous
 * tapered organic surfaces (never raw default primitives), bottom-center grounded,
 * with cached materials and soft contact shadows.
 */

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967295;
  };
}

function hash3(x: number, y: number, z: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * Builds a continuous tapered organic tube along a 3D curve (used for conch spires,
 * driftwood branches, palm trunks, and tapered roots).
 */
export function createTaperedTube(
  curve: THREE.Curve<THREE.Vector3>,
  tubularSegments: number,
  radialSegments: number,
  radiusFn: (t: number, angle: number) => number,
  closedEnds = true
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, p);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const r = Math.max(0.0005, radiusFn(t, theta));
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      v.set(
        p.x + r * (cosT * N.x + sinT * B.x),
        p.y + r * (cosT * N.y + sinT * B.y),
        p.z + r * (cosT * N.z + sinT * B.z)
      );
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
    const p0 = curve.getPointAt(0);
    positions.push(p0.x, p0.y, p0.z);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(startCenterIdx, j + 1, j);
    }
    // Cap end
    const endCenterIdx = positions.length / 3;
    const p1 = curve.getPointAt(1);
    positions.push(p1.x, p1.y, p1.z);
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
 * Generates an organic smoothed sea boulder or river pebble via multi-harmonic displacement.
 */
export function createRockGeometry(
  radius: number,
  flattenY: number,
  seed: number,
  detail = 3
): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.getAttribute('position');
  const v = new THREE.Vector3();

  const sx = 1.0 + (hash3(seed, 1, 2) - 0.5) * 0.36;
  const sz = 1.0 + (hash3(seed, 3, 4) - 0.5) * 0.32;
  const p1 = seed * 1.37;
  const p2 = seed * 2.91;

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const dir = v.clone().normalize();
    const d1 = Math.sin(dir.x * 2.8 + p1) * Math.cos(dir.z * 2.4 - p2) * 0.14;
    const d2 = Math.sin(dir.y * 4.2 + dir.x * 3.1 + p2) * 0.065;
    const d3 = Math.cos(dir.z * 6.5 - dir.y * 5.0 + p1) * 0.025;
    const scale = 1.0 + d1 + d2 + d3;

    v.x *= sx * scale;
    v.y *= flattenY * scale;
    v.z *= sz * scale;

    // Softly flatten underside so pebbles & boulders nestle warmly into the sand
    if (v.y < -radius * flattenY * 0.45) {
      v.y = THREE.MathUtils.lerp(v.y, -radius * flattenY * 0.48, 0.55);
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  geo.computeVertexNormals();
  // Shift so bottom rests at y = 0
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
  }
  return geo;
}

/** Fluted ribbed Vieira (Scallop) fan shell with gentle dome & scalloped margin. */
function createScallopShellGeo(): THREE.BufferGeometry {
  const radialSegs = 44;
  const ringSegs = 22;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let ir = 0; ir <= ringSegs; ir++) {
    const rNorm = ir / ringSegs; // 0 = umbo hinge, 1 = fluted fan edge
    for (let ia = 0; ia <= radialSegs; ia++) {
      const aNorm = ia / radialSegs; // 0..1 across fan angle
      const angle = (aNorm - 0.5) * Math.PI * 0.88;
      // Scalloped fluted fan edge
      const ribs = Math.sin(aNorm * Math.PI * 22);
      const ribAmp = rNorm * 0.014 * (0.35 + 0.65 * Math.sin(aNorm * Math.PI));
      const maxR = 0.28 + Math.sin(aNorm * Math.PI) * 0.08 + ribs * 0.008 * rNorm;
      const r = rNorm * maxR;

      const x = Math.sin(angle) * r;
      const z = Math.cos(angle) * r - 0.16;
      // Convex dome arch with fine radial ribs
      const dome = Math.sin(rNorm * Math.PI) * 0.095 * (0.45 + 0.55 * Math.sin(aNorm * Math.PI));
      const y = dome + ribAmp * ribs + 0.012;

      positions.push(x, y, z);
      uvs.push(aNorm, rNorm);
    }
  }

  const stride = radialSegs + 1;
  for (let ir = 0; ir < ringSegs; ir++) {
    for (let ia = 0; ia < radialSegs; ia++) {
      const a = ir * stride + ia;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  if (geo.boundingBox) geo.translate(0, -geo.boundingBox.min.y, 0);
  return geo;
}

/** Logarithmic helical conch (Búzio) with gently flared shoulder & rounded apex. */
function createConchShellGeo(): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const turns = 3.2;
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const theta = t * Math.PI * 2 * turns;
    const spiralR = 0.008 + Math.pow(t, 1.55) * 0.115;
    const x = Math.cos(theta) * spiralR;
    const y = Math.sin(theta) * spiralR;
    const z = (t - 0.45) * 0.36;
    pts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = createTaperedTube(
    curve,
    72,
    20,
    (t, angle) => {
      const base = 0.008 + Math.pow(t, 1.45) * 0.105;
      // Subtle organic shoulder ridges on outer whorls
      const ridge = 1.0 + Math.sin(angle * 4.0 + t * 14.0) * 0.08 * t;
      const flare = t > 0.85 ? 1.0 + (t - 0.85) * 1.4 : 1.0;
      return base * ridge * flare;
    },
    true
  );
  geo.rotateZ(0.15);
  geo.computeBoundingBox();
  if (geo.boundingBox) geo.translate(0, -geo.boundingBox.min.y, 0);
  return geo;
}

/** Elongated multi-whorl Turritella spire (Caramujo Pérola). */
function createTurritellaGeo(): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const turns = 5.4;
  const steps = 80;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const theta = t * Math.PI * 2 * turns;
    const spiralR = 0.004 + Math.pow(t, 1.25) * 0.055;
    const x = Math.cos(theta) * spiralR;
    const y = Math.sin(theta) * spiralR;
    const z = (t - 0.5) * 0.44;
    pts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = createTaperedTube(
    curve,
    84,
    14,
    (t, angle) => {
      const base = 0.004 + Math.pow(t, 1.18) * 0.058;
      const rib = 1.0 + Math.sin(angle * 2.0) * 0.06;
      return base * rib;
    },
    true
  );
  geo.computeBoundingBox();
  if (geo.boundingBox) geo.translate(0, -geo.boundingBox.min.y, 0);
  return geo;
}

/** Smooth rounded ivory bivalve clam shell with concentric rings. */
function createClamShellGeo(): THREE.BufferGeometry {
  const uSeg = 32;
  const vSeg = 20;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= vSeg; iv++) {
    const v = iv / vSeg;
    for (let iu = 0; iu <= uSeg; iu++) {
      const u = iu / uSeg;
      const phi = (u - 0.5) * Math.PI * 1.12;
      const rad = v * (0.24 + 0.05 * Math.cos(phi * 1.4));
      const x = Math.sin(phi) * rad * 1.15;
      const z = Math.cos(phi) * rad - 0.12;
      const ring = Math.sin(v * Math.PI * 10) * 0.004;
      const dome = Math.sin(v * Math.PI) * 0.105 * Math.cos(phi * 0.65) + ring;
      positions.push(x, Math.max(0, dome), z);
      uvs.push(u, v);
    }
  }

  const stride = uSeg + 1;
  for (let iv = 0; iv < vSeg; iv++) {
    for (let iu = 0; iu < uSeg; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  if (geo.boundingBox) geo.translate(0, -geo.boundingBox.min.y, 0);
  return geo;
}

/**
 * Continuous 5-armed organic starfish with central plump disc, gently curved tapered arms,
 * slightly upturned cozy tips, and raised dorsal ridge bumps.
 */
function createStarfishGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.28, 64, 32);
  const pos = geo.getAttribute('position');
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const angle = Math.atan2(v.z, v.x);
    const rHoriz = Math.hypot(v.x, v.z);
    const normR = rHoriz / 0.28;

    // Smooth 5-pointed star radial profile
    const armWave = Math.cos(angle * 5.0);
    const starScale = 0.44 + 0.56 * Math.pow(armWave * 0.5 + 0.5, 1.45);
    const newR = rHoriz * starScale * 1.24;

    // Subtle gentle organic curve in arm tips
    const twist = normR * normR * 0.12;
    const x = Math.cos(angle + twist) * newR;
    const z = Math.sin(angle + twist) * newR;

    // Dorsal plumpness along arm centerlines + cozy flat bottom
    const isTop = v.y >= 0;
    const dorsalRidge = Math.pow(armWave * 0.5 + 0.5, 2.0) * 0.032 * normR;
    const centerPlump = (1.0 - normR * 0.65) * 0.055;
    let y = isTop
      ? (v.y / 0.28) * (centerPlump + dorsalRidge + 0.028)
      : (v.y / 0.28) * 0.016;

    // Gentle upward curl near the 5 tips
    y += Math.pow(normR, 2.6) * Math.max(0, armWave) * 0.028;

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  geo.computeBoundingBox();
  if (geo.boundingBox) geo.translate(0, -geo.boundingBox.min.y, 0);
  return geo;
}

/** Sun-bleached curved driftwood branch with secondary twig fork. */
function createDriftwoodGroup(mat: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const mainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.04, -0.05),
    new THREE.Vector3(-0.1, 0.065, 0.03),
    new THREE.Vector3(0.14, 0.052, -0.02),
    new THREE.Vector3(0.36, 0.035, 0.07),
  ]);
  const mainGeo = createTaperedTube(
    mainCurve,
    24,
    12,
    (t, a) => (0.048 - Math.abs(t - 0.38) * 0.036) * (1 + Math.sin(a * 3 + t * 5) * 0.14),
    true
  );
  const mainMesh = new THREE.Mesh(mainGeo, mat);
  mainMesh.castShadow = true;
  mainMesh.receiveShadow = true;
  group.add(mainMesh);

  const forkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.04, 0.055, 0.0),
    new THREE.Vector3(0.16, 0.085, 0.12),
    new THREE.Vector3(0.24, 0.07, 0.21),
  ]);
  const forkGeo = createTaperedTube(
    forkCurve,
    14,
    10,
    (t) => 0.032 * (1 - t * 0.65),
    true
  );
  const forkMesh = new THREE.Mesh(forkGeo, mat);
  forkMesh.castShadow = true;
  forkMesh.receiveShadow = true;
  group.add(forkMesh);

  return group;
}

/**
 * Shared factory that caches procedural PBR materials, geometries, and builds
 * grounded composite 3D specimens + coastal environment props.
 */
export class BeachModelFactory {
  private readonly textures: PBRTextureSet[] = [];
  private readonly extraTextures: THREE.Texture[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly contactShadowTex: THREE.CanvasTexture;
  private readonly contactShadowMat: THREE.MeshBasicMaterial;
  private readonly rockPBR: PBRTextureSet;
  private readonly rockMat: THREE.MeshStandardMaterial;
  private readonly driftwoodPBR: PBRTextureSet;
  private readonly driftwoodMat: THREE.MeshStandardMaterial;

  private readonly specimenMaterials = new Map<SpecimenTypeId, THREE.Material[]>();
  private readonly specimenGeos = new Map<SpecimenTypeId, THREE.BufferGeometry>();

  constructor(textureSize: number, anisotropy: number) {
    this.contactShadowTex = createContactShadowTexture(128);
    this.extraTextures.push(this.contactShadowTex);

    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.materials.push(this.contactShadowMat);

    // Shared rock & driftwood PBR sets
    this.rockPBR = createRockPBR(textureSize, anisotropy);
    this.textures.push(this.rockPBR);
    this.rockMat = new THREE.MeshStandardMaterial({
      map: this.rockPBR.map,
      normalMap: this.rockPBR.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: this.rockPBR.roughnessMap,
      roughness: 0.84,
      metalness: 0.02,
    });
    this.materials.push(this.rockMat);

    this.driftwoodPBR = createDriftwoodPBR(Math.min(512, textureSize), anisotropy);
    this.textures.push(this.driftwoodPBR);
    this.driftwoodMat = new THREE.MeshStandardMaterial({
      map: this.driftwoodPBR.map,
      normalMap: this.driftwoodPBR.normalMap,
      roughnessMap: this.driftwoodPBR.roughnessMap,
      roughness: 0.88,
      metalness: 0.0,
    });
    this.materials.push(this.driftwoodMat);

    // Pre-build reusable organic geometries & materials for each of the 10 specimens
    const specTexSize = Math.min(256, textureSize);
    const scallopGeo = createScallopShellGeo();
    const conchGeo = createConchShellGeo();
    const turritellaGeo = createTurritellaGeo();
    const clamGeo = createClamShellGeo();
    const starGeo = createStarfishGeo();
    const pebbleGeo = createRockGeometry(0.18, 0.52, 17, 3);
    const glassGeo = createRockGeometry(0.13, 0.48, 83, 2);

    this.geometries.push(scallopGeo, conchGeo, turritellaGeo, clamGeo, starGeo, pebbleGeo, glassGeo);

    this.specimenGeos.set('vieira-coral', scallopGeo);
    this.specimenGeos.set('buzio-espiral', conchGeo);
    this.specimenGeos.set('caramujo-perola', turritellaGeo);
    this.specimenGeos.set('concha-marfim', clamGeo);
    this.specimenGeos.set('estrela-coral', starGeo);
    this.specimenGeos.set('estrela-areia', starGeo);
    this.specimenGeos.set('estrela-rosa', starGeo);
    this.specimenGeos.set('seixo-rio', pebbleGeo);
    this.specimenGeos.set('vidro-marinho', glassGeo);

    SPECIMEN_LIST.forEach((def, idx) => {
      if (def.category === 'conchas') {
        const pbr = createShellPBR(specTexSize, def.primaryColor, def.accentColor, anisotropy, 23 + idx * 13);
        this.textures.push(pbr);
        const outerMat = new THREE.MeshPhysicalMaterial({
          map: pbr.map,
          normalMap: pbr.normalMap,
          normalScale: new THREE.Vector2(0.85, 0.85),
          roughnessMap: pbr.roughnessMap,
          roughness: 0.42,
          metalness: 0.02,
          clearcoat: 0.55,
          clearcoatRoughness: 0.24,
          side: THREE.DoubleSide,
        });
        const pearlMat = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(def.accentColor).lerp(new THREE.Color('#fffaf2'), 0.45),
          roughness: 0.18,
          metalness: 0.08,
          clearcoat: 0.9,
          clearcoatRoughness: 0.14,
          iridescence: 0.42,
          iridescenceIOR: 1.32,
        });
        this.materials.push(outerMat, pearlMat);
        this.specimenMaterials.set(def.id, [outerMat, pearlMat]);
      } else if (def.category === 'estrelas') {
        const pbr = createStarfishPBR(specTexSize, def.primaryColor, def.accentColor, anisotropy, 41 + idx * 19);
        this.textures.push(pbr);
        const starMat = new THREE.MeshStandardMaterial({
          map: pbr.map,
          normalMap: pbr.normalMap,
          normalScale: new THREE.Vector2(1.15, 1.15),
          roughnessMap: pbr.roughnessMap,
          roughness: 0.78,
          metalness: 0.0,
        });
        const knobMat = new THREE.MeshStandardMaterial({
          color: def.accentColor,
          roughness: 0.55,
          metalness: 0.0,
        });
        this.materials.push(starMat, knobMat);
        this.specimenMaterials.set(def.id, [starMat, knobMat]);
      } else if (def.id === 'seixo-rio') {
        const pebbleMat = new THREE.MeshPhysicalMaterial({
          map: this.rockPBR.map,
          normalMap: this.rockPBR.normalMap,
          normalScale: new THREE.Vector2(0.42, 0.42),
          color: new THREE.Color('#b6bcc0'),
          roughness: 0.46,
          metalness: 0.02,
          clearcoat: 0.28,
          clearcoatRoughness: 0.36,
        });
        const bandMat = new THREE.MeshStandardMaterial({
          color: '#e5dfd4',
          roughness: 0.65,
        });
        this.materials.push(pebbleMat, bandMat);
        this.specimenMaterials.set(def.id, [pebbleMat, bandMat]);
      } else if (def.id === 'vidro-marinho') {
        // Frosted tumbled sea-glass — uses transparency + clearcoat + iridescence (never expensive transmission!)
        const glassMat = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color('#5bc5bc'),
          emissive: new THREE.Color('#1a5a56'),
          emissiveIntensity: 0.22,
          roughness: 0.26,
          metalness: 0.04,
          transparent: true,
          opacity: 0.82,
          clearcoat: 0.85,
          clearcoatRoughness: 0.2,
          iridescence: 0.45,
        });
        this.materials.push(glassMat);
        this.specimenMaterials.set(def.id, [glassMat]);
      } else {
        this.specimenMaterials.set(def.id, [this.driftwoodMat]);
      }
    });
  }

  /**
   * Builds a composite 3D interactive beach specimen grounded at y = 0 with a soft contact shadow.
   */
  public createSpecimenMesh(typeId: SpecimenTypeId, scaleMul = 1.0, includeShadow = true): THREE.Group {
    const def = SPECIMENS[typeId];
    const root = new THREE.Group();
    const mats = this.specimenMaterials.get(typeId)!;

    if (typeId === 'madeira-deriva') {
      const wood = createDriftwoodGroup(mats[0]);
      root.add(wood);
    } else if (typeId === 'vieira-coral') {
      const main = new THREE.Mesh(this.specimenGeos.get(typeId)!, mats[0]);
      main.castShadow = true;
      main.receiveShadow = true;
      root.add(main);
      // Hinged scalloped ears + tiny inner nacre bead accent
      const earGeo = new THREE.CylinderGeometry(0.032, 0.042, 0.024, 8);
      earGeo.scale(1.6, 0.55, 0.8);
      const earL = new THREE.Mesh(earGeo, mats[1]);
      earL.position.set(-0.045, 0.022, -0.155);
      const earR = new THREE.Mesh(earGeo, mats[1]);
      earR.position.set(0.045, 0.022, -0.155);
      this.geometries.push(earGeo);
      root.add(earL, earR);
    } else if (typeId === 'concha-marfim') {
      const top = new THREE.Mesh(this.specimenGeos.get(typeId)!, mats[0]);
      top.castShadow = true;
      top.receiveShadow = true;
      root.add(top);
      // Subtle pearlescent rim / pearl nestled inside
      const pearlGeo = new THREE.SphereGeometry(0.034, 14, 12);
      const pearl = new THREE.Mesh(pearlGeo, mats[1]);
      pearl.position.set(0, 0.035, 0.02);
      this.geometries.push(pearlGeo);
      root.add(pearl);
    } else if (def.category === 'estrelas') {
      const body = new THREE.Mesh(this.specimenGeos.get(typeId)!, mats[0]);
      body.castShadow = true;
      body.receiveShadow = true;
      root.add(body);
      // Organic dorsal center ring of tiny smooth ossicle dots for close-up detail
      const dotGeo = new THREE.SphereGeometry(0.012, 8, 6);
      this.geometries.push(dotGeo);
      for (let k = 0; k < 5; k++) {
        const ang = (k / 5) * Math.PI * 2;
        const dot = new THREE.Mesh(dotGeo, mats[1]);
        dot.position.set(Math.cos(ang) * 0.075, 0.068, Math.sin(ang) * 0.075);
        dot.scale.set(1, 0.6, 1);
        root.add(dot);
      }
    } else {
      const mesh = new THREE.Mesh(this.specimenGeos.get(typeId)!, mats[0]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
    }

    const finalScale = def.baseScale * scaleMul;
    root.scale.setScalar(finalScale);

    // Add soft radial contact shadow decal anchored underneath
    if (includeShadow) {
      const shadowGeo = new THREE.PlaneGeometry(0.66, 0.66);
      shadowGeo.rotateX(-Math.PI / 2);
      const shadow = new THREE.Mesh(shadowGeo, this.contactShadowMat);
      shadow.position.y = 0.008;
      shadow.userData.noAO = true;
      shadow.userData.isContactShadow = true;
      this.geometries.push(shadowGeo);
      root.add(shadow);
    }

    return root;
  }

  /**
   * Builds natural coastal granite boulders, cove headlands, swaying cozy palms,
   * and instanced sea-grass tufts that frame the beach without artificial walls.
   */
  public createCoastalScenery(
    getGroundY: (x: number, z: number) => number,
    windUniform: { value: number }
  ): THREE.Group {
    const scenery = new THREE.Group();
    scenery.name = 'coastal-scenery';

    // 1. Sculpted rounded coastal boulders embracing the left and right edges of the cove
    const boulderSpecs: Array<[number, number, number, number, number]> = [
      // [x, z, radius, flattenY, seed]
      [-11.8, 1.5, 2.5, 0.62, 11],
      [-10.2, 4.4, 1.7, 0.58, 12],
      [-13.4, -1.6, 3.2, 0.54, 13],
      [-9.1, -0.4, 1.05, 0.52, 14],
      [-7.9, -1.5, 0.68, 0.55, 15],
      [11.4, 2.2, 2.35, 0.6, 21],
      [13.1, -0.8, 3.0, 0.56, 22],
      [9.4, 0.4, 1.15, 0.48, 23],
      [8.3, -1.1, 0.65, 0.54, 24],
      [10.2, 5.8, 1.65, 0.62, 25],
      [-6.8, 9.6, 1.55, 0.56, 31],
      [6.4, 9.9, 1.45, 0.52, 32],
      [-1.8, 11.4, 1.9, 0.5, 33],
      // Distant scenic sea stacks out in the turquoise bay
      [-20.5, -16.0, 4.2, 0.72, 41],
      [23.0, -19.5, 5.1, 0.65, 42],
    ];

    for (const [x, z, rad, flat, seed] of boulderSpecs) {
      const geo = createRockGeometry(rad, flat, seed, 3);
      this.geometries.push(geo);
      const mesh = new THREE.Mesh(geo, this.rockMat);
      const gy = getGroundY(x, z);
      mesh.position.set(x, gy - rad * flat * 0.28, z);
      mesh.rotation.y = seed * 1.17;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scenery.add(mesh);
    }

    // 2. Stylized cozy coastal palms on the elevated left & right cove headlands
    const palmTrunkMat = new THREE.MeshStandardMaterial({
      map: this.driftwoodPBR.map,
      normalMap: this.driftwoodPBR.normalMap,
      color: new THREE.Color('#a48567'),
      roughness: 0.9,
      metalness: 0.0,
    });
    const palmLeafMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#4f8a5b'),
      roughness: 0.62,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const coconutMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#6f5037'),
      roughness: 0.82,
    });
    this.materials.push(palmTrunkMat, palmLeafMat, coconutMat);

    // Gentle wind vertex sway injected into foliage material + matching custom depth material for moving shadows
    const applyWindShader = (mat: THREE.Material, swayAmp: number) => {
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uWindTime = windUniform;
        shader.vertexShader = 'uniform float uWindTime;\n' + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float wFactor = clamp(uv.y, 0.0, 1.0);
          float phase = uWindTime * 1.45 + position.x * 0.6 + position.z * 0.5;
          transformed.x += sin(phase) * ${swayAmp.toFixed(3)} * wFactor * wFactor;
          transformed.y += cos(phase * 1.2) * ${(swayAmp * 0.35).toFixed(3)} * wFactor;
          `
        );
      };
    };
    applyWindShader(palmLeafMat, 0.14);

    const palmDepthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      side: THREE.DoubleSide,
    });
    applyWindShader(palmDepthMat, 0.14);
    this.materials.push(palmDepthMat);

    const buildPalm = (x: number, z: number, height: number, leanX: number, leanZ: number, rotY: number) => {
      const palm = new THREE.Group();
      const gy = getGroundY(x, z);
      palm.position.set(x, gy - 0.15, z);

      const trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(leanX * 0.35, height * 0.38, leanZ * 0.35),
        new THREE.Vector3(leanX * 0.78, height * 0.74, leanZ * 0.78),
        new THREE.Vector3(leanX, height, leanZ),
      ]);
      const trunkGeo = createTaperedTube(
        trunkCurve,
        18,
        10,
        (t) => (0.24 * (1 - t * 0.52)) * (1 + Math.sin(t * 48) * 0.04),
        true
      );
      this.geometries.push(trunkGeo);
      const trunk = new THREE.Mesh(trunkGeo, palmTrunkMat);
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      palm.add(trunk);

      const crown = new THREE.Group();
      crown.position.set(leanX, height, leanZ);
      crown.rotation.y = rotY;
      palm.add(crown);

      // 3 cozy coconuts tucked under crown
      const cocoGeo = new THREE.SphereGeometry(0.13, 10, 8);
      this.geometries.push(cocoGeo);
      for (let c = 0; c < 3; c++) {
        const a = (c / 3) * Math.PI * 2;
        const coco = new THREE.Mesh(cocoGeo, coconutMat);
        coco.position.set(Math.cos(a) * 0.16, -0.1, Math.sin(a) * 0.16);
        coco.scale.set(0.95, 1.15, 0.95);
        coco.castShadow = true;
        crown.add(coco);
      }

      // 9 arched sculpted palm fronds (drooping graceful ribbons)
      const frondCount = 9;
      for (let f = 0; f < frondCount; f++) {
        const angle = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.14;
        const len = 2.0 + (f % 3) * 0.28;
        const frondGeo = new THREE.PlaneGeometry(0.68, len, 4, 12);
        const fPos = frondGeo.getAttribute('position');
        for (let i = 0; i < fPos.count; i++) {
          const lx = fPos.getX(i);
          const ly = fPos.getY(i) + len * 0.5; // 0 at stem .. len at tip
          const t = ly / len;
          // Leaf tapers to soft pointed tip and folds in a gentle V
          const widthScale = Math.sin(Math.pow(t, 0.65) * Math.PI) * 1.05;
          const xOut = lx * widthScale;
          const archY = Math.sin(t * Math.PI * 0.85) * 0.55 - t * t * 0.72 - Math.abs(xOut) * 0.24;
          fPos.setXYZ(i, xOut, archY, ly);
        }
        frondGeo.computeVertexNormals();
        this.geometries.push(frondGeo);

        const frond = new THREE.Mesh(frondGeo, palmLeafMat);
        frond.customDepthMaterial = palmDepthMat;
        frond.rotation.y = angle;
        frond.rotation.x = -0.15 + (f % 2) * 0.22;
        frond.castShadow = true;
        frond.receiveShadow = true;
        crown.add(frond);
      }

      scenery.add(palm);
    };

    buildPalm(-11.4, 5.2, 4.9, 1.35, -0.65, 0.4);
    buildPalm(-12.8, 7.6, 4.1, 0.85, -0.95, 1.9);
    buildPalm(11.6, 6.2, 4.6, -1.2, -0.55, 1.2);

    // 3. Instanced coastal dune grass tufts along the upper sandy ridge (1 single draw call!)
    const bladeGeo = new THREE.PlaneGeometry(0.085, 0.68, 1, 5);
    const bPos = bladeGeo.getAttribute('position');
    for (let i = 0; i < bPos.count; i++) {
      const y = bPos.getY(i) + 0.34;
      const t = y / 0.68;
      bPos.setX(i, bPos.getX(i) * (1 - t * 0.88));
      bPos.setY(i, y);
      bPos.setZ(i, t * t * 0.16);
    }
    bladeGeo.computeVertexNormals();
    this.geometries.push(bladeGeo);

    const grassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#7da366'),
      roughness: 0.75,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    applyWindShader(grassMat, 0.09);
    this.materials.push(grassMat);

    const bladeCount = 190;
    const grassInst = new THREE.InstancedMesh(bladeGeo, grassMat, bladeCount);
    grassInst.castShadow = false;
    grassInst.receiveShadow = true;

    const rand = seededRandom(4021);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const clusterCenters: Array<[number, number]> = [
      [-9.2, 6.8], [-8.1, 8.2], [-6.2, 9.1], [-3.8, 9.6], [-0.4, 10.2],
      [3.2, 9.8], [6.5, 9.2], [8.8, 7.8], [9.8, 6.1], [-10.4, 4.9],
    ];

    for (let i = 0; i < bladeCount; i++) {
      const [cx, cz] = clusterCenters[i % clusterCenters.length];
      const angle = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * 1.45;
      const gx = cx + Math.cos(angle) * dist;
      const gz = cz + Math.sin(angle) * dist;
      const gy = getGroundY(gx, gz);

      dummy.position.set(gx, gy - 0.03, gz);
      dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25);
      const s = 0.72 + rand() * 0.58;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      grassInst.setMatrixAt(i, dummy.matrix);

      color.setHSL(0.25 + (rand() - 0.5) * 0.05, 0.28 + rand() * 0.14, 0.44 + rand() * 0.14);
      grassInst.setColorAt(i, color);
    }
    grassInst.instanceMatrix.needsUpdate = true;
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    grassInst.computeBoundingSphere();
    scenery.add(grassInst);

    // 4. Instanced decorative tiny underwater pebbles along the shallow seabed (1 draw call)
    const miniPebbleGeo = createRockGeometry(0.11, 0.45, 99, 1);
    this.geometries.push(miniPebbleGeo);
    const miniPebbleMat = new THREE.MeshStandardMaterial({
      color: '#a3a8a6',
      roughness: 0.48,
      metalness: 0.02,
    });
    this.materials.push(miniPebbleMat);

    const seabedCount = 95;
    const seabedInst = new THREE.InstancedMesh(miniPebbleGeo, miniPebbleMat, seabedCount);
    seabedInst.receiveShadow = true;
    seabedInst.castShadow = false;
    for (let i = 0; i < seabedCount; i++) {
      const px = (rand() - 0.5) * 20;
      const pz = -5.5 + rand() * 6.2;
      const py = getGroundY(px, pz);
      dummy.position.set(px, py - 0.01, pz);
      dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
      const s = 0.5 + rand() * 1.1;
      dummy.scale.set(s * (0.8 + rand() * 0.4), s * 0.7, s);
      dummy.updateMatrix();
      seabedInst.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.09 + rand() * 0.08, 0.1 + rand() * 0.14, 0.42 + rand() * 0.25);
      seabedInst.setColorAt(i, color);
    }
    seabedInst.instanceMatrix.needsUpdate = true;
    if (seabedInst.instanceColor) seabedInst.instanceColor.needsUpdate = true;
    seabedInst.computeBoundingSphere();
    scenery.add(seabedInst);

    return scenery;
  }

  /**
   * Renders real 3D studio portrait thumbnails of all 10 procedural specimens via a WebGLRenderTarget
   * so the Collection gallery displays true miniature renders of the exact 3D objects.
   */
  public renderThumbnails(renderer: THREE.WebGLRenderer): Partial<Record<SpecimenTypeId, string>> {
    const size = 128;
    const rt = new THREE.WebGLRenderTarget(size, size, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });

    const thumbScene = new THREE.Scene();
    thumbScene.background = new THREE.Color('#f4ede1');

    const hemi = new THREE.HemisphereLight('#fffaf2', '#d7c7b0', 1.4);
    thumbScene.add(hemi);
    const key = new THREE.DirectionalLight('#fff2d6', 2.4);
    key.position.set(2.2, 3.2, 2.5);
    thumbScene.add(key);
    const rim = new THREE.DirectionalLight('#9ed8e8', 0.9);
    rim.position.set(-2.5, 1.5, -2.0);
    thumbScene.add(rim);

    const cam = new THREE.PerspectiveCamera(34, 1, 0.05, 10);
    cam.position.set(0.55, 0.58, 0.85);
    cam.lookAt(0, 0.04, 0);

    const pixelBuffer = new Uint8Array(size * size * 4);
    const outCanvas = document.createElement('canvas');
    outCanvas.width = size;
    outCanvas.height = size;
    const outCtx = outCanvas.getContext('2d')!;
    const imgData = outCtx.createImageData(size, size);

    const result: Partial<Record<SpecimenTypeId, string>> = {};
    const prevTarget = renderer.getRenderTarget();
    const prevToneMapping = renderer.toneMapping;
    const prevExposure = renderer.toneMappingExposure;

    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    for (const def of SPECIMEN_LIST) {
      const obj = this.createSpecimenMesh(def.id, 1.0, false);
      // Center bounding box neatly in thumbnail frame
      const box = new THREE.Box3().setFromObject(obj);
      const center = new THREE.Vector3();
      const dim = new THREE.Vector3();
      box.getCenter(center);
      box.getSize(dim);
      const maxDim = Math.max(dim.x, dim.y, dim.z, 0.15);
      const fitScale = 0.52 / maxDim;
      obj.scale.multiplyScalar(fitScale);
      obj.position.set(-center.x * fitScale, -center.y * fitScale, -center.z * fitScale);
      obj.rotation.set(0.22, -0.55, 0.06);

      thumbScene.add(obj);
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(thumbScene, cam);
      renderer.readRenderTargetPixels(rt, 0, 0, size, size, pixelBuffer);
      thumbScene.remove(obj);

      // Flip Y when copying from WebGL framebuffer to 2D canvas
      for (let y = 0; y < size; y++) {
        const srcRow = (size - 1 - y) * size * 4;
        const dstRow = y * size * 4;
        for (let x = 0; x < size * 4; x++) {
          imgData.data[dstRow + x] = pixelBuffer[srcRow + x];
        }
      }
      outCtx.putImageData(imgData, 0, 0);
      result[def.id] = outCanvas.toDataURL('image/png');
    }

    renderer.setRenderTarget(prevTarget);
    renderer.toneMapping = prevToneMapping;
    renderer.toneMappingExposure = prevExposure;
    rt.dispose();
    return result;
  }

  public dispose(): void {
    this.textures.forEach((t) => t.dispose());
    this.extraTextures.forEach((t) => t.dispose());
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
