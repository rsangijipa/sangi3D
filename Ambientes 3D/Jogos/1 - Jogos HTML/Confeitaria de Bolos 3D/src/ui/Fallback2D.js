import { CONFIG, MASSES, FILLINGS, FROSTINGS } from '../core/Config.js';
import { $ } from '../core/Utils.js';
import { cakeHeight } from '../game/RecipeSystem.js';

export function renderFallback2D(state) {
  const cx = 180;
  let y = 270;
  const coat = state.coat && FROSTINGS[state.coat]?.color;
  let art =
    '<ellipse cx="180" cy="298" rx="115" ry="15" fill="#8e6044" opacity=".25"/><path d="M151 273 145 291H215L209 273" fill="#ceb097"/><ellipse cx="180" cy="287" rx="55" ry="11" fill="#d2b59a"/><ellipse cx="180" cy="271" rx="125" ry="21" fill="#b79063"/><ellipse cx="180" cy="267" rx="125" ry="20" fill="#f9f0de"/>';

  const disk = (thickness, color, radius = 98) => {
    const top = y - thickness;
    if (state.shape === 'Quadrado' || state.shape === 'Retangular') {
      const w = state.shape === 'Retangular' ? radius * 2.1 : radius * 1.75;
      art += `<rect x="${cx - w / 2}" y="${top}" width="${w}" height="${thickness}" rx="6" fill="${color}" stroke="#00000018"/>`;
    } else {
      art += `<path d="M${cx - radius} ${top}v${thickness}a${radius} 18 0 0 0 ${radius * 2} 0V${top}Z" fill="${color}"/><ellipse cx="${cx}" cy="${top}" rx="${radius}" ry="18" fill="${color}"/><ellipse cx="${cx}" cy="${top}" rx="${radius}" ry="18" fill="white" opacity=".12"/>`;
    }
    y = top;
  };

  if (coat && state.layers.length) {
    const totalH = cakeHeight(state) + CONFIG.coatHeight;
    disk(totalH * 105, coat, 104);
  } else {
    for (const layer of state.layers) {
      const mColor = MASSES[layer.m]?.color || '#d5a467';
      const r = 98 * (layer.scale ?? 1);
      disk(layer.h * 105, mColor, r);
      if (layer.f) {
        disk(CONFIG.fillingHeight * 105, FILLINGS[layer.f]?.color || '#b94967', r + 2);
      }
    }
  }

  for (const d of [...state.decor].sort((a, b) => a.z - b.z)) {
    if (d.side && d.z < 0) continue;
    const px = cx + d.x * 86;
    const py = d.side ? 265 - cakeHeight(state) * d.u * 105 : y + d.z * 15 - d.size * 29;
    art += `<ellipse cx="${px}" cy="${py}" rx="${d.size * 50}" ry="${d.size * 36}" fill="${d.color}"/>`;
  }

  $('fallback').innerHTML = `<svg viewBox="0 0 360 320" aria-hidden="true">${art}</svg>`;
}
