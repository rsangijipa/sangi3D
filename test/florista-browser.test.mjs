import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const port = 5298;
const base = `http://127.0.0.1:${port}`;
const url = `${base}/Jogos/1 - Jogos HTML/bancada-do-florista/bancada-do-florista-3.0.html`;
const captureDir = resolve(root, 'Jogos/1 - Jogos HTML/bancada-do-florista/screenshots');

const server = spawn(process.execPath, ['Sistema/launcher/server.mjs', '--port', String(port), '--no-prebuild'], { cwd: root });

let browser;
try {
  let ready = false;
  for (let i = 0; i < 50 && !ready; i++) {
    ready = await fetch(base).then((r) => r.ok, () => false);
    if (!ready) await delay(100);
  }
  assert.ok(ready, 'Servidor Sangi3D não iniciou');
  await mkdir(captureDir, { recursive: true });

  browser = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });

  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('requestfailed', (req) => errors.push(`requestfailed: ${req.url()}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && /THREE|WebGL|Failed|SyntaxError|ReferenceError/i.test(msg.text())) {
      errors.push(`console.error: ${msg.text()}`);
    }
  });

  // Garante funcionamento 100% offline/local bloqueando origens externas
  await page.route('**/*', (route) => (new URL(route.request().url()).origin === base ? route.continue() : route.abort()));

  await page.addInitScript(() => {
    window.sangiDraws = 0;
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
      const proto = WebGL2RenderingContext.prototype;
      const orig = proto[name];
      proto[name] = function (...args) {
        window.sangiDraws++;
        return orig.apply(this, args);
      };
    }
  });

  await page.goto(url);
  await page.waitForFunction(() => Boolean(window.__florista && window.__florista.metrics().webgl), { timeout: 15000 });
  await delay(300);

  const metrics0 = await page.evaluate(() => ({
    metrics: window.__florista.metrics(),
    draws: window.sangiDraws,
    manifestCount: window.__florista.getWorldManifest().length,
  }));
  assert.ok(metrics0.metrics.webgl, 'WebGL deve estar ativo');
  assert.ok(metrics0.draws > 0, 'Deve haver chamadas de desenho WebGL2');
  assert.ok(metrics0.manifestCount >= 5, 'Manifesto do ateliê deve registrar objetos');

  await page.screenshot({ path: resolve(captureDir, '01-atelie.png') });

  // Adiciona flores individuais e verifica preservação das posições anteriores
  await page.evaluate(() => {
    window.__florista.action('add', 'rosa');
    window.__florista.action('add', 'girassol');
  });
  const posAfter2 = await page.evaluate(() => window.__florista.getEntities()[0].position);
  await page.evaluate(() => {
    window.__florista.action('add', 'ipe');
    window.__florista.action('add', 'eucalipto');
    window.__florista.action('add', 'peonia');
  });
  const posAfter5 = await page.evaluate(() => window.__florista.getEntities()[0].position);
  assert.deepEqual(posAfter5, posAfter2, 'Adicionar novas hastes não pode alterar a posição das já organizadas');

  // Edita estágio da flor selecionada, corta, embrulha, amarra fita e escreve cartão 3D
  await page.evaluate(() => {
    window.__florista.action('setStage', 'semi');
    window.__florista.action('trim');
    window.__florista.render();
  });
  await delay(150);
  await page.screenshot({ path: resolve(captureDir, '02-buque-composto.png') });

  await page.evaluate(() => {
    window.__florista.action('container', 'vidro_transparente');
    window.__florista.action('wrap', 'kraft');
    window.__florista.action('tie', 'verde');
  });
  await page.click('[data-tab="wrap"]');
  await page.fill('#cardTextInput', 'Com carinho, Flor de Ipê');
  await page.click('[data-action="savecard"]');
  await delay(250);
  await page.screenshot({ path: resolve(captureDir, '03-embrulho-cartao.png') });

  // Testa estúdio fotográfico e presets de iluminação
  await page.evaluate(() => {
    window.__florista.action('light', 'golden');
    window.__florista.action('camMode', 'composition');
  });
  await delay(300);
  await page.screenshot({ path: resolve(captureDir, '04-estudio-foto.png') });

  // Testa Undo/Redo
  const countBeforeUndo = await page.evaluate(() => window.__florista.getState().stems.length);
  await page.click('#btnUndo');
  const countAfterUndo = await page.evaluate(() => window.__florista.getState().stems.length);
  assert.equal(countAfterUndo, countBeforeUndo - 1, 'Desfazer deve remover a última haste adicionada');
  await page.click('#btnRedo');
  const countAfterRedo = await page.evaluate(() => window.__florista.getState().stems.length);
  assert.equal(countAfterRedo, countBeforeUndo, 'Refazer deve restaurar a haste');

  // Testa presets de marca (neutro)
  await page.goto(`${url}?marca=neutro`);
  await page.waitForFunction(() => Boolean(window.__florista));
  const brandTitle = await page.textContent('#brandName');
  assert.equal(brandTitle?.trim(), 'Ateliê Botânico');

  assert.deepEqual(errors, [], `Erros encontrados no navegador: ${errors.join('; ')}`);
  const finalMetrics = await page.evaluate(() => window.__florista.metrics());
  console.log('florista-browser.test.mjs: PASSOU!', JSON.stringify({ metrics0, finalMetrics }));
} finally {
  await browser?.close();
  server.kill();
}
