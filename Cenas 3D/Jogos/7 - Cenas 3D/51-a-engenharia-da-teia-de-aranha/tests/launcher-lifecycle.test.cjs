const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../../../../..');
const port = Number(process.env.TEIA_TEST_PORT || 5187);
const browserPath = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const buildDir = process.env.TEIA_BUILD_DIR || 'dist';
const route = `/Cenas%203D/Jogos/7%20-%20Cenas%203D/51-a-engenharia-da-teia-de-aranha/${buildDir}/index.html`;

test('launcher controla pausa e reset sem perder pausa manual', { timeout: 90000 }, async () => {
  const server = spawn(process.execPath, ['Launcher/server.mjs', '--port', String(port), '--no-prebuild'], { cwd: root, stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let n = 0; n < 80; n++) {
      try { await fetch(`http://127.0.0.1:${port}/api/apps`); ready = true; break; }
      catch { await new Promise(resolve => setTimeout(resolve, 250)); }
    }
    assert.ok(ready, 'launcher iniciou');
    browser = await chromium.launch({ executablePath: browserPath, headless: true, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => { window.__SANGI_PAUSED__ = true; });
    const response = await page.goto(`http://127.0.0.1:${port}${route}`, { waitUntil: 'domcontentloaded' });
    assert.equal(response.status(), 200);
    const paused = page.locator('button[aria-label^="Retomar simulação"]');
    const running = page.locator('button[aria-label^="Pausar simulação"]');
    await paused.waitFor({ timeout: 60000 }); // pausa pré-existente ao carregar
    const send = event => page.evaluate(name => window.dispatchEvent(new Event(name)), event);
    await send('sangi:resume'); await running.waitFor();
    await send('sangi:pause'); await paused.waitFor();
    await send('sangi:resume'); await running.waitFor();
    await running.click(); await paused.waitFor(); // pausa do usuário
    await send('sangi:pause'); await send('sangi:resume'); await paused.waitFor();
    await send('sangi:reset'); await running.waitFor();
    const wind = page.locator('#web-wind-slider');
    await wind.fill('0.8'); assert.equal(await wind.inputValue(), '0.8');
    await send('sangi:reset'); assert.equal(await wind.inputValue(), '0.24');
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.kill();
  }
});
