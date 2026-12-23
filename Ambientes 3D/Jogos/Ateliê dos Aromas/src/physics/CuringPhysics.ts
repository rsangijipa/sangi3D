// Shaped incense from lots in final drying become Rapier rigid bodies dropped
// onto the drying-rack shelves, so they tumble and settle where they land.
import { allLots, CURE_STEP } from '../gameplay/Batches';
import { physics } from './PhysicsWorld';

const PER_LOT = 4;
const SHELF_Y = [1.2, 1.55, 1.9];

let shelvesAdded = false;

function addShelves() {
  // Three slatted shelves of the drying rack (see environments/workshop.js).
  for (let i = 0; i < 3; i++) physics.addStaticBox(`rack-shelf-${i}`, [2.73, 1.04 + i * 0.35 + 0.0275, 0.68], [0.65, 0.0275, 0.8], 0.9);
  shelvesAdded = true;
}

export interface CuringPiece {
  id: string;
  shape: string;
  pos: [number, number, number];
  rot: { x: number; y: number; z: number; w: number };
}

/** Create bodies for lots that entered curing, remove those that left it. */
export function syncCuring(): void {
  if (!physics.ready) return;
  if (!shelvesAdded) addShelves();
  const curing = allLots().filter((b) => b.step === CURE_STEP).slice(0, 12);
  const want = new Set<string>();
  curing.forEach((lot, li) => {
    for (let k = 0; k < PER_LOT; k++) {
      const id = `cure-${lot.id}-${k}`;
      want.add(id);
      if (physics.bodies.has(id)) continue;
      const shelf = 2 - (li % 3), col = Math.floor(li / 3); // top shelf first: visible from the camera
      const x = 2.3 + k * 0.22 + col * 0.06, z = 0.35 + col * 0.45;
      const h = physics.addCylinder(id, [x, SHELF_Y[shelf], z], lot.shape === 'Vareta' ? 0.15 : 0.08, lot.shape === 'Vareta' ? 0.02 : 0.06, 0.6);
      h.body.setRotation(randomTilt(), true);
      (h as any).shape = lot.shape;
    }
  });
  for (const id of [...physics.bodies.keys()]) if (id.startsWith('cure-') && !want.has(id)) physics.remove(id);
}

function randomTilt() {
  const a = (Math.random() - 0.5) * 0.6, b = (Math.random() - 0.5) * 0.6;
  const s = Math.sin(a / 2), t = Math.sin(b / 2);
  const q = { x: s, y: 0, z: t, w: Math.cos(a / 2) * Math.cos(b / 2) };
  const n = Math.hypot(q.x, q.y, q.z, q.w);
  return { x: q.x / n, y: q.y / n, z: q.z / n, w: q.w / n };
}

/** Pieces to draw this frame. */
export function curingPieces(): CuringPiece[] {
  const out: CuringPiece[] = [];
  for (const [id, h] of physics.bodies) {
    if (!id.startsWith('cure-')) continue;
    const t = h.body.translation(), r = h.body.rotation();
    out.push({ id, shape: (h as any).shape ?? 'Cone', pos: [t.x, t.y, t.z], rot: r });
  }
  return out;
}
