import { clamp, mixHexColors } from '../core/Utils.js';

export function createCreamSimulation(cols = 48, sideRows = 16, topRings = 10) {
  // Height field stores thickness (0..0.095), color, and mark orientation
  const sideThickness = new Float32Array(sideRows * cols);
  const sideAngle = new Float32Array(sideRows * cols);
  const topThickness = new Float32Array(topRings * cols);
  const topAngle = new Float32Array(topRings * cols);
  let activeColor = '#f6e6d0';
  let secondaryColor = null;

  function fillUniform(thickness = 0.052, color = '#f6e6d0') {
    activeColor = color;
    secondaryColor = null;
    sideThickness.fill(thickness);
    topThickness.fill(thickness);
    sideAngle.fill(0);
    topAngle.fill(0);
  }

  function clear() {
    sideThickness.fill(0);
    topThickness.fill(0);
  }

  function applySpatula(isTop, u, v, toolMode, color, strokeAngle = 0) {
    if (color && color !== activeColor) {
      secondaryColor = mixHexColors(activeColor, color, 0.35);
      activeColor = secondaryColor;
    }

    const rows = isTop ? topRings : sideRows;
    const arr = isTop ? topThickness : sideThickness;
    const angArr = isTop ? topAngle : sideAngle;
    const centerC = Math.floor(clamp(u, 0, 0.999) * cols);
    const centerR = Math.floor(clamp(v, 0, 0.999) * rows);
    const radiusC = 4;
    const radiusR = 3;

    for (let dr = -radiusR; dr <= radiusR; dr++) {
      const r = centerR + dr;
      if (r < 0 || r >= rows) continue;
      for (let dc = -radiusC; dc <= radiusC; dc++) {
        const c = (centerC + dc + cols) % cols;
        const dist = Math.hypot(dr / radiusR, dc / radiusC);
        if (dist > 1) continue;
        const w = 1 - dist;
        const idx = r * cols + c;

        if (toolMode === 'Aplicar') {
          arr[idx] = clamp(arr[idx] + 0.022 * w, 0, 0.09);
        } else if (toolMode === 'Remover excesso') {
          arr[idx] = clamp(arr[idx] - 0.024 * w, 0, 0.09);
        } else if (toolMode === 'Alisar' || toolMode === 'Nivelar') {
          const target = 0.052;
          arr[idx] += (target - arr[idx]) * 0.45 * w;
        } else if (toolMode === 'Ondular') {
          arr[idx] = clamp(0.05 + 0.018 * Math.sin(r * 1.4 + c * 0.35) * w, 0.015, 0.088);
        }
        angArr[idx] = strokeAngle;
      }
    }
  }

  function sampleSide(rowNorm, colNorm) {
    const r = clamp(Math.floor(rowNorm * (sideRows - 1)), 0, sideRows - 1);
    const c = ((Math.floor(colNorm * cols) % cols) + cols) % cols;
    const idx = r * cols + c;
    return { t: sideThickness[idx], a: sideAngle[idx] };
  }

  function sampleTop(ringNorm, colNorm) {
    const r = clamp(Math.floor(ringNorm * (topRings - 1)), 0, topRings - 1);
    const c = ((Math.floor(colNorm * cols) % cols) + cols) % cols;
    const idx = r * cols + c;
    return { t: topThickness[idx], a: topAngle[idx] };
  }

  function getStats() {
    let covered = 0;
    let sum = 0;
    const total = sideThickness.length + topThickness.length;
    for (let i = 0; i < sideThickness.length; i++) {
      if (sideThickness[i] > 0.006) covered++;
      sum += sideThickness[i];
    }
    for (let i = 0; i < topThickness.length; i++) {
      if (topThickness[i] > 0.006) covered++;
      sum += topThickness[i];
    }
    return {
      coverage: Math.round((covered / total) * 100),
      avgThicknessCm: +((sum / total) * 10).toFixed(2),
      activeColor,
    };
  }

  return {
    fillUniform,
    clear,
    applySpatula,
    sampleSide,
    sampleTop,
    getStats,
    get activeColor() {
      return activeColor;
    },
  };
}
