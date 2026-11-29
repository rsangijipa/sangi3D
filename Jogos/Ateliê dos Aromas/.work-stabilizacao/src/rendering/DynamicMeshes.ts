import * as THREE from 'three';

interface Part {
  v: number[][];
  f: number[][];
  c: string;
  k: string;
  s?: number;
}

interface Batch {
  mesh: THREE.Mesh<THREE.BufferGeometry>;
  vertexCapacity: number;
  indexCapacity: number;
  parts: Part[];
}

const MIN_VERTICES = 256;
const MIN_INDICES = 512;

/**
 * Procedural props rebuilt every frame (avatar, customers, tools, jar contents).
 * Parts sharing a material are written into one indexed buffer, so each material costs one
 * draw call instead of one per part (S3D-01). Buffers persist across frames and only upload
 * when the coordinates or topology actually change.
 * Smooth parts (`s`) share vertices so their normals stay smooth. Flat parts get unique
 * vertices per triangle, so computeVertexNormals keeps them faceted as before.
 */
export class DynamicMeshes {
  private readonly batches = new Map<string, Batch>();

  constructor(
    private readonly group: THREE.Group,
    private readonly materialFor: (part: Part) => THREE.Material,
  ) {}

  sync(parts: Part[]): void {
    for (const batch of this.batches.values()) batch.parts.length = 0;

    for (const part of parts) {
      const material = this.materialFor(part);
      const glass = part.k === 'glass';
      const key = `${material.uuid}:${glass ? 1 : 0}`;
      let batch = this.batches.get(key);
      if (!batch) {
        const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
        mesh.receiveShadow = true;
        mesh.castShadow = !glass;
        batch = { mesh, vertexCapacity: 0, indexCapacity: 0, parts: [] };
        this.batches.set(key, batch);
        this.group.add(mesh);
      }
      batch.parts.push(part);
    }

    for (const batch of this.batches.values()) {
      batch.mesh.visible = batch.parts.length > 0;
      if (batch.mesh.visible) this.write(batch);
    }
  }

  /** Materials belong to the shared library. */
  dispose(): void {
    for (const { mesh } of this.batches.values()) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
    }
    this.batches.clear();
  }

  private reserve(batch: Batch, vertices: number, indices: number): void {
    const geometry = batch.mesh.geometry;
    if (vertices > batch.vertexCapacity) {
      batch.vertexCapacity = Math.max(MIN_VERTICES, vertices * 2);
      for (const name of ['position', 'normal']) {
        geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(batch.vertexCapacity * 3), 3).setUsage(THREE.DynamicDrawUsage));
      }
      // Index width depends on the vertex range, so the index buffer is recreated too.
      batch.indexCapacity = 0;
    }
    if (indices > batch.indexCapacity) {
      batch.indexCapacity = Math.max(MIN_INDICES, indices * 2);
      const array = batch.vertexCapacity > 65_535 ? new Uint32Array(batch.indexCapacity) : new Uint16Array(batch.indexCapacity);
      geometry.setIndex(new THREE.BufferAttribute(array, 1).setUsage(THREE.DynamicDrawUsage));
    }
  }

  private write(batch: Batch): void {
    let vertices = 0;
    let indices = 0;
    for (const part of batch.parts) {
      const triangles = part.f.reduce((count, face) => count + Math.max(0, face.length - 2), 0);
      vertices += part.s ? part.v.length : triangles * 3;
      indices += triangles * 3;
    }
    this.reserve(batch, vertices, indices);

    const geometry = batch.mesh.geometry;
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;
    const coordinates = position.array as Float32Array;
    const index = geometry.index!;
    const order = index.array as Uint16Array | Uint32Array;
    let cursor = 0;
    let corner = 0;
    let positionChanged = false;
    let indexChanged = false;

    const writeVertex = (vertex: number[]) => {
      for (let axis = 0; axis < 3; axis++) {
        const value = Math.fround(vertex[axis]);
        if (coordinates[cursor] !== value) {
          coordinates[cursor] = value;
          positionChanged = true;
        }
        cursor++;
      }
    };
    const writeIndex = (value: number) => {
      if (order[corner] !== value) {
        order[corner] = value;
        indexChanged = true;
      }
      corner++;
    };

    for (const part of batch.parts) {
      const base = cursor / 3;
      if (part.s) {
        for (const vertex of part.v) writeVertex(vertex);
        for (const face of part.f) {
          // A fan triangulates each polygon in the same order as the static renderer.
          for (let i = 1; i < face.length - 1; i++) {
            writeIndex(base + face[0]);
            writeIndex(base + face[i]);
            writeIndex(base + face[i + 1]);
          }
        }
      } else {
        let local = 0;
        for (const face of part.f) {
          for (let i = 1; i < face.length - 1; i++) {
            writeVertex(part.v[face[0]]);
            writeVertex(part.v[face[i]]);
            writeVertex(part.v[face[i + 1]]);
            writeIndex(base + local++);
            writeIndex(base + local++);
            writeIndex(base + local++);
          }
        }
      }
    }

    if (geometry.drawRange.count !== indices) {
      geometry.setDrawRange(0, indices);
      indexChanged = true;
    }
    if (positionChanged) position.needsUpdate = true;
    if (indexChanged) index.needsUpdate = true;
    if (positionChanged || indexChanged || !geometry.boundingSphere) {
      this.normals(geometry, vertices, indices);
      this.bounds(geometry, vertices);
    }
  }

  /** Area-weighted vertex normals over the used range only (the buffers keep spare capacity). */
  private normals(geometry: THREE.BufferGeometry, vertices: number, indices: number): void {
    const p = geometry.getAttribute('position').array as Float32Array;
    const attribute = geometry.getAttribute('normal') as THREE.BufferAttribute;
    const n = attribute.array as Float32Array;
    const order = geometry.index!.array;
    n.fill(0, 0, vertices * 3);
    for (let i = 0; i < indices; i += 3) {
      const a = order[i] * 3, b = order[i + 1] * 3, c = order[i + 2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      n[a] += x; n[a + 1] += y; n[a + 2] += z;
      n[b] += x; n[b + 1] += y; n[b + 2] += z;
      n[c] += x; n[c + 1] += y; n[c + 2] += z;
    }
    for (let k = 0; k < vertices * 3; k += 3) {
      const length = Math.hypot(n[k], n[k + 1], n[k + 2]) || 1;
      n[k] /= length; n[k + 1] /= length; n[k + 2] /= length;
    }
    attribute.needsUpdate = true;
  }

  private bounds(geometry: THREE.BufferGeometry, vertices: number): void {
    const p = geometry.getAttribute('position').array as Float32Array;
    const box = new THREE.Box3();
    const point = new THREE.Vector3();
    for (let k = 0; k < vertices * 3; k += 3) box.expandByPoint(point.set(p[k], p[k + 1], p[k + 2]));
    geometry.boundingBox = box;
    geometry.boundingSphere = box.getBoundingSphere(geometry.boundingSphere ?? new THREE.Sphere());
  }
}
