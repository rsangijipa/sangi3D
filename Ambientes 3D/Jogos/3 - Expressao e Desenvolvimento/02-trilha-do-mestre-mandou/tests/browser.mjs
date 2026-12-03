import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../../../../Sistema/test/lib/playwright-resolver.mjs';

const port = Number(process.env.PORT || 5174);
const base = process.env.TRILHA_TEST_URL || `http://127.0.0.1:${port}/`;
const origin = new URL(base).origin;
const project = fileURLToPath(new URL('../', import.meta.url));
const output = process.env.TRILHA_CAPTURES || join(project, 'capturas');
const require = createRequire(import.meta.url);

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let server;
let browser;

async function localPage(options) {
  const page = await browser.newPage(options);
  const external = [];
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (new URL(url).origin === origin) return route.continue();
    external.push(url);
    return route.abort('internetdisconnected');
  });
  const response = await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 60000 });
  assert.equal(response?.status(), 200);
  await page.waitForFunction(() => window.trilhaQA?.stats().drawCalls > 0);
  assert.deepEqual(external, [], 'O jogo deve abrir sem solicitar recursos externos.');
  return { page, errors };
}

try {
  if (!process.env.TRILHA_TEST_URL) {
    const vite = join(dirname(require.resolve('vite/package.json')), 'bin', 'vite.js');
    server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], {
      cwd: project, windowsHide: true, stdio: 'ignore',
    });
  }

  // Aguardar servidor inicializar
  for (let i = 0; i < 40; i++) {
    if (await fetch(base).then(r => r.ok, () => false)) break;
    await wait(200);
  }

  await mkdir(output, { recursive: true });

  const launch = await launchBrowser({ gpu: 'swiftshader' });
  browser = launch.browser;
  console.log('[E2E] Chromium · ' + launch.gpuMode);

  // 1. Teste Desktop Inicial (1920x1080, 16:9 - Mockup 1)
  const { page, errors: desktopErrors } = await localPage({ viewport: { width: 1920, height: 1080 } });

  await wait(1200); // Aguardar compilação de shaders e render PBR

  assert.deepEqual(desktopErrors, []);
  const initialStats = await page.evaluate(() => window.trilhaQA.stats());
  console.log('[E2E] Desktop carregado sem erros. Stats:', initialStats);

  // Captura 1: Desktop Inicial (Mockup 1)
  await page.screenshot({ path: `${output}/desktop-inicial.png` });
  console.log('✓ Captura 1 gerada: capturas/desktop-inicial.png');

  // 2. Teste do Momento de Interação (Mockup 2: Personagem interagindo com o Sino Azul)
  console.log('[E2E] Movendo personagem até o Sino Azul e tocando o sino...');
  await page.evaluate(() => {
    window.trilhaQA.triggerTarget('plataforma_estrela');
    window.trilhaQA.triggerTarget('sino_azul');
  });
  await page.waitForFunction(() => window.trilhaQA.stats().stepIndex === 2);
  await page.getByRole('button', { name: 'Ponto Seguro' }).click();
  assert.equal(await page.evaluate(() => window.trilhaQA.stats().stepIndex), 2);
  await wait(800);

  // Captura 2: Momento de Interação (Mockup 2)
  await page.screenshot({ path: `${output}/desktop-interacao.png` });
  console.log('✓ Captura 2 gerada: capturas/desktop-interacao.png');

  // Troca de marca em tempo real.
  await page.evaluate(() => window.trilhaQA.setPresetMarca('neutro'));
  await wait(200);
  const corPrimariaNeutro = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--cor-primaria').trim());
  assert.equal(corPrimariaNeutro, '#2b3036', 'Cor primária deve atualizar para o preset neutro');

  await page.evaluate(() => window.trilhaQA.setPresetMarca('original'));
  await wait(200);
  const corPrimariaOriginal = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--cor-primaria').trim());
  assert.equal(corPrimariaOriginal, '#365A43', 'Cor primária deve retornar ao original');
  console.log('[E2E] Reskin de marca validado com sucesso');

  // Diagnóstico do render desktop neste ambiente de teste.
  const finalStats = await page.evaluate(() => window.trilhaQA.stats());
  const measurements = {
    drawCalls: finalStats.drawCalls,
    triangles: finalStats.triangles,
    fps: finalStats.fps,
    stableFps: finalStats.stableFps,
    qualidade: finalStats.stableFps < 25 ? 'adaptativa-baixa' : 'alta',
    timestamp: new Date().toISOString()
  };
  await writeFile(`${output}/medicoes.json`, JSON.stringify(measurements, null, 2), 'utf8');
  console.log('[E2E] Medições salvas em capturas/medicoes.json:', measurements);

  assert.deepEqual(desktopErrors, []);
  await page.close();

  const { page: mobile, errors: mobileErrors } = await localPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await mobile.getByRole('button', { name: 'Ponto Seguro' }).tap();
  await mobile.screenshot({ path: join(output, 'celular.png') });
  assert.deepEqual(mobileErrors, []);
  await mobile.close();
  console.log('\n==========================================');
  console.log(' TODOS OS TESTES PASSARAM COM SUCESSO! 🎯 ');
  console.log('==========================================\n');

} catch (err) {
  console.error('[Erro nos Testes E2E]', err);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (server) server.kill();
}
