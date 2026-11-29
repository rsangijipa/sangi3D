// Generates campaign levels 11-50 (chapters 3-10) into data/levels.json.
import fs from 'node:fs';
const dataFile = (name) => new URL(`../data/${name}.json`, import.meta.url);
const lv = JSON.parse(fs.readFileSync(dataFile('levels'), 'utf8'));
const R = JSON.parse(fs.readFileSync(dataFile('recipes'), 'utf8'));
const ING = JSON.parse(fs.readFileSync(dataFile('ingredients'), 'utf8'));
const BASES = ING.bases, NOPLANT = ING.notPlantable;
const byId = Object.fromEntries(R.map((r) => [r.id, r]));
lv.levels = lv.levels.filter((l) => l.id <= 10);

const st = ['counter', 'greenhouse', 'dryingRack', 'cabinet', 'mortar', 'sieve', 'bench', 'curing', 'test'];
// Chapter design: recipe pools, shapes, order types, garden and pacing.
const CH = {
  3: { pool: ['r24', 'r25', 'r34', 'r35', 'r03', 'r10'], shapes: ['Cone'], types: ['simples', 'expresso'], garden: null, titles: ['Pó fino', 'A peneira não perdoa', 'Resinas na bancada', 'Granulometria', 'Mestre do pilão'] },
  4: { pool: ['r02', 'r04', 'r08', 'r11', 'r17', 'r19'], shapes: ['Cone'], types: ['simples', 'presente'], garden: null, titles: ['Gotas de laranja', 'Ponto de massa', 'Óleos e equilíbrio', 'Mistura homogênea', 'A arte da mistura'] },
  5: { pool: ['r22', 'r23', 'r27', 'r29', 'r31', 'r33'], shapes: ['Cone', 'Vareta', 'Bolinha'], types: ['simples', 'composto'], garden: null, titles: ['Primeiras varetas', 'Bolinhas perfumadas', 'Moldes na bancada', 'Três formatos', 'Formas e texturas'] },
  6: { pool: ['r01', 'r05', 'r13', 'r15', 'r20', 'r18'], shapes: ['Cone', 'Vareta'], types: ['simples', 'atacado'], garden: { plots: 4, trays: 3 }, titles: ['Prateleiras cheias', 'Cura simultânea', 'Lotes em fila', 'Tempo dos aromas', 'Otimização dos lotes'] },
  7: { pool: ['r06', 'r07', 'r09', 'r12', 'r14', 'r16'], shapes: ['Cone', 'Vareta', 'Bolinha'], types: ['presente', 'composto', 'simples'], garden: null, titles: ['Kits de presente', 'Encomenda especial', 'Coleção de inverno', 'Caixas sortidas', 'Coleções aromáticas'] },
  8: { pool: ['r26', 'r28', 'r30', 'r32', 'r36', 'r37', 'r38'], shapes: ['Cone', 'Vareta', 'Bolinha'], types: ['simples', 'atacado', 'expresso', 'composto'], garden: { plots: 6, trays: 4 }, titles: ['Fila na porta', 'Atacado da feira', 'Balcão lotado', 'Dia de movimento', 'A loja floresce'] },
  9: { pool: ['r03', 'r10', 'r18', 'r09', 'r39', 'r40'], shapes: ['Cone', 'Vareta'], types: ['simples', 'presente'], garden: { plots: 4, trays: 3, humidity: 0.1 }, titles: ['Lua nova', 'Lua crescente', 'Lua cheia', 'Lua minguante', 'Jardim lunar'] },
  10: { pool: R.filter((r) => r.unit === 'g').map((r) => r.id), shapes: ['Cone', 'Vareta', 'Bolinha'], types: ['simples', 'expresso', 'atacado', 'composto', 'presente'], garden: { plots: 8, trays: 6 }, titles: ['Preparativos da feira', 'Primeiro dia de feira', 'Segundo dia de feira', 'Encerramento da feira', 'Mestre dos aromas'] },
};
const CHALLENGES = {
  rush: { name: 'Correria', text: 'Clientes com 40% menos paciência.' },
  perfect: { name: 'Perfeição', text: 'Todo pedido exige qualidade mínima de 85%.' },
  bulk: { name: 'Atacado', text: 'Cada pedido exige dois lotes da mesma receita e do mesmo formato.' },
  humid: { name: 'Dia úmido', text: 'Cura final 25% mais lenta e varal 15% mais lento; a previsão aparece no lote.' },
};
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pickN = (a, n) => [...a].sort(() => rnd() - 0.5).slice(0, n);

let id = 11;
for (let ch = 3; ch <= 10; ch++) {
  const c = CH[ch];
  for (let k = 0; k < 5; k++, id++) {
    const nRec = Math.min(c.pool.length, 2 + Math.floor((k + ch) / 4));
    const recipes = pickN(c.pool, nRec);
    const count = 3 + Math.floor(ch / 2) + Math.floor(k / 2);
    const sim = Math.min(4, 1 + Math.floor((ch + k) / 4));
    let challenge = k === 2 ? ['rush', 'perfect', 'bulk', 'humid'][(ch + k) % 4] : null;
    if (challenge === 'humid' && !c.garden) challenge = 'perfect';
    if (challenge === 'rush' && c.garden) challenge = 'bulk'; // customers cannot wait for a full grow cycle in a rush
    if (id === 15) challenge = 'rush';
    // Stock: enough powder for every order (1.6x margin); with a garden, plantable herbs must be grown.
    const stock = {};
    for (const rid of recipes) for (const [n, q] of Object.entries(byId[rid].items)) {
      const plantable = !BASES.includes(n) && !NOPLANT.includes(n);
      if (c.garden && plantable) continue;
      stock[n] = Math.max(stock[n] ?? 0, Math.ceil(q * count * 0.8) + (BASES.includes(n) ? 4 : 1));
    }
    const garden = c.garden ? { ...c.garden } : undefined;
    if (challenge === 'humid' && garden) garden.humidity = (garden.humidity ?? 0) + 0.2;
    lv.levels.push({
      id, chapter: ch, title: c.titles[k],
      goal: `Concluir ${count} pedidos${garden ? ' cultivando as ervas na estufa' : ''}${challenge ? ` · desafio: ${CHALLENGES[challenge].name}` : ''}.`,
      durationSec: 360 + count * 70 + (garden ? 180 : 0),
      recipes, shapes: c.shapes, stations: st,
      orders: { count, maxSimultaneous: sim, intervalSec: Math.max(35, 80 - ch * 4), patienceSec: Math.max(150, 380 - ch * 18), types: challenge === 'bulk' ? ['atacado'] : c.types },
      stock, ...(garden ? { garden } : {}),
      stars: { ordersDone: [Math.ceil(count * 0.6), count - 1, count], minAvgQuality: [0, 65 + ch, 80 + ch] },
      ...(challenge ? { challenge } : {}),
    });
  }
}
for (const level of lv.levels) {
  const { orders, garden, recipes } = level;
  if (!orders.types.includes('atacado')) continue;
  const lotsPerOrder = orders.types.reduce((sum, type) => sum + (type === 'atacado' || type === 'composto' ? 2 : 1), 0) / orders.types.length;
  const cure = recipes.some(id => byId[id].unit === 'g') ? 45 : 30;
  const setup = cure + (garden ? 65 : 0);
  const activePerLot = 61;
  level.durationSec = Math.max(level.durationSec, Math.ceil((orders.count * lotsPerOrder * activePerLot + setup) * 1.15));
  orders.patienceSec = Math.max(orders.patienceSec, Math.ceil((activePerLot * 2 + setup) / (1.3 * 0.85)));
  for (const recipe of recipes) {
    for (const [ingredient, quantity] of Object.entries(byId[recipe].items)) {
      if (garden && !BASES.includes(ingredient) && !NOPLANT.includes(ingredient)) continue;
      level.stock[ingredient] = Math.max(level.stock[ingredient] ?? 0, Math.ceil(quantity * orders.count * lotsPerOrder));
    }
  }
}
for (const level of lv.levels) if (level.challenge === 'humid') {
  level.drying = { curingMultiplier: 1.25, herbMultiplier: 1.15 };
  const cure = Math.max(...level.recipes.map(id => byId[id].unit === 'g' ? 45 : 30)) * 1.25;
  level.orders.patienceSec = Math.max(level.orders.patienceSec, Math.ceil((61 + cure + (level.garden ? 65 * 1.15 : 0)) / .85 * 1.1));
}
lv.challenges = CHALLENGES;
fs.writeFileSync(dataFile('levels'), JSON.stringify(lv, null, 2) + '\n');
console.log('levels:', lv.levels.length, 'challenges:', lv.levels.filter((l) => l.challenge).length);

