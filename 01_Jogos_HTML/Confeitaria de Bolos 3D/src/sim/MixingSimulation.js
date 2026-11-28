import { clamp } from '../core/Utils.js';

export function createMixingSimulation() {
  const state = {
    speed: 0, // 0..6
    running: false,
    beaterAngle: 0,
    swirlAngle: 0,
    incorporation: 0, // 0..1
    aeration: 0, // 0..1 (foam / peaks)
    viscosity: 0.25, // 0..1
    homogeneity: 0, // 0..1
    splashEvent: false,
    isCreamMode: false,
  };

  function step(dt, hasIngredients, liquidity = 0.5) {
    state.splashEvent = false;
    if (!state.running || state.speed <= 0) return;

    const omega = state.speed * 4.2;
    state.beaterAngle = (state.beaterAngle + omega * dt) % (Math.PI * 2);
    state.swirlAngle = (state.swirlAngle + omega * 0.45 * dt) % (Math.PI * 2);

    if (!hasIngredients) return;

    const rate = 0.045 * state.speed;
    state.incorporation = clamp(state.incorporation + rate * dt, 0, 1);
    state.homogeneity = clamp(state.homogeneity + rate * 0.82 * dt, 0, 1);
    state.aeration = clamp(state.aeration + rate * 0.65 * (state.speed >= 3 ? 1.25 : 0.7) * dt, 0, 1);
    state.viscosity = clamp(0.2 + state.incorporation * 0.45 + state.aeration * 0.35 - liquidity * 0.12, 0.1, 0.98);

    // High speed on very liquid batter causes occasional splash
    if (state.speed >= 5 && liquidity > 0.55 && Math.random() < dt * 2.5) {
      state.splashEvent = true;
    }
  }

  function manualWhisk(intensity = 1) {
    state.beaterAngle = (state.beaterAngle + 0.9 * intensity) % (Math.PI * 2);
    state.swirlAngle = (state.swirlAngle + 0.4 * intensity) % (Math.PI * 2);
    state.incorporation = clamp(state.incorporation + 0.08 * intensity, 0, 1);
    state.homogeneity = clamp(state.homogeneity + 0.07 * intensity, 0, 1);
    state.aeration = clamp(state.aeration + 0.06 * intensity, 0, 1);
    state.viscosity = clamp(0.22 + state.incorporation * 0.4 + state.aeration * 0.3, 0.1, 0.95);
  }

  function getPeakStage() {
    if (state.aeration < 0.2) return 'Líquido / Não batido';
    if (state.aeration < 0.48) return 'Espumoso';
    if (state.aeration < 0.75) return 'Picos moles';
    if (state.aeration < 0.94) return 'Picos firmes';
    return 'Ponto de neve / Máxima aeração';
  }

  function reset() {
    state.incorporation = 0;
    state.aeration = 0;
    state.viscosity = 0.25;
    state.homogeneity = 0;
    state.speed = 0;
    state.running = false;
  }

  return {
    state,
    step,
    manualWhisk,
    getPeakStage,
    reset,
  };
}
