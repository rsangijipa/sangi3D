import { SPECIES_CATALOG } from '../core/presets.js';

/**
 * Ecology, Growth, Aging & History Tracker
 * Differentiates tropical vs. arid species without instant death or punitive mechanics.
 */
export function stepEcology(state, dtHours) {
  if (dtHours <= 0) return;

  const h = ((state.hourOfDay % 24) + 24) % 24;
  const lightLevel = Math.max(0.05, Math.sin(((h - 6) / 12) * Math.PI));
  const rh = state.water.humidityPct / 100;
  const temp = state.water.tempC;

  for (const plant of state.plants) {
    const spec = SPECIES_CATALOG.find((s) => s.id === plant.type) || SPECIES_CATALOG[0];
    plant.ageHours += dtHours;

    // Comfort evaluation (gentle, continuous)
    const idealRh = spec.biomeType === 'arid' ? 0.34 : 0.72;
    const rhDiff = Math.abs(rh - idealRh);
    const tempDiff = Math.abs(temp - spec.tempPref) / 10;
    const lightDiff = Math.abs(lightLevel - spec.lightPref) * 0.4;

    const comfort = Math.max(0, Math.min(1, 1 - (rhDiff * 0.85 + tempDiff * 0.35 + lightDiff * 0.25)));

    // Gradual health adjustment (never instant death; minimum 0.25)
    const targetHealth = 0.25 + comfort * 0.75;
    plant.health += (targetHealth - plant.health) * Math.min(1, dtHours * 0.045);

    // Structural growth when healthy and watered
    if (plant.health > 0.52 && state.water.substrateMl > 20) {
      const growthRate = 0.0022 * plant.health * plant.rootSpace * (spec.biomeType === 'arid' ? 0.7 : 1.0);
      plant.size = Math.min(1.45, plant.size + growthRate * dtHours);
    }

    // Gentle senescence after maxAgeDays (cycles slowly rather than vanishing)
    const ageDays = plant.ageHours / 24;
    if (ageDays > spec.maxAgeDays) {
      plant.health = Math.max(0.35, plant.health - 0.003 * dtHours);
    }
  }

  // Record ecological snapshot every ~2 virtual hours
  const lastSnap = state.history[state.history.length - 1];
  if (!lastSnap || state.totalVirtualHours - lastSnap.totalHours >= 2.0) {
    const avgHealth =
      state.plants.length > 0
        ? state.plants.reduce((acc, p) => acc + p.health, 0) / state.plants.length
        : 1.0;

    state.history.push({
      totalHours: Number(state.totalVirtualHours.toFixed(1)),
      day: state.dayCount,
      hour: Number(state.hourOfDay.toFixed(1)),
      humidityPct: Math.round(state.water.humidityPct),
      tempC: Number(state.water.tempC.toFixed(1)),
      substrateMl: Math.round(state.water.substrateMl),
      avgHealth: Math.round(avgHealth * 100)
    });
    if (state.history.length > 120) state.history.shift();
  }

  // Informational non-punitive alerts
  updateInformationalAlerts(state);
}

function updateInformationalAlerts(state) {
  const alerts = [];
  if (state.water.humidityPct > 84 && state.plants.some((p) => p.type === 'echeveria' || p.type === 'haworthia')) {
    alerts.push('Umidade elevada para suculentas — considere abrir a tampa para ventilar.');
  }
  if (state.water.humidityPct < 36 && state.plants.some((p) => p.type === 'samambaia' || p.type === 'fitonia' || p.type === 'selaginela')) {
    alerts.push('Substrato seco para espécies tropicais — borrife ou use a pipeta.');
  }
  if (state.water.drainageMl > 95) {
    alerts.push('Camada drenante bem cheia — evite regas excessivas por alguns dias.');
  }
  state.alerts = alerts;
}
