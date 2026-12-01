// test/jogo.test.mjs — teste ponta a ponta (navegador real) de O Correio dos Bichinhos.
// Execução: node --test "Ambientes 3D/Jogos/1 - Jogos HTML/correio-dos-bichinhos/test/jogo.test.mjs"
//
// Requisitos: Node 18+, navegador Chromium do Playwright já disponível no workspace
// (o repositório resolve o Playwright em Sistema/test/lib/playwright-resolver.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

import { launchBrowser } from '../../../../Sistema/test/lib/playwright-resolver.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..');
const PORTA = 5391;
const URL_JOGO = `http://127.0.0.1:${PORTA}/Ambientes%203D/Jogos/1%20-%20Jogos%20HTML/correio-dos-bichinhos/index.html`;

async function subirServidor() {
  const servidor = spawn(process.execPath, ['Launcher/server.mjs', '--port', String(PORTA), '--no-prebuild'], {
    cwd: RAIZ,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Servidor do launcher não respondeu')), 30000);
    servidor.stdout.on('data', (dado) => {
      if (String(dado).includes('http://')) { clearTimeout(timer); resolve(); }
    });
    servidor.on('exit', (codigo) => reject(new Error(`Servidor saiu (${codigo})`)));
  });
  return servidor;
}

test('jogo abre, entrega, erra sem punir e reinicia sem corromper estado', { timeout: 240000 }, async (t) => {
  const servidor = await subirServidor();
  const { browser } = await launchBrowser({ gpu: 'swiftshader', headless: true });
  t.after(async () => {
    await browser.close();
    servidor.kill();
  });

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => {
    localStorage.setItem('correio-dos-bichinhos:preferencias:v1', JSON.stringify({
      nivel: 2, modo: 'iniciante', silencioso: true, volume: 0, qualidade: 'leve',
    }));
  });
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(String(e.message)));

  await page.goto(URL_JOGO, { waitUntil: 'load' });
  await page.waitForSelector('#cartoes .envelope');
  await page.waitForTimeout(2500);

  assert.equal(await page.locator('#palco canvas').count(), 1, 'o canvas 3D deve existir');
  assert.ok((await page.locator('#cartoes .envelope').count()) >= 3, 'os envelopes devem aparecer');
  assert.ok((await page.locator('#pedido-texto').textContent()).length > 5, 'o pedido deve ser descrito em texto');

  const pedido = await page.evaluate(() => window.__correio.pedido());
  assert.ok(pedido?.destinatarioId, 'o estado deve expor o pedido atual');

  // casa errada: sem penalidade e sem entrega
  const idErrado = await page.evaluate((simbolo) => {
    const todos = ['bia', 'tico', 'pipo', 'nut', 'tatu', 'raposia'];
    const certo = window.__correio.caixaPorSimbolo(simbolo);
    return todos.find((id) => id !== certo);
  }, pedido.simboloId);
  await page.locator(`[data-envelope="envelope-${pedido.destinatarioId}"]`).click();
  await page.waitForTimeout(300);
  const telaErrada = await page.evaluate((id) => window.__correio.telaDe(id), idErrado);
  await page.mouse.click(telaErrada.x, telaErrada.y);
  await page.waitForTimeout(700);
  assert.equal(await page.evaluate(() => window.__correio.estado().entregas.length), 0, 'casa errada não pode gerar entrega');
  assert.match(await page.locator('#status').textContent(), /outra família|erro|ops/i);

  // casa certa: o carrinho viaja e a entrega acontece
  const idCerto = await page.evaluate((simbolo) => window.__correio.caixaPorSimbolo(simbolo), pedido.simboloId);
  const telaCerta = await page.evaluate((id) => window.__correio.telaDe(id), idCerto);
  await page.mouse.click(telaCerta.x, telaCerta.y);
  await page.waitForFunction(() => window.__correio.estado().entregas.length === 1, null, { timeout: 40000 });
  assert.equal(await page.evaluate(() => window.__correio.estado().entregas.length), 1);

  // pausa e reinício
  await page.locator('#btn-pausa').click();
  await page.waitForTimeout(300);
  assert.ok(await page.locator('#pausa').evaluate((e) => e.classList.contains('aberta')), 'a pausa deve abrir');
  await page.locator('#btn-reiniciar').click();
  await page.waitForTimeout(500);
  const depois = await page.evaluate(() => window.__correio.estado());
  assert.equal(depois.entregas.length, 0, 'reiniciar deve zerar as entregas');
  assert.equal(depois.fase, 'pedido', 'reiniciar deve voltar ao pedido');

  assert.deepEqual(erros, [], `erros de página: ${erros.join(' | ')}`);
  await ctx.close();
});

test('sem WebGL o jogo oferece um modo simplificado jogável', { timeout: 240000 }, async (t) => {
  const servidor = await subirServidor();
  const { browser } = await launchBrowser({ gpu: 'swiftshader', headless: true });
  t.after(async () => {
    await browser.close();
    servidor.kill();
  });

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => {
    localStorage.setItem('correio-dos-bichinhos:preferencias:v1', JSON.stringify({
      nivel: 2, modo: 'iniciante', silencioso: true, volume: 0,
    }));
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (tipo, ...resto) {
      if (String(tipo).toLowerCase().includes('webgl')) return null;
      return original.call(this, tipo, ...resto);
    };
  });
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(String(e.message)));

  await page.goto(URL_JOGO, { waitUntil: 'load' });
  await page.waitForSelector('#cartoes .envelope');
  await page.waitForTimeout(1500);
  assert.ok(await page.locator('#erro-webgl').evaluate((e) => e.classList.contains('aberta')), 'a falha de WebGL deve ser avisada');

  await page.locator('#btn-sem-3d').click();
  await page.waitForTimeout(300);
  const pedido = await page.evaluate(() => window.__correio.pedido());
  await page.locator(`[data-envelope="envelope-${pedido.destinatarioId}"]`).click();
  await page.waitForTimeout(400);
  assert.ok((await page.locator('#rota-lista button').count()) >= 3, 'o modo simplificado lista as casas');
  await page.locator(`#rota-lista button:text-is("${pedido.nome}")`).click();
  await page.waitForFunction(() => window.__correio.estado().entregas.length === 1, null, { timeout: 20000 });
  assert.deepEqual(erros, [], `erros de página: ${erros.join(' | ')}`);
  await ctx.close();
});

test('modo avançado: organiza três encomendas e percorre a rota', { timeout: 240000 }, async (t) => {
  const servidor = await subirServidor();
  const { browser } = await launchBrowser({ gpu: 'swiftshader', headless: true });
  t.after(async () => {
    await browser.close();
    servidor.kill();
  });

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => {
    localStorage.setItem('correio-dos-bichinhos:preferencias:v1', JSON.stringify({
      nivel: 3, modo: 'avancado', silencioso: true, volume: 0, qualidade: 'leve',
    }));
  });
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(String(e.message)));

  await page.goto(URL_JOGO, { waitUntil: 'load' });
  await page.waitForSelector('#cartoes .envelope');
  await page.waitForTimeout(2000);

  const pedidos = await page.evaluate(() => window.__correio.estado().pedidos);
  assert.equal(pedidos.length, 3, 'o modo avançado prepara três paradas');

  for (const pedido of pedidos) {
    await page.locator(`[data-envelope="${pedido.envelopeId}"]`).click();
    await page.waitForTimeout(250);
  }
  assert.equal(await page.evaluate(() => window.__correio.estado().fase), 'pronto', 'as três encomendas devem ficar prontas');
  await page.locator('#btn-sair-rota').click();

  await page.waitForFunction(() => window.__correio.estado().entregas.length >= 1, null, { timeout: 40000 });
  await page.waitForFunction(() => window.__correio.estado().concluida === true, null, { timeout: 90000 });

  const estado = await page.evaluate(() => window.__correio.estado());
  assert.equal(estado.entregas.length, 3, 'as três entregas da rota devem acontecer');
  assert.deepEqual(
    estado.entregas.map((e) => e.mailboxId),
    pedidos.map((p) => p.destinatarioId),
    'a rota deve respeitar a ordem do pedido',
  );
  assert.deepEqual(erros, [], `erros de página: ${erros.join(' | ')}`);
  await ctx.close();
});
