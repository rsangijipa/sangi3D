const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const repository = path.resolve(__dirname, '..', '..');
const appPath = '/Jogos/5%20-%20Sangi3D%2015%20Experiencias/';
const mime = { '.js':'text/javascript', '.html':'text/html', '.css':'text/css', '.png':'image/png' };
const server = http.createServer(async (req,res) => {
  try {
    const request = new URL(req.url,'http://localhost');
    let file = path.resolve(repository,'.'+decodeURIComponent(request.pathname));
    if (!file.startsWith(repository+path.sep)) { res.writeHead(404).end(); return; }
    if (request.pathname.endsWith('/')) file = path.join(file,'index.html');
    res.writeHead(200, { 'Content-Type':mime[path.extname(file)] || 'text/plain' });
    res.end(await fs.promises.readFile(file));
  } catch { if(!res.headersSent)res.writeHead(404); res.end(); }
});


// Aceite S3D-089..103: mede os critérios específicos de cada RELATORIO pelos hooks de QA (window.__S3D__ etc.).
const cases = {
  '01-corpo-de-particulas': async p => {
    const r = await p.evaluate(() => { const q = __S3D__.qa; const cam0 = q.cameraState(); const e0 = q.silhouetteError(); q.disperse(); __S3D__.step(10); const e1 = q.silhouetteError(); __S3D__.step(300); const e2 = q.silhouetteError(); return { e0, e1, e2, cam0 }; });
    const box = await p.locator('#view').boundingBox();
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    await p.touchscreen.tap(cx, cy);
    await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx + 120, cy + 40, { steps: 8 }); await p.mouse.up();
    const cam2 = await p.evaluate(() => __S3D__.qa.cameraState());
    const fixed = JSON.stringify(r.cam0) === JSON.stringify(cam2);
    return { ok: r.e1 > r.e0 * 3 && r.e2 < .03 && fixed, detail: { erroRepouso: r.e0, aposDispersar: r.e1, apos5s: r.e2, cameraFixaAoArrastar: fixed } };
  },
  '02-oceano-de-tinta': async p => {
    const r = await p.evaluate(() => {
      const q = __S3D__.qa; const withB = q.downstream(true), without = q.downstream(false);
      document.querySelector('#pause').click();
      [...document.querySelectorAll('button')].find(b => b.textContent === 'Limpar tanque').click();
      const cleared = q.mass(); document.querySelector('#reset').click(); const restored = q.mass();
      document.querySelector('#pause').click();
      return { comBarreira: withB, semBarreira: without, aposLimpar: cleared, aposReiniciar: restored, inicial: q.initialMass };
    });
    return { ok: r.comBarreira < r.semBarreira * .25 && r.aposLimpar === 0 && Math.abs(r.aposReiniciar - r.inicial) < 1e-6, detail: r };
  },
  '03-floresta-bioluminescente': async p => {
    const r = await p.evaluate(() => { const q = __S3D__.qa; const base = q.emission(2); q.pulse(2); const after = q.emission(2); return { base, aposPulso: after, pico: q.peakEmission(false), picoReduzido: q.peakEmission(true) }; });
    return { ok: r.aposPulso > r.base + 1 && r.picoReduzido <= r.base + .5 && r.pico > r.picoReduzido * 2, detail: r };
  },
  '04-cidade-da-madrugada': async p => {
    const a = await p.evaluate(() => __S3D__.qa.lanes()); await p.waitForTimeout(3000);
    const b = await p.evaluate(() => __S3D__.qa.lanes()); const gap = await p.evaluate(() => __S3D__.qa.facade());
    const lanesOk = b.every((c, i) => c.x === c.laneX && c.dir === a[i].dir);
    const moved = b.some((c, i) => c.z !== a[i].z);
    return { ok: lanesOk && moved && gap >= .2, detail: { carros: b.length, andaram: moved, faixasRespeitadas: lanesOk, folgaFachadaM: gap } };
  },
  '06-cidade-submersa': async p => {
    const r = await p.evaluate(() => ({ b: __S3D__.qa.bounds(), gate: __S3D__.qa.gateBlocks() }));
    await p.getByRole('button', { name: 'Visão estável', exact: true }).click();
    const st = await p.evaluate(() => __S3D__.qa.steady());
    const inside = r.b.ends.every(([x, y, z]) => x >= -13.5 && x <= 13.5 && y >= .65 && y <= 9.2 && z >= -35.7 && z <= 11.9);
    return { ok: inside && r.gate > -21.8 && st.steady, detail: { finais: r.b.ends, portaoFechadoParaEmZ: r.gate, visaoEstavel: st } };
  },
  '07-laboratorio-de-ferrofluido': async p => {
    const r = await p.evaluate(() => { const q = __S3D__.qa; const base = q.peak(); const forte = q.setStrength(0, 1.5); const fraco = q.setStrength(0, .3); const umDesligado = q.setEnabled(0, false); const ambosDesligados = q.setEnabled(1, false); q.setEnabled(0, true); q.setEnabled(1, true); return { base, forte, fraco, umDesligado, ambosDesligados, rotulo: q.label() }; });
    return { ok: r.forte > r.fraco && r.ambosDesligados === 0 && /aproximado/.test(r.rotulo), detail: r };
  },
  '08-universo-audioreativo': async p => {
    const r = await p.evaluate(() => __S3D__.qa.bandProbe());
    const s = r.silencio, d = o => Object.keys(s).filter(k => o[k] !== s[k]);
    const g = d(r.graves), m = d(r.medios), a = d(r.agudos);
    await p.getByRole('button', { name: 'Reproduzir faixa', exact: true }).click();
    await p.getByRole('button', { name: 'Silenciar', exact: true }).click();
    const muted = await p.evaluate(() => __S3D__.state().muted);
    const distinct = new Set([g, m, a].map(x => JSON.stringify(x))).size === 3;
    return { ok: distinct && muted, detail: { graves: g, medios: m, agudos: a, mudo: muted } };
  },
  '09-escultor-de-planetas': async p => {
    const r = await p.evaluate(() => __S3D__.qa.strokeOnSeam());
    return { ok: r.seam.maxGap < 1e-6 && r.seam.maxNormalDeg < .01 && r.moved > .01 && r.afterUndoMaxDiff < 1e-6, detail: r };
  },
  '10-arquitetura-do-impossivel': async p => {
    const r = await p.evaluate(async () => {
      const ph = __SANGI_QA__.physics, st = ph.state; const out = {};
      st.roomId = 'hub'; st.pos.x = 0; st.pos.z = 3.8;
      st.bridgePosition = 1; st.bridgeYawGoal = st.bridgeYawVisual = Math.PI / 2; st.bridgeRotating = false; st.bridgeAligned = false;
      out.perpendicular = ph.alignBridge(); ph.rotateMechanism(); out.duranteGiro = ph.alignBridge();
      await new Promise(res => setTimeout(res, 2200)); st.pos.x = 0; st.pos.z = 3.8; out.aposGiro = ph.alignBridge();
      return out;
    });
    return { ok: r.perpendicular === false && r.duranteGiro === false && r.aposGiro === true, detail: r };
  },
  '11-museu-das-memorias': async p => {
    const before = await p.evaluate(() => __S3D__.qa.stored());
    const field = p.locator('input[type=text]').first();
    if (await field.count()) await field.fill('Rascunho de teste');
    await p.waitForTimeout(400);
    const draft = await p.evaluate(() => __S3D__.qa.stored());
    return { ok: before === null && draft === null, detail: { armazenadoAoAbrir: before, armazenadoComRascunho: draft } };
  },
  '12-camara-antigravitacional': async p => {
    const r = await p.evaluate(() => {
      const q = __S3D__.qa; const inertia = q.inertia(); document.querySelector('#reset').click(); const a = q.resetSnapshot();
      [...document.querySelectorAll('button')].find(b => b.textContent === 'Aplicar impulso').click(); __S3D__.step(90);
      document.querySelector('#reset').click(); const b = q.resetSnapshot(); return { inertia, resetIgual: JSON.stringify(a) === JSON.stringify(b) };
    });
    return { ok: Number(r.inertia.drift) < 1e-6 && Math.abs(r.inertia.x - r.inertia.expectedX) < 1e-3 && r.resetIgual, detail: r };
  },
  '13-atelie-de-ceramica': async p => {
    const r = await p.evaluate(() => ({ spin: __S3D__.qa.spin(), undo: __S3D__.qa.undoCheck() }));
    return { ok: r.spin.finite && r.spin.inRange && r.spin.maxStep < .2 && r.undo.changed && r.undo.restored, detail: r };
  },
  '14-refugio-da-chuva': async p => {
    const r = await p.evaluate(() => { const q = __S3D__.qa; const vidro = q.surfaceAt(0, -2.9), telhado = q.surfaceAt(0, 1.5); const zero = q.setIntensity(0), z = q.rainActive(); q.setIntensity(1); return { vidro, telhado, intensidadeZero: zero, chuvaZero: z }; });
    return { ok: r.vidro.type !== r.telhado.type && r.vidro.frequency > r.telhado.frequency && r.intensidadeZero === 0 && r.chuvaZero.streaks === 0, detail: r };
  },
  '15-maestro-invisivel': async p => {
    await p.evaluate(() => __S3D__.qa.start()); await p.waitForTimeout(3200);
    const sync = await p.evaluate(() => __S3D__.qa.sync());
    await p.click('#pause'); await p.waitForTimeout(300); const paused = await p.evaluate(() => __S3D__.qa.audioState()); await p.click('#pause');
    await p.getByRole('button', { name: 'Silenciar', exact: true }).click(); await p.waitForTimeout(400);
    const muted = await p.evaluate(() => __S3D__.qa.audioState());
    return { ok: sync.events > 3 && sync.maxError < .002 && paused.context === 'suspended' && muted.master < .01, detail: { sync, pausa: paused, mudo: muted } };
  },
};

async function main() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + appPath;
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const only = process.argv.slice(2); const fails = [];
  try {
    for (const [slug, run] of Object.entries(cases)) {
      if (only.length && !only.some(x => slug.startsWith(x))) continue;
      const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, hasTouch: true });
      const page = await context.newPage(); const errors = [];
      page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      try {
        await page.goto(url + slug + '/'); await page.locator('html[data-ready="true"]').waitFor({ timeout: 30000 });
        await page.locator('.s3d-tutorial button', { hasText: 'Pular' }).click({ timeout: 1500 }).catch(() => {});
        const r = await run(page);
        const tag = r.ok && !errors.length ? 'ACEITE' : 'FALHA'; if (tag === 'FALHA') fails.push(slug);
        console.log(tag + ' ' + slug + ' ' + JSON.stringify(r.detail) + (errors.length ? ' ERROS: ' + errors.join(' | ') : ''));
      } catch (e) { fails.push(slug); console.log('FALHA ' + slug + ' ' + e.message.split('\n')[0]); }
      finally { await context.close(); }
    }
  } finally { await browser.close(); server.close(); }
  if (fails.length) process.exitCode = 1;
}
main();
