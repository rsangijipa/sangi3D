import { describe, expect, it } from 'vitest';
import { cameraProjection, locationFor, screenToPlane, worldToScreen } from '../src/environments/locations.js';

describe('room camera', () => {
  it('keeps the bench overview, individual station views and drying room separate', () => {
    expect(locationFor('Pedidos', 0)).toMatchObject({ room: 'bench', station: null });
    expect(locationFor('Oficina', 0)).toMatchObject({ room: 'workshop', station: null });
    expect(locationFor('Horta', 0).room).toBe('garden');
    expect(locationFor('Mercado', 0).room).toBe('market');
    const benchSteps = Array.from({ length: 7 }, (_, step) => locationFor('Bancada', step));
    expect(benchSteps.map((step) => step.room)).toEqual(['bench', 'bench', 'bench', 'bench', 'bench', 'workshop', 'bench']);
    expect(benchSteps.every((step) => step.framing.width < locationFor('Pedidos', 0).framing.width)).toBe(true);
    expect(benchSteps[1].framing.x).not.toBe(benchSteps[2].framing.x);
  });

  it('round-trips pointer hits at the exact tool plane above the mobile panel', () => {
    const framing = locationFor('Bancada', 3).framing;
    const bounds = { left: 0, top: 74, right: 390, bottom: 428 };
    const projection = cameraProjection({ W: 390, H: 844, camera: framing, yaw: 0.43, zoom: 1.2, sceneBounds: bounds });
    const [cx, cy] = worldToScreen([framing.x, framing.y, framing.z], projection);
    expect([cx, cy]).toEqual([195, 251]);
    const tool = [-0.25, 1.3, 0.62];
    const [x, y] = worldToScreen(tool, projection);
    expect(y).toBeGreaterThan(bounds.top);
    expect(y).toBeLessThan(bounds.bottom);
    screenToPlane(x, y, tool[1], projection).forEach((coordinate, i) => expect(coordinate).toBeCloseTo(tool[i]));
  });
});
