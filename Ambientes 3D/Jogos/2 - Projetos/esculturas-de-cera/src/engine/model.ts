import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MOLD_CATALOG, PIGMENT_CATALOG } from '../config/waxConfig';
import type { MoldId, SculptBrushMode } from '../types/wax';
import type { PBRTextureSet } from './pbr';

export const SCULPT_RADIAL_SEGS = 48;
export const SCULPT_HEIGHT_SEGS = 36;

export function createTaperedTube(
  points: THREE.Vector3[],
  tubularSegments: number,
  radiusStart: number,
  radiusEnd: number,
  radialSegments = 14,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const vertCount = (tubularSegments + 1) * (radialSegments + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const vertex = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i += 1) {
    const t = i / tubularSegments;
    curve.getPointAt(t, P);
    const normal = frames.normals[i];
    const binormal = frames.binormals[i];
    const r = THREE.MathUtils.lerp(radiusStart, radiusEnd, t);

    for (let j = 0; j <= radialSegments; j += 1) {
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

      const idx = i * (radialSegments + 1) + j;
      positions[idx * 3] = vertex.x;
      positions[idx * 3 + 1] = vertex.y;
      positions[idx * 3 + 2] = vertex.z;

      normals[idx * 3] = N.x;
      normals[idx * 3 + 1] = N.y;
      normals[idx * 3 + 2] = N.z;

      uvs[idx * 2] = i / tubularSegments;
      uvs[idx * 2 + 1] = j / radialSegments;
    }
  }

  for (let i = 0; i < tubularSegments; i += 1) {
    for (let j = 0; j < radialSegments; j += 1) {
      const a = (radialSegments + 1) * i + j;
      const b = (radialSegments + 1) * (i + 1) + j;
      const c = (radialSegments + 1) * (i + 1) + (j + 1);
      const d = (radialSegments + 1) * i + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setIndex(indices);
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geom;
}

export function evaluateMoldProfile(
  moldId: MoldId,
  v: number,
  angle: number,
): number {
  const spec = MOLD_CATALOG[moldId];
  const baseR = spec.baseRadiusM;

  if (moldId === 'cilindro') {
    const flute = Math.cos(angle * 12) * 0.0045 * Math.sin(v * Math.PI);
    const bevel =
      v < 0.06
        ? THREE.MathUtils.smoothstep(v, 0, 0.06)
        : v > 0.94
          ? 1 - THREE.MathUtils.smoothstep(v, 0.94, 1) * 0.14
          : 1;
    return Math.max(0.015, (baseR * 0.86 + flute) * bevel);
  }

  if (moldId === 'anfora') {
    const belly = Math.sin(v * Math.PI * 0.92) * 0.042;
    const neck = v > 0.68 ? -Math.sin((v - 0.68) * Math.PI * 2.2) * 0.032 : 0;
    const lip = v > 0.88 ? (v - 0.88) * 0.18 : 0;
    const foot = v < 0.12 ? -0.024 * (1 - v / 0.12) : 0;
    return Math.max(0.028, baseR * 0.72 + belly + neck + lip + foot);
  }

  if (moldId === 'busto') {
    const basePlinth = v < 0.14 ? 0.02 * (1 - v / 0.14) : 0;
    const shoulder = Math.exp(-Math.pow((v - 0.36) / 0.18, 2)) * 0.042;
    const neckPinch = -Math.exp(-Math.pow((v - 0.6) / 0.07, 2)) * 0.036;
    const head = Math.exp(-Math.pow((v - 0.79) / 0.14, 2)) * 0.025;
    const frontFace = Math.cos(angle) * 0.012 * Math.exp(-Math.pow((v - 0.77) / 0.12, 2));
    const oval = 1 - 0.14 * Math.cos(angle * 2) * (v > 0.2 ? 1 : 0.2);
    return Math.max(
      0.02,
      (baseR * 0.62 + basePlinth + shoulder + neckPinch + head + frontFace) * oval,
    );
  }

  // pedra (cairn totem)
  const stone1 = Math.sin(THREE.MathUtils.clamp(v / 0.36, 0, 1) * Math.PI) * 0.05;
  const stone2 =
    v > 0.32 && v < 0.72
      ? Math.sin(((v - 0.32) / 0.4) * Math.PI) * 0.042
      : 0;
  const stone3 =
    v > 0.68 ? Math.sin(((v - 0.68) / 0.32) * Math.PI) * 0.03 : 0;
  const asym = Math.sin(angle * 2 + v * 5) * 0.005;
  return Math.max(0.022, baseR * 0.42 + stone1 + stone2 + stone3 + asym);
}

export class SculptableWaxController {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshPhysicalMaterial;
  readonly geometry: THREE.BufferGeometry;

  private readonly cols = SCULPT_RADIAL_SEGS;
  private readonly rows = SCULPT_HEIGHT_SEGS;
  private readonly stride = SCULPT_RADIAL_SEGS + 1;

  private displacements: Float32Array;
  private vertexColors: Float32Array;
  private moldId: MoldId = 'anfora';
  private fillFraction = 0;

  constructor(beeswaxPBR: PBRTextureSet) {
    const totalVerts = (this.rows + 1) * this.stride + 1; // +1 for top cap center
    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const colors = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);

    this.displacements = new Float32Array((this.rows + 1) * this.cols);
    this.vertexColors = new Float32Array((this.rows + 1) * this.cols * 3);

    const baseCol = new THREE.Color('#d99a3e');
    for (let i = 0; i < (this.rows + 1) * this.cols; i += 1) {
      this.vertexColors[i * 3] = baseCol.r;
      this.vertexColors[i * 3 + 1] = baseCol.g;
      this.vertexColors[i * 3 + 2] = baseCol.b;
    }

    for (let r = 0; r <= this.rows; r += 1) {
      const v = r / this.rows;
      for (let c = 0; c <= this.cols; c += 1) {
        const idx = r * this.stride + c;
        uvs[idx * 2] = c / this.cols;
        uvs[idx * 2 + 1] = v;
      }
    }
    const topCenterIdx = (this.rows + 1) * this.stride;
    uvs[topCenterIdx * 2] = 0.5;
    uvs[topCenterIdx * 2 + 1] = 1.0;

    const indices: number[] = [];
    for (let r = 0; r < this.rows; r += 1) {
      for (let c = 0; c < this.cols; c += 1) {
        const a = r * this.stride + c;
        const b = r * this.stride + (c + 1);
        const d = (r + 1) * this.stride + c;
        const e = (r + 1) * this.stride + (c + 1);
        indices.push(a, b, d);
        indices.push(b, e, d);
      }
    }

    // Top cap fan
    const topRowOffset = this.rows * this.stride;
    for (let c = 0; c < this.cols; c += 1) {
      const a = topRowOffset + c;
      const b = topRowOffset + c + 1;
      indices.push(a, b, topCenterIdx);
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setIndex(indices);
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

    this.material = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: beeswaxPBR.map,
      normalMap: beeswaxPBR.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: beeswaxPBR.roughnessMap,
      roughness: 0.62,
      metalness: 0.0,
      ior: 1.44,
      specularIntensity: 0.85,
      sheen: 0.56,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color('#ffe4b5'),
      clearcoat: 0.08,
      clearcoatRoughness: 0.32,
      emissive: new THREE.Color('#ff8e2b'),
      emissiveIntensity: 0,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.layers.enable(1);
    this.mesh.name = 'wax-sculpture';

    this.rebuildAllVertices();
  }

  setMold(moldId: MoldId, resetSculpt = true): void {
    this.moldId = moldId;
    if (resetSculpt) {
      this.displacements.fill(0);
    }
    this.rebuildAllVertices();
  }

  setUniformColor(hex: string): void {
    const col = new THREE.Color(hex);
    for (let i = 0; i < (this.rows + 1) * this.cols; i += 1) {
      this.vertexColors[i * 3] = col.r;
      this.vertexColors[i * 3 + 1] = col.g;
      this.vertexColors[i * 3 + 2] = col.b;
    }
    this.syncAllColors();
  }

  blendBaseColorOnPour(hex: string, weight: number): void {
    const col = new THREE.Color(hex);
    const w = THREE.MathUtils.clamp(weight, 0, 1);
    for (let i = 0; i < (this.rows + 1) * this.cols; i += 1) {
      this.vertexColors[i * 3] = THREE.MathUtils.lerp(
        this.vertexColors[i * 3],
        col.r,
        w,
      );
      this.vertexColors[i * 3 + 1] = THREE.MathUtils.lerp(
        this.vertexColors[i * 3 + 1],
        col.g,
        w,
      );
      this.vertexColors[i * 3 + 2] = THREE.MathUtils.lerp(
        this.vertexColors[i * 3 + 2],
        col.b,
        w,
      );
    }
    this.syncAllColors();
  }

  setFillFraction(fraction: number): void {
    const clamped = THREE.MathUtils.clamp(fraction, 0, 1);
    if (Math.abs(clamped - this.fillFraction) < 0.0005) return;
    this.fillFraction = clamped;
    this.mesh.visible = clamped > 0.01;
    if (this.mesh.visible) {
      this.rebuildAllVertices();
    }
  }

  getFillFraction(): number {
    return this.fillFraction;
  }

  updateThermalVisuals(tempC: number): void {
    // 20C solid matte -> 52C softening -> 85C+ molten glossy
    const meltT = THREE.MathUtils.smoothstep(tempC, 42, 74);
    this.material.roughness = THREE.MathUtils.lerp(0.74, 0.16, meltT);
    this.material.clearcoat = THREE.MathUtils.lerp(0.05, 0.78, meltT);
    this.material.clearcoatRoughness = THREE.MathUtils.lerp(0.45, 0.1, meltT);
    this.material.sheen = THREE.MathUtils.lerp(0.45, 0.08, meltT);
    this.material.emissiveIntensity = THREE.MathUtils.lerp(0.0, 0.16, meltT);
    this.material.normalScale.setScalar(THREE.MathUtils.lerp(0.4, 0.12, meltT));
  }

  applyHotSlump(dt: number): boolean {
    let changed = false;
    const decay = Math.exp(-dt * 1.4);
    for (let i = 0; i < this.displacements.length; i += 1) {
      if (Math.abs(this.displacements[i]) > 0.0004) {
        this.displacements[i] *= decay;
        changed = true;
      }
    }
    if (changed) {
      this.rebuildAllVertices();
    }
    return changed;
  }

  applySculptAtWorldPoint(
    localHit: THREE.Vector3,
    mode: SculptBrushMode,
    radiusM: number,
    strength: number,
    softnessFactor: number,
  ): boolean {
    if (this.fillFraction <= 0.03) return false;
    const spec = MOLD_CATALOG[this.moldId];
    const activeHeight = spec.heightM * this.fillFraction;
    const hitV = THREE.MathUtils.clamp(localHit.y / Math.max(0.02, activeHeight), 0, 1);
    let hitAngle = Math.atan2(localHit.z, localHit.x);
    if (hitAngle < 0) hitAngle += Math.PI * 2;

    const hitRow = Math.round(hitV * this.rows);
    const hitCol = Math.round((hitAngle / (Math.PI * 2)) * this.cols) % this.cols;

    const rowSpan = Math.max(2, Math.ceil((radiusM / Math.max(0.05, activeHeight)) * this.rows));
    const colSpan = Math.max(3, Math.ceil((radiusM / (spec.baseRadiusM * 2 * Math.PI)) * this.cols * 1.4));

    const rMin = Math.max(1, hitRow - rowSpan);
    const rMax = Math.min(this.rows - 1, hitRow + rowSpan);

    let modified = false;

    if (mode === 'alisar') {
      const copy = new Float32Array(this.displacements);
      for (let r = rMin; r <= rMax; r += 1) {
        for (let dc = -colSpan; dc <= colSpan; dc += 1) {
          const c = ((hitCol + dc) % this.cols + this.cols) % this.cols;
          const distSq = this.vertexDistSq(r, c, localHit);
          if (distSq > radiusM * radiusM) continue;
          const falloff = 1 - Math.sqrt(distSq) / radiusM;
          const w = falloff * falloff * 0.45 * strength * softnessFactor;
          const cPrev = (c - 1 + this.cols) % this.cols;
          const cNext = (c + 1) % this.cols;
          const avg =
            (copy[r * this.cols + cPrev] +
              copy[r * this.cols + cNext] +
              copy[(r - 1) * this.cols + c] +
              copy[(r + 1) * this.cols + c]) *
            0.25;
          const idx = r * this.cols + c;
          this.displacements[idx] = THREE.MathUtils.lerp(copy[idx], avg, THREE.MathUtils.clamp(w, 0, 0.85));
          modified = true;
        }
      }
    } else {
      const sign = mode === 'acrescentar' ? 1 : mode === 'pressionar' ? -1.25 : -1;
      const deltaMag = 0.0055 * strength * softnessFactor;
      for (let r = rMin; r <= rMax; r += 1) {
        for (let dc = -colSpan; dc <= colSpan; dc += 1) {
          const c = ((hitCol + dc) % this.cols + this.cols) % this.cols;
          const distSq = this.vertexDistSq(r, c, localHit);
          if (distSq > radiusM * radiusM) continue;
          const falloff = Math.cos((Math.sqrt(distSq) / radiusM) * (Math.PI * 0.5));
          const idx = r * this.cols + c;
          const next = this.displacements[idx] + sign * deltaMag * falloff * falloff;
          this.displacements[idx] = THREE.MathUtils.clamp(next, -0.042, 0.042);
          modified = true;
        }
      }
    }

    if (modified) {
      this.updateRegionPositionsAndNormals(
        Math.max(0, rMin - 1),
        Math.min(this.rows, rMax + 1),
        hitCol - colSpan - 1,
        hitCol + colSpan + 1,
      );
    }

    return modified;
  }

  applyPaintAtWorldPoint(
    localHit: THREE.Vector3,
    hex: string,
    radiusM: number,
    opacity = 0.72,
  ): boolean {
    if (this.fillFraction <= 0.03) return false;
    const spec = MOLD_CATALOG[this.moldId];
    const activeHeight = spec.heightM * this.fillFraction;
    const hitV = THREE.MathUtils.clamp(localHit.y / Math.max(0.02, activeHeight), 0, 1);
    let hitAngle = Math.atan2(localHit.z, localHit.x);
    if (hitAngle < 0) hitAngle += Math.PI * 2;

    const hitRow = Math.round(hitV * this.rows);
    const hitCol = Math.round((hitAngle / (Math.PI * 2)) * this.cols) % this.cols;
    const rowSpan = Math.max(2, Math.ceil((radiusM / Math.max(0.05, activeHeight)) * this.rows));
    const colSpan = Math.max(3, Math.ceil((radiusM / (spec.baseRadiusM * 2 * Math.PI)) * this.cols * 1.5));

    const targetCol = new THREE.Color(hex);
    const colorAttr = this.geometry.attributes.color as THREE.BufferAttribute;
    const arr = colorAttr.array as Float32Array;
    let modified = false;

    for (let r = Math.max(0, hitRow - rowSpan); r <= Math.min(this.rows, hitRow + rowSpan); r += 1) {
      for (let dc = -colSpan; dc <= colSpan; dc += 1) {
        const c = ((hitCol + dc) % this.cols + this.cols) % this.cols;
        const distSq = this.vertexDistSq(r, c, localHit);
        if (distSq > radiusM * radiusM) continue;
        const falloff = 1 - Math.sqrt(distSq) / radiusM;
        const blend = THREE.MathUtils.clamp(falloff * falloff * opacity, 0, 0.92);

        const cIdx = (r * this.cols + c) * 3;
        const nr = THREE.MathUtils.lerp(this.vertexColors[cIdx], targetCol.r, blend);
        const ng = THREE.MathUtils.lerp(this.vertexColors[cIdx + 1], targetCol.g, blend);
        const nb = THREE.MathUtils.lerp(this.vertexColors[cIdx + 2], targetCol.b, blend);

        this.vertexColors[cIdx] = nr;
        this.vertexColors[cIdx + 1] = ng;
        this.vertexColors[cIdx + 2] = nb;

        const vIdx = (r * this.stride + c) * 3;
        arr[vIdx] = nr;
        arr[vIdx + 1] = ng;
        arr[vIdx + 2] = nb;

        if (c === 0) {
          const seamIdx = (r * this.stride + this.cols) * 3;
          arr[seamIdx] = nr;
          arr[seamIdx + 1] = ng;
          arr[seamIdx + 2] = nb;
        }
        modified = true;
      }
    }

    if (modified) {
      this.updateTopCenterColor();
      colorAttr.needsUpdate = true;
    }
    return modified;
  }

  captureSnapshot(): {
    displacements: Float32Array;
    vertexColors: Float32Array;
  } {
    return {
      displacements: new Float32Array(this.displacements),
      vertexColors: new Float32Array(this.vertexColors),
    };
  }

  restoreSnapshot(snap: {
    displacements: Float32Array | number[];
    vertexColors: Float32Array | number[];
  }): void {
    const lenD = Math.min(this.displacements.length, snap.displacements.length);
    for (let i = 0; i < lenD; i += 1) {
      this.displacements[i] = snap.displacements[i];
    }
    const lenC = Math.min(this.vertexColors.length, snap.vertexColors.length);
    for (let i = 0; i < lenC; i += 1) {
      this.vertexColors[i] = snap.vertexColors[i];
    }
    this.syncAllColors();
    this.rebuildAllVertices();
  }

  private vertexDistSq(row: number, col: number, localHit: THREE.Vector3): number {
    const posAttr = this.geometry.attributes.position as THREE.BufferAttribute;
    const idx = (row * this.stride + col) * 3;
    const arr = posAttr.array as Float32Array;
    const dx = arr[idx] - localHit.x;
    const dy = arr[idx + 1] - localHit.y;
    const dz = arr[idx + 2] - localHit.z;
    return dx * dx + dy * dy + dz * dz;
  }

  private computeVertexXYZ(
    row: number,
    col: number,
  ): [number, number, number] {
    const spec = MOLD_CATALOG[this.moldId];
    const v = row / this.rows;
    const wrappedCol = ((col % this.cols) + this.cols) % this.cols;
    const angle = (wrappedCol / this.cols) * Math.PI * 2;
    const activeHeight = spec.heightM * Math.max(0.01, this.fillFraction);
    const y = v * activeHeight;

    const baseR = evaluateMoldProfile(this.moldId, v * this.fillFraction, angle);
    const disp = this.displacements[row * this.cols + wrappedCol];
    const topTaper = row === this.rows ? 0.92 : 1.0;
    const r = Math.max(0.008, (baseR + disp) * topTaper);

    return [Math.cos(angle) * r, y, Math.sin(angle) * r];
  }

  private updateRegionPositionsAndNormals(
    rStart: number,
    rEnd: number,
    cStart: number,
    cEnd: number,
  ): void {
    const posAttr = this.geometry.attributes.position as THREE.BufferAttribute;
    const normAttr = this.geometry.attributes.normal as THREE.BufferAttribute;
    const posArr = posAttr.array as Float32Array;
    const normArr = normAttr.array as Float32Array;

    for (let r = rStart; r <= rEnd; r += 1) {
      for (let dc = cStart; dc <= cEnd; dc += 1) {
        const c = ((dc % this.cols) + this.cols) % this.cols;
        const [x, y, z] = this.computeVertexXYZ(r, c);
        const idx = (r * this.stride + c) * 3;
        posArr[idx] = x;
        posArr[idx + 1] = y;
        posArr[idx + 2] = z;

        if (c === 0) {
          const seamIdx = (r * this.stride + this.cols) * 3;
          posArr[seamIdx] = x;
          posArr[seamIdx + 1] = y;
          posArr[seamIdx + 2] = z;
        }
      }
    }

    // Finite-difference normals on affected region only
    for (let r = rStart; r <= rEnd; r += 1) {
      const rPrev = Math.max(0, r - 1);
      const rNext = Math.min(this.rows, r + 1);
      for (let dc = cStart; dc <= cEnd; dc += 1) {
        const c = ((dc % this.cols) + this.cols) % this.cols;
        const cPrev = (c - 1 + this.cols) % this.cols;
        const cNext = (c + 1) % this.cols;

        const iPrevC = (r * this.stride + cPrev) * 3;
        const iNextC = (r * this.stride + cNext) * 3;
        const iPrevR = (rPrev * this.stride + c) * 3;
        const iNextR = (rNext * this.stride + c) * 3;

        const tx = posArr[iNextC] - posArr[iPrevC];
        const ty = posArr[iNextC + 1] - posArr[iPrevC + 1];
        const tz = posArr[iNextC + 2] - posArr[iPrevC + 2];

        const bx = posArr[iNextR] - posArr[iPrevR];
        const by = posArr[iNextR + 1] - posArr[iPrevR + 1];
        const bz = posArr[iNextR + 2] - posArr[iPrevR + 2];

        // Cross tangent x bitangent (outward normal)
        let nx = by * tz - bz * ty;
        let ny = bz * tx - bx * tz;
        let nz = bx * ty - by * tx;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len;
        ny /= len;
        nz /= len;

        const idx = (r * this.stride + c) * 3;
        normArr[idx] = nx;
        normArr[idx + 1] = ny;
        normArr[idx + 2] = nz;

        if (c === 0) {
          const seamIdx = (r * this.stride + this.cols) * 3;
          normArr[seamIdx] = nx;
          normArr[seamIdx + 1] = ny;
          normArr[seamIdx + 2] = nz;
        }
      }
    }

    const spec = MOLD_CATALOG[this.moldId];
    const topCenterIdx = (this.rows + 1) * this.stride;
    posArr[topCenterIdx * 3] = 0;
    posArr[topCenterIdx * 3 + 1] = spec.heightM * this.fillFraction;
    posArr[topCenterIdx * 3 + 2] = 0;
    normArr[topCenterIdx * 3] = 0;
    normArr[topCenterIdx * 3 + 1] = 1;
    normArr[topCenterIdx * 3 + 2] = 0;

    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
    this.geometry.computeBoundingSphere();
  }

  private syncAllColors(): void {
    const colorAttr = this.geometry.attributes.color as THREE.BufferAttribute;
    const arr = colorAttr.array as Float32Array;
    for (let r = 0; r <= this.rows; r += 1) {
      for (let c = 0; c <= this.cols; c += 1) {
        const wc = c % this.cols;
        const src = (r * this.cols + wc) * 3;
        const dst = (r * this.stride + c) * 3;
        arr[dst] = this.vertexColors[src];
        arr[dst + 1] = this.vertexColors[src + 1];
        arr[dst + 2] = this.vertexColors[src + 2];
      }
    }
    this.updateTopCenterColor();
    colorAttr.needsUpdate = true;
  }

  private updateTopCenterColor(): void {
    const colorAttr = this.geometry.attributes.color as THREE.BufferAttribute;
    const arr = colorAttr.array as Float32Array;
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (let c = 0; c < this.cols; c += 1) {
      const idx = (this.rows * this.cols + c) * 3;
      sr += this.vertexColors[idx];
      sg += this.vertexColors[idx + 1];
      sb += this.vertexColors[idx + 2];
    }
    const topCenterIdx = ((this.rows + 1) * this.stride) * 3;
    arr[topCenterIdx] = sr / this.cols;
    arr[topCenterIdx + 1] = sg / this.cols;
    arr[topCenterIdx + 2] = sb / this.cols;
  }

  private rebuildAllVertices(): void {
    this.updateRegionPositionsAndNormals(0, this.rows, 0, this.cols - 1);
    this.syncAllColors();
    this.geometry.computeBoundingBox();
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

export function buildSplitMoldPair(
  moldId: MoldId,
  siliconePBR: PBRTextureSet,
  brassMaterial: THREE.MeshStandardMaterial,
): {
  group: THREE.Group;
  leftHalf: THREE.Group;
  rightHalf: THREE.Group;
  moldMaterial: THREE.MeshPhysicalMaterial;
} {
  const spec = MOLD_CATALOG[moldId];
  const group = new THREE.Group();
  group.name = `split-mold-${moldId}`;

  const moldMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xd8cfc2,
    map: siliconePBR.map,
    normalMap: siliconePBR.normalMap,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughnessMap: siliconePBR.roughnessMap,
    roughness: 0.58,
    metalness: 0.0,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
    depthWrite: true,
    clearcoat: 0.12,
    clearcoatRoughness: 0.4,
  });

  const makeHalf = (phiStart: number, sideSign: number): THREE.Group => {
    const half = new THREE.Group();
    const outerPoints: THREE.Vector2[] = [];
    const steps = 20;
    const wallThickness = 0.018;

    // Outer wall from bottom to top lip, then inner cavity wall back down
    outerPoints.push(new THREE.Vector2(0.02, 0));
    outerPoints.push(new THREE.Vector2(spec.baseRadiusM + 0.028, 0));
    for (let i = 0; i <= steps; i += 1) {
      const v = i / steps;
      const rInner = evaluateMoldProfile(moldId, v, 0);
      outerPoints.push(
        new THREE.Vector2(rInner + wallThickness, v * spec.heightM),
      );
    }
    outerPoints.push(
      new THREE.Vector2(
        evaluateMoldProfile(moldId, 1, 0) + 0.002,
        spec.heightM + 0.004,
      ),
    );
    for (let i = steps; i >= 0; i -= 1) {
      const v = i / steps;
      const rInner = evaluateMoldProfile(moldId, v, 0);
      outerPoints.push(new THREE.Vector2(rInner + 0.002, v * spec.heightM));
    }

    const shellGeom = new THREE.LatheGeometry(outerPoints, 24, phiStart, Math.PI);
    const shell = new THREE.Mesh(shellGeom, moldMaterial);
    shell.castShadow = true;
    shell.receiveShadow = true;
    shell.layers.enable(1);
    half.add(shell);

    // Brass parting flange & clamp tab
    const flangeGeom = new RoundedBoxGeometry(0.014, spec.heightM * 0.92, 0.028, 2, 0.004);
    const flangeFront = new THREE.Mesh(flangeGeom, brassMaterial);
    flangeFront.position.set(
      0,
      spec.heightM * 0.46,
      (spec.baseRadiusM + 0.02) * sideSign,
    );
    flangeFront.castShadow = true;
    half.add(flangeFront);

    const handle = new THREE.Mesh(
      new RoundedBoxGeometry(0.022, 0.06, 0.016, 2, 0.004),
      brassMaterial,
    );
    handle.position.set(
      (spec.baseRadiusM + 0.032) * sideSign,
      spec.heightM * 0.52,
      0,
    );
    handle.castShadow = true;
    half.add(handle);

    return half;
  };

  const leftHalf = makeHalf(Math.PI * 0.5, -1);
  const rightHalf = makeHalf(-Math.PI * 0.5, 1);
  group.add(leftHalf, rightHalf);

  return { group, leftHalf, rightHalf, moldMaterial };
}

export interface WorkshopSceneKit {
  root: THREE.Group;
  workbenchTopY: number;
  crucibleGroup: THREE.Group;
  crucibleWaxMesh: THREE.Mesh;
  crucibleWaxMat: THREE.MeshPhysicalMaterial;
  burnerGlowMesh: THREE.Mesh;
  burnerGlowMat: THREE.MeshStandardMaterial;
  turntableGroup: THREE.Group;
  moldAnchor: THREE.Group;
  coolerRingMesh: THREE.Mesh;
  coolerRingMat: THREE.MeshStandardMaterial;
  pourStreamMesh: THREE.Mesh;
  pourStreamMat: THREE.MeshPhysicalMaterial;
  pigmentBowls: { mesh: THREE.Mesh; hex: string; name: string }[];
  windowLightPanel: THREE.Mesh;
  stationProxies: { station: 'bancada' | 'molde' | 'resfriador'; mesh: THREE.Mesh }[];
  disposables: { dispose: () => void }[];
}

export function buildWorkshopKit(textures: {
  oak: PBRTextureSet;
  darkOak: PBRTextureSet;
  plaster: PBRTextureSet;
  copper: PBRTextureSet;
  beeswax: PBRTextureSet;
  contactShadow: THREE.CanvasTexture;
}): WorkshopSceneKit {
  const root = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };

  // Shared calibrated materials
  const oakMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.oak.map,
      normalMap: textures.oak.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: textures.oak.roughnessMap,
      roughness: 0.8,
      metalness: 0.0,
    }),
  );

  const darkOakMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.darkOak.map,
      normalMap: textures.darkOak.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: textures.darkOak.roughnessMap,
      roughness: 0.72,
      metalness: 0.0,
    }),
  );

  const plasterMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.plaster.map,
      normalMap: textures.plaster.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: textures.plaster.roughnessMap,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  const copperMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.copper.map,
      normalMap: textures.copper.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughnessMap: textures.copper.roughnessMap,
      roughness: 0.34,
      metalness: 0.88,
    }),
  );

  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc9a35b,
      roughness: 0.32,
      metalness: 0.86,
    }),
  );

  const ironMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2c2826,
      roughness: 0.62,
      metalness: 0.65,
    }),
  );

  const ceramicMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6ded2,
      roughness: 0.54,
      metalness: 0.0,
    }),
  );

  const contactMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    }),
  );

  const addContactShadow = (parent: THREE.Object3D, radius: number, y = 0.002) => {
    const plane = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(radius * 2, radius * 2)),
      contactMat,
    );
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = y;
    plane.userData.noAO = true;
    parent.add(plane);
  };

  // --- Studio Room Architecture (Background & Midground) ---
  const studioGroup = new THREE.Group();
  const backWall = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(6.6, 3.4, 0.16, 2, 0.01)),
    plasterMat,
  );
  backWall.position.set(0, 0.85, -1.35);
  backWall.receiveShadow = true;
  studioGroup.add(backWall);

  const leftWall = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.16, 3.4, 4.6, 2, 0.01)),
    plasterMat,
  );
  leftWall.position.set(-3.1, 0.85, 0.6);
  leftWall.receiveShadow = true;
  studioGroup.add(leftWall);

  const studioFloor = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(8, 7)),
    darkOakMat,
  );
  studioFloor.rotation.x = -Math.PI / 2;
  studioFloor.position.y = -0.82;
  studioFloor.receiveShadow = true;
  studioGroup.add(studioFloor);

  // Arched studio window recess on back-left wall for motivated warm sunlight
  const windowGroup = new THREE.Group();
  windowGroup.position.set(-1.95, 1.05, -1.24);
  const windowLightPanel = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.95, 1.45)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffdfad,
      }),
    ),
  );
  windowLightPanel.userData.noAO = true;
  windowGroup.add(windowLightPanel);

  // Window wooden mullions (cast real lattice shadows)
  const frameV = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.05, 1.5, 0.06, 2, 0.01)),
    darkOakMat,
  );
  frameV.castShadow = true;
  windowGroup.add(frameV);
  for (const hy of [-0.35, 0.2]) {
    const frameH = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(1.0, 0.05, 0.06, 2, 0.01)),
      darkOakMat,
    );
    frameH.position.y = hy;
    frameH.castShadow = true;
    windowGroup.add(frameH);
  }
  studioGroup.add(windowGroup);

  // Wall shelf with raw beeswax blocks & apothecary jars
  const shelf = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(1.75, 0.045, 0.24, 2, 0.008)),
    darkOakMat,
  );
  shelf.position.set(0.65, 0.92, -1.16);
  shelf.castShadow = true;
  shelf.receiveShadow = true;
  studioGroup.add(shelf);

  for (let i = 0; i < 3; i += 1) {
    const rawBlock = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(0.14, 0.07, 0.1, 3, 0.012)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: i === 0 ? 0xd8a246 : i === 1 ? 0xe7dcc5 : 0xc06a4b,
          roughness: 0.74,
        }),
      ),
    );
    rawBlock.position.set(0.05 + i * 0.18, 0.978, -1.16);
    rawBlock.rotation.y = (i - 1) * 0.14;
    rawBlock.castShadow = true;
    studioGroup.add(rawBlock);
  }

  for (let j = 0; j < 2; j += 1) {
    const jarProfile = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.055, 0),
      new THREE.Vector2(0.06, 0.14),
      new THREE.Vector2(0.042, 0.17),
      new THREE.Vector2(0.046, 0.19),
    ];
    const jar = new THREE.Mesh(
      trackGeo(new THREE.LatheGeometry(jarProfile, 20)),
      ceramicMat,
    );
    jar.position.set(0.95 + j * 0.22, 0.943, -1.15);
    jar.castShadow = true;
    studioGroup.add(jar);
  }

  root.add(studioGroup);

  // --- Central Artisan Workbench (Bancada) ---
  const workbenchTopY = 0;
  const benchGroup = new THREE.Group();
  const benchSlab = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(3.55, 0.11, 1.32, 3, 0.018)),
    oakMat,
  );
  benchSlab.position.set(0, -0.055, 0.08);
  benchSlab.receiveShadow = true;
  benchSlab.castShadow = true;
  benchGroup.add(benchSlab);

  for (const lx of [-1.52, 1.52]) {
    for (const lz of [-0.42, 0.56]) {
      const leg = new THREE.Mesh(
        trackGeo(new RoundedBoxGeometry(0.11, 0.76, 0.11, 2, 0.012)),
        darkOakMat,
      );
      leg.position.set(lx, -0.49, lz);
      leg.castShadow = true;
      leg.receiveShadow = true;
      benchGroup.add(leg);
    }
  }
  root.add(benchGroup);

  // --- STATION 1: Aquecedor e Cadinho (x = -1.05, z = 0.05) ---
  const burnerStation = new THREE.Group();
  burnerStation.position.set(-1.05, 0, 0.05);
  addContactShadow(burnerStation, 0.28);

  const stoveBase = new THREE.Mesh(
    trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.19, 0),
          new THREE.Vector2(0.18, 0.03),
          new THREE.Vector2(0.14, 0.07),
          new THREE.Vector2(0.145, 0.085),
          new THREE.Vector2(0, 0.085),
        ],
        28,
      ),
    ),
    ironMat,
  );
  stoveBase.castShadow = true;
  stoveBase.receiveShadow = true;
  burnerStation.add(stoveBase);

  const burnerGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b261d,
      emissive: new THREE.Color(0xff5a1f),
      emissiveIntensity: 0.05,
      roughness: 0.45,
    }),
  );
  const burnerGlowMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.115, 0.115, 0.012, 24)),
    burnerGlowMat,
  );
  burnerGlowMesh.position.y = 0.088;
  burnerStation.add(burnerGlowMesh);

  // Brass spirit dial on front of stove
  const heatDial = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.022, 0.025, 0.022, 18)),
    brassMat,
  );
  heatDial.rotation.x = Math.PI / 2;
  heatDial.position.set(0, 0.045, 0.165);
  burnerStation.add(heatDial);

  // Hammered Copper Crucible (Cadinho)
  const crucibleGroup = new THREE.Group();
  crucibleGroup.position.set(0, 0.095, 0);

  const potProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.105, 0),
    new THREE.Vector2(0.135, 0.08),
    new THREE.Vector2(0.138, 0.18),
    new THREE.Vector2(0.148, 0.21),
    new THREE.Vector2(0.134, 0.212),
    new THREE.Vector2(0.122, 0.175),
    new THREE.Vector2(0.118, 0.02),
    new THREE.Vector2(0, 0.02),
  ];
  const potMesh = new THREE.Mesh(
    trackGeo(new THREE.LatheGeometry(potProfile, 32)),
    copperMat,
  );
  potMesh.castShadow = true;
  potMesh.receiveShadow = true;
  crucibleGroup.add(potMesh);

  // Pour spout toward +X (toward mold)
  const spoutGeom = trackGeo(
    createTaperedTube(
      [
        new THREE.Vector3(0.125, 0.165, 0),
        new THREE.Vector3(0.17, 0.2, 0),
        new THREE.Vector3(0.205, 0.212, 0),
      ],
      14,
      0.028,
      0.015,
      12,
    ),
  );
  const spoutMesh = new THREE.Mesh(spoutGeom, copperMat);
  spoutMesh.castShadow = true;
  crucibleGroup.add(spoutMesh);

  // Wooden curved handle on -X side
  const handleGeom = trackGeo(
    createTaperedTube(
      [
        new THREE.Vector3(-0.13, 0.16, 0),
        new THREE.Vector3(-0.22, 0.175, 0),
        new THREE.Vector3(-0.29, 0.14, 0),
      ],
      14,
      0.013,
      0.018,
      12,
    ),
  );
  const handleMesh = new THREE.Mesh(handleGeom, darkOakMat);
  handleMesh.castShadow = true;
  crucibleGroup.add(handleMesh);

  // Dynamic wax inside crucible
  const crucibleWaxMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#d99a3e'),
      map: textures.beeswax.map,
      normalMap: textures.beeswax.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.72,
      metalness: 0.0,
      clearcoat: 0.05,
      emissive: new THREE.Color('#ff8a24'),
      emissiveIntensity: 0,
    }),
  );
  const crucibleWaxMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.118, 0.112, 0.16, 28)),
    crucibleWaxMat,
  );
  crucibleWaxMesh.position.y = 0.02 + 0.08;
  crucibleWaxMesh.receiveShadow = true;
  crucibleGroup.add(crucibleWaxMesh);

  burnerStation.add(crucibleGroup);
  root.add(burnerStation);

  // --- STATION 2: Prato Giratório e Molde Central (x = 0, z = 0.05) ---
  const moldStation = new THREE.Group();
  moldStation.position.set(0, 0, 0.05);
  addContactShadow(moldStation, 0.33);

  const turntableBase = new THREE.Mesh(
    trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.24, 0),
          new THREE.Vector2(0.22, 0.025),
          new THREE.Vector2(0.16, 0.032),
          new THREE.Vector2(0, 0.032),
        ],
        32,
      ),
    ),
    ironMat,
  );
  turntableBase.castShadow = true;
  turntableBase.receiveShadow = true;
  moldStation.add(turntableBase);

  const turntableGroup = new THREE.Group();
  turntableGroup.position.y = 0.034;

  const platter = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.23, 0.235, 0.026, 36)),
    darkOakMat,
  );
  platter.position.y = 0.013;
  platter.castShadow = true;
  platter.receiveShadow = true;
  turntableGroup.add(platter);

  const brassRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.232, 0.006, 10, 40)),
    brassMat,
  );
  brassRing.rotation.x = Math.PI / 2;
  brassRing.position.y = 0.025;
  turntableGroup.add(brassRing);

  const moldAnchor = new THREE.Group();
  moldAnchor.position.y = 0.027;
  turntableGroup.add(moldAnchor);

  moldStation.add(turntableGroup);
  root.add(moldStation);

  // Animated pour stream from crucible to mold
  const streamCurvePoints = [
    new THREE.Vector3(-0.84, 0.31, 0.05),
    new THREE.Vector3(-0.44, 0.44, 0.05),
    new THREE.Vector3(-0.1, 0.43, 0.05),
    new THREE.Vector3(0.0, 0.34, 0.05),
  ];
  const pourStreamMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#d99a3e'),
      roughness: 0.14,
      metalness: 0.0,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      emissive: new THREE.Color('#ff9d3b'),
      emissiveIntensity: 0.18,
    }),
  );
  const pourStreamMesh = new THREE.Mesh(
    trackGeo(createTaperedTube(streamCurvePoints, 28, 0.014, 0.008, 12)),
    pourStreamMat,
  );
  pourStreamMesh.visible = false;
  pourStreamMesh.castShadow = true;
  root.add(pourStreamMesh);

  // --- STATION 3: Resfriador Virtual (x = 1.05, z = 0.05) ---
  const coolerStation = new THREE.Group();
  coolerStation.position.set(1.05, 0, 0.05);
  addContactShadow(coolerStation, 0.28);

  const coolerPedestal = new THREE.Mesh(
    trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.195, 0),
          new THREE.Vector2(0.19, 0.04),
          new THREE.Vector2(0.16, 0.065),
          new THREE.Vector2(0.16, 0.085),
          new THREE.Vector2(0, 0.085),
        ],
        30,
      ),
    ),
    ceramicMat,
  );
  coolerPedestal.castShadow = true;
  coolerPedestal.receiveShadow = true;
  coolerStation.add(coolerPedestal);

  const coolerRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6ea6b8,
      emissive: new THREE.Color(0x52a8c7),
      emissiveIntensity: 0.08,
      roughness: 0.35,
      metalness: 0.5,
    }),
  );
  const coolerRingMesh = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.145, 0.01, 12, 32)),
    coolerRingMat,
  );
  coolerRingMesh.rotation.x = Math.PI / 2;
  coolerRingMesh.position.y = 0.086;
  coolerStation.add(coolerRingMesh);

  // Copper arch holding cool-breeze nozzle
  const archGeom = trackGeo(
    createTaperedTube(
      [
        new THREE.Vector3(0.15, 0.04, -0.08),
        new THREE.Vector3(0.16, 0.32, -0.06),
        new THREE.Vector3(0.05, 0.44, -0.01),
        new THREE.Vector3(0.0, 0.43, 0.0),
      ],
      20,
      0.014,
      0.011,
      10,
    ),
  );
  const archMesh = new THREE.Mesh(archGeom, copperMat);
  archMesh.castShadow = true;
  coolerStation.add(archMesh);

  const nozzleBell = new THREE.Mesh(
    trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.014, 0.05),
          new THREE.Vector2(0.02, 0.035),
          new THREE.Vector2(0.058, 0.0),
          new THREE.Vector2(0.052, 0.0),
          new THREE.Vector2(0.012, 0.034),
        ],
        20,
      ),
    ),
    brassMat,
  );
  nozzleBell.position.set(0, 0.38, 0);
  nozzleBell.castShadow = true;
  coolerStation.add(nozzleBell);

  root.add(coolerStation);

  // --- FOREGROUND PROPS: Goiva, Espátula & Tigelas de Pigmento ---
  const toolsGroup = new THREE.Group();
  // Sculpting loop gouge resting in foreground-left
  const gougeHandle = new THREE.Mesh(
    trackGeo(
      createTaperedTube(
        [
          new THREE.Vector3(-0.62, 0.014, 0.48),
          new THREE.Vector3(-0.48, 0.016, 0.44),
        ],
        8,
        0.012,
        0.008,
        10,
      ),
    ),
    darkOakMat,
  );
  gougeHandle.castShadow = true;
  toolsGroup.add(gougeHandle);

  const gougeLoop = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.014, 0.0025, 8, 16)),
    brassMat,
  );
  gougeLoop.rotation.x = Math.PI / 2;
  gougeLoop.position.set(-0.46, 0.016, 0.435);
  toolsGroup.add(gougeLoop);

  // Pigment bowls on foreground-right ceramic tray
  const pigmentBowls: { mesh: THREE.Mesh; hex: string; name: string }[] = [];
  const tray = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.56, 0.018, 0.22, 2, 0.006)),
    darkOakMat,
  );
  tray.position.set(0.68, 0.009, 0.46);
  tray.receiveShadow = true;
  tray.castShadow = true;
  toolsGroup.add(tray);

  PIGMENT_CATALOG.forEach((pigment, idx) => {
    const colIdx = idx % 3;
    const rowIdx = Math.floor(idx / 3);
    const bx = 0.52 + colIdx * 0.16;
    const bz = 0.41 + rowIdx * 0.1;

    const bowl = new THREE.Mesh(
      trackGeo(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0, 0),
            new THREE.Vector2(0.035, 0),
            new THREE.Vector2(0.044, 0.025),
            new THREE.Vector2(0.039, 0.026),
            new THREE.Vector2(0.032, 0.008),
            new THREE.Vector2(0, 0.008),
          ],
          18,
        ),
      ),
      ceramicMat,
    );
    bowl.position.set(bx, 0.018, bz);
    bowl.castShadow = true;
    bowl.receiveShadow = true;
    toolsGroup.add(bowl);

    const pigmentMound = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.03, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(pigment.hex),
          roughness: 0.78,
        }),
      ),
    );
    pigmentMound.scale.y = 0.55;
    pigmentMound.position.set(bx, 0.024, bz);
    pigmentMound.layers.enable(1);
    pigmentMound.userData.pigmentHex = pigment.hex;
    pigmentMound.userData.pigmentName = pigment.name;
    toolsGroup.add(pigmentMound);
    pigmentBowls.push({
      mesh: pigmentMound,
      hex: pigment.hex,
      name: pigment.name,
    });
  });

  root.add(toolsGroup);

  // Invisible simple station click proxies on Layer 1
  const proxyMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
  const stationProxies: {
    station: 'bancada' | 'molde' | 'resfriador';
    mesh: THREE.Mesh;
  }[] = [];

  const addProxy = (
    station: 'bancada' | 'molde' | 'resfriador',
    x: number,
    r: number,
    h: number,
  ) => {
    const proxy = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(r, r, h, 12)),
      proxyMat,
    );
    proxy.position.set(x, h * 0.5, 0.05);
    proxy.layers.set(1);
    proxy.userData.station = station;
    root.add(proxy);
    stationProxies.push({ station, mesh: proxy });
  };

  addProxy('bancada', -1.05, 0.24, 0.34);
  addProxy('molde', 0, 0.24, 0.38);
  addProxy('resfriador', 1.05, 0.24, 0.44);

  return {
    root,
    workbenchTopY,
    crucibleGroup,
    crucibleWaxMesh,
    crucibleWaxMat,
    burnerGlowMesh,
    burnerGlowMat,
    turntableGroup,
    moldAnchor,
    coolerRingMesh,
    coolerRingMat,
    pourStreamMesh,
    pourStreamMat,
    pigmentBowls,
    windowLightPanel,
    stationProxies,
    disposables,
  };
}
