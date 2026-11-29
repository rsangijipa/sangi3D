import assert from 'node:assert/strict';
import { CATALOG, CONTAINERS, PAPERS, RIBBONS, COMPOSITION_MODES, LIGHT_PRESETS } from '../Jogos/1 - Jogos HTML/bancada-do-florista/src/data/catalog.js';
import { QualityManager } from '../Jogos/1 - Jogos HTML/bancada-do-florista/src/systems/QualityManager.js';
import { UndoRedoManager } from '../Jogos/1 - Jogos HTML/bancada-do-florista/src/systems/UndoRedoManager.js';
import { CommerceSystem } from '../Jogos/1 - Jogos HTML/bancada-do-florista/src/commerce/CommerceSystem.js';
import { validateProjectData } from '../Jogos/1 - Jogos HTML/bancada-do-florista/src/systems/SaveManager.js';

// 1. Catálogo botânico completo e distinto
assert.ok(CATALOG.length >= 40, `Esperado >= 40 espécies, obtido ${CATALOG.length}`);
const ids = new Set(CATALOG.map((c) => c.id));
assert.equal(ids.size, CATALOG.length, 'IDs de espécies devem ser únicos');
for (const orig of ['rosa', 'girassol', 'lisianthus', 'ipe', 'eucalipto', 'folhagem']) {
  assert.ok(ids.has(orig), `Espécie original ausente: ${orig}`);
}
assert.ok(PAPERS.length >= 13);
assert.ok(RIBBONS.length >= 9);
assert.ok(CONTAINERS.length >= 12);
assert.ok(COMPOSITION_MODES.length >= 11);
assert.ok(LIGHT_PRESETS.length >= 8);

// 2. QualityManager
const qm = new QualityManager('balanced');
assert.equal(qm.activeKey, 'balanced');
const pr = qm.computePixelRatio(1920, 1080);
assert.ok(pr >= 0.65 && pr <= 2);

// 3. UndoRedoManager
const ur = new UndoRedoManager(10);
let val = 0;
ur.execute({ label: 'inc', do: () => { val += 1; }, undo: () => { val -= 1; } });
assert.equal(val, 1);
assert.ok(ur.canUndo());
ur.undo();
assert.equal(val, 0);
assert.ok(ur.canRedo());
ur.redo();
assert.equal(val, 1);

// 4. CommerceSystem (não inventa preços quando desabilitado)
const comm = new CommerceSystem();
assert.equal(comm.calculateEstimate({ stems: [{ id: 'rosa' }] }), null);
comm.setConfig({ enabledPricing: true, stemPrices: { rosa: 15 }, paperPrices: { kraft: 10 } });
assert.equal(comm.calculateEstimate({ stems: [{ id: 'rosa' }, { id: 'rosa' }], paper: 'kraft' }), 40);

// 5. Validação e migração de dados persistentes
const valid = validateProjectData({ stems: [{ id: 'rosa' }, { invalid: true }], paper: 'kraft', trim: 1 });
assert.equal(valid.stems.length, 1);
assert.equal(valid.paper, 'kraft');
assert.equal(valid.trim, true);
assert.equal(validateProjectData(null), null);

console.log('florista-sim.test.mjs: todos os testes passaram!');
