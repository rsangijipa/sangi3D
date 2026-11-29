import { CONFIG } from './Config.js';

export function runDiagnostics({ emptyCake, presetCake, validateCake, cakeHeight, addDecor }) {
  const assert = (ok, label) => {
    if (!ok) throw new Error(label);
  };

  for (let i = 0; i < 3; i++) {
    const cake = presetCake(i);
    const restored = validateCake(JSON.parse(JSON.stringify(cake)));
    assert(
      JSON.stringify(restored.layers) === JSON.stringify(cake.layers) &&
        JSON.stringify(restored.decor) === JSON.stringify(cake.decor),
      `Serialização da receita ${i}`,
    );
    assert(cake.layers.length >= 2 && cakeHeight(cake) > 0, `Altura das camadas ${i}`);
  }

  assert(cakeHeight(emptyCake()) === 0, 'Pedestal vazio');
  assert(!addDecor(emptyCake(), { kind: 'Roseta', color: '#b9566c', size: 0.12 }, { x: 0, z: 0, u: 1, side: false }), 'Decoração em pedestal vazio');

  const invalid = { ...emptyCake(), layers: Array(CONFIG.maxLayers + 1).fill({}) };
  let rejected = false;
  try {
    validateCake(invalid);
  } catch {
    rejected = true;
  }
  assert(rejected, 'Limite de camadas');

  // Legacy v1 schema migration test
  const v1 = {
    schemaVersion: 1,
    name: 'Legado',
    layers: [{ id: 1, m: 'Baunilha', h: 0.35, f: 'Morango' }],
    coat: 'Marfim',
    decor: [{ id: 2, x: 0.2, z: 0.2, u: 1, side: false, kind: 'Roseta', color: '#b9566c', size: 0.12 }],
    finish: 'Liso',
    seed: 100,
    nextID: 3,
  };
  const migrated = validateCake(v1);
  assert(migrated.schemaVersion === 2 && migrated.layers.length === 1 && migrated.decor.length === 1, 'Migração v1 -> v2');

  return true;
}
