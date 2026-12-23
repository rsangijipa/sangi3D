import { createHash } from 'node:crypto';
import { G } from '../../src/core/state.js';
import { jarSlots, roomMeshes } from '../../src/rendering/geometry.js';
import { build } from '../../src/environments/workshop.js';

/** Builds every room for `state` and returns one digest per room. */
export function sceneHash(state: any): Record<string, string> {
  Object.assign(G as any, { S: state, seed: 2026, MAT: '' });
  for (const list of Object.values(roomMeshes) as any[]) list.length = 0;
  jarSlots.length = 0;
  build();
  return Object.fromEntries(Object.entries(roomMeshes).map(([room, parts]) =>
    [room, createHash('sha256').update(JSON.stringify(parts)).digest('hex')]));
}
