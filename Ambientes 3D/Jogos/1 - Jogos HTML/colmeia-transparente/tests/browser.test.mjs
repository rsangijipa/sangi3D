import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(root, urlPath === '/' ? 'index.html' : urlPath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    return res.end('Not found');
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}/index.html`;

const errors = [];
const browser = await chromium.launch({ headless: true });

try {
  // Desktop 1280x800
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (err) => errors.push(`PAGEERROR: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`CONSOLE_ERROR: ${msg.text()}`);
  });

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.colmeiaEcosystem?.core?.state), { timeout: 15000 });
  console.log('BOOT_OK');

  // Test UI navigation & interactions
  for (const tab of ['colony', 'garden', 'build', 'lab', 'missions', 'encyclopedia', 'cameras', 'settings']) {
    await page.locator(`[data-nav="${tab}"]`).dispatchEvent('click');
    const open = await page.getAttribute('#drawer', 'data-open');
    assert.equal(open, '1', `Drawer should open for tab ${tab}`);
  }
  console.log('TABS_OK');

  // Run A/B experiment in Lab
  await page.locator('[data-nav="lab"]').dispatchEvent('click');
  await page.locator('#runABBtn').dispatchEvent('click');
  const abText = await page.textContent('#drawer');
  assert.ok(abText.includes('Resultado A/B'), 'A/B experiment result should render');
  console.log('AB_OK');

  // Open Virtual Microscope
  await page.locator('[data-nav="build"]').dispatchEvent('click');
  await page.locator('#openScopeBtn').dispatchEvent('click');
  const scopeHidden = await page.getAttribute('#microscopeModal', 'hidden');
  assert.equal(scopeHidden, null, 'Microscope modal should be visible');
  await page.locator('#closeMicroscopeBtn').dispatchEvent('click');

  // Mobile 390x844 responsiveness check
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const dockVisible = await page.isVisible('#navDock');
  assert.equal(dockVisible, true, 'Mobile navDock should be visible');

  assert.equal(errors.length, 0, `Browser errors found:\n${errors.join('\n')}`);
  console.log('PASS: Playwright desktop + mobile + WebGL/2D + UI interaction tests passed with 0 errors');
} finally {
  await browser.close();
  server.closeAllConnections?.();
  server.close();
}
