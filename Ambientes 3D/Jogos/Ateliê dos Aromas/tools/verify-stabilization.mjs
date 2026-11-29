// Functional QA with isolated browser contexts. Requires local Chrome + Playwright.
import { chromium } from 'playwright';
import { createServer as createViteServer } from 'vite';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'docs', 'estabilizacao');
await mkdir(output, { recursive: true });
const results = { project: root, startedAt: new Date().toISOString(), platform: process.platform, checks: [], errors: [] };
const dev = await createViteServer({ root, server: { host: '127.0.0.1', port: 4183, strictPort: true } });
let browser, server;
const url = 'http://127.0.0.1:4183/';
const only = process.argv.find(a => a.startsWith('--only='))?.slice(7);
async function check(name, fn) {
  if (only && !name.includes(only)) return;
  try { const evidence = await fn(); results.checks.push({ name, status: 'passed', evidence }); console.log('PASS', name, JSON.stringify(evidence)); }
  catch (error) { results.checks.push({ name, status: 'failed', error: String(error) }); console.log('FAIL', name, String(error)); }
}
function track(page, label) { page.on('pageerror', e => results.errors.push({ label, error: e.message })); page.on('dialog', d => d.accept()); }
async function reset(page, recipe = 0) {
  await page.evaluate(async recipe => {
    const { fresh, G } = await import('/src/core/state.js');
    window.__atelie.clock.setPaused(true); G.S = fresh(); G.S.recipe = recipe;
    (await import('/src/core/SessionTime.ts')).ensureTimeline(G.S);
    (await import('/src/gameplay/Batches.ts')).ensureBatchState();
    (await import('/src/gameplay/Greenhouse.ts')).ensureGreenhouse();
    G.tab = 'Bancada'; document.body.classList.remove('collapsed');
    (await import('/src/ui/render.js')).render();
  }, recipe);
}
try {
  await dev.listen(); browser = await chromium.launch({ channel: 'chrome', headless: true });
  results.browser = browser.version();
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await context.addInitScript(() => {
    const Native = window.AudioContext;
    window.__audioProbe = { contexts: [], gains: [], links: [], oscillators: 0 };
    window.AudioContext = class extends Native {
      constructor(...args) { super(...args); window.__audioProbe.contexts.push(this); }
      createGain() { const g = super.createGain(); window.__audioProbe.gains.push(g); return g; }
      createOscillator() { window.__audioProbe.oscillators++; return super.createOscillator(); }
    };
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function(to, ...args) { window.__audioProbe.links.push({ from: this, to }); return connect.call(this, to, ...args); };
  });
  const page = await context.newPage(); track(page, 'main');
  await page.goto(url); await page.waitForFunction(() => !!window.__atelie?.G.three);
  await check('recipe-route-focus', async () => {
    await page.locator('#nav [data-tab="Receitas"]').click();
    await page.getByRole('button', { name: 'Ver ficha', exact: true }).first().click();
    await page.getByRole('button', { name: 'Preparar na oficina', exact: true }).click();
    const focused = await page.evaluate(() => ({ tab: window.__atelie.G.tab, tag: document.activeElement.tagName, title: document.activeElement.textContent }));
    assert.equal(focused.tab, 'Bancada'); assert.equal(focused.tag, 'H2'); return focused;
  });
  await check('keyboard-continuity', async () => {
    await reset(page, 1);
    const plus = page.getByRole('button', { name: /^Adicionar Carvão vegetal/ });
    await plus.focus();
    for (let i = 0; i < 10; i++) await page.keyboard.press('Enter');
    const after = await page.evaluate(() => ({ amount: window.__atelie.G.S.amount['Carvão vegetal'], focus: document.activeElement.getAttribute('aria-label') }));
    assert.equal(after.amount, 10); assert.match(after.focus, /^Adicionar Carvão vegetal/);
    await page.getByRole('button', { name: 'Retirar Carvão vegetal', exact: true }).focus();
    await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => window.__atelie.G.S.amount['Carvão vegetal']), 8);
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Retirar Carvão vegetal');
    return after;
  });
  await check('hold-to-dose-cancellation', async () => {
    await reset(page, 1);
    const b = page.getByRole('button', { name: /^Adicionar Carvão vegetal/ });
    await b.scrollIntoViewIfNeeded(); const box = await b.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.waitForTimeout(750); await page.mouse.up();
    const amount = await page.evaluate(() => window.__atelie.G.S.amount['Carvão vegetal']);
    await page.waitForTimeout(450); assert.equal(await page.evaluate(() => window.__atelie.G.S.amount['Carvão vegetal']), amount); assert.ok(amount >= 2);
    return { amount, stoppedOnRelease: true };
  });
  await check('creative-and-expiration', async () => {
    await reset(page);
    const value = await page.evaluate(async () => {
      const { G } = await import('/src/core/state.js'); const { setPlay } = await import('/src/gameplay/Modes.ts');
      const { adjust } = await import('/src/gameplay/production.js'); const batches = await import('/src/gameplay/Batches.ts');
      const before = G.S.stock['Carvão vegetal']; setPlay('criativo'); adjust('Carvão vegetal', 10); setPlay('loja'); adjust('Carvão vegetal', -10);
      batches.startLot(0, 'guided', 1001, 'Cone'); adjust('Lavanda', 1); batches.startLot(0, 'guided', 1002, 'Cone'); adjust('Lavanda', 1);
      batches.dropLotsForOrder(1001); batches.dropLotsForOrder(1002);
      return { before, after: G.S.stock['Carvão vegetal'], lots: batches.allLots().map(b => ({ active: b.active, amount: b.amount })), stock: G.S.stock.Lavanda };
    });
    assert.equal(value.before, value.after); assert.equal(value.lots.length, 2); assert.ok(value.lots.every(b => b.active === null));
    assert.equal(value.stock + value.lots.reduce((n, b) => n + b.amount.Lavanda, 0), 3); return value;
  });
  await check('production-natural-cure-and-observation', async () => {
    await reset(page);
    await page.evaluate(async () => { const { RECIPES } = await import('/src/data/recipes.js'); const { adjust } = await import('/src/gameplay/production.js'); for (const [n, q] of Object.entries(RECIPES[0].items)) adjust(n, q); window.__atelie.clock.setPaused(false); });
    await page.getByRole('button', { name: 'Confirmar dosagem', exact: true }).click();
    for (const label of ['Triturar no pilão', 'Agitar peneira']) {
      await page.getByRole('button', { name: label, exact: true }).focus();
      for (let i = 0; i < 10; i++) await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => window.__atelie.G.S.work), 10);
      await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    }
    await page.getByRole('slider', { name: 'Hidratação', exact: true }).fill('55');
    for (let i = 0; i < 10; i++) await page.getByRole('button', { name: 'Misturar massa', exact: true }).click();
    await page.getByRole('button', { name: 'Confirmar ponto', exact: true }).click();
    for (let i = 0; i < 10; i++) await page.getByRole('button', { name: 'Modelar', exact: true }).click();
    await page.getByRole('button', { name: 'Levar à secagem', exact: true }).click();
    assert.equal(await page.getByRole('button', { name: 'Retirar lote seco', exact: true }).isDisabled(), true);
    const started = Date.now();
    await page.waitForFunction(() => { const b = [...document.querySelectorAll('#panel button')].find(b => b.textContent === 'Retirar lote seco'); return b && !b.disabled; }, null, { timeout: 60000 });
    await page.getByRole('button', { name: 'Retirar lote seco', exact: true }).click();
    await page.getByRole('button', { name: 'Acender virtualmente', exact: true }).click();
    assert.equal(await page.locator('#burn-finish').isDisabled(), true);
    await page.waitForFunction(() => !document.querySelector('#burn-finish').disabled, null, { timeout: 15000 });
    await page.locator('#burn-finish').click();
    const complete = await page.evaluate(() => ({ completed: window.__atelie.G.S.completed, lot: window.__atelie.G.S.collection[0] }));
    assert.equal(complete.completed, 1); assert.ok(Date.now() - started >= 49000);
    await page.reload(); await page.waitForFunction(() => !!window.__atelie);
    assert.equal(await page.evaluate(() => window.__atelie.G.S.completed), 1);
    return { ...complete, elapsedCureAndObservationMs: Date.now() - started };
  });
  await check('pause-reload-and-clock-jump', async () => {
    await reset(page);
    await page.evaluate(async () => { const { startLevel } = await import('/src/gameplay/LevelManager.ts'); startLevel(1); window.__atelie.clock.setPaused(false); (await import('/src/ui/render.js')).render(); });
    await page.locator('#pause').click();
    const time = await page.evaluate(() => window.__atelie.G.S.timeline.time);
    await page.waitForTimeout(1200); assert.equal(await page.evaluate(() => window.__atelie.G.S.timeline.time), time);
    const left = await page.evaluate(async () => { const { timeLeft } = await import('/src/gameplay/LevelManager.ts'); const before = timeLeft(); const original = Date.now; Date.now = () => original() + 3600000; const after = timeLeft(); Date.now = original; return { before, after }; });
    assert.equal(left.before, left.after);
    await page.reload(); await page.waitForFunction(() => !!window.__atelie);
    assert.equal(await page.locator('#pause-shade').isVisible(), true);
    assert.equal(await page.evaluate(() => window.__atelie.G.S.timeline.time), time);
    await page.locator('#resume').click(); await page.waitForTimeout(600);
    assert.ok(await page.evaluate(t => window.__atelie.G.S.timeline.time > t, time));
    return { timePreservedOnReload: true, deadline: left, resumed: true };
  });
  await check('stick-and-ball-production-fixtures', async () => {
    const completed = [];
    for (const shape of ['Vareta', 'Bolinha']) {
      await reset(page);
      await page.evaluate(async () => { const S = window.__atelie.G.S; Object.assign(S, { step: 4, scores: [100,100,100,100], water: 55 }); (await import('/src/ui/render.js')).render(); });
      await page.getByRole('button', { name: shape, exact: true }).click();
      for (let i = 0; i < 10; i++) await page.getByRole('button', { name: 'Modelar', exact: true }).click();
      await page.getByRole('button', { name: 'Levar à secagem', exact: true }).click();
      await page.evaluate(async () => { window.__atelie.G.S.cureAt -= 61; (await import('/src/ui/render.js')).render(); });
      await page.getByRole('button', { name: 'Retirar lote seco', exact: true }).click();
      await page.getByRole('button', { name: 'Acender virtualmente', exact: true }).click();
      await page.evaluate(async () => { window.__atelie.G.S.burnAt -= 7; (await import('/src/ui/render.js')).refreshBurnPanel(); });
      await page.locator('#burn-finish').click();
      const actual = await page.evaluate(() => window.__atelie.G.S.collection[0].shape); assert.equal(actual, shape); completed.push(actual);
    }
    return { completed, fixture: 'starts at shaping; curing/observation advanced explicitly, not natural duration' };
  });
  await check('inspection-progress-survives-reload', async () => {
    await reset(page);
    await page.evaluate(async () => {
      const { G, now } = await import('/src/core/state.js');
      Object.assign(G.S, { step: 6, scores: [100,100,100,100,100,100], water: 55, burn: true, burnAt: now() - 2 });
      (await import('/src/ui/render.js')).render();
    });
    await page.locator('#pause').click();
    const before = await page.evaluate(() => window.__atelie.G.S.timeline.time - window.__atelie.G.S.burnAt);
    await page.reload(); await page.waitForFunction(() => !!window.__atelie);
    const after = await page.evaluate(() => ({ burning: window.__atelie.G.S.burn, elapsed: window.__atelie.G.S.timeline.time - window.__atelie.G.S.burnAt }));
    assert.equal(after.burning, true); assert.equal(after.elapsed, before);
    await page.locator('#resume').click();
    await page.waitForFunction(() => !document.querySelector('#burn-finish').disabled, null, { timeout: 10000 });
    return { before, after, resumedWithoutRestart: true };
  });
  await check('gift-composed-bulk-and-school-fixtures', async () => {
    await reset(page);
    const deliveries = await page.evaluate(async () => {
      const { G, fresh, now } = await import('/src/core/state.js'); const { RECIPES } = await import('/src/data/recipes.js');
      const { ensureBatchState } = await import('/src/gameplay/Batches.ts'); const { ensureGreenhouse } = await import('/src/gameplay/Greenhouse.ts'); const { finish } = await import('/src/gameplay/production.js');
      const results = [];
      for (const type of ['presente', 'composto', 'atacado']) {
        G.S = fresh(); ensureBatchState(); ensureGreenhouse();
        G.S.orders = [{ id: 700, recipe: 0, shape: 'Cone', client: 'QA', type, pay: 40, minQ: 80, due: 5, ...(type !== 'presente' ? { items: [{ recipe: 0, shape: 'Cone', done: false }, { recipe: 0, shape: 'Cone', done: false }] } : {}) }];
        const pay = [];
        for (let i = 0; i < (type === 'presente' ? 1 : 2); i++) {
          Object.assign(G.S, { active: 700, item: i, step: 6, scores: [100,100,100,100,100,100], recipe: 0, amount: { ...RECIPES[0].items }, water: 55, burn: true, burnAt: now() - 7, packageStyle: type === 'presente' ? 'box' : null });
          delete G.S.reservations; ensureBatchState(); finish(); pay.push(G.S.money);
        }
        results.push({ type, money: pay, completedOrder: !G.S.orders.some(o => o.id === 700), packaging: G.S.packagingStock });
      }
      G.S = fresh(); ensureBatchState(); ensureGreenhouse(); G.S.school = { done: { m06: 100 }, log: [] };
      for (const id of ['m06', 'm07']) { Object.assign(G.S, { mode: 'lesson', moduleId: id, step: 6, scores: [100,100,100,100,100,100], water: 55, burn: true, burnAt: now() - 7 }); finish(); }
      return { results, practices: G.S.school.practices, certificates: G.S.school.done };
    });
    for (const d of deliveries.results) { assert.equal(d.completedOrder, true); if (d.money.length === 2) assert.equal(d.money[0], 100); }
    assert.equal(deliveries.practices.length, 2); assert.equal(deliveries.certificates.m06, 100); return deliveries;
  });
  await check('audio-shared-master-asmr-and-lifecycle', async () => {
    await reset(page);
    const audio = await page.evaluate(async () => {
      const sound = await import('/src/audio/Sound.ts'); const feedback = await import('/src/audio/feedback.js');
      sound.settings.asmr = false; sound.setVolume(0); document.getElementById('sound').click(); feedback.tone(440);
      const probe = window.__audioProbe; const destinationLinks = probe.links.filter(l => l.to === probe.contexts[0].destination);
      const master = destinationLinks[0].from; const before = probe.oscillators;
      sound.settings.asmr = true; feedback.tone(440); const after = probe.oscillators;
      document.getElementById('sound').click();
      for (let i = 0; i < 50; i++) document.getElementById('sound').click();
      await new Promise(r => setTimeout(r, 150));
      return { contexts: probe.contexts.length, masterConnections: destinationLinks.length, masterGain: master.gain.value, asmrSuppressed: before === after, finalState: probe.contexts[0].state };
    });
    assert.equal(audio.contexts, 1); assert.equal(audio.masterConnections, 1); assert.equal(audio.masterGain, 0); assert.equal(audio.asmrSuppressed, true); assert.equal(audio.finalState, 'suspended'); return audio;
  });
  await check('recovery-malformed-and-invalid-settings', async () => {
    const broken = await browser.newContext();
    await broken.addInitScript(() => { if (!localStorage.getItem('__qa_seeded')) { localStorage.setItem('atelie-aromas-v1', JSON.stringify({ stock: {}, collection: [], recipe: 0, amount: null })); localStorage.setItem('atelie-settings', '{"quality":"unknown","volume":"bad"}'); localStorage.setItem('__qa_seeded', '1'); } });
    const p = await broken.newPage(); track(p, 'recovery'); await p.goto(url);
    await p.getByRole('heading', { name: 'Vamos recuperar seu ateliê' }).waitFor();
    const original = await p.evaluate(() => ({ raw: localStorage.getItem('atelie-aromas-v1'), backup: localStorage.getItem('atelie-aromas-recovery-v1') }));
    assert.ok(original.backup.includes('amount')); assert.ok(original.raw.includes('null'));
    await p.getByRole('button', { name: 'Iniciar novo progresso', exact: true }).click();
    await p.waitForFunction(() => !!window.__atelie?.G.three); await p.reload(); await p.waitForFunction(() => !!window.__atelie?.G.three);
    assert.equal(await p.locator('.recovery-shade:not([hidden])').count(), 0);
    await broken.close(); return { originalPreservedBeforeChoice: true, backupPresent: true, reloadRecovered: true, invalidSettingsRecovered: true };
  });
  await check('fallback-between-save-candidates', async () => {
    const base = await page.evaluate(async () => (await import('/src/core/state.js')).fresh());
    for (const dbBroken of [false, true]) {
      const c = await browser.newContext(); const p = await c.newPage(); track(p, 'save-fallback'); await p.goto(url + 'icon.svg');
      await p.evaluate(async ({ base, dbBroken }) => {
        const valid = { ...base, money: 122, _savedAt: Date.now() - 10000 }; const invalid = { ...base, amount: null, _savedAt: Date.now() };
        localStorage.setItem('atelie-aromas-v1', JSON.stringify(dbBroken ? valid : invalid));
        const db = await new Promise((resolve, reject) => { const req = indexedDB.open('atelie-dos-aromas', 1); req.onupgradeneeded = () => req.result.createObjectStore('saves'); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
        await new Promise((resolve, reject) => { const tx = db.transaction('saves', 'readwrite'); tx.objectStore('saves').put(dbBroken ? invalid : valid, 'slot-1'); tx.oncomplete = resolve; tx.onerror = reject; }); db.close();
      }, { base, dbBroken });
      await p.goto(url); await p.waitForFunction(() => !!window.__atelie);
      assert.equal(await p.evaluate(() => window.__atelie.G.S.money), 122); await c.close();
    }
    return { newerInvalidMirrorIgnored: true, newerInvalidDatabaseIgnored: true };
  });
  await check('blocked-storage-warning', async () => {
    const c = await browser.newContext();
    await c.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { value: { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } } });
      Object.defineProperty(window, 'indexedDB', { value: { open() { throw new Error('blocked'); } } });
    });
    const p = await c.newPage(); track(p, 'blocked-storage'); await p.goto(url); await p.waitForFunction(() => !!window.__atelie?.G.three);
    await p.waitForFunction(() => document.getElementById('save-status').textContent.includes('apenas nesta aba'));
    const warning = await p.locator('#save-status').innerText(); await c.close(); return { initialized: true, warning };
  });
  await reset(page); await page.evaluate(() => window.__atelie.clock.setPaused(false));
  for (const [width, height] of [[360,640],[360,800],[390,844],[412,915],[844,390],[768,1024],[1366,768],[1920,1080]]) {
    await check(`layout-${width}x${height}`, async () => {
      await page.setViewportSize({ width, height }); await page.waitForTimeout(180);
      const state = await page.evaluate(() => { const p = document.getElementById('panel').getBoundingClientRect(); return { overflow: document.documentElement.scrollWidth > innerWidth, panelTop: p.top, panelBottom: p.bottom, dockTop: document.getElementById('dock').getBoundingClientRect().top, headerBottom: document.querySelector('header').getBoundingClientRect().bottom }; });
      assert.equal(state.overflow, false); assert.ok(state.panelBottom <= state.dockTop); assert.ok(state.panelTop >= state.headerBottom - 1);
      await page.screenshot({ path: path.join(output, `bancada-${width}x${height}.png`) }); return state;
    });
  }
  await check('coarse-input-contrast-large-text-and-menu', async () => {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const p = await c.newPage(); track(p, 'touch'); await p.goto(url); await p.waitForFunction(() => !!window.__atelie?.G.three);
    await p.getByRole('button', { name: 'Mais', exact: true }).tap(); await p.locator('#nav [data-tab="Receitas"]').tap(); assert.equal(new URL(p.url()).hash, '#receitas');
    await p.evaluate(async () => { window.__atelie.G.tab = 'Bancada'; (await import('/src/ui/render.js')).render(); document.body.classList.add('big-text', 'contrast'); });
    const state = await p.evaluate(() => { const b = document.querySelector('#panel button.primary'), s = getComputedStyle(b); return { coarse: matchMedia('(pointer:coarse)').matches, fg: s.color, bg: s.backgroundColor, handleHeight: document.getElementById('panel-handle').getBoundingClientRect().height, overflow: document.documentElement.scrollWidth > innerWidth }; });
    assert.equal(state.fg, 'rgb(37, 37, 27)'); assert.ok(state.handleHeight >= 44); assert.equal(state.overflow, false);
    await p.locator('#panel-handle').tap(); await p.getByRole('button', { name: 'Confirmar dosagem', exact: true }).scrollIntoViewIfNeeded();
    await p.screenshot({ path: path.join(output, 'toque-texto-grande-contraste.png') }); await c.close(); return state;
  });
  await check('webgl-loss-fallback', async () => {
    await page.evaluate(() => { const c = document.querySelector('#world canvas:not(#scene)'); const gl = c.getContext('webgl2') ?? c.getContext('webgl'); gl.getExtension('WEBGL_lose_context').loseContext(); });
    await page.waitForFunction(() => !window.__atelie.G.three); assert.equal(await page.locator('#scene').evaluate(c => getComputedStyle(c).opacity), '1'); return { fallback: true };
  });
  await context.close();
  const dist = path.join(root, 'dist'), mount = '/jogos/atelie/';
  const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.webp':'image/webp', '.svg':'image/svg+xml', '.webmanifest':'application/manifest+json' };
  server = createServer(async (req, res) => { try { const pathname = new URL(req.url, 'http://localhost').pathname; if (!pathname.startsWith(mount)) throw new Error('outside mount'); const file = path.resolve(dist, decodeURIComponent(pathname.slice(mount.length)) || 'index.html'); if (!file.startsWith(dist + path.sep)) throw new Error('outside dist'); const data = await readFile(file); res.writeHead(200, { 'Content-Type': mime[path.extname(file)] ?? 'application/octet-stream' }); res.end(data); } catch { res.writeHead(404).end(); } });
  await new Promise(r => server.listen(4180, '127.0.0.1', r));
  await check('production-offline-and-scope', async () => {
    const c = await browser.newContext(), p = await c.newPage(); track(p, 'production'); const link = 'http://127.0.0.1:4180' + mount;
    await p.goto(link + 'icon.svg'); await p.evaluate(async () => { const cache = await caches.open('qa-foreign'); await cache.put('/control', new Response('ok')); });
    await p.goto(link); await p.waitForFunction(() => !!document.querySelector('#nav button')); await p.evaluate(async () => { await navigator.serviceWorker.ready; });
    await c.setOffline(true); await p.reload(); await p.waitForFunction(() => !!document.querySelector('#nav button'));
    const state = await p.evaluate(async () => ({ foreignPreserved: await caches.has('qa-foreign'), controlled: !!navigator.serviceWorker.controller, debug: !!window.__atelie, title: document.title }));
    assert.equal(state.foreignPreserved, true); assert.equal(state.controlled, true); assert.equal(state.debug, false);
    await p.screenshot({ path: path.join(output, 'producao-offline.png') }); await c.close(); return state;
  });
  assert.equal(results.errors.length, 0, 'Browser page errors');
} catch (error) { results.errors.push({ label: 'runner', error: String(error) }); console.log('RUNNER ERROR', String(error)); }
finally {
  await browser?.close(); if (server) await new Promise(r => server.close(r)); await dev.close();
  results.completedAt = new Date().toISOString();
  const resultName = only ? `qa-${only.replace(/[^a-z0-9-]/gi, '-').slice(0, 80)}.json` : 'qa-navegador.json';
  await writeFile(path.join(output, resultName), JSON.stringify(results, null, 2) + '\n');
  if (results.errors.length || results.checks.some(c => c.status !== 'passed')) process.exitCode = 1;
}
