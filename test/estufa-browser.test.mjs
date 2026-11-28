import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(new URL('../03_Colecoes/Expressao_e_Desenvolvimento/07-sala-das-cadeiras-possiveis/package.json', import.meta.url));
const { chromium } = require('playwright');

const port = 5299;
const base = `http://127.0.0.1:${port}`;
const url = `${base}/01_Jogos_HTML/estufa-das-borboletas/estufa-das-borboletas.html`;
const captureDir = resolve(root, '01_Jogos_HTML/estufa-das-borboletas/screenshots');

const server = spawn(process.execPath, ['launcher/server.mjs', '--port', String(port), '--no-prebuild'], { cwd: root });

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
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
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
  await page.waitForFunction(() => window.sangiDraws > 0, null, { timeout: 15000 });
  await delay(1200);

  // Screenshot 1: Vista geral desktop
  await page.screenshot({ path: resolve(captureDir, '01-estufa-desktop.png') });

  // Testa autodiagnóstico via window.estufa
  const diag = await page.evaluate(() => window.estufa.diagnose());
  assert.ok(diag.includes('aprovadas'), `Diagnóstico falhou: ${diag}`);

  // Testa ferramenta de plantio e avanço de tempo
  await page.locator('button[data-tool="plant"]').click();
  await page.locator('button[data-slot="5"]').click();
  await page.locator('#doPlant').click();

  await page.locator('button[data-tool="time"]').click();
  const dayBefore = await page.evaluate(() => window.estufa.state.day);
  await page.locator('#advance').click();
  const dayAfter = await page.evaluate(() => window.estufa.state.day);
  assert.ok(dayAfter >= dayBefore + 2.9, 'Avanço de +3 dias deve atualizar simulação');

  // Testa câmera macro + fotografia real
  await page.locator('#cameraMode').selectOption('macro');
  await delay(800);
  await page.locator('button[data-tool="photo"]').click();
  await page.locator('#shutter').click();
  await delay(400);
  await page.screenshot({ path: resolve(captureDir, '02-estufa-macro-foto.png') });

  // Testa Laboratório Científico
  await page.locator('button[data-tool="lab"]').click();
  await delay(300);
  assert.equal(await page.locator('#labModal').isVisible(), true);
  await page.screenshot({ path: resolve(captureDir, '03-estufa-laboratorio.png') });
  await page.locator('#closeLab').click();

  // Coleta métricas reais de renderização
  await page.locator('button[data-tool="menu"]').click();
  const metrics = await page.locator('#metrics').textContent();
  console.log('📊 Métricas Desktop (SwiftShader):', metrics);

  // Testa responsividade mobile (390x844)
  await page.setViewportSize({ width: 390, height: 844 });
  await delay(500);
  await page.screenshot({ path: resolve(captureDir, '04-estufa-mobile.png') });

  assert.deepEqual(errors, [], `Erros encontrados: ${errors.join('; ')}`);
  console.log('✅ Teste E2E no navegador aprovado com 0 erros e 4 capturas geradas!');
} finally {
  if (browser) await browser.close();
  server.kill();
}
