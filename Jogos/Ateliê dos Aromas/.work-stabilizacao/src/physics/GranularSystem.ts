// Lightweight position-based (Verlet) particle physics for workshop materials:
// grains, powder, drops and ash. Fixed substeps, simple colliders, grid-hashed
// particle separation. Rendered by both renderers from the shared `particles` list.

export const MAX_PARTICLES = 360;
/** Active cap, lowered by the economy graphics profile. */
let particleLimit = MAX_PARTICLES;
export function setParticleLimit(n: number): void {
  particleLimit = Math.min(MAX_PARTICLES, n);
  while (particles.length > particleLimit) particles.shift();
}
const GRAVITY = -9.8;
const SUBSTEP = 1 / 120;
const DAMPING = 0.985;

export type ParticleKind = 'grain' | 'powder' | 'drop' | 'ash';
export interface Particle { x: number; y: number; z: number; px: number; py: number; pz: number; r: number; c: string; kind: ParticleKind; tag?: string; life: number; rest: boolean }

export type Collider =
  | { type: 'plane'; y: number; enabled?: boolean }
  | { type: 'top'; y: number; minx: number; maxx: number; minz: number; maxz: number; enabled?: boolean }
  | { type: 'bowl'; x: number; y: number; z: number; R: number; rim: number; enabled?: boolean }
  | { type: 'sieve'; x: number; y: number; z: number; R: number; hole: number; enabled?: boolean }
  | { type: 'sphere'; x: number; y: number; z: number; r: number; enabled?: boolean; absorb?: (p: Particle) => boolean; onHit?: (p: Particle) => void };

export interface SpawnOptions { x: number; y: number; z: number; vx?: number; vy?: number; vz?: number; r?: number; c?: string; kind?: ParticleKind; tag?: string; life?: number }

export const particles: Particle[] = [];

/** Static and moving colliders. Each has a `type` and is read every substep. */
export const colliders: Collider[] = [];

let accumulator = 0;

export function spawn({ x, y, z, vx = 0, vy = 0, vz = 0, r = 0.02, c = '#a58b59', kind = 'grain', tag, life = Infinity }: SpawnOptions): Particle {
  if (particles.length >= particleLimit) {
    const i = particles.findIndex((p) => p.kind === 'ash' || p.kind === 'drop');
    particles.splice(i >= 0 ? i : 0, 1);
  }
  const p: Particle = { x, y, z, px: x - vx * SUBSTEP, py: y - vy * SUBSTEP, pz: z - vz * SUBSTEP, r, c, kind, tag, life, rest: false };
  particles.push(p);
  return p;
}

export function removeWhere(fn: (p: Particle) => boolean): void {
  for (let i = particles.length; i--; ) if (fn(particles[i])) particles.splice(i, 1);
}

export function impulse(p: Particle, vx: number, vy: number, vz: number): void {
  p.px -= vx * SUBSTEP;
  p.py -= vy * SUBSTEP;
  p.pz -= vz * SUBSTEP;
}

export function step(dt: number): void {
  accumulator = Math.min(accumulator + dt, 0.1);
  while (accumulator >= SUBSTEP) {
    accumulator -= SUBSTEP;
    integrate(SUBSTEP);
    for (let k = 0; k < 2; k++) {
      separate();
      collide();
    }
  }
}

function integrate(h: number) {
  const g = GRAVITY * h * h;
  for (let i = particles.length; i--; ) {
    const p = particles[i];
    p.life -= h;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    const drag = p.kind === 'ash' ? 0.94 : DAMPING;
    const vx = (p.x - p.px) * drag, vy = (p.y - p.py) * drag, vz = (p.z - p.pz) * drag;
    p.px = p.x; p.py = p.y; p.pz = p.z;
    p.x += vx;
    p.y += vy + (p.kind === 'ash' ? g * 0.25 : g);
    p.z += vz;
    p.rest = false;
  }
}

// Resting contact: kill velocity along the normal and apply friction tangentially.
function settle(p: Particle, friction: number) {
  const keep = 1 - friction;
  p.py = p.y;
  p.px = p.x - (p.x - p.px) * keep;
  p.pz = p.z - (p.z - p.pz) * keep;
  p.rest = true;
}

function collide() {
  for (let i = particles.length; i--; ) {
    const p = particles[i];
    for (const c of colliders) {
      if (c.enabled === false) continue;
      if (c.type === 'plane') {
        if (p.y - p.r < c.y) { p.y = c.y + p.r; settle(p, 0.6); }
      } else if (c.type === 'top') {
        // Horizontal rectangle (table top, holder plate): only stops particles falling onto it.
        if (p.x > c.minx && p.x < c.maxx && p.z > c.minz && p.z < c.maxz && p.y - p.r < c.y && p.py - p.r >= c.y - 0.03) {
          p.y = c.y + p.r; settle(p, 0.7);
        }
      } else if (c.type === 'bowl') {
        // Spherical cap: keeps particles inside a hemisphere below the rim height.
        const dx = p.x - c.x, dz = p.z - c.z;
        if (p.y < c.rim && dx * dx + dz * dz < c.R * c.R) {
          const dy = p.y - c.y, d = Math.hypot(dx, dy, dz), lim = c.R - p.r;
          if (d > lim && dy < 0.02) {
            const k = lim / d;
            p.x = c.x + dx * k; p.y = c.y + dy * k; p.z = c.z + dz * k;
            settle(p, 0.35);
          }
        }
      } else if (c.type === 'sieve') {
        // Mesh disc: big particles rest on it, small ones fall through.
        const dx = p.x - c.x, dz = p.z - c.z;
        if (dx * dx + dz * dz < c.R * c.R && p.r * 2 > c.hole && p.y - p.r < c.y && p.py - p.r >= c.y - 0.02) {
          p.y = c.y + p.r; settle(p, 0.5);
        }
      } else if (c.type === 'sphere') {
        const dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z, d = Math.hypot(dx, dy, dz), lim = c.r + p.r;
        if (d < lim && d > 1e-6) {
          if (c.absorb && c.absorb(p)) { particles.splice(i, 1); break; }
          const k = lim / d;
          p.x = c.x + dx * k; p.y = c.y + dy * k; p.z = c.z + dz * k;
          if (c.onHit) c.onHit(p);
        }
      }
    }
  }
}

// Grid-hashed pairwise separation so grains pile up instead of overlapping.
const grid = new Map<number, Particle[]>();
const CELL = 0.05;
function separate() {
  grid.clear();
  for (const p of particles) {
    if (p.kind === 'ash' || p.kind === 'drop') continue;
    const key = ((p.x / CELL) | 0) * 73856093 ^ ((p.y / CELL) | 0) * 19349663 ^ ((p.z / CELL) | 0) * 83492791;
    let b = grid.get(key);
    if (!b) grid.set(key, (b = []));
    b.push(p);
  }
  for (const p of particles) {
    if (p.kind === 'ash' || p.kind === 'drop') continue;
    const cx = (p.x / CELL) | 0, cy = (p.y / CELL) | 0, cz = (p.z / CELL) | 0;
    for (let ix = -1; ix <= 1; ix++) for (let iy = -1; iy <= 1; iy++) for (let iz = -1; iz <= 1; iz++) {
      const b = grid.get((cx + ix) * 73856093 ^ (cy + iy) * 19349663 ^ (cz + iz) * 83492791);
      if (!b) continue;
      for (const q of b) {
        if (q === p) continue;
        const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, d2 = dx * dx + dy * dy + dz * dz, m = p.r + q.r;
        if (d2 >= m * m || d2 < 1e-10) continue;
        const d = Math.sqrt(d2), push = (m - d) * 0.5 / d;
        p.x -= dx * push; p.y -= dy * push; p.z -= dz * push;
        q.x += dx * push; q.y += dy * push; q.z += dz * push;
      }
    }
  }
}
