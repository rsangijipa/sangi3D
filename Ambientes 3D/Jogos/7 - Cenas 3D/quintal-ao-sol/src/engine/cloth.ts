import * as THREE from 'three';
import type { GarmentBlueprint, GarmentKind, PinAttachment } from '../types';
import { CLOTHESPIN_COLORS } from '../types';
import { createClothespinModel } from './model';
import type { PBRMaterialLibrary } from './pbr';

interface Constraint {
  a: number;
  b: number;
  rest: number;
  stiffness: number;
}

/**
 * Evaluates whether a triangle cell (u in [0..1], v in [0..1], v=1 top, v=0 bottom)
 * belongs to the garment's silhouette so each piece reads as a distinct cozy garment!
 */
function isCellInsideGarment(kind: GarmentKind, u: number, v: number): boolean {
  const cx = Math.abs(u - 0.5) * 2; // 0 center .. 1 outer edge
  switch (kind) {
    case 'camiseta':
    case 'camisa': {
      // Top sleeves extend outward for v > 0.62; torso narrower below
      if (v > 0.88 && cx < 0.24) return false; // rounded neckline cutout
      if (v >= 0.58) return true; // sleeves + shoulders
      return cx <= 0.66; // torso
    }
    case 'vestido': {
      // Straps/bodice narrow at top, softly flaring into an A-line skirt
      if (v > 0.86 && cx < 0.28) return false; // scoop neck
      const halfWidth = v > 0.62 ? 0.54 : THREE.MathUtils.lerp(0.98, 0.54, v / 0.62);
      return cx <= halfWidth;
    }
    case 'calca': {
      // Waistband + hips at top, split into two pant legs below v = 0.68
      if (cx > 0.78) return false;
      if (v < 0.66 && cx < 0.13) return false; // gap between legs
      return true;
    }
    case 'avental': {
      // Narrow bib on top, wider skirt below v = 0.62
      if (v > 0.62) return cx <= 0.44;
      return cx <= 0.92;
    }
    case 'meias': {
      // A cute pair of side-by-side socks hanging together
      if (cx < 0.12) return false; // gap between left & right sock
      if (v < 0.24) {
        // slightly angled toe curve
        return cx <= 0.96;
      }
      return cx <= 0.82;
    }
    case 'toalha':
    case 'lencol':
    default:
      return true;
  }
}

/**
 * Real-time flexible 3D Verlet cloth simulation for a single hanging garment.
 * Supports 0, 1, or 2 clothespins, wet-to-dry weight/color/roughness changes,
 * directional wind & gusts, interactive poke impulses, and zero-allocation updates.
 */
export class ClothGarment {
  readonly blueprint: GarmentBlueprint;
  readonly group: THREE.Group;
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshPhysicalMaterial;
  private readonly wetnessUniform: { value: number };
  private readonly geometry: THREE.BufferGeometry;

  private readonly cols = 13;
  private readonly rows = 15;
  private readonly count: number;

  // Flat typed arrays for zero-GC Verlet integration
  private readonly pos: Float32Array;
  private readonly prev: Float32Array;
  private readonly invMass: Float32Array;
  private readonly normals: Float32Array;
  private readonly activeMask: Uint8Array;
  private readonly constraints: Constraint[] = [];

  // Pin anchor vertex indices (left shoulder/corner & right shoulder/corner)
  private readonly pinIndexLeft: number;
  private readonly pinIndexRight: number;
  private readonly centerTopIndex: number;

  // Clothespin visual meshes attached to corners
  private pinMeshes: Map<0 | 1, THREE.Group> = new Map();
  private pins: PinAttachment[] = [];

  // World anchor on clothesline
  readonly anchorWorld = new THREE.Vector3();
  private lineSagSlope = 0;

  // Drying & state
  wetness = 1.0;
  private wasDryAnnounced = false;
  private pokeImpulse = new THREE.Vector3();
  private pokeDecay = 0;

  // Pre-allocated scratch vectors
  private readonly _tmpPos = new THREE.Vector3();

  constructor(blueprint: GarmentBlueprint, pbr: PBRMaterialLibrary, seed: number) {
    this.blueprint = blueprint;
    this.group = new THREE.Group();
    this.count = (this.cols + 1) * (this.rows + 1);

    this.pos = new Float32Array(this.count * 3);
    this.prev = new Float32Array(this.count * 3);
    this.invMass = new Float32Array(this.count);
    this.normals = new Float32Array(this.count * 3);
    this.activeMask = new Uint8Array(this.count);

    const uvs = new Float32Array(this.count * 2);
    const { width, height, kind } = blueprint;

    for (let r = 0; r <= this.rows; r++) {
      const v = 1 - r / this.rows; // 1 = top hem, 0 = bottom hem
      for (let c = 0; c <= this.cols; c++) {
        const u = c / this.cols;
        const idx = r * (this.cols + 1) + c;
        const x = (u - 0.5) * width;
        const y = -(r / this.rows) * height;
        const z = Math.sin(u * Math.PI * 3) * 0.008;

        this.pos[idx * 3 + 0] = x;
        this.pos[idx * 3 + 1] = y;
        this.pos[idx * 3 + 2] = z;
        this.prev[idx * 3 + 0] = x;
        this.prev[idx * 3 + 1] = y;
        this.prev[idx * 3 + 2] = z;

        this.normals[idx * 3 + 2] = 1;
        uvs[idx * 2 + 0] = u;
        uvs[idx * 2 + 1] = v;
        this.invMass[idx] = 1.0;
      }
    }

    // Build masked triangle index buffer matching the garment's silhouette
    const indices: number[] = [];
    const stride = this.cols + 1;
    const edgeSet = new Set<string>();
    const addConstraint = (a: number, b: number, stiffness: number) => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      if (edgeSet.has(key)) return;
      edgeSet.add(key);
      const dx = this.pos[b * 3] - this.pos[a * 3];
      const dy = this.pos[b * 3 + 1] - this.pos[a * 3 + 1];
      const dz = this.pos[b * 3 + 2] - this.pos[a * 3 + 2];
      this.constraints.push({
        a,
        b,
        rest: Math.hypot(dx, dy, dz),
        stiffness,
      });
    };

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const uCenter = (c + 0.5) / this.cols;
        const vCenter = 1 - (r + 0.5) / this.rows;
        if (!isCellInsideGarment(kind, uCenter, vCenter)) continue;

        const a = r * stride + c;
        const b = a + 1;
        const d = (r + 1) * stride + c;
        const e = d + 1;

        indices.push(a, d, b, b, d, e);
        this.activeMask[a] = 1;
        this.activeMask[b] = 1;
        this.activeMask[d] = 1;
        this.activeMask[e] = 1;

        // Structural + shear springs
        addConstraint(a, b, 0.96);
        addConstraint(a, d, 0.96);
        addConstraint(b, e, 0.96);
        addConstraint(d, e, 0.96);
        addConstraint(a, e, 0.55);
        addConstraint(b, d, 0.55);
      }
    }

    // Bend constraints (skip 2) for soft realistic cloth drape
    for (let r = 0; r <= this.rows; r++) {
      for (let c = 0; c <= this.cols; c++) {
        const i = r * stride + c;
        if (!this.activeMask[i]) continue;
        if (c + 2 <= this.cols && this.activeMask[i + 2]) {
          addConstraint(i, i + 2, 0.28);
        }
        if (r + 2 <= this.rows && this.activeMask[i + 2 * stride]) {
          addConstraint(i, i + 2 * stride, 0.28);
        }
      }
    }

    // Locate the best active top-row vertices for left & right clothespins
    let leftCol = 1;
    let rightCol = this.cols - 1;
    const activeTopCols: number[] = [];
    for (let c = 0; c <= this.cols; c++) {
      if (this.activeMask[c]) activeTopCols.push(c);
    }
    if (activeTopCols.length >= 2) {
      leftCol = activeTopCols[Math.min(1, activeTopCols.length - 1)];
      rightCol = activeTopCols[Math.max(0, activeTopCols.length - 2)];
    }
    this.pinIndexLeft = leftCol;
    this.pinIndexRight = rightCol;
    this.centerTopIndex = activeTopCols[Math.floor(activeTopCols.length / 2)] ?? Math.floor(this.cols / 2);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(this.normals, 3));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geometry.setIndex(indices);
    this.recomputeNormalsFast();

    const fab = pbr.createFabricMaterial(
      blueprint.pattern,
      blueprint.primaryColor,
      blueprint.secondaryColor,
      seed
    );
    this.material = fab.material;
    this.wetnessUniform = fab.wetnessUniform;

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.userData.garmentId = blueprint.id;
    this.mesh.frustumCulled = false; // cloth waves gently beyond initial bounds
    this.group.add(this.mesh);
  }

  setAnchor(worldPos: THREE.Vector3, lineSlope: number) {
    this.anchorWorld.copy(worldPos);
    this.lineSagSlope = lineSlope;
    this.group.position.copy(worldPos);
  }

  resetClothPose(wetness = 1.0) {
    this.wetness = wetness;
    this.wetnessUniform.value = wetness;
    this.wasDryAnnounced = wetness <= 0.05;
    const { width, height } = this.blueprint;
    for (let r = 0; r <= this.rows; r++) {
      for (let c = 0; c <= this.cols; c++) {
        const u = c / this.cols;
        const idx = r * (this.cols + 1) + c;
        const x = (u - 0.5) * width;
        const y = -(r / this.rows) * height + x * this.lineSagSlope;
        const z = Math.sin(u * Math.PI * 2) * 0.012;
        this.pos[idx * 3 + 0] = x;
        this.pos[idx * 3 + 1] = y;
        this.pos[idx * 3 + 2] = z;
        this.prev[idx * 3 + 0] = x;
        this.prev[idx * 3 + 1] = y;
        this.prev[idx * 3 + 2] = z;
      }
    }
    this.applyPinnedVertices();
    this.recomputeNormalsFast();
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.normal.needsUpdate = true;
  }

  setPins(pins: PinAttachment[]) {
    this.pins = pins.map((p) => ({ ...p }));

    // Clear old clothespin meshes
    for (const m of this.pinMeshes.values()) {
      this.group.remove(m);
    }
    this.pinMeshes.clear();

    // Update inverse masses: pinned vertices are fixed; if 0 pins, keep center top lightly draped
    this.invMass.fill(1.0);

    const hasLeft = this.pins.some((p) => p.slot === 0);
    const hasRight = this.pins.some((p) => p.slot === 1);

    if (hasLeft) {
      this.invMass[this.pinIndexLeft] = 0;
      if (this.pinIndexLeft + 1 <= this.cols && this.activeMask[this.pinIndexLeft + 1]) {
        this.invMass[this.pinIndexLeft + 1] = 0.15;
      }
    }
    if (hasRight) {
      this.invMass[this.pinIndexRight] = 0;
      if (this.pinIndexRight - 1 >= 0 && this.activeMask[this.pinIndexRight - 1]) {
        this.invMass[this.pinIndexRight - 1] = 0.15;
      }
    }
    if (!hasLeft && !hasRight) {
      // Draped over the rope at center top so it stays cozy on the line until clipped
      this.invMass[this.centerTopIndex] = 0;
    }

    // Create 3D wooden clothespin models at pinned corners
    for (const p of this.pins) {
      const opt = CLOTHESPIN_COLORS.find((c) => c.id === p.colorId) || CLOTHESPIN_COLORS[0];
      const pinObj = createClothespinModel(opt.hex);
      const vIdx = p.slot === 0 ? this.pinIndexLeft : this.pinIndexRight;
      const u = (vIdx % (this.cols + 1)) / this.cols;
      const lx = (u - 0.5) * this.blueprint.width;
      const ly = lx * this.lineSagSlope + 0.01;
      pinObj.position.set(lx, ly, 0);
      pinObj.rotation.z = p.slot === 0 ? 0.08 : -0.08;
      pinObj.userData.garmentId = this.blueprint.id;
      pinObj.userData.pinSlot = p.slot;
      pinObj.traverse((child) => {
        child.userData.garmentId = this.blueprint.id;
        child.userData.pinSlot = p.slot;
      });
      this.group.add(pinObj);
      this.pinMeshes.set(p.slot, pinObj);
    }

    this.applyPinnedVertices();
  }

  getPins(): PinAttachment[] {
    return this.pins;
  }

  /**
   * Gentle physical ripple impulse when user touches, pins, or pokes the hanging fabric.
   */
  applyImpulse(dx: number, dy: number, dz: number) {
    this.pokeImpulse.set(dx, dy, dz);
    this.pokeDecay = 1.0;
  }

  private applyPinnedVertices() {
    const { width } = this.blueprint;
    const lockVertex = (vIdx: number) => {
      const c = vIdx % (this.cols + 1);
      const u = c / this.cols;
      const lx = (u - 0.5) * width;
      const ly = lx * this.lineSagSlope;
      this.pos[vIdx * 3 + 0] = lx;
      this.pos[vIdx * 3 + 1] = ly;
      this.pos[vIdx * 3 + 2] = 0;
      this.prev[vIdx * 3 + 0] = lx;
      this.prev[vIdx * 3 + 1] = ly;
      this.prev[vIdx * 3 + 2] = 0;
    };

    const hasLeft = this.pins.some((p) => p.slot === 0);
    const hasRight = this.pins.some((p) => p.slot === 1);
    if (hasLeft) lockVertex(this.pinIndexLeft);
    if (hasRight) lockVertex(this.pinIndexRight);
    if (!hasLeft && !hasRight) lockVertex(this.centerTopIndex);
  }

  /**
   * Advances Verlet cloth physics + progressive sunlight/wind drying.
   * Returns true on the exact frame the garment transitions to fully dry.
   */
  step(
    rawDt: number,
    elapsed: number,
    windBase: number,
    sunDryMultiplier: number,
    reducedMotion: boolean
  ): boolean {
    const dt = Math.min(0.032, Math.max(rawDt, 1 / 120));
    const dtSq = dt * dt;

    // 1. Progressive drying (wetness 1 -> 0 over ~28-45 seconds of cozy sun + breeze)
    let justDried = false;
    if (this.wetness > 0) {
      const rate =
        0.022 * this.blueprint.dryRate * (0.65 + windBase * 0.65) * sunDryMultiplier;
      this.wetness = Math.max(0, this.wetness - rate * rawDt);
      this.wetnessUniform.value = this.wetness;
      if (this.wetness <= 0.04 && !this.wasDryAnnounced) {
        this.wasDryAnnounced = true;
        justDried = true;
      }
    }

    // 2. Wind & gravity forces (wet cloth hangs heavier & slower; dry cloth flutters softly!)
    const motionScale = reducedMotion ? 0.22 : 1.0;
    const dryBillow = 0.62 + (1 - this.wetness) * 0.68;
    const gravity = -9.6 * (1.0 + this.wetness * 0.22);
    const damping = 0.976;

    const gust =
      (Math.sin(elapsed * 0.85 + this.anchorWorld.x * 0.7) * 0.5 + 0.5) * 0.55 +
      (Math.sin(elapsed * 2.15 + this.anchorWorld.z * 1.3) * 0.5 + 0.5) * 0.45;
    const windStrength = windBase * (0.55 + gust * 0.95) * dryBillow * motionScale;

    if (this.pokeDecay > 0.001) {
      this.pokeDecay = Math.max(0, this.pokeDecay - rawDt * 3.8);
    }

    for (let i = 0; i < this.count; i++) {
      if (!this.activeMask[i] || this.invMass[i] === 0) continue;

      const ix = i * 3;
      const px = this.pos[ix];
      const py = this.pos[ix + 1];
      const pz = this.pos[ix + 2];

      const vx = (px - this.prev[ix]) * damping;
      const vy = (py - this.prev[ix + 1]) * damping;
      const vz = (pz - this.prev[ix + 2]) * damping;

      this.prev[ix] = px;
      this.prev[ix + 1] = py;
      this.prev[ix + 2] = pz;

      // Spatially varying wind wave traveling across the cloth surface
      const wave =
        Math.sin(elapsed * 3.2 + (px + this.anchorWorld.x) * 2.6 + py * 2.2) * 0.45 +
        Math.cos(elapsed * 1.9 + py * 3.5 + this.anchorWorld.z * 1.7) * 0.35;

      const fx = windStrength * (1.25 + wave * 0.85) + this.pokeImpulse.x * this.pokeDecay;
      const fy = gravity + windStrength * wave * 0.45 + this.pokeImpulse.y * this.pokeDecay;
      const fz =
        windStrength * (2.6 + wave * 1.45) + this.pokeImpulse.z * this.pokeDecay;

      this.pos[ix] = px + vx + fx * dtSq;
      this.pos[ix + 1] = py + vy + fy * dtSq;
      this.pos[ix + 2] = pz + vz + fz * dtSq;
    }

    // 3. Constraint relaxation (4 iterations keeps cloth supple yet crisp)
    const iters = reducedMotion ? 2 : 4;
    for (let iter = 0; iter < iters; iter++) {
      this.applyPinnedVertices();
      for (let k = 0; k < this.constraints.length; k++) {
        const c = this.constraints[k];
        const ia = c.a * 3;
        const ib = c.b * 3;
        const wA = this.invMass[c.a];
        const wB = this.invMass[c.b];
        const wSum = wA + wB;
        if (wSum === 0) continue;

        const dx = this.pos[ib] - this.pos[ia];
        const dy = this.pos[ib + 1] - this.pos[ia + 1];
        const dz = this.pos[ib + 2] - this.pos[ia + 2];
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6;
        const diff = ((dist - c.rest) / dist) * c.stiffness;

        const sA = diff * (wA / wSum);
        const sB = diff * (wB / wSum);

        this.pos[ia] += dx * sA;
        this.pos[ia + 1] += dy * sA;
        this.pos[ia + 2] += dz * sA;
        this.pos[ib] -= dx * sB;
        this.pos[ib + 1] -= dy * sB;
        this.pos[ib + 2] -= dz * sB;
      }
    }
    this.applyPinnedVertices();

    // Update subtle clothespin sway matching top hem motion
    for (const [slot, pinObj] of this.pinMeshes.entries()) {
      pinObj.rotation.x = Math.sin(elapsed * 2.6 + slot * 1.4) * 0.08 * windBase * motionScale;
    }

    this.recomputeNormalsFast();
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.normal.needsUpdate = true;

    return justDried;
  }

  /**
   * Samples a random active world-space point on the lower half of the cloth
   * for spawning shimmering evaporating water droplets or rising sunlit vapor.
   */
  sampleRandomSurfacePoint(target: THREE.Vector3, lowerHemOnly: boolean): boolean {
    const startRow = lowerHemOnly ? Math.floor(this.rows * 0.65) : 2;
    for (let tries = 0; tries < 8; tries++) {
      const r = startRow + Math.floor(Math.random() * (this.rows - startRow + 1));
      const c = Math.floor(Math.random() * (this.cols + 1));
      const idx = r * (this.cols + 1) + c;
      if (this.activeMask[idx]) {
        target.set(
          this.anchorWorld.x + this.pos[idx * 3],
          this.anchorWorld.y + this.pos[idx * 3 + 1],
          this.anchorWorld.z + this.pos[idx * 3 + 2]
        );
        return true;
      }
    }
    target.copy(this.anchorWorld);
    target.y -= this.blueprint.height * 0.5;
    return true;
  }

  getWorldCenter(target = this._tmpPos): THREE.Vector3 {
    target.copy(this.anchorWorld);
    target.y -= this.blueprint.height * 0.48;
    return target;
  }

  /**
   * Fast central-difference grid normal computation directly into pre-allocated Float32Array.
   * Zero temporary Vector3 allocations per frame.
   */
  private recomputeNormalsFast() {
    const stride = this.cols + 1;
    for (let r = 0; r <= this.rows; r++) {
      for (let c = 0; c <= this.cols; c++) {
        const i = r * stride + c;
        if (!this.activeMask[i]) continue;

        const cL = c > 0 && this.activeMask[i - 1] ? i - 1 : i;
        const cR = c < this.cols && this.activeMask[i + 1] ? i + 1 : i;
        const rU = r > 0 && this.activeMask[i - stride] ? i - stride : i;
        const rD = r < this.rows && this.activeMask[i + stride] ? i + stride : i;

        const ux = this.pos[cR * 3] - this.pos[cL * 3];
        const uy = this.pos[cR * 3 + 1] - this.pos[cL * 3 + 1];
        const uz = this.pos[cR * 3 + 2] - this.pos[cL * 3 + 2];

        const vx = this.pos[rU * 3] - this.pos[rD * 3];
        const vy = this.pos[rU * 3 + 1] - this.pos[rD * 3 + 1];
        const vz = this.pos[rU * 3 + 2] - this.pos[rD * 3 + 2];

        // Cross u x v
        let nx = uy * vz - uz * vy;
        let ny = uz * vx - ux * vz;
        let nz = ux * vy - uy * vx;
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
        if (len > 1e-6) {
          nx /= len;
          ny /= len;
          nz /= len;
        } else {
          nx = 0;
          ny = 0;
          nz = 1;
        }
        this.normals[i * 3] = nx;
        this.normals[i * 3 + 1] = ny;
        this.normals[i * 3 + 2] = nz;
      }
    }
  }

  dispose() {
    this.geometry.dispose();
    this.pinMeshes.clear();
  }
}
