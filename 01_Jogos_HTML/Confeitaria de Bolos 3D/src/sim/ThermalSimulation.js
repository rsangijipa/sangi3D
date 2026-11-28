import { clamp } from '../core/Utils.js';

export function createThermalSimulation() {
  const state = {
    doorOpen: false,
    ovenOn: false,
    panInserted: false,
    massType: 'Baunilha',
    targetTemp: 180, // °C
    ovenTemp: 24,
    batterTemp: 22,
    browning: 0, // 0..1
    moisture: 0.92, // 0..1
    rise: 0, // 0..1
    timerTarget: 28, // simulated minutes
    elapsedMin: 0,
    timeScale: 1, // 1x, 5x, 15x
    lightOn: false,
    dingPlayed: false,
  };

  function step(dt) {
    const simDt = dt * state.timeScale;
    const ambient = 24;
    const target = state.ovenOn ? (state.doorOpen ? state.targetTemp * 0.68 : state.targetTemp) : ambient;
    // Oven thermal inertia
    state.ovenTemp += (target - state.ovenTemp) * clamp(simDt * 0.22, 0, 1);

    if (state.panInserted) {
      // Heat transfer to batter
      const transferRate = state.doorOpen ? 0.04 : 0.09;
      state.batterTemp += (state.ovenTemp - state.batterTemp) * clamp(simDt * transferRate, 0, 1);

      if (state.ovenOn && state.batterTemp > 65) {
        const heatFactor = clamp((state.batterTemp - 65) / 130, 0, 1.5);
        state.elapsedMin += simDt * 0.9;

        // Rise curves up to 1.0 around 14-20 min, slightly settles if overbaked
        if (state.rise < 1) {
          state.rise = clamp(state.rise + simDt * 0.055 * heatFactor, 0, 1);
        }

        // Moisture evaporates gradually
        state.moisture = clamp(state.moisture - simDt * 0.012 * heatFactor, 0.08, 1);

        // Maillard browning accelerates above 135°C
        if (state.batterTemp > 115) {
          const brownRate = clamp((state.batterTemp - 115) / 100, 0.05, 1.8);
          state.browning = clamp(state.browning + simDt * 0.022 * brownRate, 0, 1);
        }
      }
    } else {
      // Cooling on counter
      state.batterTemp += (ambient - state.batterTemp) * clamp(simDt * 0.08, 0, 1);
    }

    const justFinished =
      state.ovenOn &&
      state.panInserted &&
      !state.dingPlayed &&
      state.elapsedMin >= state.timerTarget;
    if (justFinished) state.dingPlayed = true;
    return { justFinished };
  }

  function getBakeStatus() {
    if (!state.panInserted && state.browning < 0.05) return 'Cru';
    if (state.browning < 0.28 || state.rise < 0.65) return 'Pouco assado';
    if (state.browning <= 0.68) return 'Assado perfeito';
    if (state.browning <= 0.85) return 'Excessivamente assado';
    return 'Queimado';
  }

  function insertPan(massType) {
    state.massType = massType;
    state.panInserted = true;
    state.batterTemp = 22;
    state.browning = 0;
    state.moisture = 0.92;
    state.rise = 0;
    state.elapsedMin = 0;
    state.dingPlayed = false;
  }

  function removePan() {
    const result = {
      massType: state.massType,
      status: getBakeStatus(),
      browning: state.browning,
      moisture: state.moisture,
      rise: state.rise,
    };
    state.panInserted = false;
    return result;
  }

  return {
    state,
    step,
    getBakeStatus,
    insertPan,
    removePan,
  };
}
