import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DynamicMeshes } from '../src/rendering/DynamicMeshes';

describe('dynamic Three.js meshes', () => {
  const stone = new THREE.MeshStandardMaterial();
  const glass = new THREE.MeshStandardMaterial({ transparent: true });
  const triangle = { v: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], f: [[0, 1, 2]], c: '#abc', k: '' };

  it('reuses buffers, uploads changed vertices and leaves stationary geometry alone', () => {
    const group = new THREE.Group();
    const dynamic = new DynamicMeshes(group, () => stone);
    dynamic.sync([triangle]);
    const mesh = group.children[0] as THREE.Mesh;
    const position = mesh.geometry.getAttribute('position');
    const version = (position as THREE.BufferAttribute).version;

    dynamic.sync([{ ...triangle, v: triangle.v.map((vertex) => [...vertex]) }]);
    expect((position as THREE.BufferAttribute).version).toBe(version);
    dynamic.sync([{ ...triangle, v: [[2, 0, 0], ...triangle.v.slice(1)] }]);
    expect(group.children[0]).toBe(mesh);
    expect(mesh.geometry.getAttribute('position')).toBe(position);
    expect(position.getX(0)).toBe(2);
    expect((position as THREE.BufferAttribute).version).toBeGreaterThan(version);
    expect(mesh.geometry.boundingSphere?.radius).toBeGreaterThan(0);
  });

  it('refreshes index winding, material and visibility when objects come and go', () => {
    const group = new THREE.Group();
    const dynamic = new DynamicMeshes(group, (part) => part.k === 'glass' ? glass : stone);
    dynamic.sync([{ ...triangle, s: 1 }, triangle]);
    const [smooth, flat] = group.children as THREE.Mesh[];
    dynamic.sync([{ ...triangle, f: [[0, 2, 1]], s: 1, k: 'glass' }]);
    expect(group.children).toHaveLength(2);
    expect(smooth.visible).toBe(true);
    expect(flat.visible).toBe(false);
    expect(smooth.castShadow).toBe(false);
    expect(smooth.material).toBe(glass);
    expect(Array.from(smooth.geometry.index!.array)).toEqual([0, 2, 1]);
    expect(smooth.geometry.getAttribute('normal').getZ(0)).toBeCloseTo(-1);

    dynamic.sync([triangle]);
    expect(flat.visible).toBe(true);
    expect(smooth.visible).toBe(false);
  });
});
