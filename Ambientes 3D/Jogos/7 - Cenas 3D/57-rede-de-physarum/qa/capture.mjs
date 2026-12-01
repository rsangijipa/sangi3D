import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '..', 'capturas');
const playwrightPath = path.resolve(here, '..', '..', '..', '..', '..', 'Ambientes 3D', 'Jogos', '3 - Expressao e Desenvolvimento', 'node_modules', 'playwright');
const { chromium } = require(playwrightPath);
const baseUrl = process.env.QA_URL || 'http://127.0.0.1:5180/?qa=1';

const METRICS_FN = () => {
  const src = document.querySelector('#app > canvas');
  if (!src) return null;
  const w = 320;
  const h = Math.max(1, Math.round((320 * src.height) / src.width));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  const hist = new Array(32).fill(0);
  const colors = new Map();
  const luma = new Float64Array(w * h);
  let edge = 0;
  let edges = 0;
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    luma[p] = l;
    hist[Math.min(31, Math.floor(l / 8))]++;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    colors.set(key, (colors.get(key) || 0) + 1);
  }
  const total = w * h;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      const dx = Math.abs(luma[p] - luma[p + 1]);
      const dy = Math.abs(luma[p] - luma[p + w]);
      const d = Math.hypot(dx, dy);
      if (d > 26) edge++;
      edges++;
    }
  }
  let entropy = 0;
  for (const count of hist) {
    if (!count) continue;
    const p = count / total;
    entropy -= p * Math.log2(p);
  }
  let dominant = 0;
  for (const count of colors.values()) dominant = Math.max(dominant, count);
  const sorted = Array.from(luma).sort((a, b) => a - b);
  const p5 = sorted[Math.floor(total * 0.05)];
  const p95 = sorted[Math.floor(total * 0.95)];
  return {
    colorEntropyBits: Number(entropy.toFixed(3)),
    dominantColorShare: Number((dominant / total).toFixed(3)),
    edgeDensity: Number((edge / edges).toFixed(4)),
    luminanceContrast: Number((p95 - p5).toFixed(1)),
    meanLuma: Number((sorted[Math.floor(total / 2)]).toFixed(1)),
  };
};

async function collect(page) {
  return page.evaluate(() => {
    const api = window.__physarum;
    const info = api.renderer();
    return {
      profile: api.profile,
      stats: api.stats(),
      render: {
        calls: info.render.calls,
        triangles: info.render.triangles,
        lines: info.render.lines,
        points: info.render.points,
      },
      memory: {
        geometries: info.memory.geometries,
        textures: info.memory.textures,
      },
      programs: info.programs ? info.programs.length : undefined,
    };
  });
}

async function shoot(page, name) {
  const file = path.join(outDir, `${name}.png`);
  await page.screenshot({ path: file });
  const metrics = await page.evaluate(METRICS_FN);
  return { name, file: path.relative(path.resolve(here, '..'), file), metrics };
}

async function main() {
  await fs.mkdir(outDir, { recursive: true });
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-lcd-text'],
  });
  const report = { url: baseUrl, captures: [], desktop: {}, mobile: {} };

  const desktop = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await desktop.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.log('[console error]', msg.text());
  });
  page.on('pageerror', (err) => console.log('[page error]', err.message));
  await page.goto(baseUrl, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__physarum && window.__physarum.ready, null, { timeout: 60000 });
  await page.waitForTimeout(1200);

  report.captures.push(await shoot(page, '01-inicial'));

  await page.evaluate(() => window.__physarum.advance(75));
  await page.waitForTimeout(900);
  report.captures.push(await shoot(page, '02-rede-madura'));
  report.desktop = await collect(page);

  await page.evaluate(() => window.__physarum.setFlow(true));
  await page.waitForTimeout(1400);
  report.captures.push(await shoot(page, '03-fluxo-visivel'));

  await page.evaluate(() => window.__physarum.setMacro(true));
  await page.waitForTimeout(2000);
  report.captures.push(await shoot(page, '04-vista-macro'));

  await page.evaluate(() => window.__physarum.setMacro(false));
  await page.waitForTimeout(1600);

  // interação: mover e remover uma fonte de alimento
  const foods = await page.evaluate(() => window.__physarum.foodIds());
  if (foods.length > 0) {
    const food = foods[0];
    await page.evaluate((f) => window.__physarum.moveFood(f.id, f.x + 0.28, f.z - 0.2), food);
    await page.waitForTimeout(1800);
    report.captures.push(await shoot(page, '05-comida-movida'));
    await page.evaluate((f) => window.__physarum.removeFood(f.id), food);
    await page.waitForTimeout(2600);
    report.captures.push(await shoot(page, '06-comida-removida'));
  }

  await page.close();
  await desktop.close();

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });
  const mobilePage = await mobile.newPage();
  mobilePage.on('pageerror', (err) => console.log('[mobile page error]', err.message));
  await mobilePage.goto(baseUrl, { waitUntil: 'load' });
  await mobilePage.waitForFunction(() => window.__physarum && window.__physarum.ready, null, { timeout: 60000 });
  await mobilePage.waitForTimeout(1200);
  report.captures.push(await shoot(mobilePage, '07-mobile-inicial'));
  await mobilePage.evaluate(() => window.__physarum.advance(75));
  await mobilePage.waitForTimeout(900);
  report.captures.push(await shoot(mobilePage, '08-mobile-rede'));
  report.mobile = await collect(mobilePage);
  await mobilePage.close();
  await mobile.close();

  await browser.close();

  const outFile = path.join(outDir, 'relatorio-qa.json');
  await fs.writeFile(outFile, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
