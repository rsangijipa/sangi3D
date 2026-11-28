import { LAYER_MATERIALS } from '../core/presets.js';

export const NR = 10;
export const NT = 36;
export const LAYER_ORDER = LAYER_MATERIALS.map((m) => m.id);

export function createLayerGrids(layersState) {
  const grids = {};
  LAYER_ORDER.forEach((id) => {
    grids[id] = new Float32Array((NR + 1) * (NT + 1));
  });
  syncGridsFromState(grids, layersState);
  return grids;
}

export function syncGridsFromState(grids, layersState) {
  LAYER_ORDER.forEach((id) => {
    const fill = Math.max(0, Math.min(1.15, layersState[id] || 0));
    const g = grids[id];
    for (let ir = 0; ir <= NR; ir++) {
      const rNorm = ir / NR;
      for (let it = 0; it <= NT; it++) {
        const theta = (it / NT) * Math.PI * 2;
        const undulation =
          fill > 0.01
            ? (Math.sin(theta * 2.0 + ir * 0.35) * 0.05 + Math.cos(theta * 3.0) * 0.03) * (1 - rNorm * 0.25)
            : 0;
        g[ir * (NT + 1) + it] = Math.max(0, fill + undulation * fill);
      }
    }
  });
}

export function getMaterialSpec(layerId) {
  return LAYER_MATERIALS.find((m) => m.id === layerId) || LAYER_MATERIALS[3];
}

export function computeAverageFill(grid) {
  let sum = 0;
  for (let i = 0; i < grid.length; i++) sum += grid[i];
  return Math.min(1.0, sum / grid.length);
}

/**
 * Localized radial & angular deposition with angle-of-repose relaxation.
 */
export function depositGranularLocal(grids, layersState, layerId, rNorm, theta, amount = 0.055) {
  const grid = grids[layerId];
  if (!grid) return false;
  const spec = getMaterialSpec(layerId);
  const irCenter = Math.max(0, Math.min(NR, Math.round(rNorm * NR)));
  const normTheta = ((theta % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const itCenter = Math.max(0, Math.min(NT - 1, Math.round((normTheta / (Math.PI * 2)) * NT)));

  let totalAdded = 0;
  for (let ir = Math.max(0, irCenter - 2); ir <= Math.min(NR, irCenter + 2); ir++) {
    const dr = (ir - irCenter) / 2.2;
    for (let dIt = -3; dIt <= 3; dIt++) {
      const it = (itCenter + dIt + NT) % NT;
      const dt = dIt / 3.0;
      const w = Math.exp(-(dr * dr + dt * dt) * 1.6);
      const idx = ir * (NT + 1) + it;
      const prev = grid[idx];
      const next = Math.min(1.18, prev + amount * w);
      grid[idx] = next;
      totalAdded += next - prev;
    }
    // Keep seam it === NT synchronized with it === 0
    grid[ir * (NT + 1) + NT] = grid[ir * (NT + 1)];
  }

  // Localized angle-of-repose relaxation (steep slopes slump outward/inward)
  const maxStepDiff = spec.reposeAngle * 0.22;
  for (let pass = 0; pass < 2; pass++) {
    for (let ir = Math.max(1, irCenter - 2); ir <= Math.min(NR - 1, irCenter + 2); ir++) {
      for (let dIt = -3; dIt <= 3; dIt++) {
        const it = (itCenter + dIt + NT) % NT;
        const idx = ir * (NT + 1) + it;
        const nIdx = (ir + 1) * (NT + 1) + it;
        const diff = grid[idx] - grid[nIdx];
        if (diff > maxStepDiff) {
          const transfer = (diff - maxStepDiff) * 0.35;
          grid[idx] -= transfer;
          grid[nIdx] += transfer;
        }
      }
      grid[ir * (NT + 1) + NT] = grid[ir * (NT + 1)];
    }
  }

  layersState[layerId] = computeAverageFill(grid);
  return totalAdded > 0.0001;
}

/**
 * Localized excavation (pá), compaction (socador), leveling (espátula), or raking (rastelo).
 */
export function modifySubstrateLocal(grids, layersState, layerId, rNorm, theta, mode = 'excavate') {
  const grid = grids[layerId];
  if (!grid) return false;
  const spec = getMaterialSpec(layerId);
  const irCenter = Math.max(0, Math.min(NR, Math.round(rNorm * NR)));
  const normTheta = ((theta % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const itCenter = Math.max(0, Math.min(NT - 1, Math.round((normTheta / (Math.PI * 2)) * NT)));

  // Compute local neighborhood average for leveling
  let avg = 0;
  let count = 0;
  for (let ir = Math.max(0, irCenter - 2); ir <= Math.min(NR, irCenter + 2); ir++) {
    for (let dIt = -3; dIt <= 3; dIt++) {
      const it = (itCenter + dIt + NT) % NT;
      avg += grid[ir * (NT + 1) + it];
      count++;
    }
  }
  avg /= Math.max(1, count);

  for (let ir = Math.max(0, irCenter - 2); ir <= Math.min(NR, irCenter + 2); ir++) {
    const dr = (ir - irCenter) / 2.2;
    for (let dIt = -3; dIt <= 3; dIt++) {
      const it = (itCenter + dIt + NT) % NT;
      const dt = dIt / 3.0;
      const w = Math.exp(-(dr * dr + dt * dt) * 1.5);
      const idx = ir * (NT + 1) + it;

      if (mode === 'excavate') {
        grid[idx] = Math.max(0.02, grid[idx] - 0.14 * w);
      } else if (mode === 'compact') {
        grid[idx] = Math.max(0.02, grid[idx] * (1 - spec.compaction * 0.12 * w));
      } else if (mode === 'level' || mode === 'brush') {
        grid[idx] = grid[idx] + (avg - grid[idx]) * 0.55 * w;
      } else if (mode === 'rake') {
        const groove = Math.sin(ir * 2.2) * 0.045 * w;
        grid[idx] = Math.max(0.02, Math.min(1.15, grid[idx] + groove));
      }
    }
    grid[ir * (NT + 1) + NT] = grid[ir * (NT + 1)];
  }

  layersState[layerId] = computeAverageFill(grid);
  return true;
}

export function levelEntireLayer(grids, layersState, layerId) {
  const grid = grids[layerId];
  if (!grid) return;
  const avg = computeAverageFill(grid);
  for (let i = 0; i < grid.length; i++) grid[i] = avg;
  layersState[layerId] = avg;
}
