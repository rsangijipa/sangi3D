/**
 * Simplified Hydrological Balance Model (Non-scientific educational approximation)
 * Frame-rate independent: integrates fluxes over dtHours (virtual hours).
 *
 * Pools (in virtual mL):
 *  - substrateMl: water held in soil/moss/organic matter
 *  - drainageMl: excess water settled in pebbles/charcoal
 *  - vaporMl: water vapor in the jar air volume
 *  - condensationMl: liquid droplets condensed on the inner glass wall
 *  - leafMl: mist/water temporarily resting on foliage
 */
export function addWaterVolume(state, amountMl, target = 'leaf') {
  const w = state.water;
  if (target === 'leaf') {
    w.leafMl = Math.min(45, w.leafMl + amountMl * 0.65);
    w.substrateMl = Math.min(260, w.substrateMl + amountMl * 0.35);
  } else if (target === 'root') {
    w.substrateMl = Math.min(260, w.substrateMl + amountMl);
  } else {
    w.substrateMl = Math.min(260, w.substrateMl + amountMl * 0.85);
    w.drainageMl = Math.min(140, w.drainageMl + amountMl * 0.15);
  }
}

export function stepWaterBalance(state, dtHours) {
  if (dtHours <= 0) return;
  const dt = Math.min(dtHours, 0.5); // sub-step stability cap
  const w = state.water;
  const h = ((state.hourOfDay % 24) + 24) % 24;

  // Diurnal ambient temperature curve (18°C night -> 26°C afternoon)
  const dayWave = Math.sin(((h - 8) / 24) * Math.PI * 2);
  const targetTemp = 21.8 + dayWave * 3.8 + (state.lidClosed ? 1.1 : 0);
  w.tempC += (targetTemp - w.tempC) * Math.min(1, dt * 0.6);

  const solarWarmth = Math.max(0.15, 0.5 + 0.5 * Math.sin(((h - 6) / 12) * Math.PI));

  // 1. Leaf water drips to substrate or evaporates
  const leafDrip = w.leafMl * 0.45 * dt;
  const leafEvap = w.leafMl * (0.35 + solarWarmth * 0.4) * dt;
  w.leafMl = Math.max(0, w.leafMl - leafDrip - leafEvap);
  w.substrateMl += leafDrip;
  w.vaporMl += leafEvap;

  // 2. Substrate evaporation & plant transpiration
  const soilCapacity = Math.max(40, (state.layers.substrato * 150 + state.layers.musgo * 80 + state.layers.materia_organica * 50));
  const soilSaturation = Math.min(1.2, w.substrateMl / soilCapacity);
  const evapRate = (0.8 + solarWarmth * 1.8) * soilSaturation * (state.lidClosed ? 0.85 : 1.35) * dt;
  const transpRate = state.plants.length * 0.38 * solarWarmth * Math.min(1, soilSaturation) * dt;
  const totalVaporIn = Math.min(w.substrateMl, evapRate + transpRate);
  w.substrateMl -= totalVaporIn;
  w.vaporMl += totalVaporIn;

  // 3. Percolation to drainage layer when substrate is saturated
  if (w.substrateMl > soilCapacity * 0.85) {
    const excess = (w.substrateMl - soilCapacity * 0.85) * 0.35 * dt;
    w.substrateMl -= excess;
    w.drainageMl = Math.min(140, w.drainageMl + excess);
  }
  // Slow capillary rise from drainage if substrate dries
  if (w.drainageMl > 4 && soilSaturation < 0.35) {
    const rise = Math.min(w.drainageMl, 0.65 * dt);
    w.drainageMl -= rise;
    w.substrateMl += rise;
  }

  // 4. Condensation on cool glass (peaks at dawn/dusk when lid is closed)
  const coolGlassFactor = Math.max(0.1, 1.0 - solarWarmth * 0.72);
  if (state.lidClosed) {
    const condRate = Math.max(0, (w.vaporMl - 10) * 0.28 * coolGlassFactor * dt);
    w.vaporMl -= condRate;
    w.condensationMl += condRate;
  } else {
    // Open jar exchanges vapor with room air (~45% RH baseline)
    const roomEquilibrium = 12;
    w.vaporMl += (roomEquilibrium - w.vaporMl) * 0.65 * dt;
    const dryGlass = w.condensationMl * 0.85 * dt;
    w.condensationMl = Math.max(0, w.condensationMl - dryGlass);
    w.vaporMl += dryGlass * 0.5;
  }

  // 5. Droplet coalescence & gravity runoff back into substrate
  if (w.condensationMl > 14) {
    const runoff = (w.condensationMl - 14) * 0.42 * dt;
    w.condensationMl -= runoff;
    w.substrateMl = Math.min(260, w.substrateMl + runoff);
  }

  // Rain mode (optional gentle misting)
  if (state.rainEnabled && !state.lidClosed) {
    addWaterVolume(state, 12 * dt, 'leaf');
  }

  // Update normalized UI indicators
  w.humidityPct = Math.max(12, Math.min(99, 18 + (w.vaporMl / 34) * 48 + soilSaturation * 32));
  w.condensationLevel = Math.max(0, Math.min(0.95, w.condensationMl / 32));
}
