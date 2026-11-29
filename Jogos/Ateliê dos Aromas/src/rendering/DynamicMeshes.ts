import * as THREE from 'three';

interface Part {
  v: number[][];
  f: number[][];
  c: string;
  k: string;
  s?: number;
}

interface Bucket {
  used: number;
  meshes: THREE.Mesh<THREE.BufferGeometry>[];
}

/** Keep GPU buffers across frames while the procedural renderer submits fresh coordinates. */
export class DynamicMeshes {
  private readonly buckets = new Map<string, Bucket>();

  constructor(
    private readonly group: THREE.Group,
    private readonly materialFor: (part: Part) => THREE.Material,
  ) {}

  sync(parts: Part[]): void {
    for (const bucket of this.buckets.values()) bucket.used = 0;

    for (const part of parts) {
      const cornerCount = part.f.reduce((count, face) => count + Math.max(0, face.length - 2) * 3, 0);
      const vertexCount = part.s ? part.v.length : cornerCount;
      const indexCount = part.s ? cornerCount : 0;
      const key = `${vertexCount}:${indexCount}`;
      let bucket = this.buckets.get(key);
      if (!bucket) {
        bucket = { used: 0, meshes: [] };
        this.buckets.set(key, bucket);
      }

      const material = this.materialFor(part);
      let mesh = bucket.meshes[bucket.used++];
      if (!mesh) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3).setUsage(THREE.DynamicDrawUsage));
        geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3).setUsage(THREE.DynamicDrawUsage));
        if (indexCount) {
          const indices = vertexCount > 65_535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);
          geometry.setIndex(new THREE.BufferAttribute(indices, 1).setUsage(THREE.DynamicDrawUsage));
        }
        mesh = new THREE.Mesh(geometry, material);
        mesh.receiveShadow = true;
        bucket.meshes.push(mesh);
        this.group.add(mesh);
      }
      mesh.visible = true;
      mesh.castShadow = part.k !== 'glass';
      mesh.material = material;
      this.update(mesh.geometry, part);
    }

    for (const { used, meshes } of this.buckets.values()) {
      for (let i = used; i < meshes.length; i++) meshes[i].visible = false;
    }
  }

  /** Materials belong to the shared library. */
  dispose(): void {
    for (const { meshes } of this.buckets.values()) {
      for (const mesh of meshes) {
        this.group.remove(mesh);
        mesh.geometry.dispose();
      }
    }
    this.buckets.clear();
  }

  private update(geometry: THREE.BufferGeometry, part: Part): void {
    const position = geometry.getAttribute('position');
    const coordinates = position.array;
    const index = geometry.index;
    let cursor = 0;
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

    if (index) {
      for (const vertex of part.v) writeVertex(vertex);
      let corner = 0;
      for (const face of part.f) {
        for (let i = 1; i < face.length - 1; i++) {
          // A fan triangulates each polygon in the same order as the static renderer.
          if (index.array[corner] !== face[0] || index.array[corner + 1] !== face[i] || index.array[corner + 2] !== face[i + 1]) {
            index.array[corner] = face[0];
            index.array[corner + 1] = face[i];
            index.array[corner + 2] = face[i + 1];
            indexChanged = true;
          }
          corner += 3;
        }
      }
    } else {
      for (const face of part.f) {
        for (let i = 1; i < face.length - 1; i++) {
          writeVertex(part.v[face[0]]);
          writeVertex(part.v[face[i]]);
          writeVertex(part.v[face[i + 1]]);
        }
      }
    }

    if (positionChanged) position.needsUpdate = true;
    if (indexChanged && index) index.needsUpdate = true;
    if (positionChanged || indexChanged || !geometry.boundingSphere) geometry.computeVertexNormals();
    if (positionChanged || !geometry.boundingSphere) geometry.computeBoundingSphere();
  }
}
