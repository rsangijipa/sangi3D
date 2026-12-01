// Perfis de qualidade com adaptação por frame time observado e histerese.

export const TIERS = ['LOW', 'BALANCED', 'HIGH'];

export function createQuality({ onChange, coarse = false } = {}) {
  let mode = 'AUTO';           // AUTO | LOW | BALANCED | HIGH
  let tier = coarse ? 'LOW' : 'BALANCED';
  let ema = 16, badTime = 0, goodTime = 0;
  const samples = [];
  let lastEmit = 0;

  const emit = (force = false) => {
    const low = tier === 'LOW';
    const high = tier === 'HIGH';
    onChange?.({ tier, low, high, mode });
    return { tier, low, high, mode };
  };

  return {
    current: () => ({ tier, mode }),
    low: () => tier === 'LOW',
    set(modeOrTier) {
      mode = modeOrTier;
      if (mode === 'AUTO') {
        tier = coarse ? 'LOW' : 'BALANCED';
      } else if (TIERS.includes(mode)) {
        tier = mode;
      }
      badTime = goodTime = 0;
      return emit(true);
    },
    // Chamado por quadro com o delta em ms (após clamp); decide só em modo AUTO.
    frame(dtMs, now) {
      ema = ema * 0.94 + dtMs * 0.06;
      samples.push(dtMs);
      if (samples.length > 240) samples.shift();
      if (mode !== 'AUTO') return;
      if (ema > 34) { badTime += dtMs; goodTime = 0; } else { badTime = 0; }
      if (ema < 18 && tier === 'LOW') goodTime += dtMs; else goodTime = 0;
      if (badTime > 2600 && tier !== 'LOW') { tier = tier === 'HIGH' ? 'BALANCED' : 'LOW'; badTime = 0; emit(true); }
      else if (goodTime > 9000 && tier === 'LOW') { tier = 'BALANCED'; goodTime = 0; emit(true); }
      if (now - lastEmit > 4000) { lastEmit = now; emit(); }
    },
    metrics() {
      const list = [...samples].sort((a, b) => a - b);
      const at = (q) => list.length ? +list[Math.floor(q * (list.length - 1))].toFixed(2) : null;
      return { samples: list.length, p50: at(0.5), p95: at(0.95), tier, mode };
    },
  };
}
