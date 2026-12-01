import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  MATERIAL_SPECS,
  type MaterialId,
  type SculptureNodeConfig,
  type SculptureNodeKind,
} from '../types/resonance';
import type { PBRMaterialLibrary } from './pbr';

// Zero-GC scratch objects shared across module
const _m4 = new THREE.Matrix4();
const _v3 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

export function createContactShadowPlane(
  pbr: PBRMaterialLibrary,
  width: number,
  depth: number,
  opacity = 0.55,
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, depth);
  geo.rotateX(-Math.PI / 2);
  const mat = pbr.createContactShadowMaterial(opacity);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.004;
  mesh.userData.noAO = true;
  mesh.renderOrder = 1;
  return mesh;
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}

// Bessel J_n approximation for circular membrane/plate modes
function besselApprox(n: number, x: number): number {
  if (n === 0) {
    // J0 oscillating radial profile
    return Math.cos(x) / Math.sqrt(1 + 0.35 * x * x);
  }
  const env = Math.pow(Math.min(1, x / (n + 0.6)), Math.min(3, n));
  return env * Math.sin(x - (n * Math.PI) / 2 + 0.45) / Math.sqrt(1 + 0.28 * x * x);
}

// ============================================================================
// STUDIO ARCHITECTURE (Workbench, Diffuser Wall, Window Frame)
// ============================================================================
export function buildStudioArchitecture(pbr: PBRMaterialLibrary): {
  group: THREE.Group;
  windowGlowMat: THREE.MeshBasicMaterial;
  benchSurfaceY: number;
} {
  const group = new THREE.Group();
  group.name = 'AcousticStudioRoom';

  const walnutMat = pbr.createWalnutMaterial(2, 2);
  const slateMat = pbr.createSlateMaterial(3, 2);
  const feltMat = pbr.createFeltMaterial(4, 2);
  const brassMat = pbr.createMaterial('brass', 1, 1);
  const ironMat = pbr.createCastIronMaterial();

  // Floor below bench
  const floorGeo = new THREE.PlaneGeometry(18, 18);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x0d0e11,
    roughness: 0.88,
    metalness: 0.05,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -0.82;
  floor.receiveShadow = true;
  group.add(floor);

  // Workbench top: honed slate slab inlaid inside walnut frame (top surface at y = 0)
  const slateSlabGeo = new RoundedBoxGeometry(2.72, 0.06, 1.72, 3, 0.012);
  const slateSlab = new THREE.Mesh(slateSlabGeo, slateMat);
  slateSlab.position.y = -0.03;
  slateSlab.receiveShadow = true;
  slateSlab.castShadow = true;
  group.add(slateSlab);

  // Outer walnut apron frame around slate slab
  const frontBackGeo = new RoundedBoxGeometry(2.88, 0.075, 0.09, 2, 0.01);
  const leftRightGeo = new RoundedBoxGeometry(0.09, 0.075, 1.72, 2, 0.01);
  const apronParts = [
    frontBackGeo.clone().translate(0, -0.035, 0.89),
    frontBackGeo.clone().translate(0, -0.035, -0.89),
    leftRightGeo.clone().translate(-1.39, -0.035, 0),
    leftRightGeo.clone().translate(1.39, -0.035, 0),
  ];
  const mergedApron = mergeGeometries(apronParts);
  apronParts.forEach((g) => g.dispose());
  frontBackGeo.dispose();
  leftRightGeo.dispose();
  const apronMesh = new THREE.Mesh(mergedApron, walnutMat);
  apronMesh.castShadow = true;
  apronMesh.receiveShadow = true;
  group.add(apronMesh);

  // Brass inlay measurement grid lines on the slate bench (subtle, polygonOffset)
  const gridPoints: THREE.Vector3[] = [];
  for (let x = -1.2; x <= 1.21; x += 0.3) {
    gridPoints.push(new THREE.Vector3(x, 0.002, -0.75), new THREE.Vector3(x, 0.002, 0.75));
  }
  for (let z = -0.6; z <= 0.61; z += 0.3) {
    gridPoints.push(new THREE.Vector3(-1.25, 0.002, z), new THREE.Vector3(1.25, 0.002, z));
  }
  const gridGeo = new THREE.BufferGeometry().setFromPoints(gridPoints);
  const gridMat = new THREE.LineBasicMaterial({
    color: 0x8f7443,
    transparent: true,
    opacity: 0.22,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const gridLines = new THREE.LineSegments(gridGeo, gridMat);
  gridLines.userData.noAO = true;
  group.add(gridLines);

  // Workbench heavy cast-iron legs
  const legGeo = new RoundedBoxGeometry(0.08, 0.76, 0.08, 2, 0.01);
  const legParts = [
    legGeo.clone().translate(-1.26, -0.44, -0.76),
    legGeo.clone().translate(1.26, -0.44, -0.76),
    legGeo.clone().translate(-1.26, -0.44, 0.76),
    legGeo.clone().translate(1.26, -0.44, 0.76),
  ];
  const mergedLegs = mergeGeometries(legParts);
  legParts.forEach((g) => g.dispose());
  legGeo.dispose();
  const legsMesh = new THREE.Mesh(mergedLegs, ironMat);
  legsMesh.castShadow = true;
  group.add(legsMesh);

  // Brass corner brackets on bench
  const bracketGeo = new RoundedBoxGeometry(0.06, 0.082, 0.06, 2, 0.006);
  const bracketParts = [
    bracketGeo.clone().translate(-1.41, -0.035, -0.9),
    bracketGeo.clone().translate(1.41, -0.035, -0.9),
    bracketGeo.clone().translate(-1.41, -0.035, 0.9),
    bracketGeo.clone().translate(1.41, -0.035, 0.9),
  ];
  const mergedBrackets = mergeGeometries(bracketParts);
  bracketParts.forEach((g) => g.dispose());
  bracketGeo.dispose();
  group.add(new THREE.Mesh(mergedBrackets, brassMat));

  // Back acoustic chamber wall (dark felt backing + vertical timber QRD diffuser slats)
  const wallGeo = new THREE.BoxGeometry(10.0, 5.2, 0.16);
  const backWall = new THREE.Mesh(wallGeo, feltMat);
  backWall.position.set(0, 1.55, -2.55);
  backWall.receiveShadow = true;
  group.add(backWall);

  // 34 staggered acoustic wood diffuser slats via InstancedMesh
  const slatCount = 34;
  const slatGeo = new RoundedBoxGeometry(0.08, 2.85, 0.12, 2, 0.008);
  const slats = new THREE.InstancedMesh(slatGeo, walnutMat, slatCount);
  slats.castShadow = true;
  slats.receiveShadow = true;
  const qrdPattern = [1, 4, 2, 2, 4, 1, 0, 1, 4, 2, 2, 4, 1, 3, 2, 1, 4];
  for (let i = 0; i < slatCount; i++) {
    const x = -2.4 + (i / (slatCount - 1)) * 4.8;
    const depthOffset = (qrdPattern[i % qrdPattern.length] / 4) * 0.09;
    _v3.set(x, 1.15, -2.42 + depthOffset);
    _q.identity();
    _s.set(1, 0.94 + (i % 3) * 0.04, 1 + depthOffset * 4);
    _m4.compose(_v3, _q, _s);
    slats.setMatrixAt(i, _m4);
  }
  slats.instanceMatrix.needsUpdate = true;
  slats.computeBoundingSphere();
  group.add(slats);

  // Studio side window frame on upper-left wall (emissive softbox + mullion grille)
  const windowGroup = new THREE.Group();
  windowGroup.position.set(-2.55, 1.95, -1.35);
  windowGroup.rotation.y = Math.PI / 2.6;

  const winFrameGeo = new RoundedBoxGeometry(1.55, 1.25, 0.08, 2, 0.01);
  const winFrame = new THREE.Mesh(winFrameGeo, ironMat);
  windowGroup.add(winFrame);

  const windowGlowMat = new THREE.MeshBasicMaterial({ color: 0xffdeb0 });
  const winPane = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 1.08), windowGlowMat);
  winPane.position.z = 0.044;
  winPane.userData.noAO = true;
  windowGroup.add(winPane);

  // Mullions casting architectural frame feel
  const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.12, 0.03), ironMat);
  mullionV.position.z = 0.055;
  const mullionH = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.035, 0.03), ironMat);
  mullionH.position.z = 0.055;
  windowGroup.add(mullionV, mullionH);
  group.add(windowGroup);

  return { group, windowGlowMat, benchSurfaceY: 0 };
}

// ============================================================================
// 1. CHLADNI PLATE RIG (Square / Circular + 2800 Instanced Sand Grains)
// ============================================================================
export class ChladniInstrument {
  public group = new THREE.Group();
  public hitMesh: THREE.Mesh;

  private plateGeo: THREE.BufferGeometry;
  private plateBaseY: Float32Array;
  private plateMaterial: THREE.MeshPhysicalMaterial;
  private exciterRingMat: THREE.MeshStandardMaterial;

  private sandMesh: THREE.InstancedMesh;
  private sandCount = 2600;
  private sandX: Float32Array;
  private sandZ: Float32Array;
  private sandY: Float32Array;
  private sandVx: Float32Array;
  private sandVz: Float32Array;
  private sandScale: Float32Array;

  private shape: 'square' | 'circle' = 'square';
  private plateRadius = 0.44;
  private plateY = 0.22;
  private segs = 56;
  private stirX = 0;
  private stirZ = 0;
  private stirEnergy = 0;

  constructor(private pbr: PBRMaterialLibrary, materialId: MaterialId) {
    this.group.name = 'ChladniInstrument';

    const ironMat = pbr.createCastIronMaterial();
    const brassMat = pbr.createMaterial('brass', 1, 1);
    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.9, metalness: 0.05 });

    // Contact shadow
    this.group.add(createContactShadowPlane(pbr, 0.85, 0.85, 0.62));

    // Cast-iron plinth base (LatheGeometry stepped cylinder)
    const plinthPoints = [
      new THREE.Vector2(0.0, 0.015),
      new THREE.Vector2(0.24, 0.015),
      new THREE.Vector2(0.24, 0.035),
      new THREE.Vector2(0.21, 0.055),
      new THREE.Vector2(0.11, 0.068),
      new THREE.Vector2(0.095, 0.14),
      new THREE.Vector2(0.0, 0.14),
    ];
    const plinthGeo = new THREE.LatheGeometry(plinthPoints, 40);
    const plinth = new THREE.Mesh(plinthGeo, ironMat);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.group.add(plinth);

    // 4 knurled brass leveling feet
    const footGeo = new THREE.CylinderGeometry(0.022, 0.026, 0.022, 16);
    const footParts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      footParts.push(
        footGeo.clone().translate(Math.cos(ang) * 0.205, 0.011, Math.sin(ang) * 0.205),
      );
    }
    footGeo.dispose();
    const feetMesh = new THREE.Mesh(mergeGeometries(footParts), brassMat);
    footParts.forEach((g) => g.dispose());
    feetMesh.castShadow = true;
    this.group.add(feetMesh);

    // Copper coil / electromagnetic driver collar + luminous status ring
    const collarGeo = new THREE.CylinderGeometry(0.058, 0.068, 0.065, 32);
    const collar = new THREE.Mesh(collarGeo, pbr.createMaterial('copper', 1, 1));
    collar.position.y = 0.172;
    collar.castShadow = true;
    this.group.add(collar);

    this.exciterRingMat = new THREE.MeshStandardMaterial({
      color: 0xe3a857,
      emissive: 0xe3a857,
      emissiveIntensity: 0.6,
      roughness: 0.3,
    });
    const ringGeo = new THREE.TorusGeometry(0.064, 0.004, 10, 36);
    ringGeo.rotateX(Math.PI / 2);
    const ringMesh = new THREE.Mesh(ringGeo, this.exciterRingMat);
    ringMesh.position.y = 0.142;
    this.group.add(ringMesh);

    // Rubber isolation pad & machined center collet nut above plate
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.012, 24), rubberMat);
    pad.position.y = this.plateY - 0.006;
    this.group.add(pad);

    const colletGeo = new THREE.CylinderGeometry(0.018, 0.024, 0.022, 6);
    const collet = new THREE.Mesh(colletGeo, brassMat);
    collet.position.y = this.plateY + 0.011;
    collet.castShadow = true;
    this.group.add(collet);

    // Plate geometry (created dynamically)
    this.plateMaterial = pbr.createMaterial(materialId, 1, 1);
    this.plateMaterial.side = THREE.DoubleSide;
    this.plateGeo = this.buildPlateGeometry('square');
    this.plateBaseY = new Float32Array(this.plateGeo.attributes.position.count);
    this.cachePlateBaseY();

    this.hitMesh = new THREE.Mesh(this.plateGeo, this.plateMaterial);
    this.hitMesh.position.y = this.plateY;
    this.hitMesh.castShadow = true;
    this.hitMesh.receiveShadow = true;
    this.hitMesh.userData.interactiveType = 'chladni';
    this.group.add(this.hitMesh);

    // Sand grains (InstancedMesh of small faceted quartz polyhedra)
    const grainGeo = new THREE.DodecahedronGeometry(0.0042, 0);
    const grainMat = new THREE.MeshStandardMaterial({
      color: 0xf2e8d2,
      roughness: 0.72,
      metalness: 0.02,
      emissive: 0x3b2a12,
      emissiveIntensity: 0.12,
    });
    this.sandMesh = new THREE.InstancedMesh(grainGeo, grainMat, this.sandCount);
    this.sandMesh.userData.noAO = true;
    this.sandMesh.frustumCulled = false;

    this.sandX = new Float32Array(this.sandCount);
    this.sandZ = new Float32Array(this.sandCount);
    this.sandY = new Float32Array(this.sandCount);
    this.sandVx = new Float32Array(this.sandCount);
    this.sandVz = new Float32Array(this.sandCount);
    this.sandScale = new Float32Array(this.sandCount);

    for (let i = 0; i < this.sandCount; i++) {
      this.sandScale[i] = 0.65 + Math.random() * 0.75;
    }
    this.scatterSand();
    this.group.add(this.sandMesh);
  }

  private buildPlateGeometry(shape: 'square' | 'circle'): THREE.BufferGeometry {
    if (shape === 'square') {
      const geo = new THREE.PlaneGeometry(this.plateRadius * 2, this.plateRadius * 2, this.segs, this.segs);
      geo.rotateX(-Math.PI / 2);
      return geo;
    }
    // Circular subdivided disc
    const rings = 36;
    const radSegs = 64;
    const positions: number[] = [0, 0, 0];
    const uvs: number[] = [0.5, 0.5];
    const indices: number[] = [];

    for (let r = 1; r <= rings; r++) {
      const rad = (r / rings) * this.plateRadius;
      for (let s = 0; s < radSegs; s++) {
        const theta = (s / radSegs) * Math.PI * 2;
        const x = Math.cos(theta) * rad;
        const z = Math.sin(theta) * rad;
        positions.push(x, 0, z);
        uvs.push(x / (this.plateRadius * 2) + 0.5, z / (this.plateRadius * 2) + 0.5);
      }
    }
    for (let s = 0; s < radSegs; s++) {
      const next = (s + 1) % radSegs;
      indices.push(0, 1 + next, 1 + s);
    }
    for (let r = 1; r < rings; r++) {
      const rowStart = 1 + (r - 1) * radSegs;
      const nextRowStart = 1 + r * radSegs;
      for (let s = 0; s < radSegs; s++) {
        const next = (s + 1) % radSegs;
        const a = rowStart + s;
        const b = rowStart + next;
        const c = nextRowStart + s;
        const d = nextRowStart + next;
        indices.push(a, b, d, a, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private cachePlateBaseY(): void {
    const pos = this.plateGeo.attributes.position;
    if (this.plateBaseY.length !== pos.count) {
      this.plateBaseY = new Float32Array(pos.count);
    }
    for (let i = 0; i < pos.count; i++) {
      this.plateBaseY[i] = pos.getY(i);
    }
  }

  public setShape(shape: 'square' | 'circle'): void {
    if (this.shape === shape) return;
    this.shape = shape;
    const oldGeo = this.plateGeo;
    this.plateGeo = this.buildPlateGeometry(shape);
    this.cachePlateBaseY();
    this.hitMesh.geometry = this.plateGeo;
    oldGeo.dispose();
    this.scatterSand();
  }

  public setMaterial(materialId: MaterialId): void {
    const nextMat = this.pbr.createMaterial(materialId, 1, 1);
    nextMat.side = THREE.DoubleSide;
    this.hitMesh.material = nextMat;
    this.plateMaterial = nextMat;
  }

  public scatterSand(): void {
    const rMax = this.plateRadius * 0.94;
    for (let i = 0; i < this.sandCount; i++) {
      if (this.shape === 'square') {
        this.sandX[i] = (Math.random() * 2 - 1) * rMax;
        this.sandZ[i] = (Math.random() * 2 - 1) * rMax;
      } else {
        const rad = Math.sqrt(Math.random()) * rMax;
        const theta = Math.random() * Math.PI * 2;
        this.sandX[i] = Math.cos(theta) * rad;
        this.sandZ[i] = Math.sin(theta) * rad;
      }
      this.sandY[i] = 0;
      this.sandVx[i] = 0;
      this.sandVz[i] = 0;
    }
    this.syncSandMatrices(0, 0);
  }

  public stirAtLocalPoint(x: number, z: number, strength = 1.0): void {
    this.stirX = x;
    this.stirZ = z;
    this.stirEnergy = Math.min(1.5, this.stirEnergy + strength * 0.8);
  }

  public evaluateMode(nx: number, nz: number, n: number, m: number): number {
    if (this.shape === 'square') {
      const a = Math.cos(n * Math.PI * nx) * Math.cos(m * Math.PI * nz);
      const b = Math.cos(m * Math.PI * nx) * Math.cos(n * Math.PI * nz);
      return 0.5 * (a - b);
    }
    // Circular Chladni eigenmode
    const r = Math.min(1, Math.hypot(nx, nz));
    const theta = Math.atan2(nz, nx);
    const radialScale = (m + 0.65) * Math.PI;
    return Math.cos(n * theta) * besselApprox(n, r * radialScale);
  }

  public update(
    dt: number,
    time: number,
    playing: boolean,
    frequency: number,
    tension: number,
    damping: number,
    amplitude: number,
    modeN: number,
    modeM: number,
    materialId: MaterialId,
  ): { resonantMatch: number; nearestModeLabel: string } {
    const spec = MATERIAL_SPECS[materialId];
    // Compute how close driving frequency is to an idealized eigenfrequency f_nm ~ c * (n^2 + m^2)
    const targetFreq = Math.max(60, Math.min(1150, (modeN * modeN + modeM * modeM) * 14 * spec.waveSpeed * (0.7 + tension * 0.6)));
    const relDiff = Math.abs(frequency - targetFreq) / Math.max(40, targetFreq);
    const resonantMatch = Math.exp(-relDiff * relDiff * (16 - damping * 8));

    const effectiveAmp = playing ? amplitude * (0.28 + resonantMatch * 0.92) : 0;
    this.exciterRingMat.emissiveIntensity = playing ? 0.5 + resonantMatch * 1.9 : 0.15;

    // 1. Subtly flex the metallic plate vertices in Y so specular light catches standing waves
    const pos = this.plateGeo.attributes.position;
    const flexVisual = effectiveAmp * 0.011;
    const phase = Math.sin(time * Math.min(48, 12 + frequency * 0.04));
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const pz = pos.getZ(i);
      const nx = px / this.plateRadius;
      const nz = pz / this.plateRadius;
      const zVal = this.evaluateMode(nx, nz, modeN, modeM);
      pos.setY(i, this.plateBaseY[i] + zVal * flexVisual * phase);
    }
    pos.needsUpdate = true;
    if (playing) {
      this.plateGeo.computeVertexNormals();
    }

    // 2. Migrate instanced quartz sand grains physically toward nodal lines (Z -> 0)
    const step = Math.max(dt, 1 / 120);
    const eps = 0.018;
    const rMax = this.plateRadius * 0.95;
    const colletClear = 0.036;

    if (playing || this.stirEnergy > 0.01) {
      const drive = effectiveAmp * (1.0 - spec.baseDamping * 0.35);
      for (let i = 0; i < this.sandCount; i++) {
        let x = this.sandX[i];
        let z = this.sandZ[i];
        const nx = x / this.plateRadius;
        const nz = z / this.plateRadius;

        const zCenter = this.evaluateMode(nx, nz, modeN, modeM);
        const energyHere = zCenter * zCenter;

        // Finite-difference gradient of Z^2 pushes grains downhill into nodal troughs
        const zPx = this.evaluateMode(nx + eps, nz, modeN, modeM);
        const zPz = this.evaluateMode(nx, nz + eps, modeN, modeM);
        const gradX = (zPx * zPx - energyHere) / eps;
        const gradZ = (zPz * zPz - energyHere) / eps;

        const forceScale = drive * 0.65;
        this.sandVx[i] = (this.sandVx[i] - gradX * forceScale * step) * 0.86;
        this.sandVz[i] = (this.sandVz[i] - gradZ * forceScale * step) * 0.86;

        // Acoustic agitation kick proportional to local antinode amplitude
        const kick = Math.abs(zCenter) * drive * 0.42;
        this.sandVx[i] += (Math.random() - 0.5) * kick * step * 6.0;
        this.sandVz[i] += (Math.random() - 0.5) * kick * step * 6.0;

        // Direct cursor stir interaction
        if (this.stirEnergy > 0.02) {
          const dxS = x - this.stirX;
          const dzS = z - this.stirZ;
          const dSq = dxS * dxS + dzS * dzS;
          if (dSq < 0.018) {
            const invD = 1 / (Math.sqrt(dSq) + 0.015);
            this.sandVx[i] += dxS * invD * this.stirEnergy * 0.08;
            this.sandVz[i] += dzS * invD * this.stirEnergy * 0.08;
          }
        }

        x += this.sandVx[i] * step * 16;
        z += this.sandVz[i] * step * 16;

        // Keep out of center brass collet nut
        const centerDist = Math.hypot(x, z);
        if (centerDist < colletClear) {
          const push = (colletClear + 0.004) / (centerDist + 0.0001);
          x *= push;
          z *= push;
        }

        // Keep inside plate bounds
        if (this.shape === 'square') {
          if (x > rMax) { x = rMax; this.sandVx[i] *= -0.5; }
          if (x < -rMax) { x = -rMax; this.sandVx[i] *= -0.5; }
          if (z > rMax) { z = rMax; this.sandVz[i] *= -0.5; }
          if (z < -rMax) { z = -rMax; this.sandVz[i] *= -0.5; }
        } else {
          const d = Math.hypot(x, z);
          if (d > rMax) {
            const s = rMax / d;
            x *= s;
            z *= s;
            this.sandVx[i] *= -0.4;
            this.sandVz[i] *= -0.4;
          }
        }

        this.sandX[i] = x;
        this.sandZ[i] = z;
        this.sandY[i] = zCenter * flexVisual * phase + Math.abs(zCenter) * drive * 0.008 * Math.random();
      }
    }

    this.stirEnergy = Math.max(0, this.stirEnergy - dt * 3.5);
    this.syncSandMatrices(0, 0);

    return {
      resonantMatch,
      nearestModeLabel: `Modo (${modeN}, ${modeM})`,
    };
  }

  private syncSandMatrices(_offsetX: number, _offsetZ: number): void {
    _q.identity();
    for (let i = 0; i < this.sandCount; i++) {
      _v3.set(this.sandX[i], this.plateY + 0.0035 + this.sandY[i], this.sandZ[i]);
      const sc = this.sandScale[i];
      _s.set(sc, sc * 0.72, sc);
      _m4.compose(_v3, _q, _s);
      this.sandMesh.setMatrixAt(i, _m4);
    }
    this.sandMesh.instanceMatrix.needsUpdate = true;
  }

  public getSandCount(): number {
    return this.sandCount;
  }
}

// ============================================================================
// 2. ACOUSTIC MEMBRANE (Turned Drum + Tension Rods + Modal Skin + Silica)
// ============================================================================
export class MembraneInstrument {
  public group = new THREE.Group();
  public hitMesh: THREE.Mesh;

  private skinGeo: THREE.BufferGeometry;
  private skinMat: THREE.MeshPhysicalMaterial;
  private skinRadius = 0.44;
  private skinY = 0.29;
  private rings = 40;
  private radSegs = 60;

  private powderMesh: THREE.InstancedMesh;
  private powderCount = 1600;
  private pR: Float32Array;
  private pTheta: Float32Array;
  private pScale: Float32Array;

  private impulseEnergy = 0;
  private impulsePhase = 0;
  private strikeAngle = 0;
  private strikeRadial = 0.35;

  constructor(private pbr: PBRMaterialLibrary, materialId: MaterialId) {
    this.group.name = 'MembraneInstrument';
    const walnutMat = pbr.createWalnutMaterial(2, 1);
    const brassMat = pbr.createMaterial('brass', 1, 1);
    const steelMat = pbr.createMaterial('steel', 1, 1);

    this.group.add(createContactShadowPlane(pbr, 1.05, 1.05, 0.62));

    // Turned wooden drum shell (LatheGeometry with decorative beadings)
    const shellProfile = [
      new THREE.Vector2(0.41, 0.012),
      new THREE.Vector2(0.45, 0.018),
      new THREE.Vector2(0.462, 0.08),
      new THREE.Vector2(0.466, 0.15),
      new THREE.Vector2(0.46, 0.23),
      new THREE.Vector2(0.448, 0.286),
      new THREE.Vector2(0.432, 0.288),
      new THREE.Vector2(0.425, 0.04),
    ];
    const shellGeo = new THREE.LatheGeometry(shellProfile, 48);
    const shell = new THREE.Mesh(shellGeo, walnutMat);
    shell.castShadow = true;
    shell.receiveShadow = true;
    this.group.add(shell);

    // Top brushed steel counterhoop rim
    const hoopGeo = new THREE.TorusGeometry(0.455, 0.014, 14, 56);
    hoopGeo.rotateX(Math.PI / 2);
    const hoop = new THREE.Mesh(hoopGeo, steelMat);
    hoop.position.y = this.skinY + 0.002;
    hoop.castShadow = true;
    this.group.add(hoop);

    // 8 machined brass tension lugs & rods around shell
    const lugCount = 8;
    const lugGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.25, 12);
    const nutGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.024, 6);
    const rodParts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < lugCount; i++) {
      const a = (i / lugCount) * Math.PI * 2;
      const rx = Math.cos(a) * 0.476;
      const rz = Math.sin(a) * 0.476;
      rodParts.push(lugGeo.clone().translate(rx, 0.165, rz));
      rodParts.push(nutGeo.clone().translate(rx, this.skinY + 0.014, rz));
    }
    lugGeo.dispose();
    nutGeo.dispose();
    const rodsMesh = new THREE.Mesh(mergeGeometries(rodParts), brassMat);
    rodParts.forEach((g) => g.dispose());
    rodsMesh.castShadow = true;
    this.group.add(rodsMesh);

    // Radial subdivided membrane geometry
    this.skinGeo = this.buildMembraneGeometry();
    this.skinMat = pbr.createMaterial(materialId, 1, 1);
    this.hitMesh = new THREE.Mesh(this.skinGeo, this.skinMat);
    this.hitMesh.position.y = this.skinY;
    this.hitMesh.receiveShadow = true;
    this.hitMesh.castShadow = true;
    this.hitMesh.userData.interactiveType = 'membrane';
    this.group.add(this.hitMesh);

    // Fine silica powder grains resting on membrane
    const grainGeo = new THREE.OctahedronGeometry(0.0038, 0);
    const grainMat = new THREE.MeshStandardMaterial({
      color: 0xf4ece0,
      roughness: 0.78,
    });
    this.powderMesh = new THREE.InstancedMesh(grainGeo, grainMat, this.powderCount);
    this.powderMesh.userData.noAO = true;
    this.powderMesh.frustumCulled = false;

    this.pR = new Float32Array(this.powderCount);
    this.pTheta = new Float32Array(this.powderCount);
    this.pScale = new Float32Array(this.powderCount);
    for (let i = 0; i < this.powderCount; i++) {
      this.pScale[i] = 0.7 + Math.random() * 0.7;
    }
    this.scatterPowder();
    this.group.add(this.powderMesh);
  }

  private buildMembraneGeometry(): THREE.BufferGeometry {
    const positions: number[] = [0, 0, 0];
    const uvs: number[] = [0.5, 0.5];
    const indices: number[] = [];

    for (let r = 1; r <= this.rings; r++) {
      const rad = (r / this.rings) * this.skinRadius;
      for (let s = 0; s < this.radSegs; s++) {
        const theta = (s / this.radSegs) * Math.PI * 2;
        const x = Math.cos(theta) * rad;
        const z = Math.sin(theta) * rad;
        positions.push(x, 0, z);
        uvs.push(x / (this.skinRadius * 2) + 0.5, z / (this.skinRadius * 2) + 0.5);
      }
    }

    for (let s = 0; s < this.radSegs; s++) {
      const next = (s + 1) % this.radSegs;
      indices.push(0, 1 + next, 1 + s);
    }
    for (let r = 1; r < this.rings; r++) {
      const row = 1 + (r - 1) * this.radSegs;
      const nextRow = 1 + r * this.radSegs;
      for (let s = 0; s < this.radSegs; s++) {
        const next = (s + 1) % this.radSegs;
        indices.push(row + s, row + next, nextRow + next, row + s, nextRow + next, nextRow + s);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  public setMaterial(materialId: MaterialId): void {
    const nextMat = this.pbr.createMaterial(materialId, 1, 1);
    this.hitMesh.material = nextMat;
    this.skinMat = nextMat;
  }

  public scatterPowder(): void {
    for (let i = 0; i < this.powderCount; i++) {
      this.pR[i] = Math.sqrt(Math.random()) * 0.92;
      this.pTheta[i] = Math.random() * Math.PI * 2;
    }
  }

  public strikeAtLocalPoint(x: number, z: number): { radialRatio: number } {
    const r = Math.min(0.95, Math.hypot(x, z) / this.skinRadius);
    this.strikeAngle = Math.atan2(z, x);
    this.strikeRadial = r;
    this.impulseEnergy = 1.0;
    this.impulsePhase = 0;
    return { radialRatio: r };
  }

  public update(
    dt: number,
    time: number,
    playing: boolean,
    frequency: number,
    tension: number,
    damping: number,
    amplitude: number,
    modeN: number,
    modeM: number,
    materialId: MaterialId,
  ): { resonantMatch: number; nearestModeLabel: string } {
    const spec = MATERIAL_SPECS[materialId];
    const targetFreq = Math.max(50, 95 * (0.55 + tension * 0.85) * spec.waveSpeed * (1 + modeN * 0.45 + modeM * 0.65));
    const relDiff = Math.abs(frequency - targetFreq) / Math.max(40, targetFreq);
    const resonantMatch = Math.exp(-relDiff * relDiff * 14);

    if (this.impulseEnergy > 0.001) {
      this.impulseEnergy = Math.max(0, this.impulseEnergy - dt * (0.45 + damping * 1.4 + spec.baseDamping));
      this.impulsePhase += dt * (14 + tension * 18);
    }

    const contAmp = playing ? amplitude * (0.28 + resonantMatch * 0.72) : 0;
    const totalAmp = contAmp + this.impulseEnergy * 0.9;
    const omega = Math.min(42, 10 + frequency * 0.045);

    const evaluateMembrane = (rNorm: number, theta: number): number => {
      const boundaryFade = 1 - Math.pow(rNorm, 3.2);
      const radialArg = rNorm * (modeM * Math.PI + 0.8);
      const continuous = Math.cos(modeN * theta) * besselApprox(modeN, radialArg) * Math.sin(time * omega) * contAmp;

      // Transient strike wave expanding radially from strike point
      let strikeDisp = 0;
      if (this.impulseEnergy > 0.005) {
        const dTheta = theta - this.strikeAngle;
        const j0 = Math.cos(rNorm * 3.8) * Math.sin(this.impulsePhase);
        const j1 = Math.cos(dTheta) * besselApprox(1, rNorm * 5.5) * Math.sin(this.impulsePhase * 1.59 + 0.4);
        strikeDisp = (j0 * (1 - this.strikeRadial * 0.6) + j1 * this.strikeRadial) * this.impulseEnergy;
      }
      return (continuous + strikeDisp) * boundaryFade * 0.032;
    };

    const pos = this.skinGeo.attributes.position;
    pos.setY(0, evaluateMembrane(0, 0));
    for (let r = 1; r <= this.rings; r++) {
      const rNorm = r / this.rings;
      for (let s = 0; s < this.radSegs; s++) {
        const idx = 1 + (r - 1) * this.radSegs + s;
        const theta = (s / this.radSegs) * Math.PI * 2;
        pos.setY(idx, evaluateMembrane(rNorm, theta));
      }
    }
    pos.needsUpdate = true;
    if (totalAmp > 0.005) {
      this.skinGeo.computeVertexNormals();
    }

    // Update powder grains along Bessel nodal lines
    const step = Math.max(dt, 1 / 120);
    _q.identity();
    for (let i = 0; i < this.powderCount; i++) {
      let rN = this.pR[i];
      let th = this.pTheta[i];
      const radialArg = rN * (modeM * Math.PI + 0.8);
      const modeVal = Math.cos(modeN * th) * besselApprox(modeN, radialArg) * (1 - Math.pow(rN, 3));

      if (totalAmp > 0.03) {
        // Nudge toward nodal circles & nodal diameters
        const eps = 0.02;
        const valR = Math.cos(modeN * th) * besselApprox(modeN, Math.min(1, rN + eps) * (modeM * Math.PI + 0.8));
        const valT = Math.cos(modeN * (th + eps)) * besselApprox(modeN, radialArg);
        const dR = (valR * valR - modeVal * modeVal) / eps;
        const dT = (valT * valT - modeVal * modeVal) / eps;

        rN = Math.max(0.03, Math.min(0.93, rN - dR * totalAmp * step * 0.28 + (Math.random() - 0.5) * Math.abs(modeVal) * totalAmp * step * 0.18));
        th += -dT * totalAmp * step * 0.25 + (Math.random() - 0.5) * Math.abs(modeVal) * totalAmp * step * 0.22;
        this.pR[i] = rN;
        this.pTheta[i] = th;
      }

      const x = Math.cos(th) * rN * this.skinRadius;
      const z = Math.sin(th) * rN * this.skinRadius;
      const yDisp = evaluateMembrane(rN, th);
      const bounce = totalAmp > 0.02 ? Math.abs(modeVal) * totalAmp * 0.009 * Math.random() : 0;

      _v3.set(x, this.skinY + 0.003 + yDisp + bounce, z);
      const sc = this.pScale[i];
      _s.set(sc, sc * 0.7, sc);
      _m4.compose(_v3, _q, _s);
      this.powderMesh.setMatrixAt(i, _m4);
    }
    this.powderMesh.instanceMatrix.needsUpdate = true;

    return {
      resonantMatch,
      nearestModeLabel: `Bessel (${modeN}, ${modeM})`,
    };
  }

  public getPowderCount(): number {
    return this.powderCount;
  }
}

// ============================================================================
// 3. TENSIONED MONOCHORD / HARP STRINGS (Movable Bridge + 5 Vibrating Strings)
// ============================================================================
interface StringEntry {
  index: number;
  mesh: THREE.Mesh;
  hitProxy: THREE.Mesh;
  geo: THREE.BufferGeometry;
  baseZ: number;
  ratio: number;
  energy: number;
  phase: number;
  pluckX: number;
  baseRadius: number;
  segments: number;
  radialSegs: number;
}

export class StringsInstrument {
  public group = new THREE.Group();
  public hitTargets: THREE.Mesh[] = [];

  private strings: StringEntry[] = [];
  private bridgeGroup = new THREE.Group();
  private pegMeshes: THREE.Mesh[] = [];
  private stringMat: THREE.MeshPhysicalMaterial;

  private nutX = -0.58;
  private tailX = 0.58;
  private bridgeRatio = 0.78; // 0.35 .. 0.92 along string length
  private stringY = 0.165;

  constructor(private pbr: PBRMaterialLibrary, materialId: MaterialId) {
    this.group.name = 'StringsInstrument';

    const walnutMat = pbr.createWalnutMaterial(2, 1);
    const spruceMat = pbr.createMaterial('spruce', 2, 1);
    const brassMat = pbr.createMaterial('brass', 1, 1);
    const ebonyMat = new THREE.MeshStandardMaterial({ color: 0x161413, roughness: 0.55, metalness: 0.04 });

    this.group.add(createContactShadowPlane(pbr, 1.65, 0.72, 0.58));

    // Resonator body box (ExtrudeGeometry with beveled edges)
    const bodyShape = new THREE.Shape();
    bodyShape.moveTo(-0.74, -0.22);
    bodyShape.lineTo(0.74, -0.22);
    bodyShape.quadraticCurveTo(0.8, 0, 0.74, 0.22);
    bodyShape.lineTo(-0.74, 0.22);
    bodyShape.quadraticCurveTo(-0.8, 0, -0.74, -0.22);

    const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
      depth: 0.095,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 3,
    });
    bodyGeo.rotateX(-Math.PI / 2);
    const body = new THREE.Mesh(bodyGeo, walnutMat);
    body.position.y = 0.025;
    body.castShadow = true;
    body.receiveShadow = true;
    this.group.add(body);

    // Carved spruce soundboard plate on top
    const topGeo = new RoundedBoxGeometry(1.42, 0.014, 0.39, 2, 0.005);
    const soundboard = new THREE.Mesh(topGeo, spruceMat);
    soundboard.position.y = 0.132;
    soundboard.receiveShadow = true;
    this.group.add(soundboard);

    // Two acoustic soundhole rosettes (ebony interior + inlaid brass ring)
    [-0.22, 0.22].forEach((hx) => {
      const holeMat = new THREE.MeshStandardMaterial({ color: 0x090807, roughness: 0.95 });
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.008, 28), holeMat);
      hole.position.set(hx, 0.138, 0);
      const rosette = new THREE.Mesh(new THREE.RingGeometry(0.057, 0.068, 32), brassMat);
      rosette.rotation.x = -Math.PI / 2;
      rosette.position.set(hx, 0.141, 0);
      this.group.add(hole, rosette);
    });

    // Fixed ebony nut & brass tailpiece saddle
    const nut = new THREE.Mesh(new RoundedBoxGeometry(0.026, 0.028, 0.34, 2, 0.005), ebonyMat);
    nut.position.set(this.nutX, 0.151, 0);
    nut.castShadow = true;
    const tail = new THREE.Mesh(new RoundedBoxGeometry(0.036, 0.026, 0.34, 2, 0.005), brassMat);
    tail.position.set(this.tailX, 0.15, 0);
    tail.castShadow = true;
    this.group.add(nut, tail);

    // Movable maple/ebony acoustic bridge (shifts active scale length!)
    const bridgeBase = new THREE.Mesh(new RoundedBoxGeometry(0.028, 0.026, 0.34, 2, 0.005), spruceMat);
    const bridgeCap = new THREE.Mesh(new RoundedBoxGeometry(0.012, 0.008, 0.33, 2, 0.003), ebonyMat);
    bridgeCap.position.y = 0.015;
    this.bridgeGroup.add(bridgeBase, bridgeCap);
    this.bridgeGroup.position.set(this.getBridgeX(), 0.15, 0);
    this.group.add(this.bridgeGroup);

    // 5 brass tuning pegs along headstock
    const ratios = [1.0, 1.125, 1.25, 1.333, 1.5]; // Major pentatonic / Pythagorean intervals
    const zOffsets = [-0.12, -0.06, 0.0, 0.06, 0.12];
    this.stringMat = pbr.createMaterial(materialId, 2, 1);

    ratios.forEach((ratio, idx) => {
      const z = zOffsets[idx];
      // Tuning peg shaft + knurled thumb paddle
      const pegPost = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.045, 12), brassMat);
      pegPost.position.set(-0.67, 0.148, z);
      const pegKnob = new THREE.Mesh(new RoundedBoxGeometry(0.028, 0.012, 0.016, 2, 0.003), brassMat);
      pegKnob.position.set(-0.67, 0.172, z);
      this.pegMeshes.push(pegKnob);
      this.group.add(pegPost, pegKnob);

      // Tailpiece anchor pin
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.022, 10), brassMat);
      pin.position.set(0.64, 0.148, z);
      this.group.add(pin);

      // Deformable segmented cylinder string
      const segments = 56;
      const radialSegs = 8;
      const baseRadius = 0.0032 - idx * 0.00032;
      const geo = this.createStringGeometry(segments, radialSegs, baseRadius);
      const mesh = new THREE.Mesh(geo, this.stringMat);
      mesh.castShadow = true;

      // Invisible generous raycast capsule/box proxy so string clicking & dragging is effortless
      const hitProxy = new THREE.Mesh(
        new THREE.BoxGeometry(1.24, 0.055, 0.048),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hitProxy.position.set(0, this.stringY, z);
      hitProxy.userData.interactiveType = 'string';
      hitProxy.userData.stringIndex = idx;
      this.hitTargets.push(hitProxy);

      this.group.add(mesh, hitProxy);
      this.strings.push({
        index: idx,
        mesh,
        hitProxy,
        geo,
        baseZ: z,
        ratio,
        energy: 0,
        phase: 0,
        pluckX: 0.5,
        baseRadius,
        segments,
        radialSegs,
      });
    });

    this.updateStringVertices(0, 0.5, 1, false);
  }

  private createStringGeometry(segments: number, radialSegs: number, radius: number): THREE.BufferGeometry {
    const positions = new Float32Array((segments + 1) * (radialSegs + 1) * 3);
    const normals = new Float32Array((segments + 1) * (radialSegs + 1) * 3);
    const uvs = new Float32Array((segments + 1) * (radialSegs + 1) * 2);
    const indices: number[] = [];

    for (let i = 0; i <= segments; i++) {
      for (let j = 0; j <= radialSegs; j++) {
        const idx = i * (radialSegs + 1) + j;
        uvs[idx * 2] = i / segments;
        uvs[idx * 2 + 1] = j / radialSegs;
        if (i < segments && j < radialSegs) {
          const a = idx;
          const b = idx + radialSegs + 1;
          const c = b + 1;
          const d = idx + 1;
          indices.push(a, b, d, b, c, d);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    // Initialize radius attribute metadata via update loop
    void radius;
    return geo;
  }

  private getBridgeX(): number {
    return THREE.MathUtils.lerp(this.nutX + 0.35, this.tailX - 0.04, this.bridgeRatio);
  }

  public setBridgeRatio(ratio: number): void {
    this.bridgeRatio = THREE.MathUtils.clamp(ratio, 0.35, 0.94);
    this.bridgeGroup.position.x = this.getBridgeX();
  }

  public setMaterial(materialId: MaterialId): void {
    const nextMat = this.pbr.createMaterial(materialId, 2, 1);
    this.stringMat = nextMat;
    this.strings.forEach((s) => {
      s.mesh.material = nextMat;
    });
  }

  public pluckString(index: number, pluckRatio = 0.5, velocity = 0.95): number {
    const entry = this.strings[index];
    if (!entry) return 220;
    entry.energy = Math.min(1.2, velocity);
    entry.pluckX = THREE.MathUtils.clamp(pluckRatio, 0.1, 0.9);
    return entry.ratio;
  }

  public pluckAll(velocity = 0.85): void {
    this.strings.forEach((s, i) => {
      s.energy = Math.min(1.1, velocity * (0.85 + i * 0.04));
      s.pluckX = 0.35 + i * 0.08;
    });
  }

  public update(
    dt: number,
    time: number,
    playing: boolean,
    frequency: number,
    tension: number,
    damping: number,
    amplitude: number,
    materialId: MaterialId,
  ): { resonantMatch: number; nearestModeLabel: string } {
    const spec = MATERIAL_SPECS[materialId];
    // Rotate brass tuning pegs smoothly with tension
    this.pegMeshes.forEach((peg, idx) => {
      peg.rotation.y = tension * Math.PI * 1.6 + idx * 0.4;
    });

    // Sympathetic resonance check: if continuous generator matches one of the 5 strings
    const effectiveScale = this.bridgeRatio;
    let bestMatch = 0;
    let bestStrIdx = 0;
    const baseFundamental = frequency * 0.5;
    this.strings.forEach((s, idx) => {
      const stringFreq = (110 / effectiveScale) * (0.55 + tension * 0.9) * spec.waveSpeed * s.ratio;
      const diff = Math.abs(frequency - stringFreq) / Math.max(30, stringFreq);
      const match = Math.exp(-diff * diff * 20);
      if (match > bestMatch) {
        bestMatch = match;
        bestStrIdx = idx;
      }
      if (playing) {
        s.energy = Math.max(s.energy, match * amplitude * 0.55);
      }
      s.energy = Math.max(0, s.energy - dt * (0.28 + damping * 1.15 + spec.baseDamping * 0.5));
      s.phase += dt * (28 + s.ratio * (14 + tension * 22) + baseFundamental * 0.02);
    });

    this.updateStringVertices(time, tension, amplitude, playing);

    return {
      resonantMatch: bestMatch,
      nearestModeLabel: `Corda ${bestStrIdx + 1} (${this.strings[bestStrIdx].ratio.toFixed(2)}×)`,
    };
  }

  private updateStringVertices(time: number, tension: number, amplitude: number, playing: boolean): void {
    const bridgeX = this.getBridgeX();
    const scaleLen = bridgeX - this.nutX;

    for (const s of this.strings) {
      const pos = s.geo.attributes.position as THREE.BufferAttribute;
      const norm = s.geo.attributes.normal as THREE.BufferAttribute;
      const activeAmp = s.energy * 0.024 * (0.6 + amplitude * 0.6);

      for (let i = 0; i <= s.segments; i++) {
        const u = i / s.segments;
        const x = THREE.MathUtils.lerp(this.nutX, this.tailX, u);
        let dispY = 0;
        let dispZ = 0;

        // Only the active segment between nut and movable bridge vibrates strongly
        if (x <= bridgeX) {
          const uActive = (x - this.nutX) / Math.max(0.05, scaleLen);
          const h1 = Math.sin(Math.PI * uActive) * Math.sin(s.phase);
          const h2 = 0.42 * Math.sin(Math.PI * 2 * uActive) * Math.sin(s.phase * 2.02 + s.pluckX * 3);
          const h3 = 0.18 * Math.sin(Math.PI * 3 * uActive) * Math.sin(s.phase * 3.04);
          const wave = (h1 + h2 + h3) * activeAmp;
          // Subtle continuous bow shimmer if playing
          const bow = playing ? Math.sin(Math.PI * uActive) * Math.sin(time * 24 * s.ratio) * s.energy * 0.004 : 0;
          dispY = wave * 0.55 + bow;
          dispZ = wave * 0.85 * (1 - tension * 0.25);
        }

        for (let j = 0; j <= s.radialSegs; j++) {
          const theta = (j / s.radialSegs) * Math.PI * 2;
          const ny = Math.sin(theta);
          const nz = Math.cos(theta);
          const idx = i * (s.radialSegs + 1) + j;
          pos.setXYZ(
            idx,
            x,
            this.stringY + dispY + ny * s.baseRadius,
            s.baseZ + dispZ + nz * s.baseRadius,
          );
          norm.setXYZ(idx, 0, ny, nz);
        }
      }
      pos.needsUpdate = true;
      norm.needsUpdate = true;
    }
  }
}

// ============================================================================
// 4. NATURAL RESONANT STRUCTURES (Bronze Singing Bowl + Bamboo Chimes + Crystals)
// ============================================================================
interface NaturalElement {
  id: string;
  kind: SculptureNodeKind;
  mesh: THREE.Object3D;
  hitTarget: THREE.Mesh;
  naturalFreq: number;
  energy: number;
  phase: number;
  baseY: number;
  baseRotZ: number;
}

export class NaturalInstrument {
  public group = new THREE.Group();
  public hitTargets: THREE.Mesh[] = [];
  private elements: NaturalElement[] = [];

  private bowlGeo: THREE.BufferGeometry;
  private bowlBasePos: Float32Array;
  private bowlMat: THREE.MeshPhysicalMaterial;
  private crystalMat: THREE.MeshPhysicalMaterial;
  private chimeMat: THREE.MeshPhysicalMaterial;

  constructor(private pbr: PBRMaterialLibrary, materialId: MaterialId) {
    this.group.name = 'NaturalInstrument';

    const walnutMat = pbr.createWalnutMaterial(2, 1);
    const feltMat = pbr.createFeltMaterial(2, 2);
    const brassMat = pbr.createMaterial('brass', 1, 1);
    this.bowlMat = materialId === 'brass' ? pbr.createHammeredBronzeMaterial() : pbr.createMaterial(materialId, 2, 2);
    this.chimeMat = pbr.createMaterial('spruce', 1, 1);
    this.crystalMat = pbr.createMaterial('crystal', 1, 1);

    this.group.add(createContactShadowPlane(pbr, 1.55, 0.95, 0.58));

    // A) Hammered Singing Bowl on stitched felt cushion (left-center)
    const cushionGeo = new THREE.TorusGeometry(0.14, 0.032, 16, 40);
    cushionGeo.rotateX(Math.PI / 2);
    const cushion = new THREE.Mesh(cushionGeo, feltMat);
    cushion.position.set(-0.36, 0.032, 0.08);
    cushion.castShadow = true;
    cushion.receiveShadow = true;
    this.group.add(cushion);

    const bowlPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.11, 0.002),
      new THREE.Vector2(0.18, 0.045),
      new THREE.Vector2(0.225, 0.13),
      new THREE.Vector2(0.235, 0.21),
      new THREE.Vector2(0.223, 0.214),
      new THREE.Vector2(0.212, 0.13),
      new THREE.Vector2(0.165, 0.055),
      new THREE.Vector2(0.095, 0.016),
      new THREE.Vector2(0.0, 0.014),
    ];
    this.bowlGeo = new THREE.LatheGeometry(bowlPts, 56);
    this.bowlBasePos = new Float32Array(this.bowlGeo.attributes.position.array);
    const bowlMesh = new THREE.Mesh(this.bowlGeo, this.bowlMat);
    bowlMesh.position.set(-0.36, 0.045, 0.08);
    bowlMesh.castShadow = true;
    bowlMesh.receiveShadow = true;
    bowlMesh.userData.interactiveType = 'natural';
    bowlMesh.userData.elementIndex = 0;
    this.hitTargets.push(bowlMesh);
    this.group.add(bowlMesh);

    this.elements.push({
      id: 'singing-bowl',
      kind: 'bowl',
      mesh: bowlMesh,
      hitTarget: bowlMesh,
      naturalFreq: 216,
      energy: 0,
      phase: 0,
      baseY: 0.045,
      baseRotZ: 0,
    });

    // B) Graduated Bamboo/Spruce Marimba Chime Rack (center-right)
    const rackBase = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.034, 0.24, 2, 0.008), walnutMat);
    rackBase.position.set(0.26, 0.017, -0.06);
    rackBase.castShadow = true;
    rackBase.receiveShadow = true;
    this.group.add(rackBase);

    const postGeo = new THREE.CylinderGeometry(0.012, 0.016, 0.16, 14);
    [-0.22, 0.22].forEach((px) => {
      const post = new THREE.Mesh(postGeo, brassMat);
      post.position.set(0.26 + px, 0.105, -0.06);
      post.castShadow = true;
      this.group.add(post);
    });
    postGeo.dispose();

    const chimeFreqs = [288, 324, 384, 432, 512];
    chimeFreqs.forEach((freq, i) => {
      const length = 0.28 - i * 0.032;
      const barGeo = new RoundedBoxGeometry(0.068, 0.022, length, 2, 0.005);
      const bar = new THREE.Mesh(barGeo, this.chimeMat);
      const bx = 0.06 + i * 0.098;
      bar.position.set(bx, 0.19, -0.06);
      bar.castShadow = true;
      bar.receiveShadow = true;
      bar.userData.interactiveType = 'natural';
      bar.userData.elementIndex = this.elements.length;
      this.hitTargets.push(bar);
      this.group.add(bar);

      this.elements.push({
        id: `chime-${i}`,
        kind: 'chime',
        mesh: bar,
        hitTarget: bar,
        naturalFreq: freq,
        energy: 0,
        phase: 0,
        baseY: 0.19,
        baseRotZ: 0,
      });
    });

    // C) Three Faceted Quartz Crystal Resonators in Brass Collets (front-right)
    const crystalFreqs = [576, 648, 768];
    const crystalOffsets = [
      { x: 0.08, z: 0.26, h: 0.18 },
      { x: 0.26, z: 0.22, h: 0.23 },
      { x: 0.44, z: 0.27, h: 0.15 },
    ];
    crystalOffsets.forEach((c, i) => {
      const collet = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.036, 12), brassMat);
      collet.position.set(c.x, 0.018, c.z);
      collet.castShadow = true;
      this.group.add(collet);

      // Hexagonal crystal prism + pointed pyramid cap
      const prismGeo = new THREE.CylinderGeometry(0.022, 0.025, c.h, 6);
      const tipGeo = new THREE.ConeGeometry(0.022, 0.045, 6);
      tipGeo.translate(0, c.h * 0.5 + 0.0225, 0);
      const mergedCrystal = mergeGeometries([prismGeo, tipGeo]);
      prismGeo.dispose();
      tipGeo.dispose();

      const crystalMesh = new THREE.Mesh(mergedCrystal, this.crystalMat);
      crystalMesh.position.set(c.x, 0.036 + c.h * 0.5, c.z);
      crystalMesh.castShadow = true;
      crystalMesh.userData.interactiveType = 'natural';
      crystalMesh.userData.elementIndex = this.elements.length;
      this.hitTargets.push(crystalMesh);
      this.group.add(crystalMesh);

      this.elements.push({
        id: `crystal-${i}`,
        kind: 'crystal',
        mesh: crystalMesh,
        hitTarget: crystalMesh,
        naturalFreq: crystalFreqs[i],
        energy: 0,
        phase: 0,
        baseY: 0.036 + c.h * 0.5,
        baseRotZ: 0,
      });
    });
  }

  public setMaterial(materialId: MaterialId): void {
    this.bowlMat =
      materialId === 'brass' ? this.pbr.createHammeredBronzeMaterial() : this.pbr.createMaterial(materialId, 2, 2);
    if (this.elements[0]) {
      (this.elements[0].mesh as THREE.Mesh).material = this.bowlMat;
    }
  }

  public strikeElement(index: number, velocity = 0.95): { kind: SculptureNodeKind; freq: number } | null {
    const el = this.elements[index];
    if (!el) return null;
    el.energy = Math.min(1.2, velocity);
    return { kind: el.kind, freq: el.naturalFreq };
  }

  public strikeAll(): void {
    this.elements.forEach((el, idx) => {
      el.energy = 0.75 + (idx === 0 ? 0.25 : 0);
    });
  }

  public update(
    dt: number,
    time: number,
    playing: boolean,
    frequency: number,
    tension: number,
    damping: number,
    amplitude: number,
    materialId: MaterialId,
  ): { resonantMatch: number; nearestModeLabel: string } {
    const spec = MATERIAL_SPECS[materialId];
    let maxMatch = 0;
    let bestLabel = 'Tigela (216 Hz)';

    const tensionShift = 0.75 + tension * 0.55;
    for (const el of this.elements) {
      const fEff = el.naturalFreq * tensionShift;
      const diff = Math.abs(frequency - fEff) / Math.max(30, fEff);
      const harmDiff = Math.abs(frequency * 2 - fEff) / Math.max(30, fEff);
      const match = Math.max(Math.exp(-diff * diff * 22), 0.7 * Math.exp(-harmDiff * harmDiff * 24));
      if (match > maxMatch) {
        maxMatch = match;
        bestLabel = `${Math.round(fEff)} Hz`;
      }
      if (playing) {
        el.energy = Math.max(el.energy, match * amplitude * 0.78);
      }
      el.energy = Math.max(0, el.energy - dt * (0.22 + damping * 0.9 + spec.baseDamping * 0.35));
      el.phase += dt * (22 + el.naturalFreq * 0.04);

      if (el.kind === 'bowl') {
        // Quadrupole radial rim oscillation (n = 2 mode) on the singing bowl!
        const pos = this.bowlGeo.attributes.position as THREE.BufferAttribute;
        const amp = el.energy * 0.011;
        const osc = Math.sin(el.phase);
        for (let i = 0; i < pos.count; i++) {
          const bx = this.bowlBasePos[i * 3];
          const by = this.bowlBasePos[i * 3 + 1];
          const bz = this.bowlBasePos[i * 3 + 2];
          const r = Math.hypot(bx, bz);
          const theta = Math.atan2(bz, bx);
          const lipFactor = Math.max(0, by / 0.21);
          const disp = Math.cos(2 * theta) * osc * amp * lipFactor;
          const scaleR = r > 0.001 ? 1 + disp / r : 1;
          pos.setXYZ(i, bx * scaleR, by + disp * 0.25, bz * scaleR);
        }
        pos.needsUpdate = true;
        if (el.energy > 0.01) {
          this.bowlGeo.computeVertexNormals();
        }
      } else if (el.kind === 'chime') {
        el.mesh.position.y = el.baseY + Math.sin(el.phase) * el.energy * 0.008;
        el.mesh.rotation.z = Math.sin(el.phase * 0.7) * el.energy * 0.04;
      } else {
        // Crystal gentle shimmer & tilt
        el.mesh.rotation.z = Math.sin(el.phase * 1.1) * el.energy * 0.035;
        el.mesh.rotation.x = Math.cos(el.phase * 0.9) * el.energy * 0.025;
      }
    }

    this.crystalMat.emissiveIntensity = 0.25 + maxMatch * 0.8 + (this.elements[6]?.energy ?? 0) * 0.6;
    void time;

    return {
      resonantMatch: maxMatch,
      nearestModeLabel: bestLabel,
    };
  }
}

// ============================================================================
// 5. INTERACTIVE SOUND SCULPTURE SANDBOX (Modular Placeable Resonator Nodes)
// ============================================================================
interface RuntimeSculptureNode {
  config: SculptureNodeConfig;
  group: THREE.Group;
  hitTarget: THREE.Mesh;
  ringMat: THREE.MeshStandardMaterial;
  energy: number;
  phase: number;
}

export class SculptureSystem {
  public group = new THREE.Group();
  public hitTargets: THREE.Mesh[] = [];
  private nodes: RuntimeSculptureNode[] = [];
  private filamentGroup = new THREE.Group();
  private filamentLines: THREE.Line[] = [];
  private selectionRing: THREE.Mesh;

  constructor(private pbr: PBRMaterialLibrary) {
    this.group.name = 'SculptureSystem';
    this.group.add(this.filamentGroup);

    const ringGeo = new THREE.RingGeometry(0.135, 0.155, 40);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe3a857,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.position.y = 0.006;
    this.selectionRing.visible = false;
    this.selectionRing.userData.noAO = true;
    this.group.add(this.selectionRing);
  }

  public syncNodes(configs: SculptureNodeConfig[], selectedId: string | null): void {
    // Rebuild cleanly when node list/materials/kinds change
    for (const n of this.nodes) {
      this.group.remove(n.group);
      disposeObject3D(n.group);
    }
    this.nodes = [];
    this.hitTargets = [];

    for (const cfg of configs) {
      const nodeGroup = new THREE.Group();
      nodeGroup.position.set(cfg.x, 0, cfg.z);
      nodeGroup.rotation.y = cfg.rotationY;
      nodeGroup.scale.setScalar(cfg.scale);

      nodeGroup.add(createContactShadowPlane(this.pbr, 0.34, 0.34, 0.55));
      const mat = this.pbr.createMaterial(cfg.material, 1, 1);
      const brassMat = this.pbr.createMaterial('brass', 1, 1);
      const ironMat = this.pbr.createCastIronMaterial();

      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.032, 24), ironMat);
      plinth.position.y = 0.016;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      nodeGroup.add(plinth);

      if (cfg.kind === 'bowl') {
        const pts = [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.06, 0.002),
          new THREE.Vector2(0.105, 0.055),
          new THREE.Vector2(0.115, 0.11),
          new THREE.Vector2(0.103, 0.112),
          new THREE.Vector2(0.055, 0.015),
          new THREE.Vector2(0, 0.015),
        ];
        const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), mat);
        m.position.y = 0.032;
        m.castShadow = true;
        nodeGroup.add(m);
      } else if (cfg.kind === 'plate') {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.075, 16), brassMat);
        stem.position.y = 0.068;
        const plate = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.012, 0.22, 2, 0.004), mat);
        plate.position.y = 0.108;
        plate.castShadow = true;
        nodeGroup.add(stem, plate);
      } else if (cfg.kind === 'chime') {
        const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.12, 10), brassMat);
        postL.position.set(-0.08, 0.08, 0);
        const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.12, 10), brassMat);
        postR.position.set(0.08, 0.08, 0);
        const bar = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.018, 0.055, 2, 0.004), mat);
        bar.position.y = 0.135;
        bar.castShadow = true;
        nodeGroup.add(postL, postR, bar);
      } else if (cfg.kind === 'string') {
        const bridgeL = new THREE.Mesh(new RoundedBoxGeometry(0.02, 0.06, 0.09, 2, 0.004), brassMat);
        bridgeL.position.set(-0.1, 0.055, 0);
        const bridgeR = new THREE.Mesh(new RoundedBoxGeometry(0.02, 0.06, 0.09, 2, 0.004), brassMat);
        bridgeR.position.set(0.1, 0.055, 0);
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.21, 8), mat);
        bar.rotation.z = Math.PI / 2;
        bar.position.y = 0.085;
        nodeGroup.add(bridgeL, bridgeR, bar);
      } else {
        // crystal fork
        const collet = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.03, 12), brassMat);
        collet.position.y = 0.045;
        const prism = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.15, 6), mat);
        prism.position.y = 0.125;
        prism.castShadow = true;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.04, 6), mat);
        tip.position.y = 0.22;
        nodeGroup.add(collet, prism, tip);
      }

      const ringMat = new THREE.MeshStandardMaterial({
        color: 0xe3a857,
        emissive: 0xe3a857,
        emissiveIntensity: 0.25,
        roughness: 0.4,
      });
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.0035, 8, 32), ringMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.033;
      nodeGroup.add(halo);

      const hitTarget = new THREE.Mesh(
        new THREE.CylinderGeometry(0.135, 0.135, 0.22, 12),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hitTarget.position.y = 0.11;
      hitTarget.userData.interactiveType = 'sculpture-node';
      hitTarget.userData.nodeId = cfg.id;
      nodeGroup.add(hitTarget);
      this.hitTargets.push(hitTarget);

      this.group.add(nodeGroup);
      this.nodes.push({
        config: cfg,
        group: nodeGroup,
        hitTarget,
        ringMat,
        energy: 0.15,
        phase: Math.random() * 6.28,
      });
    }

    this.updateSelectionRing(selectedId);
    this.rebuildHarmonicFilaments();
  }

  public updateSelectionRing(selectedId: string | null): void {
    const found = this.nodes.find((n) => n.config.id === selectedId);
    if (found) {
      this.selectionRing.visible = true;
      this.selectionRing.position.set(found.config.x, 0.008, found.config.z);
    } else {
      this.selectionRing.visible = false;
    }
  }

  private rebuildHarmonicFilaments(): void {
    for (const line of this.filamentLines) {
      this.filamentGroup.remove(line);
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    }
    this.filamentLines = [];

    const ratios = [1.0, 1.5, 2.0, 1.333, 1.25];
    for (let i = 0; i < this.nodes.length; i++) {
      for (let j = i + 1; j < this.nodes.length; j++) {
        const a = this.nodes[i].config;
        const b = this.nodes[j].config;
        const r = Math.max(a.frequency, b.frequency) / Math.max(40, Math.min(a.frequency, b.frequency));
        const isHarmonic = ratios.some((target) => Math.abs(r - target) < 0.08);
        if (!isHarmonic) continue;

        const pts: THREE.Vector3[] = [];
        for (let k = 0; k <= 24; k++) {
          const t = k / 24;
          const x = THREE.MathUtils.lerp(a.x, b.x, t);
          const z = THREE.MathUtils.lerp(a.z, b.z, t);
          const arcY = 0.08 + Math.sin(t * Math.PI) * 0.09;
          pts.push(new THREE.Vector3(x, arcY, z));
        }
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineBasicMaterial({
          color: 0xe3a857,
          transparent: true,
          opacity: 0.28,
        });
        const line = new THREE.Line(geo, mat);
        line.userData.pairA = i;
        line.userData.pairB = j;
        line.userData.noAO = true;
        this.filamentGroup.add(line);
        this.filamentLines.push(line);
      }
    }
  }

  public exciteNode(id: string, velocity = 1.0): SculptureNodeConfig | null {
    const target = this.nodes.find((n) => n.config.id === id);
    if (!target) return null;
    target.energy = Math.min(1.25, velocity);

    // Trigger sympathetic resonance on harmonically linked neighbors
    for (const line of this.filamentLines) {
      const aIdx = line.userData.pairA as number;
      const bIdx = line.userData.pairB as number;
      const nodeA = this.nodes[aIdx];
      const nodeB = this.nodes[bIdx];
      if (!nodeA || !nodeB) continue;
      if (nodeA.config.id === id) {
        nodeB.energy = Math.max(nodeB.energy, velocity * 0.58);
      } else if (nodeB.config.id === id) {
        nodeA.energy = Math.max(nodeA.energy, velocity * 0.58);
      }
    }
    return target.config;
  }

  public exciteAll(): void {
    this.nodes.forEach((n, idx) => {
      n.energy = 0.8 + (idx % 2) * 0.2;
    });
  }

  public update(
    dt: number,
    playing: boolean,
    frequency: number,
    damping: number,
    amplitude: number,
  ): { resonantMatch: number; nearestModeLabel: string } {
    let bestMatch = 0;
    let bestLabel = 'Escultura';

    for (const n of this.nodes) {
      const spec = MATERIAL_SPECS[n.config.material];
      const fEff = n.config.frequency * (0.75 + n.config.tension * 0.5);
      const diff = Math.abs(frequency - fEff) / Math.max(30, fEff);
      const match = Math.exp(-diff * diff * 18);
      if (match > bestMatch) {
        bestMatch = match;
        bestLabel = `${Math.round(fEff)} Hz`;
      }
      if (playing) {
        n.energy = Math.max(n.energy, match * amplitude * 0.72);
      }
      n.energy = Math.max(0, n.energy - dt * (0.24 + damping * 0.8 + spec.baseDamping * 0.4));
      n.phase += dt * (18 + n.config.frequency * 0.045);

      n.ringMat.emissiveIntensity = 0.15 + n.energy * 1.9;
      n.group.position.y = Math.sin(n.phase) * n.energy * 0.006;
      const pulseScale = n.config.scale * (1 + Math.sin(n.phase * 1.3) * n.energy * 0.025);
      n.group.scale.setScalar(pulseScale);
    }

    for (const line of this.filamentLines) {
      const a = this.nodes[line.userData.pairA as number];
      const b = this.nodes[line.userData.pairB as number];
      const pairEnergy = a && b ? Math.max(a.energy, b.energy) : 0;
      (line.material as THREE.LineBasicMaterial).opacity = 0.14 + pairEnergy * 0.65;
    }

    return {
      resonantMatch: bestMatch,
      nearestModeLabel: bestLabel,
    };
  }
}
