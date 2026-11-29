// Diagnostic headless baseline; this does not certify physical GPU/mobile performance.
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const ownRoot = fileURLToPath(new URL('../', import.meta.url));
const option = name => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const root = path.resolve(ownRoot, option('project') ?? '.');
const durationMs = Number(option('duration-ms') ?? 120000);
if (!Number.isFinite(durationMs) || durationMs < 1000 || durationMs > 900000) throw new Error('Duração inválida.');
const output = path.resolve(ownRoot, option('output') ?? 'docs/estabilizacao/performance-headless.json');
const dev = await createServer({ root, server: { host: '127.0.0.1', port: 4185, strictPort: true } });
let browser;
const startedAt = new Date().toISOString();
try {
  await dev.listen(); browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  await context.addInitScript(() => {
    let s = 529; Math.random = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    const raf = requestAnimationFrame.bind(window);
    window.requestAnimationFrame = callback => raf(t => {
      const probe = window.__profile, count = probe?.samples.length ?? 0, start = performance.now();
      callback(t);
      if (probe?.collecting && probe.samples.length > count) probe.samples.at(-1).frameCpu = performance.now() - start;
    });
  });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:4185/'); await page.waitForFunction(() => !!window.__atelie?.G.three);
  const environment = await page.evaluate(async () => {
    const { G, fresh, now } = await import('/src/core/state.js'); const { RECIPES } = await import('/src/data/recipes.js');
    const { startLot, ensureBatchState } = await import('/src/gameplay/Batches.ts'); const { ensureGreenhouse } = await import('/src/gameplay/Greenhouse.ts');
    const { settings, saveSettings } = await import('/src/core/Quality.ts');
    const timeline = G.S.timeline; G.S = fresh(); if (timeline) G.S.timeline = timeline; ensureBatchState(); ensureGreenhouse();
    G.S.orders = [101,102,103].map((id, i) => ({ id, client: `QA ${i + 1}`, recipe: i, shape: 'Cone', due: 50, type: 'simples', pay: 40, minQ: 50 }));
    for (const id of [101,102]) { startLot(0, 'guided', id, 'Cone'); G.S.amount = { ...RECIPES[0].items }; G.S.step = 5; G.S.cureAt = now(); G.S.cureDuration = 45; delete G.S.reservations; ensureBatchState(); }
    startLot(0, 'guided', 103, 'Cone'); Object.assign(G.S, { amount: { ...RECIPES[0].items }, step: 6, water: 55, scores: [100,100,100,100,100,100], burn: true, burnAt: now() }); delete G.S.reservations; ensureBatchState();
    G.tab = 'Bancada'; settings.quality = 'medio'; settings.adaptive = false; saveSettings();
    (await import('/src/ui/render.js')).render();
    const canvas = document.querySelector('#world canvas:not(#scene)'), gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    const extension = gl.getExtension('WEBGL_debug_renderer_info');
    window.__profile = { collecting: false, samples: [], calls: 0, triangles: 0 };
    for (const method of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
      if (!gl[method]) continue;
      const original = gl[method].bind(gl);
      gl[method] = (...args) => {
        window.__profile.calls++;
        if (args[0] === gl.TRIANGLES) { const arrays = method.startsWith('drawArrays'); const count = args[arrays ? 2 : 1]; const instances = method.endsWith('Instanced') ? args[arrays ? 3 : 4] : 1; window.__profile.triangles += count / 3 * instances; }
        return original(...args);
      };
    }
    const view = G.three, draw = view.draw.bind(view); let last = 0;
    view.draw = t => {
      const p = window.__profile; p.calls = 0; p.triangles = 0; const start = performance.now(); draw(t); const cpu = performance.now() - start;
      if (p.collecting && last) p.samples.push({ interval: t - last, cpu, calls: p.calls, triangles: p.triangles });
      last = t;
    };
    return { userAgent: navigator.userAgent, cores: navigator.hardwareConcurrency, gpu: extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : 'not exposed', profile: 'medio', adaptive: false, viewport: [innerWidth,innerHeight], dpr: devicePixelRatio, scenario: '3 customers, 2 curing lots, 1 burning lot, fixed RNG seed 529' };
  });
  await page.waitForTimeout(5000);
  await page.evaluate(() => { window.__profile.collecting = true; });
  console.log('Collecting headless diagnostic for', durationMs, 'ms:', environment.gpu);
  const progress = setInterval(() => console.log('Profiling in progress...'), 30000);
  try { await new Promise(r => setTimeout(r, durationMs)); } finally { clearInterval(progress); }
  const raw = await page.evaluate(() => { window.__profile.collecting = false; return { samples: window.__profile.samples, heap: performance.memory?.usedJSHeapSize ?? null, particles: window.__atelie.granular.particles.length }; });
  const percentile = (key, p) => { const values = raw.samples.map(s => s[key]).sort((a,b) => a-b); return values[Math.min(values.length - 1, Math.floor(values.length * p))] ?? null; };
  const report = { project: root, startedAt, completedAt: new Date().toISOString(), browser: browser.version(), platform: process.platform, durationMs, warmupMs: 5000, environment, samples: raw.samples.length, renderedFrameIntervalMs: { p50: percentile('interval',.5), p95: percentile('interval',.95) }, cpuSubmissionMs: { p50: percentile('cpu',.5), p95: percentile('cpu',.95) }, rafCallbackCpuMs: { p50: percentile('frameCpu',.5), p95: percentile('frameCpu',.95) }, webglCallsPerFrame: { p50: percentile('calls',.5), p95: percentile('calls',.95) }, submittedTrianglesPerFrame: { p50: percentile('triangles',.5), p95: percentile('triangles',.95) }, heapBytes: raw.heap, particles: raw.particles, errors, limits: 'Headless local only; includes WebGL shadow passes; CPU submission excludes procedural generation and is not GPU execution time. rAF callback adds the procedural work, but excludes independent timer callbacks. Not physical mobile certification.' };
  await mkdir(path.dirname(output), { recursive: true }); await writeFile(output, JSON.stringify(report,null,2)+'\n'); console.log(JSON.stringify(report));
  if (errors.length || !raw.samples.length) process.exitCode = 1;
} finally { await browser?.close(); await dev.close(); }
