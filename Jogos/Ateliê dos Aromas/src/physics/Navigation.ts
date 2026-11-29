// Avatar collision against workshop furniture (top-down, XZ plane).
// Rectangles and circles are expanded by the avatar radius; the avatar is pushed
// out along the shallowest axis, which makes it slide along furniture edges.

export const AVATAR_RADIUS = 0.22;

const rects = [
  [-2.45, 1.25, -0.45, 1.35], // main bench
  [2.02, 3.48, -0.37, 1.87], // drying rack table
  [-3.52, -2.27, -0.65, 1.85], // test bench
  [1.1, 3.6, -2.7, -2.05], // jar cabinet
  [1.28, 3.12, 1.83, 2.77], // garden planters
  [-1.95, -0.65, 2.45, 2.8], // shop counter
];
const circles = [
  [0.15, 1.72, 0.32], // stool
  [3.5, 2.95, 0.26], // big plant
  [-3.28, 2.2, 0.32], // big plant
];
const BOUNDS = [-3.75, 3.75, -2.6, 3.05];

// ---- Grid A* pathfinding over the same obstacles -------------------------------
const CELL = 0.1;
const GX = Math.round((BOUNDS[1] - BOUNDS[0]) / CELL) + 1;
const GZ = Math.round((BOUNDS[3] - BOUNDS[2]) / CELL) + 1;
const blocked = new Uint8Array(GX * GZ);
const cx = (i: number) => BOUNDS[0] + i * CELL;
const cz = (j: number) => BOUNDS[2] + j * CELL;
const free = (x: number, z: number) => {
  const p = { x, z };
  return !resolve(p) || Math.hypot(p.x - x, p.z - z) < 1e-6;
};
for (let i = 0; i < GX; i++) for (let j = 0; j < GZ; j++) blocked[i + j * GX] = free(cx(i), cz(j)) ? 0 : 1;

function nearestFree(i: number, j: number): [number, number] {
  for (let r = 0; r < 12; r++)
    for (let di = -r; di <= r; di++)
      for (let dj = -r; dj <= r; dj++) {
        const a = i + di, b = j + dj;
        if (a >= 0 && b >= 0 && a < GX && b < GZ && !blocked[a + b * GX]) return [a, b];
      }
  return [i, j];
}

/** Straight segment between two points stays out of obstacles. */
function clear(ax: number, az: number, bx: number, bz: number): boolean {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / (CELL * 0.5));
  for (let k = 1; k < n; k++) {
    const t = k / n, i = Math.round((ax + (bx - ax) * t - BOUNDS[0]) / CELL), j = Math.round((az + (bz - az) * t - BOUNDS[2]) / CELL);
    if (blocked[i + j * GX]) return false;
  }
  return true;
}

/** Waypoints from `from` to `to` (excluding start), smoothed by line-of-sight. */
export function findPath(fx: number, fz: number, tx: number, tz: number): Array<[number, number]> {
  if (clear(fx, fz, tx, tz)) return [[tx, tz]];
  const toCell = (x: number, z: number) => nearestFree(Math.round((x - BOUNDS[0]) / CELL), Math.round((z - BOUNDS[2]) / CELL));
  const [si, sj] = toCell(fx, fz), [ti, tj] = toCell(tx, tz);
  const start = si + sj * GX, goal = ti + tj * GX;
  const g = new Float32Array(GX * GZ).fill(Infinity), came = new Int32Array(GX * GZ).fill(-1);
  const open: number[] = [start], f = new Float32Array(GX * GZ).fill(Infinity);
  const h = (n: number) => Math.hypot((n % GX) - ti, ((n / GX) | 0) - tj);
  g[start] = 0; f[start] = h(start);
  while (open.length) {
    let bi = 0;
    for (let k = 1; k < open.length; k++) if (f[open[k]] < f[open[bi]]) bi = k;
    const cur = open.splice(bi, 1)[0];
    if (cur === goal) break;
    const ci = cur % GX, cj = (cur / GX) | 0;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue;
      const ni = ci + di, nj = cj + dj;
      if (ni < 0 || nj < 0 || ni >= GX || nj >= GZ) continue;
      const n = ni + nj * GX;
      if (blocked[n] || (di && dj && (blocked[ci + di + cj * GX] || blocked[ci + (cj + dj) * GX]))) continue;
      const ng = g[cur] + (di && dj ? 1.414 : 1);
      if (ng < g[n]) {
        g[n] = ng; f[n] = ng + h(n); came[n] = cur;
        if (!open.includes(n)) open.push(n);
      }
    }
  }
  if (came[goal] < 0 && goal !== start) return [[tx, tz]];
  const cells: Array<[number, number]> = [];
  for (let n = goal; n !== start && n >= 0; n = came[n]) cells.unshift([cx(n % GX), cz((n / GX) | 0)]);
  cells.push([tx, tz]);
  // Line-of-sight smoothing.
  const out: Array<[number, number]> = [];
  let ax = fx, az = fz, k = 0;
  while (k < cells.length) {
    let far = k;
    while (far + 1 < cells.length && clear(ax, az, cells[far + 1][0], cells[far + 1][1])) far++;
    out.push(cells[far]);
    [ax, az] = cells[far];
    k = far + 1;
  }
  return out;
}

export function resolve(pos: { x: number; z: number }): boolean {
  const r = AVATAR_RADIUS;
  let hit = false;
  for (const [x0, x1, z0, z1] of rects) {
    const a = x0 - r, b = x1 + r, c = z0 - r, d = z1 + r;
    if (pos.x <= a || pos.x >= b || pos.z <= c || pos.z >= d) continue;
    const pen = [pos.x - a, b - pos.x, pos.z - c, d - pos.z];
    const m = Math.min(...pen);
    if (m === pen[0]) pos.x = a; else if (m === pen[1]) pos.x = b; else if (m === pen[2]) pos.z = c; else pos.z = d;
    hit = true;
  }
  for (const [cx, cz, cr] of circles) {
    const dx = pos.x - cx, dz = pos.z - cz, d = Math.hypot(dx, dz), lim = cr + r;
    if (d < lim && d > 1e-6) {
      pos.x = cx + (dx / d) * lim;
      pos.z = cz + (dz / d) * lim;
      hit = true;
    }
  }
  pos.x = Math.max(BOUNDS[0], Math.min(BOUNDS[1], pos.x));
  pos.z = Math.max(BOUNDS[2], Math.min(BOUNDS[3], pos.z));
  return hit;
}
