import { fileURLToPath as __f2p } from 'node:url';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from './lib/playwright-resolver.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const directory = '/Jogos/3%20-%20Expressao%20e%20Desenvolvimento/';
const selected = process.argv.slice(2);
const addressProbe = createServer().listen(0, '127.0.0.1');
await once(addressProbe, 'listening');
const port = addressProbe.address().port;
await new Promise((resolve) => addressProbe.close(resolve));
const base = 'http://127.0.0.1:' + port;
const server = spawn(process.execPath, [__f2p(new URL('../../../Launcher/server.mjs', import.meta.url)), '--port', String(port), '--no-prebuild'], {
  cwd: root, stdio: 'ignore',
});
let browser;

try {
  let response;
  for (let attempt = 0; attempt < 80; attempt++) {
    response = await fetch(base + '/api/apps').catch(() => null);
    if (response?.ok) break;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  assert.ok(response?.ok, 'O launcher deve iniciar.');
  const apps = (await response.json()).filter((app) => {
    if (!app.id.startsWith('3-expressao-e-desenvolvimento-')) return false;
    const slug = app.id.replace(/^3-expressao-e-desenvolvimento-/, '');
    return /^(?:0[7-9]|1[0-8])-/.test(slug) && (selected.length === 0 || selected.some((part) => slug.startsWith(part)));
  });
  assert.ok(apps.length > 0, 'Selecione um projeto da coleção entre 07 e 18.');
  ({ browser } = await launchBrowser({ gpu: 'chrome' }));

  for (const app of apps) {
    const slug = app.id.replace(/^3-expressao-e-desenvolvimento-/, '');
    const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
    try {
      await page.goto(base + directory + slug + '/dist/index.html');
      await page.locator('#begin').click();
      await page.locator('#world[data-ready="true"]').waitFor();
      const firstTool = page.locator('#dock button').first();
      await firstTool.focus();
      await page.keyboard.press('Space');
      assert.equal(await page.locator('#pause').getAttribute('aria-pressed'), 'false', 'Espaço numa ferramenta não pausa o jogo.');
      assert.ok(await page.locator('#panel').isVisible(), 'Espaço abre a ferramenta em foco.');
      await page.evaluate(() => {
        document.body.tabIndex = -1;
        document.body.focus();
      });
      await page.keyboard.press('Space');
      assert.equal(await page.locator('#pause').getAttribute('aria-pressed'), 'true', 'O atalho ainda pausa fora dos controles.');
      console.log('OK teclado · ' + slug);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser?.close();
  server.kill();
}
