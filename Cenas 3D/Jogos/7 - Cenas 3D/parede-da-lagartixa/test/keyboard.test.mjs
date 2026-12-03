import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
const mime = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css' };
test('atalhos da cena preservam navegador e controles focados', async () => {
  const server = http.createServer(async (req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.resolve(root, '.' + pathname);
    if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    try { const body = await readFile(file); res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }); res.end(body); }
    catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
    browser = await chromium.launch({ ...(existsSync(chrome) ? { executablePath: chrome } : {}), args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] });
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/Cenas%203D/Jogos/7%20-%20Cenas%203D/parede-da-lagartixa/index.html`);
    await page.waitForFunction(() => window.__PAREDE_LAGARTIXA__);
    assert.equal(await page.evaluate(() => window.__PAREDE_LAGARTIXA__.fallback), null, 'WebGL inicializado');
    const result = await page.evaluate(() => {
      const app = window.__PAREDE_LAGARTIXA__;
      let resets = 0, destinations = 0;
      app.startStage = () => { resets++; };
      app.gecko.setGoal = () => { destinations++; };
      const fire = (target, key, options = {}) => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options }));
      fire(document.body, 'r', { ctrlKey: true });
      fire(document.body, 'r', { metaKey: true });
      fire(document.body, 'r', { altKey: true });
      fire(document.querySelector('#settings'), ' ');
      const editor = document.createElement('div');
      editor.contentEditable = 'true';
      document.body.appendChild(editor);
      fire(editor, 'r');
      const before = { resets, destinations };
      fire(document.querySelector('#scene'), 'r');
      fire(document.querySelector('#scene'), ' ');
      return { before, after: { resets, destinations } };
    });
    assert.deepEqual(result.before, { resets: 0, destinations: 0 });
    assert.deepEqual(result.after, { resets: 1, destinations: 1 });
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
});

