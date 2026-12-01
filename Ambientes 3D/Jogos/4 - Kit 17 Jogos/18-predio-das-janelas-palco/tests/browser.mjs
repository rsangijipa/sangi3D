/**
 * E2E do Jogo 18 — Prédio das Janelas-Palco.
 *
 * Requisitos: build pronto (`npm run build`) e Playwright instalado.
 * Captura telas reais, verifica console/404 e exercita o ciclo principal.
 *
 * Uso: node tests/browser.mjs
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const PORT = 5198;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const CAPTURAS_DIR = join(process.cwd(), 'capturas');

if (!existsSync(CAPTURAS_DIR)) mkdirSync(CAPTURAS_DIR, { recursive: true });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function startServer() {
  const child = spawn('npx', ['vite', 'preview', '--port', `${PORT}`, '--strictPort', '--host', '127.0.0.1'], {
    shell: true,
    stdio: 'pipe',
  });
  child.stderr.on('data', (d) => console.error(`[vite] ${String(d).trim()}`));
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(BASE_URL);
      if (res.ok) return child;
    } catch {
      /* ainda subindo */
    }
    await wait(300);
  }
  child.kill();
  throw new Error(`Servidor não respondeu em ${BASE_URL}`);
}

const falhas = [];
const checar = (condicao, mensagem) => {
  if (condicao) {
    console.log(`✓ ${mensagem}`);
  } else {
    console.error(`✗ ${mensagem}`);
    falhas.push(mensagem);
  }
};

async function main() {
  if (!existsSync(join(process.cwd(), 'dist', 'index.html'))) {
    throw new Error('dist/index.html ausente — rode `npm run build` antes.');
  }
  const server = await startServer();
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--enable-unsafe-webgpu',
      '--enable-features=Vulkan,UseSkiaRenderer',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
    ],
  });

  try {
    const page = await browser.newPage();
    const erros = [];
    const falhas404 = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('favicon')) erros.push(msg.text());
    });
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('favicon')) falhas404.push(`${res.status()} ${res.url()}`);
    });

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await wait(2500);

    const temWebgpu = await page.evaluate(() => 'gpu' in navigator);
    console.log(`navigator.gpu presente: ${temWebgpu}`);
    if (!temWebgpu) {
      const botao = page.locator('[data-action="usar-webgl2"]');
      if (await botao.count()) {
        console.log('→ opting explícito por WebGL2 (compatibilidade)');
        await botao.click();
        await wait(3000);
      }
    }
    await wait(2000);
    await page.screenshot({ path: join(CAPTURAS_DIR, '01-vista-geral-1366x768.png') });
    console.log('✓ Captured 01-vista-geral-1366x768.png');

    const canvas = page.locator('canvas').first();
    checar((await canvas.count()) > 0, 'canvas 3D presente');

    // Pergunta
    const btnPergunta = page.getByRole('button', { name: /pergunta/i }).first();
    if (await btnPergunta.count()) {
      await btnPergunta.click();
      await wait(900);
      await page.screenshot({ path: join(CAPTURAS_DIR, '02-modo-pergunta-1366x768.png') });
      console.log('✓ Captured 02-modo-pergunta-1366x768.png');
    }

    // Dica e repetição
    const btnDica = page.getByRole('button', { name: /dica/i }).first();
    if (await btnDica.count()) {
      await btnDica.click();
      await wait(600);
      console.log('✓ Botão Dica acionado');
    }
    const btnRepetir = page.getByRole('button', { name: /repetir/i }).first();
    if (await btnRepetir.count()) {
      await btnRepetir.click();
      await wait(400);
      console.log('✓ Botão Repetir acionado');
    }

    // Cortinas
    const btnCortinas = page.getByRole('button', { name: /cortina/i }).first();
    if (await btnCortinas.count()) {
      await btnCortinas.click();
      await wait(1200);
      await page.screenshot({ path: join(CAPTURAS_DIR, '03-cortinas-fechadas-1366x768.png') });
      await btnCortinas.click();
      await wait(1200);
      console.log('✓ Cortinas alternadas');
    }

    // Pausa / reinício
    const btnPausar = page.getByRole('button', { name: /pausar/i }).first();
    if (await btnPausar.count()) {
      await btnPausar.click();
      await wait(700);
      await page.screenshot({ path: join(CAPTURAS_DIR, '04-pausa-1366x768.png') });
      await btnPausar.click();
      await wait(500);
      console.log('✓ Pausa e retomada');
    }
    const btnReiniciar = page.getByRole('button', { name: /reiniciar/i }).first();
    if (await btnReiniciar.count()) {
      await btnReiniciar.click();
      await wait(700);
      console.log('✓ Reinício executado');
    }

    // Ajustes
    const btnAjustes = page.getByRole('button', { name: /ajustes/i }).first();
    if (await btnAjustes.count()) {
      await btnAjustes.click();
      await wait(700);
      await page.screenshot({ path: join(CAPTURAS_DIR, '05-ajustes-1366x768.png') });
      await page.keyboard.press('Escape');
      await wait(400);
      console.log('✓ Painel de ajustes aberto/fechado');
    }

    // Mobile
    await page.setViewportSize({ width: 390, height: 844 });
    await wait(1200);
    await page.screenshot({ path: join(CAPTURAS_DIR, '06-mobile-390x844.png') });
    await page.setViewportSize({ width: 360, height: 640 });
    await wait(1000);
    await page.screenshot({ path: join(CAPTURAS_DIR, '07-mobile-360x640.png') });
    await page.setViewportSize({ width: 844, height: 390 });
    await wait(1000);
    await page.screenshot({ path: join(CAPTURAS_DIR, '08-mobile-844x390.png') });
    console.log('✓ Capturas mobile');

    // Sem rolagem horizontal
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    checar(overflow <= 1, `sem rolagem horizontal (overflow=${overflow}px)`);

    checar(erros.length === 0, `0 erros de console (${erros.length})`);
    checar(falhas404.length === 0, `0 requisições falhas (${falhas404.length})`);
    if (erros.length) console.error(erros.slice(0, 10));
    if (falhas404.length) console.error(falhas404.slice(0, 10));

    console.log(falhas.length === 0 ? '\nE2E: TODAS AS VERIFICAÇÕES PASSARAM' : `\nE2E: ${falhas.length} FALHA(S)`);
    if (falhas.length) process.exitCode = 1;
  } finally {
    await browser.close();
    server.kill();
  }
}

main().catch((err) => {
  console.error('Erro fatal no E2E:', err);
  process.exit(1);
});
