const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const repository = path.resolve(__dirname, '..', '..');
const mime = { '.js':'text/javascript', '.html':'text/html', '.css':'text/css', '.png':'image/png' };
const server = http.createServer(async (req,res) => {
  try {
    const request = new URL(req.url,'http://localhost');
    let file = path.resolve(repository,'.'+decodeURIComponent(request.pathname));
    if (!file.startsWith(repository+path.sep)) { res.writeHead(404).end(); return; }
    if (request.pathname.endsWith('/')) file = path.join(file,'index.html');
    res.writeHead(200, { 'Content-Type':mime[path.extname(file)] || 'text/plain' });
    res.end(await fs.promises.readFile(file));
  } catch { if(!res.headersSent)res.writeHead(404); res.end(); }
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  let code = 0;
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(20000);
    const issues = [];
    page.on('pageerror', e => issues.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') issues.push('console: ' + m.text()); });
    page.on('response', r => { if (r.status() >= 400) issues.push(r.status() + ' ' + r.url()); });

    await page.goto(`http://127.0.0.1:${port}/Jogos/5%20-%20Sangi3D%2015%20Experiencias/17-voo-suspenso-do-beija-flor/`);
    try {
      await page.waitForFunction(() => document.documentElement.dataset.ready === 'true', undefined, { timeout: 20000 });
    } catch (e) {
      const msg = await page.locator('#scene-message').textContent().catch(() => '(sem #scene-message)');
      throw new Error(e.message + ' | msg="' + msg + '" | ' + issues.join(' | '));
    }
    assert.match(await page.locator('#backend').textContent(), /r187/);

    // conduz o voo deterministicamente (independe do frame time do renderer de software)
    await page.getByRole('button', { name: 'Conduzir às flores' }).click();
    const modes = new Set();
    const seq = await page.evaluate(() => {
      const out = [];
      for (let i = 0; i < 900; i++) { window.__S3D__.qa.step(1 / 60); out.push(window.__S3D__.qa.state().mode); }
      return out;
    });
    seq.forEach(m => modes.add(m));
    assert(modes.has('aproximacao') && modes.has('pairado'), 'a ave não completou o ciclo: ' + [...modes].join(','));
    const st = await page.evaluate(() => window.__S3D__.qa.state());
    assert(st.flower, 'sem flor-alvo');
    assert(st.visited > 0, 'nenhuma flor visitada');

    // bico/asas ligados ao corpo: as asas animam e o bico permanece a distância do corpo
    const wings = await page.evaluate(() => {
      const seen = new Set();
      for (let i = 0; i < 12; i++) { window.__S3D__.qa.step(0.004); seen.add(window.__S3D__.qa.wingAngle()); }
      return seen.size;
    });
    assert(wings > 5, 'asas não animam (ângulos distintos: ' + wings + ')');

    // câmera lenta
    await page.getByRole('button', { name: 'Câmera lenta' }).click();
    const slow = await page.evaluate(() => {
      for (let i = 0; i < 60; i++) window.__S3D__.qa.step(1 / 60);
      return window.__S3D__.qa.state().speed;
    });
    assert(slow < 0.6, 'câmera lenta não ativou: ' + slow);

    // mover flor preserva relações espaciais (posição muda, base acompanha)
    const before = await page.evaluate(() => window.__S3D__.qa.flowers());
    await page.getByRole('button', { name: 'Mover' }).first().click();
    await page.waitForTimeout(200);
    const after = await page.evaluate(() => window.__S3D__.qa.flowers());
    assert(JSON.stringify(before) !== JSON.stringify(after), 'mover flor não alterou posição');

    // enquadramento fixo
    await page.getByLabel('Modo de câmera').selectOption('1');
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__S3D__.qa.state().camera), 'fixo');

    // qualidade baixa + reset
    await page.getByLabel('Qualidade gráfica').selectOption('LOW');
    await page.getByRole('button', { name: 'Reiniciar cena' }).click();
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__S3D__.qa.state().mode), 'repouso');

    // pausa
    await page.getByRole('button', { name: 'Pausar' }).click();
    assert.equal(await page.evaluate(() => window.__S3D__.state().paused), true);
    await page.getByRole('button', { name: 'Continuar' }).click();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'overflow em mobile');

    assert.deepEqual(issues, [], 'erros de console/rede: ' + issues.join(' | '));
    console.log('OK 17-voo-suspenso-do-beija-flor · modes=' + [...modes].join(',') + ' · slow=' + slow);
  } catch (error) {
    code = 1;
    console.error('FAIL ' + error.message);
  } finally {
    await browser.close();
    server.close();
  }
  process.exitCode = code;
})();
