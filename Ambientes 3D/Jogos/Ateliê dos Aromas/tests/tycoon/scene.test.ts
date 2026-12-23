import { describe, expect, it, vi } from 'vitest';
import { G } from '../../src/core/state.js';
import { customerQueue } from '../../src/animations/Customers';
import { rebuild } from '../../src/environments/workshop.js';
import { sceneHash } from './sceneHash';
import { roomMeshes } from '../../src/rendering/geometry.js';
import { classify } from '../../src/rendering/MaterialLibrary';
import { cameraProjection, locationFor, worldToScreen } from '../../src/environments/locations.js';
import { fresh } from '../../src/core/state.js';
import { freshTycoon } from '../../src/gameplay/tycoon/State';

vi.mock('../../src/ui/render.js', () => ({ render: vi.fn() }));
vi.mock('../../src/audio/feedback.js', () => ({ toast: vi.fn(), tone: vi.fn() }));

const at = (patch: (t: any) => void) => { const s = freshTycoon(); patch(s.tycoon); return sceneHash(s) as any; };
describe('salas', () => {
  it.each([['estufa', 'garden'], ['secagem', 'workshop'], ['cura', 'workshop'], ['preparo', 'workshop'], ['modelagem', 'workshop'], ['loja', 'market']])('%s muda a sala %s nos quatro níveis', (id, room) => {
    expect(new Set([1, 2, 3, 4].map(n => at(t => { t.levels[id] = n; })[room])).size).toBe(4);
  });
  it('bancada e loja mudam nas seis fases', () => {
    for (const room of ['bench', 'market']) expect(new Set([1, 2, 3, 4, 5, 6].map(p => at(t => { t.phase = p; })[room])).size).toBe(6);
  });
  it('toda cor tem material e o total cabe no orçamento', () => {
    // Tones the classic rooms already draw without texture stay so: classifying them would change the classic.
    sceneHash(fresh());
    const classic = new Set((Object.values(roomMeshes) as any[]).flat().filter((p: any) => classify(p.c, p.k) === 'plain').map((p: any) => p.c));
    at(t => { t.phase = 6; for (const k of Object.keys(t.levels)) t.levels[k] = k === 'destilador' ? 2 : 4; });
    for (const parts of Object.values(roomMeshes) as any[]) {
      expect(parts.filter((p: any) => classify(p.c, p.k) === 'plain' && !classic.has(p.c)).map((p: any) => p.c)).toEqual([]);
      expect(parts.reduce((n: number, p: any) => n + p.f.reduce((m: number, f: any) => m + f.length - 2, 0), 0)).toBeLessThan(45_000);
    }
  });
});
it.each(['Loja', 'Oficina', 'Horta'])('a sala inteira cabe na vista de %s', tab => {
  const framing = locationFor(tab, 0, true).framing;
  for (const [W, H] of [[1366, 768], [390, 400]]) {
    const cam = cameraProjection({ W, H, camera: framing, yaw: framing.yaw, zoom: 1 });
    for (const x of [-3.9, 3.9]) for (const z of [-2.97, 2.97]) for (const y of [0, z < 0 || x > 0 ? 2.35 : 0]) {
      const [sx, sy] = worldToScreen([x, y, z], cam);
      expect(sx).toBeGreaterThanOrEqual(0); expect(sx).toBeLessThanOrEqual(W);
      expect(sy).toBeGreaterThanOrEqual(0); expect(sy).toBeLessThanOrEqual(H);
    }
  }
});

it('a mesma sala remontada fica idêntica, e só ela muda', () => {
  const s: any = freshTycoon(), before = sceneHash(s);
  s.tycoon.levels.estufa = 2;
  rebuild(['garden']);
  const after = Object.fromEntries(Object.entries(roomMeshes).map(([room, parts]) => [room, JSON.stringify(parts)]));
  const direct = sceneHash(s);
  expect(direct.bench).toBe(before.bench);
  expect(direct.garden).not.toBe(before.garden);
  expect(Object.fromEntries(Object.entries(roomMeshes).map(([room, parts]) => [room, JSON.stringify(parts)]))).toEqual(after);
});
it('clientes do Império formam a fila do balcão', () => {
  const s: any = freshTycoon();
  s.tycoon.visitors = [{ id: 4, client: 'Lia', pick: 'r26|Cone|0', qty: 1, price: 4, left: 15, patience: 60, said: '' }];
  (G as any).S = s;
  expect(customerQueue()).toEqual([{ id: 4, client: 'Lia', mood: 0.25 }]);
});
