/**
 * Sistema de clima, ciclo solar e microclima interno da estufa.
 * Todas as regras são determinísticas e documentadas como aproximações de gameplay
 * inspiradas na termodinâmica de estufas tropicais.
 */

export const TIME_PHASES = [
  { id: 'dawn', label: 'Amanhecer', hour: 6.0, sunElev: 0.18, sunAz: -1.1, sunColor: 0xffb980, skyColor: 0xd9a88f, fogDensity: 0.026, sunInt: 1.8, hemiInt: 1.35, ambientTemp: 20.5, lightLevel: 0.45 },
  { id: 'morning', label: 'Manhã', hour: 9.0, sunElev: 0.58, sunAz: -0.65, sunColor: 0xffefd1, skyColor: 0xb9ceb8, fogDensity: 0.018, sunInt: 3.0, hemiInt: 2.05, ambientTemp: 24.5, lightLevel: 0.82 },
  { id: 'noon', label: 'Meio-dia', hour: 12.5, sunElev: 1.18, sunAz: 0.05, sunColor: 0xfff8ea, skyColor: 0xc2d8d6, fogDensity: 0.013, sunInt: 3.45, hemiInt: 2.35, ambientTemp: 28.5, lightLevel: 1.0 },
  { id: 'afternoon', label: 'Tarde', hour: 15.5, sunElev: 0.72, sunAz: 0.65, sunColor: 0xffe4b8, skyColor: 0xc5cfb8, fogDensity: 0.016, sunInt: 2.85, hemiInt: 1.9, ambientTemp: 27.0, lightLevel: 0.78 },
  { id: 'evening', label: 'Entardecer', hour: 17.8, sunElev: 0.24, sunAz: 1.12, sunColor: 0xffa66b, skyColor: 0xc89a84, fogDensity: 0.024, sunInt: 2.15, hemiInt: 1.4, ambientTemp: 23.5, lightLevel: 0.42 },
  { id: 'dusk', label: 'Crepúsculo', hour: 18.8, sunElev: 0.05, sunAz: 1.35, sunColor: 0xd67c72, skyColor: 0x5c6878, fogDensity: 0.029, sunInt: 0.9, hemiInt: 0.95, ambientTemp: 21.0, lightLevel: 0.2 },
  { id: 'night', label: 'Noite', hour: 22.0, sunElev: -0.25, sunAz: 1.6, sunColor: 0x8ea9cf, skyColor: 0x1a2733, fogDensity: 0.028, sunInt: 0.45, hemiInt: 0.55, ambientTemp: 19.0, lightLevel: 0.08 }
];

export const WEATHER_STATES = {
  clear: { id: 'clear', label: 'Céu limpo', cloudiness: 0.05, rainIntensity: 0, fogBoost: 0, windBase: 0.22, humidityTarget: 0.64, sunMul: 1.0 },
  overcast: { id: 'overcast', label: 'Nublado', cloudiness: 0.75, rainIntensity: 0, fogBoost: 0.008, windBase: 0.35, humidityTarget: 0.74, sunMul: 0.52 },
  light_rain: { id: 'light_rain', label: 'Chuva leve', cloudiness: 0.85, rainIntensity: 0.45, fogBoost: 0.012, windBase: 0.48, humidityTarget: 0.84, sunMul: 0.38 },
  tropical_rain: { id: 'tropical_rain', label: 'Chuva tropical', cloudiness: 0.95, rainIntensity: 1.0, fogBoost: 0.018, windBase: 0.78, humidityTarget: 0.92, sunMul: 0.24 },
  fog: { id: 'fog', label: 'Neblina', cloudiness: 0.6, rainIntensity: 0.05, fogBoost: 0.036, windBase: 0.14, humidityTarget: 0.90, sunMul: 0.45 },
  breezy: { id: 'breezy', label: 'Ventilação forte', cloudiness: 0.3, rainIntensity: 0, fogBoost: -0.004, windBase: 0.85, humidityTarget: 0.58, sunMul: 0.85 }
};

export function phaseFromHour(hour) {
  const h = ((hour % 24) + 24) % 24;
  if (h < 5.5 || h >= 20.0) return 'night';
  if (h < 7.5) return 'dawn';
  if (h < 11.0) return 'morning';
  if (h < 14.2) return 'noon';
  if (h < 17.0) return 'afternoon';
  if (h < 18.4) return 'evening';
  return 'dusk';
}

export function interpolateTimeAtmosphere(hour) {
  const h = ((hour % 24) + 24) % 24;
  // Ordered points along 24h
  const pts = [
    { ...TIME_PHASES[6], h: 0 },
    { ...TIME_PHASES[0], h: 6.0 },
    { ...TIME_PHASES[1], h: 9.0 },
    { ...TIME_PHASES[2], h: 12.5 },
    { ...TIME_PHASES[3], h: 15.5 },
    { ...TIME_PHASES[4], h: 17.8 },
    { ...TIME_PHASES[5], h: 18.8 },
    { ...TIME_PHASES[6], h: 22.0 },
    { ...TIME_PHASES[6], h: 24.0 }
  ];

  let a = pts[0], b = pts[1];
  for (let i = 0; i < pts.length - 1; i++) {
    if (h >= pts[i].h && h <= pts[i + 1].h) {
      a = pts[i];
      b = pts[i + 1];
      break;
    }
  }
  const span = Math.max(0.001, b.h - a.h);
  const t = Math.max(0, Math.min(1, (h - a.h) / span));
  const lerp = (x, y) => x + (y - x) * t;
  const lerpColor = (c1, c2) => {
    const r1 = (c1 >> 16) & 255, g1 = (c1 >> 8) & 255, b1 = c1 & 255;
    const r2 = (c2 >> 16) & 255, g2 = (c2 >> 8) & 255, b2 = c2 & 255;
    const r = Math.round(lerp(r1, r2)), g = Math.round(lerp(g1, g2)), bl = Math.round(lerp(b1, b2));
    return (r << 16) | (g << 8) | bl;
  };

  return {
    phaseId: phaseFromHour(h),
    sunElev: lerp(a.sunElev, b.sunElev),
    sunAz: lerp(a.sunAz, b.sunAz),
    sunColor: lerpColor(a.sunColor, b.sunColor),
    skyColor: lerpColor(a.skyColor, b.skyColor),
    fogDensity: lerp(a.fogDensity, b.fogDensity),
    sunInt: lerp(a.sunInt, b.sunInt),
    hemiInt: lerp(a.hemiInt, b.hemiInt),
    ambientTemp: lerp(a.ambientTemp, b.ambientTemp),
    lightLevel: lerp(a.lightLevel, b.lightLevel)
  };
}

export function stepMicroclimate(env, dtDays, rngVal) {
  const weather = WEATHER_STATES[env.weather] || WEATHER_STATES.clear;
  const atmo = interpolateTimeAtmosphere(env.hour);

  // Mudança gradual de clima automático se habilitado
  if (env.autoWeather) {
    env.weatherTimer = (env.weatherTimer ?? 0) + dtDays;
    if (env.weatherTimer > 0.65) {
      env.weatherTimer = 0;
      const keys = Object.keys(WEATHER_STATES);
      const weights = [0.42, 0.2, 0.14, 0.08, 0.08, 0.08];
      let acc = 0;
      const pick = rngVal();
      for (let i = 0; i < keys.length; i++) {
        acc += weights[i];
        if (pick <= acc) {
          env.weather = keys[i];
          break;
        }
      }
    }
  }

  // Ventilação (venezianas abertas reduzem temperatura excessiva e umidade presa, aumentam vento interno)
  const vent = env.ventilation ?? 0.35;
  const glassGreenhouseHeat = 2.4 * atmo.lightLevel * weather.sunMul * (1 - vent * 0.55);
  const rainCooling = weather.rainIntensity * 2.1;
  const targetTemp = Math.max(16, Math.min(35, atmo.ambientTemp + glassGreenhouseHeat - rainCooling));

  // Umidade interna sobe com chuva, névoa e irrigação; cai com ventilação e calor solar
  const mistBoost = env.irrigationActive ? 0.16 : 0;
  const targetHumidity = Math.max(
    0.38,
    Math.min(0.97, weather.humidityTarget + mistBoost - vent * 0.14 + (1 - atmo.lightLevel) * 0.06)
  );

  const k = Math.min(1, dtDays * 14);
  env.temperature += (targetTemp - env.temperature) * k;
  env.humidity += (targetHumidity - env.humidity) * k;
  env.luminosity = Math.max(0.05, Math.min(1.0, atmo.lightLevel * weather.sunMul));
  env.wind = Math.max(0.02, weather.windBase * (0.25 + vent * 0.75));
  env.condensation = Math.max(
    0,
    Math.min(1, (env.humidity - 0.65) * 1.8 + (atmo.ambientTemp < env.temperature - 2 ? 0.25 : 0))
  );
}
