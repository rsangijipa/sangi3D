// browser.mjs — teste de integração com Playwright: abre a cena real, exercita a
// interação principal, captura evidências em desktop e celular e gera a capa 16:9.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCENE_DIR = path.resolve(HERE, '..');
const ROOT = path.resolve(SCENE_DIR, '..', '..', '..');
const SHOTS = path.join(SCENE_DIR, 'capturas');
const PORT = Number(process.env.SANGI_SCENE_PORT || 5199);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
};

function startServer() {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent((req.url || '/').split('?')[0]);
    const target = path.join(ROOT, url.replace(/^\/+/, ''));
    if (!target.startsWith(ROOT)) {
      res.writeHead(403).end('fora da raiz');
      return;
    }
    fs.stat(target, (error, stat) => {
      if (error) {
        res.writeHead(404).end('não encontrado');
        return;
      }
      const file = stat.isDirectory() ? path.join(target, 'index.html') : target;
      fs.readFile(file, (readError, data) => {
        if (readError) {
          res.writeHead(404).end('não encontrado');
          return;
        }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream' });
        res.end(data);
      });
    });
  });
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

const results = [];
const check = (name, condition, detail = '') => {
  results.push({ name, ok: Boolean(condition), detail });
  console.log(`${condition ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function run() {
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = await startServer();
  const browser = await chromium.launch({
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
  });
  const errors = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(`console: ${message.text()}`);
    });

    const url = `http://127.0.0.1:${PORT}/Jogos/7%20-%20Cenas%203D/parede-da-lagartixa/index.html`;
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__PAREDE_LAGARTIXA__?.view?.frame > 5, null, { timeout: 30000 });

    const failed = await page.locator('#failure').isVisible();
    check('a cena 3D inicializa sem cair no modo simplificado', !failed);

    const canvasSize = await page.locator('#scene').evaluate((canvas) => ({
      width: canvas.clientWidth,
      height: canvas.clientHeight,
    }));
    check('o canvas ocupa a maior parte da tela', canvasSize.width > 1200 && canvasSize.height > 700, JSON.stringify(canvasSize));

    const painted = await page.locator('#scene').evaluate((canvas) => {
      const probe = document.createElement('canvas');
      probe.width = 64;
      probe.height = 36;
      const ctx = probe.getContext('2d');
      ctx.drawImage(canvas, 0, 0, 64, 36);
      const data = ctx.getImageData(0, 0, 64, 36).data;
      let min = 255;
      let max = 0;
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) {
        const value = (data[i] + data[i + 1] + data[i + 2]) / 3;
        min = Math.min(min, value);
        max = Math.max(max, value);
        sum += value;
      }
      return { min, max, mean: sum / (data.length / 4) };
    });
    check('a cena renderiza conteúdo', painted.max - painted.min > 25 && painted.mean > 12, JSON.stringify(painted));

    // Primeira interação: marcar destino na parede, usando um ponto de parede projetado.
    const box = await page.locator('#scene').boundingBox();
    const wallPoint = await page.evaluate(() => {
      const app = window.__PAREDE_LAGARTIXA__;
      const view = app.view;
      const body = app.gecko.body;
      const vector = new view.camera.position.constructor(body[0] - 0.55, body[1], 0);
      vector.project(view.camera);
      const rect = document.getElementById('scene').getBoundingClientRect();
      return {
        x: rect.left + (vector.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-vector.y * 0.5 + 0.5) * rect.height,
      };
    });
    await page.mouse.click(wallPoint.x, wallPoint.y);
    await page.waitForTimeout(300);
    const goal = await page.evaluate(() => window.__PAREDE_LAGARTIXA__.gecko.goal);
    check('a primeira interação define um destino', Array.isArray(goal), JSON.stringify(goal));

    await page.waitForTimeout(1500);
    const moved = await page.evaluate(() => window.__PAREDE_LAGARTIXA__.gecko.distance);
    check('a lagartixa percorre a superfície', moved > 0.05, `distância ${moved.toFixed(3)} m`);

    // Troca de textura.
    await page.locator('.material[data-material="smooth"]').click();
    const material = await page.evaluate(() => window.__PAREDE_LAGARTIXA__.world.materialFor('parede'));
    check('a troca de textura altera o mundo', material === 'smooth', material);

    await page.locator('.material[data-material="plaster"]').click();

    // Plataforma virtual.
    await page.locator('.tool[data-tool="pad"]').click();
    await page.mouse.click(box.x + box.width * 0.62, box.y + box.height * 0.24);
    await page.waitForTimeout(200);
    const pads = await page.evaluate(() => window.__PAREDE_LAGARTIXA__.world.pads.length);
    check('a plataforma virtual é criada', pads >= 1, `${pads} apoio(s)`);

    // Zona inadequada e rota alternativa.
    await page.locator('.tool[data-tool="zone"]').click();
    await page.mouse.click(box.x + box.width * 0.45, box.y + box.height * 0.5);
    await page.waitForTimeout(200);
    const zones = await page.evaluate(() => window.__PAREDE_LAGARTIXA__.world.zones.length);
    check('a zona inadequada é registrada', zones >= 1, `${zones} zona(s)`);

    await page.locator('.tool[data-tool="walk"]').click();

    // Visualização de forças e lupa.
    await page.locator('#forces').check();
    await page.locator('#macro').click();
    await page.waitForTimeout(400);
    const forces = await page.evaluate(() => window.__PAREDE_LAGARTIXA__.view.showForces);
    check('as forças podem ser exibidas no mundo', forces === true);

    // Pausa e retomada.
    await page.locator('#pause').click();
    await page.waitForTimeout(200);
    const paused = await page.evaluate(() => window.__PAREDE_LAGARTIXA__.paused);
    check('a pausa congela a sessão', paused === true);
    await page.locator('#resume').click();
    await page.waitForTimeout(200);
    const resumed = await page.evaluate(() => window.__PAREDE_LAGARTIXA__.paused);
    check('a retomada devolve o controle', resumed === false);

    // Reinício sem corromper o estado.
    await page.locator('#pause').click();
    await page.locator('#restart').click();
    await page.waitForTimeout(300);
    const afterReset = await page.evaluate(() => ({
      distance: window.__PAREDE_LAGARTIXA__.gecko.distance,
      stage: window.__PAREDE_LAGARTIXA__.gecko.stage,
    }));
    check('o reinício limpa o deslocamento', afterReset.distance < 0.05, JSON.stringify(afterReset));

    // Teclado: forces shortcut and goal nudge.
    await page.locator('#scene').focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(150);
    const keyboardGoal = await page.evaluate(() => window.__PAREDE_LAGARTIXA__.gecko.goal);
    check('o teclado desloca o destino', Array.isArray(keyboardGoal));

    await page.waitForTimeout(800);
    await page.locator('#macro').click();
    await page.screenshot({ path: path.join(SHOTS, 'shot-desktop.png') });
    await page.locator('#scene').screenshot({ path: path.join(SHOTS, 'cena-desktop.png') });

    // Capa 16:9 a partir da cena real, sem interface e sem apoios de teste.
    await page.evaluate(() => {
      const app = window.__PAREDE_LAGARTIXA__;
      app.world.pads = [];
      app.world.zones = [];
      app.syncWorld();
      app.view.zoom = 0.78;
      app.view.orbit.yaw = 0.7;
      app.view.orbit.pitch = 0.04;
      document.getElementById('app').classList.add('captura');
    });
    await page.waitForTimeout(1600);
    await page.locator('#scene').screenshot({ path: path.join(SCENE_DIR, 'miniatura.png') });
    await page.locator('#scene').screenshot({ path: path.join(SHOTS, 'cena-capa.png') });
    await page.evaluate(() => document.getElementById('app').classList.remove('captura'));

    // Perfil mobile.
    const mobile = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const mobilePage = await mobile.newPage();
    mobilePage.on('pageerror', (error) => errors.push(`mobile pageerror: ${error.message}`));
    mobilePage.on('console', (message) => {
      if (message.type() === 'error') errors.push(`mobile console: ${message.text()}`);
    });
    await mobilePage.goto(url, { waitUntil: 'load' });
    await mobilePage.waitForFunction(() => window.__PAREDE_LAGARTIXA__?.view?.frame > 5, null, { timeout: 30000 });
    const touchTargets = await mobilePage.evaluate(() => {
      const buttons = [...document.querySelectorAll('button')].filter((button) => button.offsetParent !== null);
      const small = buttons.filter((button) => button.getBoundingClientRect().height < 44).map((button) => button.id || button.textContent.trim());
      return { count: buttons.length, small };
    });
    check('os botões visíveis têm pelo menos 44 px', touchTargets.small.length === 0, JSON.stringify(touchTargets.small));
    await mobilePage.screenshot({ path: path.join(SHOTS, 'shot-mobile.png') });
    await mobile.close();

    check('nenhum erro de console ou de página', errors.length === 0, errors.slice(0, 4).join(' | '));
  } finally {
    await browser.close();
    server.close();
  }

  const failedCount = results.filter((result) => !result.ok).length;
  console.log(`\n${results.length - failedCount}/${results.length} verificações passaram.`);
  if (failedCount > 0) process.exit(1);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
