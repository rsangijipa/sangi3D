const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '../../..');
const scenePath = 'Ambientes 3D/Jogos/5 - Sangi3D 15 Experiencias/05-trem-sem-destino/index.html';
const url = 'http://127.0.0.1:8000/' + scenePath.split('/').map(encodeURIComponent).join('/');
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const errors = [];

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: chrome,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  try {
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
    assert.equal(response.status(), 200, 'scene HTML loads');
    await page.waitForFunction(() => document.documentElement.dataset.ready === 'true', null, { timeout: 60000 });
    await page.waitForTimeout(1200);
    const metrics = await page.evaluate(() => ({
      revision: window.__trem?.renderer?.capabilities ? window.__trem.scene.background?.getHexString?.() || 'scene-ready' : 'missing',
      calls: window.renderer?.info.render.calls || 0,
      triangles: window.renderer?.info.render.triangles || 0,
      geometries: window.renderer?.info.memory.geometries || 0,
      pixelSize: [window.renderer?.domElement.width, window.renderer?.domElement.height],
      ready: window.__trem?.state.ready,
    }));
    assert.ok(metrics.calls > 0, 'renderer drew frames');
    assert.ok(metrics.pixelSize[0] > 0 && metrics.pixelSize[1] > 0, 'canvas has a real drawing buffer');
    await page.evaluate(() => {
      document.querySelectorAll('.hud-top,.readout,.context,.panel,.sheet-toggle,.welcome,.crosshair,.vignette-ui,.toast,.joystick').forEach((node) => { node.style.visibility = 'hidden'; });
    });
    await page.screenshot({ path: path.join(__dirname, 'captura-desktop.png') });
    await page.evaluate(() => document.querySelectorAll('.hud-top,.readout,.context,.panel,.sheet-toggle,.welcome,.crosshair,.vignette-ui,.toast,.joystick').forEach((node) => { node.style.visibility = ''; }));

    await page.locator('#curtainBtn').click();
    const curtainTarget = await page.evaluate(() => window.__trem.state.curtainTarget[0]);
    assert.equal(curtainTarget, 1, 'curtains toggle to closed');
    await page.locator('[data-weather="1"]').click();
    assert.equal(await page.evaluate(() => window.__trem.state.weather), 1, 'rain mode updates scene state');
    await page.locator('#cupBtn').click();
    await page.locator('#pourBtn').click();
    await page.waitForFunction(() => window.__trem.state.tea === 2, null, { timeout: 20000 });
    assert.equal(await page.evaluate(() => window.__trem.state.tea), 2, 'tea service reaches the steam state');
    assert.equal(await page.locator('#teaMeter').evaluate((meter) => meter.value), 100, 'tea fill reaches the capped volume');
    await page.locator('#readBtn').click();
    assert.equal(await page.locator('#book').isVisible(), true, 'book opens');
    await page.locator('#bookNext').click();
    assert.equal(await page.locator('#bookNum').textContent(), '2/4', 'book pagination advances');
    await page.locator('#bookClose').click();
    await page.locator('#route').selectOption('1');
    assert.equal(await page.evaluate(() => window.__trem.state.pendingRoute), 1, 'route change requests a tunnel transition');
    await page.locator('#reset').click();
    await page.locator('#pause').click();
    const pausedAt = await page.evaluate(() => window.__trem.state.s);
    await page.waitForTimeout(220);
    const pausedAfter = await page.evaluate(() => window.__trem.state.s);
    assert.equal(pausedAfter, pausedAt, 'pause halts train displacement');
    await page.locator('#pause').click();

    const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const mobile = await mobileContext.newPage();
    mobile.on('pageerror', (error) => errors.push(`mobile: ${error.message}`));
    await mobile.goto(url, { waitUntil: 'domcontentloaded' });
    await mobile.waitForFunction(() => document.documentElement.dataset.ready === 'true', null, { timeout: 60000 });
    await mobile.waitForTimeout(600);
    await mobile.screenshot({ path: path.join(__dirname, 'captura-mobile.png') });
    const mobileState = await mobile.evaluate(() => ({ canvas: [window.renderer.domElement.width, window.renderer.domElement.height], joy: getComputedStyle(document.querySelector('#joy')).display }));
    assert.ok(mobileState.canvas[0] > 0 && mobileState.canvas[1] > 0, 'mobile canvas has a drawing buffer');
    await mobileContext.close();
    assert.deepEqual(errors, [], 'browser reports no JavaScript or console errors');
    console.log(JSON.stringify({ desktop: metrics, mobile: mobileState, checks: ['render', 'curtains', 'weather', 'tea', 'book', 'route', 'pause'], errors }, null, 2));
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
