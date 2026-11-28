/**
 * SpatialHash.js — 3D spatial hash grid for O(1) neighbor lookups
 * (bee separation, obstacle avoidance, waggle dance reception).
 */
export class SpatialHash {
  constructor(cellSize = 0.65) {
    this.cellSize = cellSize;
    this.buckets = new Map();
  }
  clear() {
    this.buckets.clear();
  }
  _key(x, y, z) {
    const cs = this.cellSize;
    return `${Math.floor(x / cs)},${Math.floor(y / cs)},${Math.floor(z / cs)}`;
  }
  insert(item, x, y, z) {
    const k = this._key(x, y, z);
    let b = this.buckets.get(k);
    if (!b) { b = []; this.buckets.set(k, b); }
    b.push(item);
  }
  query(x, y, z, radius = 0.65) {
    const cs = this.cellSize;
    const r = Math.ceil(radius / cs);
    const ix = Math.floor(x / cs);
    const iy = Math.floor(y / cs);
    const iz = Math.floor(z / cs);
    const out = [];
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dz = -r; dz <= r; dz++) {
          const b = this.buckets.get(`${ix + dx},${iy + dy},${iz + dz}`);
          if (b) {
            for (let i = 0; i < b.length; i++) out.push(b[i]);
          }
        }
      }
    }
    return out;
  }
}
