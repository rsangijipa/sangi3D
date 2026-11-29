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

  it('draws all parts of one material in a single mesh', () => {
    const group = new THREE.Group();
    const dynamic = new DynamicMeshes(group, () => stone);
    const shifted = { ...triangle, v: triangle.v.map(([x, y, z]) => [x + 3, y, z]) };
    dynamic.sync([triangle, { ...triangle, s: 1 }, shifted]);
    expect(group.children).toHaveLength(1);
    const mesh = group.children[0] as THREE.Mesh;
    expect(mesh.geometry.drawRange.count).toBe(9);
    const index = Array.from(mesh.geometry.index!.array.slice(0, 9));
    // Flat, smooth and flat parts each keep their own vertex range.
    expect(index).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(mesh.geometry.getAttribute('position').getX(6)).toBe(3);
  });

  it('refreshes winding, keeps glass apart without shadows, and hides empty batches', () => {
    const group = new THREE.Group();
    const dynamic = new DynamicMeshes(group, (part) => part.k === 'glass' ? glass : stone);
    dynamic.sync([triangle]);
    const solid = group.children[0] as THREE.Mesh;
    expect(solid.castShadow).toBe(true);

    dynamic.sync([{ ...triangle, f: [[0, 2, 1]], s: 1, k: 'glass' }]);
    expect(group.children).toHaveLength(2);
    const clear = group.children[1] as THREE.Mesh;
    expect(solid.visible).toBe(false);
    expect(clear.visible).toBe(true);
    expect(clear.castShadow).toBe(false);
    expect(clear.material).toBe(glass);
    expect(Array.from(clear.geometry.index!.array.slice(0, 3))).toEqual([0, 2, 1]);
    expect(clear.geometry.getAttribute('normal').getZ(0)).toBeCloseTo(-1);

    dynamic.sync([triangle]);
    expect(solid.visible).toBe(true);
    expect(clear.visible).toBe(false);
  });

  it('ignores leftover triangles past the draw range when a batch shrinks', () => {
    const group = new THREE.Group();
    const dynamic = new DynamicMeshes(group, () => stone);
    const flipped = { ...triangle, f: [[0, 2, 1]] };
    dynamic.sync([triangle, flipped]);
    dynamic.sync([triangle]);
    const mesh = group.children[0] as THREE.Mesh;
    expect(mesh.geometry.drawRange.count).toBe(3);
    expect(mesh.geometry.getAttribute('normal').getZ(0)).toBeCloseTo(1);
  });
});
