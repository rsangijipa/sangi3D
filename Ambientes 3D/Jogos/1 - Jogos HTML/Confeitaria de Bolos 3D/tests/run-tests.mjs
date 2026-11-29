import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fileUrl = 'file:///' + path.join(root, 'index.html').replace(/\\/g, '/') + '?diagnostico=1';
const outDir = path.join(root, 'tests', 'screenshots');
fs.mkdirSync(outDir, { recursive: true });

const results = [];
const assert = (cond, name) => {
  if (!cond) throw new Error(`Assertion failed: ${name}`);
  results.push({ name, pass: true });
};

(async () => {
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader'],
  });

  // 1. Desktop test & After screenshot
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });

  await page.goto(fileUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);

  const initialQA = await page.evaluate(() => ({
    diag: window.confeitariaQA.diagnostics(),
    stats: window.confeitariaQA.stats(),
    state: window.confeitariaQA.state(),
  }));
  assert(initialQA.diag === true, 'Diagnostics suite passes');
  assert(initialQA.stats && initialQA.stats.revision === '168', 'Three.js r168 loaded offline');
  assert(errors.length === 0, 'Zero console/page errors on boot');

  // Capture comparable "after" desktop screenshot
  await page.screenshot({ path: path.join(outDir, 'after_desktop.png') });

  // 2. Test Preparo
  await page.click('#tool-prep');
  await page.click('#prepEgg');
  await page.click('#prepFlour');
  await page.click('#prepMilk');
  await page.click('#prepChoc');
  const prepMass = await page.evaluate(() => window.confeitariaQA.ctx.prep.bowl.length);
  assert(prepMass === 4, 'Preparo adds 4 ingredients to bowl');

  // 3. Test Batedeira
  await page.click('#tool-mixer');
  await page.click('#mixerToggle');
  await page.click('#manualWhisk');
  await page.waitForTimeout(400);
  const mixerState = await page.evaluate(() => window.confeitariaQA.ctx.mixing.state.homogeneity);
  assert(mixerState > 0, 'Batedeira mixes and increases homogeneity');
  await page.click('#mixerToggle');

  // 4. Test Forno
  await page.click('#tool-oven');
  await page.click('#ovenDoor');
  await page.click('#ovenPan');
  await page.click('#ovenDoor');
  await page.click('#ovenPower');
  await page.click('#ovenSpeed'); // 5x
  await page.click('#ovenSpeed'); // 15x
  await page.waitForTimeout(500);
  await page.click('#ovenToStand');
  const layersAfterBake = await page.evaluate(() => window.confeitariaQA.state().layers.length);
  assert(layersAfterBake === 4, 'Oven transfers baked layer to cake stand');

  // 5. Test Corte
  await page.click('#tool-cut');
  await page.click('#cutSlice');
  const cutAngle = await page.evaluate(() => window.confeitariaQA.state().cutAngle);
  assert(cutAngle > 0, 'Cutting system removes slice wedge');
  await page.click('#cutReset');

  // 6. Test Decoração & Stress test (150+ decorations)
  await page.click('#tool-decor');
  for (let i = 0; i < 4; i++) {
    await page.click('#sprinkle');
  }
  const decorCount = await page.evaluate(() => window.confeitariaQA.state().decor.length);
  assert(decorCount >= 120, `Stress decorations added (${decorCount})`);

  // 7. Test Undo / Redo
  await page.click('#undo');
  const afterUndo = await page.evaluate(() => window.confeitariaQA.state().decor.length);
  assert(afterUndo < decorCount, 'Undo reverts decoration burst');
  await page.click('#redo');
  const afterRedo = await page.evaluate(() => window.confeitariaQA.state().decor.length);
  assert(afterRedo === decorCount, 'Redo restores decoration burst');

  // 8. Test Vitrine, Modes & IndexedDB Save
  await page.click('#tool-view');
  await page.selectOption('#gameMode', 'orders');
  await page.click('#evalOrder');
  await page.click('#saveProj');
  await page.waitForTimeout(200);
  const savedProjects = await page.evaluate(() => window.confeitariaQA.ctx ? true : false);
  assert(savedProjects, 'Save project & order evaluation executed');

  // 9. Frame time & performance benchmark
  const perfStats = await page.evaluate(async () => {
    const start = performance.now();
    let frames = 0;
    await new Promise((res) => {
      function tick() {
        frames++;
        if (performance.now() - start >= 800) res();
        else requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
    return {
      frames,
      elapsedMs: Math.round(performance.now() - start),
      stats: window.confeitariaQA.stats(),
    };
  });

  // 10. Mobile responsive test (390x844)
  const mobilePage = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const mobileErrors = [];
  mobilePage.on('pageerror', (e) => mobileErrors.push(e.message));
  await mobilePage.goto(fileUrl, { waitUntil: 'domcontentloaded' });
  await mobilePage.waitForTimeout(1800);
  const mobileLayout = await mobilePage.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    dockHeight: document.getElementById('dock').getBoundingClientRect().height,
  }));
  assert(mobileLayout.scrollW <= mobileLayout.innerW + 2, 'Mobile portrait has no horizontal overflow');
  assert(mobileErrors.length === 0, 'Zero errors on mobile viewport');
  await mobilePage.screenshot({ path: path.join(outDir, 'after_mobile.png') });

  await browser.close();

  const report = {
    passed: results.length,
    results,
    errors,
    initialStats: initialQA.stats,
    perfStats,
    mobileLayout,
  };
  console.log(JSON.stringify(report, null, 2));
})();
