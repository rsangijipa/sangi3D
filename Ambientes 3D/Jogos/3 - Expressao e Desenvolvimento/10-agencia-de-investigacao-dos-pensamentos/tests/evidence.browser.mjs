import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { fileURLToPath } from 'node:url';

const server = process.env.AGENCIA_TEST_URL ? undefined : await preview({
  root: fileURLToPath(new URL('..', import.meta.url)),
  preview: { port: 0, host: '127.0.0.1' }
});
const url = process.env.AGENCIA_TEST_URL ?? server.resolvedUrls.local[0];
const webgl = process.env.AGENCIA_TEST_WEBGL === '1';
const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: webgl ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] : ['--disable-webgl']
});

try {
  const page = await browser.newPage({
    viewport: { width: 360, height: 640 },
    isMobile: true, hasTouch: true, reducedMotion: 'reduce', acceptDownloads: true
  });
  page.setDefaultTimeout(30000);
  await page.goto(url);
  await page.waitForFunction(graphics => document.querySelector('#world')?.dataset.ready ===
    (graphics ? 'true' : 'fallback'), webgl, { timeout: 60000 });
  await page.getByRole('button', { name: 'Entrar no ambiente' }).tap();
  const connectTool = page.getByRole('button', { name: 'Conectar', exact: true });
  await connectTool.waitFor();
  assert.equal(await connectTool.evaluate(button => {
    const rect = button.getBoundingClientRect();
    return rect.left >= 0 && rect.right <= innerWidth && button.scrollWidth <= button.clientWidth;
  }), true, 'O botão Conectar deve caber sem cortes no retrato.');

  const facts = page.getByRole('button', { name: 'Fatos', exact: true });
  await facts.focus();
  await page.keyboard.press('Space');
  assert.equal(await page.getByRole('heading', { name: 'Fatos' }).evaluate(
    heading => document.activeElement === heading
  ), true, 'O painel deve receber foco ao ser aberto pelo teclado.');

  const activeCard = page.getByRole('combobox', { name: 'Ficha ativa' });
  await activeCard.focus();
  await page.keyboard.press('ArrowDown');
  assert.equal(await activeCard.count(), 1, 'Mudar de ficha deve manter uma única lista.');
  const classify = page.getByRole('button', { name: 'Classificar como Fato' });
  await classify.focus();
  await page.keyboard.press('Space');
  const classification = page.getByText('Classificação atual', { exact: false });
  assert.match(await classification.innerText(), /Classificação atual: Fato/);
  await page.getByRole('button', { name: 'Desfazer', exact: true }).tap();
  assert.match(await classification.innerText(), /Ainda não classificada/);
  await page.getByRole('button', { name: 'Refazer', exact: true }).tap();
  assert.match(await classification.innerText(), /Classificação atual: Fato/);
  assert.equal(await classify.isDisabled(), true, 'Evidência já classificada não pode ser reclassificada.');
  await activeCard.focus();
  await page.keyboard.press('Escape');
  assert.equal(await facts.evaluate(button => document.activeElement === button), true);

  await connectTool.tap();
  const destination = page.getByRole('combobox', { name: 'Conectar com' });
  await destination.selectOption('0');
  const links = page.getByRole('list', { name: 'Conexões registradas' });
  assert.equal(await links.getByRole('listitem').count(), 0);
  await page.getByRole('button', { name: 'Conectar fichas' }).tap();
  await links.getByText(/Não houve resposta até agora.*A mensagem foi enviada às 10h/).waitFor();
  await page.getByRole('button', { name: 'Desfazer', exact: true }).tap();
  assert.equal(await links.getByRole('listitem').count(), 0);
  await page.getByRole('button', { name: 'Refazer', exact: true }).tap();
  assert.equal(await links.getByRole('listitem').count(), 1);
  await page.keyboard.press('Escape');
  assert.equal(await connectTool.evaluate(button => document.activeElement === button), true);
  assert.equal(await page.getByRole('button', { name: 'Pausar', exact: true }).count(), 1);

  await page.getByRole('button', { name: 'Opções', exact: true }).tap();
  const [session] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Salvar sessão em arquivo JSON' }).tap()
  ]);
  const sessionPath = await session.path();
  await page.reload();
  await page.waitForFunction(graphics => document.querySelector('#world')?.dataset.ready ===
    (graphics ? 'true' : 'fallback'), webgl, { timeout: 60000 });
  await page.getByRole('button', { name: 'Entrar no ambiente' }).tap();
  await page.locator('input[type="file"]').setInputFiles({
    name: session.suggestedFilename(),
    mimeType: 'application/json',
    buffer: await readFile(sessionPath)
  });
  await page.getByText('Sessão restaurada.', { exact: true }).waitFor();
  await connectTool.tap();
  await links.getByText(/Não houve resposta até agora.*A mensagem foi enviada às 10h/).waitFor();
  await page.getByRole('combobox', { name: 'Conclusão provisória' }).selectOption({ label: 'Ainda indeterminado' });
  await page.getByRole('button', { name: 'Registrar revisão' }).tap();
  await page.getByText('Experiência registrada.', { exact: false }).waitFor();
  assert.equal(await links.getByRole('listitem').count(), 1, 'Revisar não altera as conexões existentes.');
  for (const [width, height] of [[390, 844], [844, 390], [1366, 768]]) {
    await page.setViewportSize({ width, height });
    assert.equal(await connectTool.evaluate(button => {
      const { left, right } = button.getBoundingClientRect();
      return left >= 0 && right <= innerWidth && button.scrollWidth <= button.clientWidth;
    }), true, 'O botão Conectar deve permanecer inteiro em ' + width + ' × ' + height);
  }
  console.log('OK Agência · 360 × 640, 390 × 844, 844 × 390 e 1366 × 768 · ' +
    (webgl ? 'WebGL2' : 'modo sem WebGL'));
} finally {
  await browser.close();
  await new Promise((resolve, reject) => {
    if (!server) return resolve();
    server.httpServer.close(error => error ? reject(error) : resolve());
  });
}
