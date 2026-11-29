// Auditoria isolada: usa contextos novos, sem acessar saves do perfil do usuário.
import { chromium } from 'playwright';
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';

const output = fileURLToPath(new URL('./', import.meta.url));
const root = fileURLToPath(new URL('../../../', import.meta.url));
await mkdir(output, { recursive: true });
const dev = await createViteServer({ root, server: { host: '127.0.0.1', port: 4183, strictPort: true } });
await dev.listen();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
const page = await context.newPage();
const report = { capturedAt: new Date().toISOString(), browser: browser.version(), checks: [], errors: [], consoleWarnings: [] };
page.on('pageerror', e => report.errors.push(e.message));
page.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') report.consoleWarnings.push(m.text()); });
page.on('dialog', d => d.accept());
async function record(name, run) {
  try { const value = await run(); report.checks.push({ name, value }); console.log(name, JSON.stringify(value)); }
  catch (e) { report.checks.push({ name, error: String(e) }); console.log(name, String(e)); }
}
async function fresh() {
  await page.evaluate(async () => {
    const { G, fresh } = await import('/src/core/state.js');
    const { ensureBatchState } = await import('/src/gameplay/Batches.ts');
    const { ensureGreenhouse } = await import('/src/gameplay/Greenhouse.ts');
    const { clock } = await import('/src/core/GameClock.ts');
    clock.paused = true;
    G.S = fresh(); ensureBatchState(); ensureGreenhouse();
    G.tab = 'Bancada';
    document.body.classList.remove('collapsed');
    (await import('/src/ui/render.js')).render();
  });
}
await page.goto('http://127.0.0.1:4183/');
await page.waitForFunction(() => Boolean(window.__atelie?.G.three));
await page.screenshot({ path: path.join(output, 'desktop-inicial.png') });
await record('startup', () => page.evaluate(() => ({ title: document.title, webgl: !!window.__atelie.G.three, physics: window.__atelie.physics.stats(), debug: !!window.__atelie })));
await fresh();
await record('keyboard-focus-after-dose', async () => {
  const plus = page.getByRole('button', { name: /^Adicionar / }).first();
  await plus.focus();
  await page.keyboard.press('Enter');
  return page.evaluate(() => ({ activeElement: document.activeElement.tagName, label: document.activeElement.textContent.slice(0, 60), amount: window.__atelie.G.S.amount }));
});
await fresh();
await record('creative-stock-refund', () => page.evaluate(async () => {
  const { G } = await import('/src/core/state.js');
  const { setPlay } = await import('/src/gameplay/Modes.ts');
  const { adjust } = await import('/src/gameplay/production.js');
  const name = 'Carvão vegetal';
  const before = G.S.stock[name];
  setPlay('criativo'); adjust(name, 10);
  setPlay('loja'); adjust(name, -10);
  return { name, before, after: G.S.stock[name], amount: G.S.amount[name] };
}));
await fresh();
await record('campaign-free-lot-isolation', () => page.evaluate(async () => {
  const { G } = await import('/src/core/state.js');
  const { startLevel, exitLevel } = await import('/src/gameplay/LevelManager.ts');
  G.S.amount = { Lavanda: 2 }; G.S.step = 3; G.S.water = 52;
  startLevel(1); G.S.amount = { Lavanda: 7 }; exitLevel();
  return { amount: G.S.amount, step: G.S.step, water: G.S.water, campaign: G.S.campaign };
}));
await fresh();
await record('hud-select-parked-lot', async () => {
  const setup = await page.evaluate(async () => {
    const { G } = await import('/src/core/state.js');
    const { startLot } = await import('/src/gameplay/Batches.ts');
    const { render } = await import('/src/ui/render.js');
    const common = { recipe: 0, shape: 'Cone', due: 3, pay: 40, minQ: 50, type: 'simples', want: 'para a casa' };
    G.S.orders = [{ ...common, id: 101, client: 'Cliente A' }, { ...common, id: 102, client: 'Cliente B' }];
    startLot(0, 'guided', 101, 'Cone'); G.S.amount = { Lavanda: 1 };
    const parkedId = G.S.batchId;
    startLot(0, 'guided', 102, 'Cone'); G.S.amount = { Lavanda: 1 }; render();
    return { parkedId, current: G.S.batchId };
  });
  await page.locator('#orderbar button').filter({ hasText: 'Cliente A' }).click();
  return { ...setup, actual: await page.evaluate(() => ({ batchId: window.__atelie.G.S.batchId, activeOrder: window.__atelie.G.S.active })) };
});
await fresh();
await record('order-expiry-parked-materials', () => page.evaluate(async () => {
  const { G } = await import('/src/core/state.js');
  const { startLot, dropLotsForOrder, allLots } = await import('/src/gameplay/Batches.ts');
  const { adjust } = await import('/src/gameplay/production.js');
  const before = G.S.stock.Lavanda;
  startLot(0, 'guided', 101, 'Cone'); adjust('Lavanda', 1);
  startLot(0, 'guided', 102, 'Cone'); adjust('Lavanda', 1);
  dropLotsForOrder(101); dropLotsForOrder(102);
  return { before, after: G.S.stock.Lavanda, lots: allLots().map(b => ({ active: b.active, amount: b.amount })) };
}));
await fresh();
await record('production-seven-stages', async () => {
  await page.evaluate(async () => {
    const { G } = await import('/src/core/state.js');
    const { RECIPES } = await import('/src/data/recipes.js');
    const { adjust } = await import('/src/gameplay/production.js');
    for (const [name, qty] of Object.entries(RECIPES[0].items)) adjust(name, qty);
  });
  await page.getByRole('button', { name: 'Confirmar dosagem', exact: true }).click();
  for (let i = 0; i < 10; i++) await page.getByRole('button', { name: 'Triturar no pilão', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  for (let i = 0; i < 10; i++) await page.getByRole('button', { name: 'Agitar peneira', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.getByRole('slider', { name: 'Hidratação', exact: true }).fill('55');
  for (let i = 0; i < 10; i++) await page.getByRole('button', { name: 'Misturar massa', exact: true }).click();
  await page.getByRole('button', { name: 'Confirmar ponto', exact: true }).click();
  for (let i = 0; i < 10; i++) await page.getByRole('button', { name: 'Modelar', exact: true }).click();
  await page.getByRole('button', { name: 'Levar à secagem', exact: true }).click();
  const before = await page.getByRole('button', { name: 'Retirar lote seco', exact: true }).isDisabled();
  // Fixture explícita para ultrapassar 30/45 s de cura; não é uma medição de duração.
  await page.evaluate(async () => { window.__atelie.G.S.cureAt -= 61; (await import('/src/ui/render.js')).render(); });
  await page.getByRole('button', { name: 'Retirar lote seco', exact: true }).click();
  await page.getByRole('button', { name: 'Acender virtualmente', exact: true }).click();
  const locked = await page.locator('#burn-finish').isDisabled();
  await page.evaluate(() => { window.__atelie.clock.paused = false; });
  await page.locator('#burn-finish').waitFor({ state: 'visible' });
  await page.waitForFunction(() => !document.querySelector('#burn-finish').disabled, { timeout: 15000 });
  await page.locator('#burn-finish').click();
  return page.evaluate(({ before, locked }) => ({ cureInitiallyDisabled: before, observationInitiallyDisabled: locked, completed: window.__atelie.G.S.completed, collection: window.__atelie.G.S.collection[0], resultVisible: !!document.querySelector('.result-card') }), { before, locked });
});
await record('reload-save', async () => {
  const before = await page.evaluate(() => window.__atelie.G.S.completed);
  await page.reload(); await page.waitForFunction(() => !!window.__atelie);
  return { before, after: await page.evaluate(() => window.__atelie.G.S.completed) };
});
await fresh();
await record('paused-clock-vs-deadlines', () => page.evaluate(async () => {
  const { G, now } = await import('/src/core/state.js');
  const { startLevel, timeLeft } = await import('/src/gameplay/LevelManager.ts');
  startLevel(1);
  const before = timeLeft(), original = Date.now;
  Date.now = () => original() + 60000;
  const after = timeLeft();
  Date.now = original;
  return { paused: window.__atelie.clock.paused, before, after, secondsLost: before - after };
}));
await fresh();
await record('high-contrast-primary', () => page.evaluate(() => {
  const b = document.querySelector('#panel button.primary');
  const color = () => ({ fg: getComputedStyle(b).color, bg: getComputedStyle(b).backgroundColor });
  const normal = color(); document.body.classList.add('contrast'); const contrast = color(); document.body.classList.remove('contrast');
  return { label: b.textContent, normal, contrast };
}));
await record('malformed-save-reload', async () => {
  const broken = await browser.newContext();
  await broken.addInitScript(() => localStorage.setItem('atelie-aromas-v1', JSON.stringify({ stock: {}, collection: [], recipe: 0, amount: null })));
  const p = await broken.newPage(), errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto('http://127.0.0.1:4183/'); await p.waitForTimeout(1000);
  const state = await p.evaluate(() => ({ navButtons: document.querySelectorAll('#nav button').length, panel: document.querySelector('#panel').textContent, debug: !!window.__atelie }));
  await broken.close(); return { state, errors };
});
await fresh();
await record('gift-and-bulk-settlement-fixtures', () => page.evaluate(async () => {
  const { G, fresh, now } = await import('/src/core/state.js');
  const { RECIPES } = await import('/src/data/recipes.js');
  const { finish } = await import('/src/gameplay/production.js');
  const { ensureBatchState } = await import('/src/gameplay/Batches.ts');
  const { ensureGreenhouse } = await import('/src/gameplay/Greenhouse.ts');
  const result = [];
  for (const type of ['presente', 'atacado']) {
    G.S = fresh(); ensureBatchState(); ensureGreenhouse();
    const order = { id: 777, client: 'Fixture', recipe: 0, shape: 'Cone', minQ: 80, pay: 40, type, due: 5, ...(type === 'atacado' ? { items: [{ recipe: 0, shape: 'Cone', done: false }, { recipe: 0, shape: 'Cone', done: false }] } : {}) };
    G.S.orders = [order]; const coins = G.S.money, deliveries = [];
    for (let i = 0; i < (type === 'atacado' ? 2 : 1); i++) {
      Object.assign(G.S, { active: 777, item: i, step: 6, recipe: 0, mode: 'guided', shape: 'Cone', amount: { ...RECIPES[0].items }, scores: [100,100,100,100,100,100], water: 55, burn: true, burnAt: now() - 7, packageStyle: type === 'presente' ? 'box' : null });
      finish(); deliveries.push({ money: G.S.money, remaining: G.S.orders.some(o => o.id === 777), result: G.S.lastResult });
    }
    result.push({ type, beforeMoney: coins, afterMoney: G.S.money, packaging: G.S.packagingStock, deliveries });
  }
  return result;
}));
await record('touch-layout-and-menu', async () => {
  const touch = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const p = await touch.newPage(); await p.goto('http://127.0.0.1:4183/');
  await p.waitForFunction(() => !!window.__atelie?.G.three);
  await p.getByRole('button', { name: 'Mais', exact: true }).tap();
  await p.locator('#nav [data-tab="Receitas"]').tap();
  const archive = await p.evaluate(() => ({ hash: location.hash, moreOpen: document.body.classList.contains('nav-more-open'), overflow: document.documentElement.scrollWidth > innerWidth, title: document.querySelector('#archive-title')?.textContent }));
  await p.evaluate(async () => { window.__atelie.G.tab = 'Bancada'; document.body.classList.remove('collapsed'); (await import('/src/ui/render.js')).render(); });
  const targets = await p.evaluate(() => ({ coarse: matchMedia('(pointer:coarse)').matches, quantityButtons: [...document.querySelectorAll('.qty button')].map(b => ({ width: b.getBoundingClientRect().width, height: b.getBoundingClientRect().height })), handleHeight: document.querySelector('#panel-handle').getBoundingClientRect().height }));
  await p.screenshot({ path: path.join(output, 'toque-390x844.png') });
  await touch.close(); return { archive, targets };
});
await fresh();
await page.evaluate(async () => { window.__atelie.G.tab = 'Horta'; (await import('/src/ui/render.js')).render(); });
await record('garden-water-state-stale', async () => {
  await page.evaluate(async () => { const { sow, completeGreenhouseJob } = await import('/src/gameplay/Greenhouse.ts'); sow(0, 'Lavanda'); completeGreenhouseJob({ kind: 'sow', index: 0 }); window.__atelie.G.S.gardenJobs = []; (await import('/src/ui/render.js')).render(); });
  const before = await page.locator('#panel').innerText();
  await page.evaluate(async () => { const { greenhouseTick } = await import('/src/gameplay/Greenhouse.ts'); greenhouseTick(30); window.__atelie.clock.paused = false; });
  await page.waitForTimeout(1600);
  const after = await page.locator('#panel').innerText();
  return { identicalPanel: before === after, actualMoisture: await page.evaluate(() => window.__atelie.G.S.plots[0].m), before: before.slice(0, 1300), after: after.slice(0, 1300) };
});
await fresh();
for (const [w, h] of [[360, 640], [390, 844], [844, 390], [768, 1024], [1366, 768]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(300);
  await record(`layout-${w}x${h}`, () => page.evaluate(() => {
    const rect = id => { const b = document.getElementById(id).getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height, bottom: b.bottom }; };
    return { viewport: [innerWidth, innerHeight], overflow: document.documentElement.scrollWidth > innerWidth, header: document.querySelector('header').getBoundingClientRect().bottom, panel: rect('panel'), dock: rect('dock'), sceneBounds: window.__atelie.G.sceneBounds, smallButtons: [...document.querySelectorAll('button')].filter(b => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.width < 44 || r.height < 44); }).map(b => ({ label: b.textContent, width: b.getBoundingClientRect().width, height: b.getBoundingClientRect().height })) };
  }));
  await page.screenshot({ path: path.join(output, `bancada-${w}x${h}.png`) });
}
await record('webgl-context-loss', () => page.evaluate(async () => {
  const canvas = document.querySelector('#world canvas:not(#scene)');
  const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
  gl.getExtension('WEBGL_lose_context').loseContext();
  await new Promise(r => setTimeout(r, 500));
  return { webgl: !!window.__atelie.G.three, fallbackOpacity: document.querySelector('#scene').style.opacity, canvasCount: document.querySelectorAll('#world canvas').length };
}));
await page.screenshot({ path: path.join(output, 'fallback-canvas.png') });

// Build em caminho aninhado, reproduzindo base relativa e escopo do worker.
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
const mount = '/jogos/atelie/';
const dist = path.join(root, 'dist');
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1:4180');
    if (!url.pathname.startsWith(mount)) { res.writeHead(404).end(); return; }
    const relative = decodeURIComponent(url.pathname.slice(mount.length)) || 'index.html';
    const file = path.resolve(dist, relative);
    if (!file.startsWith(dist + path.sep)) { res.writeHead(403).end(); return; }
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] ?? 'application/octet-stream' }); res.end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(4180, '127.0.0.1', r));
await record('production-offline-nested', async () => {
  const prod = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const p = await prod.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto('http://127.0.0.1:4180' + mount + 'icon.svg');
  await p.evaluate(async () => { const c = await caches.open('controle-auditoria'); await c.put('/controle', new Response('ok')); });
  await p.goto('http://127.0.0.1:4180' + mount);
  await p.waitForFunction(() => document.querySelector('#nav button'));
  const online = await p.evaluate(async () => { await navigator.serviceWorker.ready; return { debugPresent: !!window.__atelie, caches: await caches.keys() }; });
  await p.reload();
  await prod.setOffline(true); await p.reload();
  await p.waitForFunction(() => document.querySelector('#nav button'));
  const offline = await p.evaluate(async () => ({ title: document.title, buttons: document.querySelectorAll('#nav button').length, controlled: !!navigator.serviceWorker.controller, otherCachePreserved: await caches.has('controle-auditoria') }));
  await p.screenshot({ path: path.join(output, 'producao-offline.png') });
  await prod.close(); return { online, offline, errors };
});
await context.close(); await browser.close();
await new Promise(r => server.close(r));
await dev.close();
await writeFile(path.join(output, 'evidencias-navegador.json'), JSON.stringify(report, null, 2) + '\n');
console.log('Report', path.join(output, 'evidencias-navegador.json'));
