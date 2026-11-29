import { clamp } from '../core/Utils.js';

export function createCuttingSystem() {
  const state = {
    cutAngle: 0, // 0..Math.PI * 1.2 (wedge removed from cake)
    domeLeveled: false,
    slicesCut: 0,
    fruitPieces: [], // { kind, halved, x, z, rot }
  };

  function levelCakeDome(cake) {
    let changed = false;
    for (const layer of cake.layers) {
      if ((layer.dome ?? 0) > 0.005) {
        layer.dome = 0;
        changed = true;
      }
    }
    state.domeLeveled = true;
    return changed;
  }

  function splitTopLayer(cake) {
    if (!cake.layers.length || cake.layers.length >= 6) return false;
    const top = cake.layers.at(-1);
    if (top.h < 0.26) return false;
    const halfH = +(top.h * 0.5).toFixed(3);
    top.h = halfH;
    cake.layers.push({
      id: cake.nextID++,
      m: top.m,
      h: halfH,
      f: null,
      scale: top.scale ?? 1,
      dome: 0,
    });
    return true;
  }

  function cutCakeSlice(cake, angleStep = Math.PI / 6) {
    if (!cake.layers.length) return false;
    const nextAngle = clamp((cake.cutAngle ?? 0) + angleStep, 0, Math.PI * 1.35);
    if (nextAngle === cake.cutAngle) return false;
    cake.cutAngle = nextAngle;
    state.cutAngle = nextAngle;
    state.slicesCut++;
    return true;
  }

  function resetSlices(cake) {
    cake.cutAngle = 0;
    state.cutAngle = 0;
    state.slicesCut = 0;
  }

  return {
    state,
    levelCakeDome,
    splitTopLayer,
    cutCakeSlice,
    resetSlices,
  };
}
