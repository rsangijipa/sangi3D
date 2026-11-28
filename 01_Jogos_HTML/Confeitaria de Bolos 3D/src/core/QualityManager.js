import { CONFIG, QUALITY_PROFILES } from './Config.js';

export function createQualityManager() {
  let setting = 'Auto';
  let activeProfile = 'Equilibrado';
  let dpr = 1;
  let fps = null;
  let lowFpsStreak = 0;
  let highFpsStreak = 0;
  let samples = 0;
  let sampleTime = 0;

  try {
    const saved = localStorage.getItem(CONFIG.qualityKey);
    if (['Auto', 'Cinema', 'Alto', 'Equilibrado', 'Leve'].includes(saved)) setting = saved;
  } catch {
    /* Storage unavailable */
  }

  function resolveInitialProfile() {
    if (setting !== 'Auto') return setting;
    const isMobile = typeof innerWidth !== 'undefined' && innerWidth <= 740;
    const cores = navigator.hardwareConcurrency || 4;
    if (isMobile || cores <= 2) return 'Leve';
    return 'Equilibrado';
  }

  function apply(renderer, sun, lightingController) {
    activeProfile = resolveInitialProfile();
    const spec = QUALITY_PROFILES[activeProfile] || QUALITY_PROFILES.Equilibrado;
    const rawDpr = typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1;
    dpr = Math.min(spec.dprMax, rawDpr);
    if (renderer) {
      renderer.setPixelRatio(dpr);
      renderer.shadowMap.enabled = spec.shadows;
    }
    if (sun && sun.shadow.mapSize.width !== spec.shadowSize) {
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.mapSize.set(spec.shadowSize, spec.shadowSize);
    }
    if (lightingController) {
      lightingController.setQualityScale(spec);
    }
    samples = 0;
    sampleTime = 0;
    return { activeProfile, dpr, spec };
  }

  function recordFrame(elapsedMs, renderer, onChange) {
    samples++;
    sampleTime += elapsedMs;
    if (sampleTime < 2200) return false;
    fps = Math.round((samples * 1000) / sampleTime);
    samples = 0;
    sampleTime = 0;

    if (setting !== 'Auto' || !renderer) return false;

    // Hysteresis: downgrade after 2 consecutive low samples, upgrade after 4 high samples
    let changed = false;
    if (fps < 28) {
      lowFpsStreak++;
      highFpsStreak = 0;
      if (lowFpsStreak >= 2 && dpr > 0.76) {
        dpr = Math.max(0.75, +(dpr - 0.15).toFixed(2));
        renderer.setPixelRatio(dpr);
        if (fps < 22 && dpr <= 0.85) renderer.shadowMap.enabled = false;
        changed = true;
      }
    } else if (fps > 56) {
      highFpsStreak++;
      lowFpsStreak = 0;
      const spec = QUALITY_PROFILES[activeProfile];
      const maxDpr = Math.min(spec.dprMax, devicePixelRatio || 1);
      if (highFpsStreak >= 4 && dpr < maxDpr) {
        dpr = Math.min(maxDpr, +(dpr + 0.1).toFixed(2));
        renderer.setPixelRatio(dpr);
        if (spec.shadows) renderer.shadowMap.enabled = true;
        changed = true;
      }
    } else {
      lowFpsStreak = 0;
      highFpsStreak = 0;
    }
    if (changed && onChange) onChange();
    return changed;
  }

  return {
    get setting() {
      return setting;
    },
    set setting(v) {
      setting = v;
      try {
        localStorage.setItem(CONFIG.qualityKey, v);
      } catch {
        /* Ignore */
      }
    },
    get activeProfile() {
      return activeProfile;
    },
    get dpr() {
      return dpr;
    },
    get fps() {
      return fps;
    },
    get maxParticles() {
      return (QUALITY_PROFILES[activeProfile] || QUALITY_PROFILES.Equilibrado).particlesMax;
    },
    apply,
    recordFrame,
  };
}
