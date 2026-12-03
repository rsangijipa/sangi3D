import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
const { launchBrowser } = await import(pathToFileURL(path.join(root, 'Ambientes 3D/Sistema/test/lib/playwright-resolver.mjs')));
const { browser } = await launchBrowser();
try {
  const page = await browser.newPage();
  await page.setContent('<canvas width="320" height="240"></canvas><div contenteditable="true">Texto</div>');
  await page.addScriptTag({ path: path.join(root, 'Cenas 3D/Jogos/7 - Cenas 3D/_kit/s3d-kit.js') });
  await page.evaluate(() => {
    window.renders = 0;
    window.kit = S3DKit.create({ id: 'qa-kit', noQuality: true, tutorial: [], goals: [{ id: 'photo', label: 'Foto' }], canvas: () => document.querySelector('canvas'), render: () => { window.renders++; }, setPaused() {} });
  });
  await page.keyboard.press('Control+p');
  assert.equal(await page.evaluate(() => window.renders), 0, 'Ctrl+P deve permanecer com o navegador');
  await page.locator('[contenteditable]').focus();
  await page.keyboard.press('p');
  assert.equal(await page.evaluate(() => window.renders), 0, 'Edição não pode fotografar');
  await page.evaluate(() => {
    HTMLCanvasElement.prototype.toBlob = function (callback) { callback(null); };
    window.kit.photo();
  });
  assert.match(await page.locator('.s3dk-toast').innerText(), /Não foi possível salvar/);
  assert.equal(await page.evaluate(() => !!window.__S3D__.goals().photo), false, 'Falha de PNG não pode concluir a meta');
  await page.evaluate(() => window.dispatchEvent(new Event('sangi:pause')));
  assert.equal(await page.evaluate(() => window.kit.isPaused()), true);
  await page.evaluate(() => window.dispatchEvent(new Event('sangi:resume')));
  assert.equal(await page.evaluate(() => window.kit.isPaused()), false);
  console.log('Kit: atalhos, edição, falha de PNG e pausa do host passaram.');
} finally { await browser.close(); }
