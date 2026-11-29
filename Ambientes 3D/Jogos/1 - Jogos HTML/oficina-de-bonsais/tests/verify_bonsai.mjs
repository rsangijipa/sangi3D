import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

import { SPECIES } from '../src/data/species.js';
import { STYLES } from '../src/data/styles.js';
import { makeTree, validate, migrateProject, descendants, graph, prune } from '../src/sim/graph.js';
import { grow } from '../src/sim/growth.js';
import { bendBranch, unwireBranch } from '../src/sim/wiring.js';
import { untangleRoots, pruneRoot } from '../src/sim/roots.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const shotsDir = path.join(rootDir, 'docs', 'screenshots');
fs.mkdirSync(shotsDir, { recursive: true });

console.log('=== 1. TESTES UNITÁRIOS DE GRAFO, FÍSICA LÓGICA E BOTÂNICA ===');

// 1.1 Todas as 11 espécies e 12 estilos
for (let sp = 0; sp < SPECIES.length; sp++) {
  for (let st = 0; st < STYLES.length; st++) {
    const t = makeTree(sp, st, 'mature');
    const v = validate(t);
    const g = graph(v);
    assert.ok(g.size >= 4, `Grafo válido para espécie ${sp} estilo ${st}`);
  }
}
console.log(`✔ ${SPECIES.length} espécies × ${STYLES.length} estilos (${SPECIES.length * STYLES.length} combinações) validados.`);

// 1.2 Rejeição de ciclos, autorreferências, nós órfãos e dimensões inválidas
const badCycle = makeTree(0, 0, 'mature');
badCycle.nodes[2].parent = badCycle.nodes[3].id; // cria ciclo
assert.throws(() => validate(badCycle), /Ciclo/);

const badSelf = makeTree(0, 0, 'mature');
badSelf.nodes[1].parent = badSelf.nodes[1].id;
assert.throws(() => validate(badSelf), /autorreferência/);

const badOrphan = makeTree(0, 0, 'mature');
badOrphan.nodes[2].parent = 99999;
assert.throws(() => validate(badOrphan), /inexistente/);

const badDim = makeTree(0, 0, 'mature');
badDim.nodes[0].len = -0.5;
assert.throws(() => validate(badDim), /Comprimento inválido/);
console.log('✔ Rejeição de ciclos, autorreferências, órfãos e dimensões inválidas aprovada.');

// 1.3 Migração v1 -> v2 e sanitização
const v1 = {
  schemaVersion: 1,
  species: 1,
  pot: 0,
  season: 0,
  age: 6,
  title: '<script>alert(1)</script>Ácer',
  next: 4,
  nodes: [
    { id: 0, parent: -1, len: 0.4, az: 0.2, elev: 1.3, radius: 0.08, bend: 0.1, wire: false },
    { id: 1, parent: 0, len: 0.3, az: 1.0, elev: 1.1, radius: 0.05, bend: 0.1, wire: true }
  ]
};
const migrated = validate(migrateProject(v1));
assert.equal(migrated.schemaVersion, 2);
assert.ok(!migrated.title.includes('<script>'));
assert.ok(Array.isArray(migrated.roots) && migrated.roots.length > 0);
console.log('✔ Migração v1 -> v2 e sanitização de strings aprovadas.');

// 1.4 Descendants independente da ordem do array + poda
const shuffled = makeTree(0, 1, 'mature');
const targetId = shuffled.nodes[4].id;
const expectedDesc = descendants(shuffled.nodes, targetId);
shuffled.nodes.reverse();
const revDesc = descendants(shuffled.nodes, targetId);
assert.equal(expectedDesc.size, revDesc.size);
const beforeCount = shuffled.nodes.length;
assert.ok(prune(shuffled, targetId, 'structural'));
assert.equal(shuffled.nodes.length, beforeCount - expectedDesc.size);
validate(shuffled);
console.log('✔ Traversal independente da ordem do array e poda de subárvore aprovados.');

// 1.5 Crescimento determinístico e aramação com retorno elástico
const gA = makeTree(1, 0, 'seedling');
const gB = makeTree(1, 0, 'seedling');
for (let i = 0; i < 6; i++) { grow(gA); grow(gB); }
assert.equal(JSON.stringify(gA.nodes), JSON.stringify(gB.nodes));

const wTree = makeTree(0, 1, 'mature');
const bId = wTree.nodes.find(n => n.parent >= 0).id;
bendBranch(wTree, bId, 0.35, 1);
const bentNode = wTree.nodes.find(n => n.id === bId);
assert.ok(bentNode.wire && bentNode.elasticBend > 0.3);
unwireBranch(wTree, bId);
assert.ok(!bentNode.wire && bentNode.consolidatedBend > 0 && bentNode.elasticBend === 0);
console.log('✔ Crescimento determinístico e retorno elástico da aramação aprovados.');

// 1.6 Raízes e transplante
const rTree = makeTree(0, 1, 'mature');
untangleRoots(rTree);
assert.ok(rTree.roots.every(r => !r.tangled));
const secRoot = rTree.roots.find(r => r.type === 'secondary');
assert.ok(pruneRoot(rTree, secRoot.id));
console.log('✔ Sistema radicular independente aprovado.');

console.log('\n=== 2. TESTES REAIS EM NAVEGADOR (PLAYWRIGHT + WEBGL + OFFLINE) ===');

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(req.url.split('?')[0]);
  const rel = urlPath === '/' ? 'oficina-de-bonsais-2.0.html' : urlPath.replace(/^\/+/, '');
  const fullPath = path.join(rootDir, rel);
  if (!fullPath.startsWith(rootDir) || !fs.existsSync(fullPath)) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }
  const ext = path.extname(fullPath);
  res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
  fs.createReadStream(fullPath).pipe(res);
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}/oficina-de-bonsais-2.0.html?standalone=1`;

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']
});

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();

  const consoleErrors = [];
  const externalRequests = [];
  page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('pageerror', err => consoleErrors.push(err.message));
  page.on('request', req => {
    const u = req.url();
    if (!u.startsWith(`http://127.0.0.1:${port}`) && !u.startsWith('data:') && !u.startsWith('blob:')) {
      externalRequests.push(u);
    }
  });

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForSelector('canvas');
  await page.waitForTimeout(800);

  // Verificar autodiagnóstico no navegador
  const diag = await page.evaluate(() => window.bonsaiDiagnostics());
  assert.ok(diag.includes('Autodiagnóstico OK'), diag);
  console.log(`✔ ${diag}`);
  assert.equal(externalRequests.length, 0, `Requisições externas detectadas (não offline): ${externalRequests.join(', ')}`);
  console.log('✔ Verificação offline: 0 requisições externas (100% local).');

  await page.screenshot({ path: path.join(shotsDir, '01-desktop-geral.png') });

  // Testar poda, aramação, irrigação, crescimento sazonal e desfazer/refazer no browser
  const initialCount = await page.evaluate(() => window.bonsaiState().nodes.length);
  await page.evaluate(() => window.bonsaiActions.triggerPrune('structural'));
  await page.waitForTimeout(250);
  const afterPruneCount = await page.evaluate(() => window.bonsaiState().nodes.length);
  assert.ok(afterPruneCount < initialCount, 'Poda deve reduzir nós');

  await page.evaluate(() => window.bonsaiActions.undo());
  const afterUndoCount = await page.evaluate(() => window.bonsaiState().nodes.length);
  assert.equal(afterUndoCount, initialCount, 'Undo deve restaurar contagem exata');

  await page.evaluate(() => window.bonsaiActions.redo());
  assert.equal(await page.evaluate(() => window.bonsaiState().nodes.length), afterPruneCount, 'Redo deve reaplicar poda');

  // Testar ferramenta de arame + painel aberto para screenshot
  await page.evaluate(() => {
    window.bonsaiActions.setTool('wire');
    window.bonsaiActions.bend(0.22);
    window.bonsaiActions.growSeason();
  });
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(shotsDir, '02-desktop-aramacao-painel.png') });

  // Testar ciclos repetidos (estresse de memória/objetos)
  for (let i = 0; i < 8; i++) {
    await page.evaluate(() => {
      window.bonsaiActions.growSeason();
      window.bonsaiActions.water();
    });
  }
  await page.waitForTimeout(300);

  // Testar modo mobile (390x844)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.bonsaiActions.setTool('species'));
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(shotsDir, '03-mobile-bottomsheet.png') });

  assert.equal(consoleErrors.length, 0, `Erros de console encontrados: ${consoleErrors.join(' | ')}`);
  console.log('✔ Zero erros de console/WebGL em Desktop e Mobile.');
  console.log('✔ Capturas reais salvas em docs/screenshots/.');
} finally {
  await browser.close();
  server.close();
}
