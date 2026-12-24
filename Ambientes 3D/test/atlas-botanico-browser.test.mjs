// Teste de navegador do Atlas Botânico Vivo (Playwright + servidor do Launcher).
// Agnóstico a tema: lê window.__atlas.vistas em tempo de execução e valida todas as vistas.
// Uso: node "Ambientes 3D/test/atlas-botanico-browser.test.mjs"            roda todas as partes, em paralelo
//      node "Ambientes 3D/test/atlas-botanico-browser.test.mjs" 2          roda só uma parte
// Partes: 1, 2, 3a, 3b (temas), memoria (3 passagens) e mobile. Cada parte usa servidor e navegador próprios.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const PARTES = ['1', '2', '3a', '3b', 'memoria', 'mobile'];
const parte = process.argv[2];
if (!parte) {
  // Sem argumento: cada parte num processo, no máximo três por vez para não sobrecarregar a máquina.
  const fila = [...PARTES], falhas = [];
  const roda = async () => {
    while (fila.length) {
      const p = fila.shift(), ini = Date.now();
      const codigo = await new Promise((ok) => {
        const f = spawn(process.execPath, [fileURLToPath(import.meta.url), p]);
        for (const s of [f.stdout, f.stderr]) s.on('data', (d) => process.stdout.write(String(d).replace(/^(?=.)/gm, `[${p}] `)));
        f.on('close', ok);
      });
      console.log(`[${p}] ${codigo === 0 ? 'passou' : 'FALHOU'} em ${Math.round((Date.now() - ini) / 1000)} s`);
      if (codigo !== 0) falhas.push(p);
    }
  };
  await Promise.all([roda(), roda(), roda()]);
  console.log(falhas.length ? `atlas-botanico-browser.test.mjs: FALHOU (${falhas.join(', ')})` : 'atlas-botanico-browser.test.mjs: PASSOU!');
  process.exit(falhas.length ? 1 : 0);
}
assert.ok(PARTES.includes(parte), `parte desconhecida: ${parte}`);

const ROOT = fileURLToPath(new URL('../..', import.meta.url)); // raiz do projeto 3D
const captureDir = resolve(ROOT, 'Novos', 'atlas-capturas');
const port = 5299 + PARTES.indexOf(parte);
const base = `http://127.0.0.1:${port}`;
const url = `${base}/Novos/Atlas%20Bot%C3%A2nico%20Vivo.html`;
const server = spawn(process.execPath, ['Launcher/server.mjs', '--port', String(port), '--no-prebuild'], { cwd: ROOT });

// Palavras que precisam aparecer no texto de "Precisão científica" de cada vista (minúsculas).
const CIENCIA = {
  armadilhas: ['slips'],
  tricomas: ['ilustrativa'],
  cristais: ['birrefringência'],
  secrecoes: ['didáticos'],
  mimetismo: ['hipótese'],
  polinizacao: ['cheiro', 'figueira'],
  explosiva: ['escala didática', 'arrasto'],
  samaras: ['vórtice'],
  agua: ['zoocoria interna'],
  xerofitas: ['cam'],
  halofitas: ['ilustrativ'],
  aquaticas: ['beer-lambert'],
  epifitas: ['hemiparasita'],
  frio: ['super-resfriamento'],
};

// Tema 3: cada controle, o valor de teste e o que deve mudar em sim(). `solto` marca partículas, que nunca repetem o quadro.
const IDA_E_VOLTA = {
  xerofitas: [['agua', 0, 'raio'], ['agua', 100, 'sulco'], ['noite', 'botao', 'noite']],
  halofitas: [['sal', 0, 'cristal'], ['sal', 60, 'psi'], ['lava', 'acao', 'lava']],
  aquaticas: [['luz', 0, 'luz'], ['luz', 100, 'fundo'], ['turva', 100, 'turbidez']],
  epifitas: [['chuva', 0, 'chuva'], ['chuva', 60, 'chuva'], ['haust', 'botao', 'haustorio']],
  frio: [['temp', -20, 'gelo'], ['temp', 20, 'temp'], ['noite', 'botao', 'fech']],
};
const SOLTO = new Set(['bolhas', 'soltas', 'estouros', 'gotas', 'respingos', 'flocos']);

let browser;
try {
  let ready = false;
  for (let i = 0; i < 60 && !ready; i++) {
    ready = await fetch(base).then((r) => r.ok, () => false);
    if (!ready) await delay(150);
  }
  assert.ok(ready, 'Servidor do Launcher não iniciou');
  await mkdir(captureDir, { recursive: true });

  browser = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });

  async function abrePagina({ viewport, touch = false }) {
    const context = await browser.newContext({
      viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1, reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    const errors = [], notes = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('requestfailed', (req) => errors.push(`requestfailed: ${req.url()}`));
    page.on('console', (msg) => {
      const t = msg.text();
      if (msg.type() === 'error') errors.push(`console.error: ${t}`);
      else if (msg.type() === 'warning') notes.push(t);
    });
    // Garante funcionamento 100% offline/local bloqueando origens externas.
    await page.route('**/*', (route) => {
      const u = new URL(route.request().url());
      return u.origin === base ? route.continue() : route.abort();
    });
    await page.goto(url);
    await page.waitForFunction(() => Boolean(window.__atlas && window.__atlas.pronto), { timeout: 30000 });
    return { page, errors, notes, context };
  }

  // ───────────────────────── Desktop 1280×800 ─────────────────────────
  if (parte !== 'mobile') {
  const { page, errors } = await abrePagina({ viewport: { width: 1280, height: 800 } });
  const vistas = await page.evaluate(() => window.__atlas.vistas);
  assert.ok(Array.isArray(vistas) && vistas.length >= 14, 'window.__atlas.vistas deve listar as vistas');

  const abrir = async (id) => {
    await page.evaluate((v) => window.__atlas.abre(v), id);
    await page.waitForFunction((v) => window.__atlas.vista()?.def.id === v && window.__atlas.pronto, id, { timeout: 20000 });
    await delay(250);
  };
  const info = () => page.evaluate(() => window.__atlas.info());
  const sim = () => page.evaluate(() => window.__atlas.sim());
  const avanca = (s, h = 1 / 30) => page.evaluate(([a, b]) => window.__atlas.avanca(a, b), [s, h]);
  const clica = (sel) => page.click(sel);
  const faixa = (id, valor) => page.evaluate(([i, v]) => {
    const el = document.getElementById('c-' + i);
    el.value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, [id, valor]);
  // Troca de vista e volta, para garantir estado limpo (abre() ignora a mesma vista).
  const fresh = async (id) => { await abrir(vistas.find((v) => v !== id)); await abrir(id); };

  const relatorio = [];

  // Percorre todos os botões e faixas da vista atual (resposta a todos os controles).
  async function varreControles() {
    const ctr = await page.evaluate(() => ({
      botoes: [...document.querySelectorAll('#controles button:not(:disabled)')].map((b) => b.id),
      faixas: [...document.querySelectorAll('#controles input[type=range]')].map((i) => ({ id: i.id, min: +i.min, max: +i.max, def: +i.defaultValue })),
    }));
    for (const b of ctr.botoes) { await clica('#' + b); await delay(60); await sim(); }
    for (const f of ctr.faixas) {
      for (const v of [f.min, f.max, f.def]) {
        await page.evaluate(([id, val]) => {
          const el = document.getElementById(id);
          el.value = String(val);
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }, [f.id, v]);
        await sim();
      }
    }
    return ctr.botoes.length + ctr.faixas.length;
  }

  const temaDe = await page.evaluate(() => [...document.querySelectorAll('#tema option')].length);
  assert.ok(temaDe >= 3, 'O seletor deve oferecer os temas 1, 2 e 3');
  const doGrupo = { 1: vistas.slice(0, 5), 2: vistas.slice(5, 9), '3a': vistas.slice(9, 11), '3b': vistas.slice(11), memoria: [] }[parte];
  for (const id of doGrupo) {
    await abrir(id);
    const tema = await page.evaluate(() => window.__atlas.vista().def.tema ?? 0);
    const i0 = await info();
    assert.ok(i0.tri > 0 && i0.chamadas > 0, `${id}: deve renderizar (tri>0, chamadas>0)`);
    assert.ok(i0.tri <= 150000, `${id}: triângulos ${i0.tri} acima do orçamento de 150 mil`);
    assert.ok(i0.chamadas <= 150, `${id}: chamadas ${i0.chamadas} acima do orçamento de 150`);

    const cap = resolve(captureDir, `${tema}-${id}-desktop.png`);
    await page.screenshot({ path: cap });
    const tam = (await stat(cap)).size;
    assert.ok(tam > 40000, `${id}: captura suspeita de tela vazia (${tam} bytes)`);

    const ciencia = await page.evaluate(() => document.getElementById('ciencia').textContent.toLowerCase());
    assert.ok(ciencia.length > 20 && !/undefined|\bnan\b/.test(ciencia), `${id}: texto científico ausente ou inválido`);
    for (const k of CIENCIA[id] || []) assert.ok(ciencia.includes(k), `${id}: falta "${k}" no texto de precisão científica`);

    // ── Roteiros determinísticos por vista (só os ids conhecidos) ──
    if (id === 'armadilhas') {
      await fresh(id);
      await clica('#c-solta'); await avanca(60);
      let s = await sim();
      assert.ok(s.ciclos >= 1, `armadilhas: formiga não completou o ciclo (ciclos=${s.ciclos})`);
      assert.ok(s.fuga < 0.05, `armadilhas: formiga atravessou a parede (fuga=${s.fuga})`);
      await fresh(id);
      await clica('#c-umid'); await clica('#c-solta'); await avanca(30);
      s = await sim();
      const leitura = await page.evaluate(() => document.querySelector('#leituras dd').textContent);
      assert.equal(s.ciclos, 0, 'armadilhas: com a borda seca a formiga não pode cair');
      assert.equal(s.estado, 'anda', `armadilhas: com a borda seca a formiga deveria continuar andando (veio "${s.estado}")`);
      assert.ok(/seca/.test(leitura), `armadilhas: a leitura deveria indicar borda seca (veio "${leitura}")`);
    }
    if (id === 'tricomas') {
      await fresh(id);
      let s = await sim();
      assert.equal(s.estado, 'pronto'); assert.equal(s.picadas, 0);
      await clica('#c-toca'); await avanca(12);
      s = await sim();
      assert.equal(s.picadas, 1, 'tricomas: o toque deve picar uma vez');
      assert.equal(s.estado, 'fim', `tricomas: estado esperado "fim", veio "${s.estado}"`);
      assert.ok(s.vol < 0.5, `tricomas: o bulbo deveria esvaziar (vol=${s.vol})`);
      await clica('#c-repoe'); await avanca(1.6);
      s = await sim();
      assert.equal(s.estado, 'pronto', `tricomas: repor deve voltar a "pronto" (veio "${s.estado}")`);
      assert.ok(s.vol >= 0.99, `tricomas: o volume deveria voltar a 1 (vol=${s.vol})`);
      await clica('#c-toca'); await avanca(12);
      s = await sim();
      assert.equal(s.picadas, 2, 'tricomas: o segundo toque deve funcionar');
    }
    if (id === 'cristais') {
      await fresh(id);
      let s = await sim();
      assert.equal(s.ang, 0); assert.ok(s.fundo > 0.99, `cristais: caso paralelo deveria dar campo claro (fundo=${s.fundo})`);
      await faixa('pol', 45); s = await sim();
      assert.ok(Math.abs(s.fundo - 0.5) < 0.02, `cristais: 45° deveria dar fundo ~0,5 (veio ${s.fundo})`);
      await faixa('pol', 90); s = await sim();
      assert.ok(s.fundo < 0.01, `cristais: 90° deveria apagar o fundo (veio ${s.fundo})`);
      await faixa('pol', 0); s = await sim();
      assert.ok(s.fundo > 0.99, 'cristais: o fundo deveria voltar ao claro');
    }
    if (id === 'secrecoes') {
      await fresh(id);
      for (let k = 1; k <= 3; k++) {
        await clica('#c-corta'); await avanca(2.2);
        const s = await sim();
        assert.equal(s.n, k, `secrecoes: o corte ${k} não foi registrado`);
        assert.equal(s.nan, false, 'secrecoes: a simulação produziu NaN');
        assert.ok(Number.isFinite(s.hmax) && s.hmax > 0, `secrecoes: o filme deveria ter volume (hmax=${s.hmax})`);
      }
      await clica('#c-limpa'); await avanca(0.2);
      const s = await sim();
      assert.equal(s.n, 0, 'secrecoes: recomeçar deve zerar os cortes');
      assert.equal(s.poca, false, 'secrecoes: recomeçar deve esconder a poça');
    }
    if (id === 'mimetismo') {
      await fresh(id);
      const dE88 = (await sim()).dE;
      await faixa('camu', 0); const dE0 = (await sim()).dE;
      assert.ok(dE0 > dE88 * 1.2, `mimetismo: camuflagem 0% deveria aumentar o contraste (${dE0} vs ${dE88})`);
      await faixa('camu', 100); const dE100 = (await sim()).dE;
      assert.ok(dE100 < 6, `mimetismo: camuflagem 100% deveria confundir (dE=${dE100})`);
      await faixa('camu', 88);
    }

    if (id === 'polinizacao') {
      await fresh(id);
      await clica('#c-chama'); await avanca(16);
      const s = await sim();
      assert.equal(s.contatos, 1, 'polinizacao: a cabeça da vespa deveria tocar as polínias uma vez');
      assert.equal(s.polinizada, 1, 'polinizacao: a segunda flor deveria receber o pólen');
      assert.equal(s.visitas, 2, `polinizacao: esperadas 2 visitas, vieram ${s.visitas}`);
      await avanca(12); assert.ok((await sim()).figos >= 1, 'polinizacao: a vespa-do-figo deveria completar o percurso');
    }
    if (id === 'explosiva') {
      await fresh(id);
      const alcances = [], ideais = [];
      for (const a of [0, 0.25, 0.5, 1, 2]) { await faixa('arr', a); const s = await sim(); alcances.push(s.previsto); ideais.push(s.ideal); }
      for (let i = 1; i < alcances.length; i++) assert.ok(alcances[i] < alcances[i - 1] - 0.02, `explosiva: mais arrasto deve encurtar o alcance (${alcances})`);
      assert.ok(Math.max(...ideais) - Math.min(...ideais) < 1e-9, 'explosiva: a curva sem ar não pode depender do arrasto');
      await faixa('arr', 0.25);
      await page.evaluate(() => document.querySelector('#controles button').click()); await avanca(0.6);
      assert.equal((await sim()).voando, 42, 'explosiva: as 42 sementes deveriam estar no ar logo após o toque');
      await avanca(20);
      const s = await sim();
      assert.equal(s.voando, 0, 'explosiva: todas as sementes deveriam parar no chão'); assert.equal(s.nan, false);
      assert.ok(Math.abs(s.medido - s.previsto) < 0.12, `explosiva: a média medida (${s.medido}) deveria bater com a prevista (${s.previsto})`);
    }
    if (id === 'samaras') {
      await fresh(id);
      await clica('#c-solta'); await avanca(20); const inteira = await sim();
      await clica('#c-corta'); await avanca(20); const cortada = await sim();
      assert.ok(inteira.duracao > 0 && cortada.duracao > 0, 'samaras: a queda deveria terminar');
      assert.ok(cortada.duracao < inteira.duracao * 0.7, `samaras: sem asa a queda deveria ser bem mais rápida (${cortada.duracao} s contra ${inteira.duracao} s)`);
      await clica('#c-corta'); await faixa('umid', 100); const umido = await sim();
      assert.ok(umido.abertura < 0.05 && umido.vPluma > inteira.vPluma * 2, 'samaras: ar úmido deveria fechar o papus e acelerar a queda');
      await faixa('umid', 0); assert.ok((await sim()).abertura > 0.99, 'samaras: ar seco deveria reabrir o papus');
    }
    if (id === 'agua') {
      await fresh(id);
      await faixa('ondas', 0);
      for (const d of [30, 55, 90]) {
        await faixa('dens', d); await clica('#c-lanca'); await avanca(40);
        const s = await sim();
        assert.ok(Math.abs(s.vy) < 1e-3, `agua: densidade ${d}%, o coco deveria parar de oscilar (vy=${s.vy})`);
        assert.ok(Math.abs(s.y - s.equilibrio) < 0.02, `agua: densidade ${d}%, y=${s.y} deveria convergir para ${s.equilibrio}`);
        assert.ok(Math.abs(s.submerso - d / 100) < 0.03, `agua: Arquimedes, submerso=${s.submerso} deveria ser ${d / 100}`);
      }
      await faixa('dens', 110); await avanca(20); assert.equal((await sim()).fundo, true, 'agua: mais denso que a água, o coco afunda');
      await clica('#c-passa'); await avanca(10); assert.ok((await sim()).presos > 0, 'agua: algum carrapicho deveria grudar no pelo');
    }
    if (IDA_E_VOLTA[id]) {
      const foto = () => page.evaluate(() => window.__atlas.foto(96, 60));
      const dif = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
      for (const [c, valor, chave] of IDA_E_VOLTA[id]) {
        await fresh(id); await avanca(15);
        const muda = (ligado) => (valor === 'botao' || valor === 'acao' ? clica('#c-' + c) : page.evaluate(([i, v]) => {
          const el = document.getElementById('c-' + i); el.value = v ?? el.defaultValue; el.dispatchEvent(new Event('input', { bubbles: true }));
        }, [c, ligado ? String(valor) : null]));
        const f0 = await foto(), s0 = await sim();
        await avanca(20); const ruido = dif(f0, await foto()); // o que já varia sozinho: água, chuva, peixes
        await muda(true); await avanca(0.9);
        const f1 = await foto(), s1 = await sim();
        assert.notEqual(s1[chave], s0[chave], `${id}/${c}: "${chave}" deveria mudar em menos de 1 s`);
        const ida = dif(f0, f1);
        assert.ok(ida > Math.max(0.25, ruido * 1.3), `${id}/${c}=${valor}: mudança pouco visível em 0,9 s (${ida.toFixed(2)}; ruído ${ruido.toFixed(2)})`);
        if (valor !== 'acao') await muda(false);
        await avanca(40);
        const f2 = await foto(), s2 = await sim(), volta = dif(f0, f2);
        for (const k of Object.keys(s0)) if (!SOLTO.has(k) && typeof s0[k] === 'number') assert.ok(Math.abs(s2[k] - s0[k]) <= 0.01 * Math.max(1, Math.abs(s0[k])), `${id}/${c}: "${k}" não voltou (${s0[k]} → ${s2[k]})`);
        assert.ok(volta <= ruido * 1.5 + 0.35, `${id}/${c}: a imagem não voltou ao estado inicial (${volta.toFixed(2)}; ruído ${ruido.toFixed(2)})`);
        console.log(`  ida e volta ${id}/${c}=${valor}: ida ${ida.toFixed(2)}, volta ${volta.toFixed(2)}, ruído ${ruido.toFixed(2)}`);
      }
      const s = await sim(); assert.ok(!s.nan, `${id}: a simulação produziu NaN`);
      if (id === 'xerofitas') assert.equal(s.espinhos, 980, 'xerofitas: devem ser 980 espinhos');
      if (id === 'aquaticas') { await faixa('luz', 0); await avanca(30); assert.equal((await sim()).taxa, 0, 'aquaticas: no escuro não há bolhas novas'); }
    }

    // ── Varredura genérica de todos os controles ──
    const n = await varreControles();
    relatorio.push({ id, tema, tri: i0.tri, chamadas: i0.chamadas, geometrias: i0.geometrias, texturas: i0.texturas, programas: i0.programas, controles: n, capturaKb: Math.round(tam / 1024) });
    console.log(`• ${id}: tri=${i0.tri} chamadas=${i0.chamadas} geom=${i0.geometrias} tex=${i0.texturas} prog=${i0.programas} controles=${n}`);
  }

  // ───────────────────────── Memória: 3 passagens ─────────────────────────
  const mem = [];
  if (parte === 'memoria') {
  for (let p = 0; p < 3; p++) {
    for (const id of vistas) await abrir(id);
    mem.push(await page.evaluate(() => { const i = window.__atlas.info(); return { g: i.geometrias, t: i.texturas, p: i.programas }; }));
  }
  assert.deepEqual(mem[2], mem[1], `memória instável entre a 2ª e a 3ª passagem: ${JSON.stringify(mem)}`);
  assert.ok(mem[2].g <= mem[0].g && mem[2].t <= mem[0].t, `vazamento de recursos entre passagens: ${JSON.stringify(mem)}`);
  console.log('• memória (3 passagens):', JSON.stringify(mem));
  }

  assert.deepEqual(errors, [], `Erros no navegador (desktop): ${errors.join('; ')}`);
  }

  // ───────────────────────── Mobile 390×844 (toque) ─────────────────────────
  if (parte === 'mobile') {
  const mob = await abrePagina({ viewport: { width: 390, height: 844 }, touch: true });
  const mvistas = await mob.page.evaluate(() => window.__atlas.vistas);
  assert.ok(mvistas.length >= 14, 'A lista de vistas deve ser a mesma no mobile');
  for (const id of mvistas) {
    await mob.page.evaluate((v) => window.__atlas.abre(v), id);
    await mob.page.waitForFunction((v) => window.__atlas.vista()?.def.id === v && window.__atlas.pronto, id, { timeout: 20000 });
    await delay(300);
    const tema = await mob.page.evaluate(() => window.__atlas.vista().def.tema ?? 0);
    const im = await mob.page.evaluate(() => window.__atlas.info());
    assert.equal(im.nivel, 1, `${id}: no toque o nível deveria ser 1 (celular), veio ${im.nivel}`);
    const cap = resolve(captureDir, `${tema}-${id}-mobile.png`);
    await mob.page.screenshot({ path: cap });
    const tam = (await stat(cap)).size;
    assert.ok(tam > 30000, `${id}: captura mobile suspeita de tela vazia (${tam} bytes)`);
    console.log(`• mobile ${id}: nivel=${im.nivel} tri=${im.tri} chamadas=${im.chamadas} captura=${Math.round(tam / 1024)}KB`);
  }
  assert.deepEqual(mob.errors, [], `Erros no navegador (mobile): ${mob.errors.join('; ')}`);
  await mob.context.close();
  }

  console.log(`parte ${parte}: PASSOU`);
} finally {
  await browser?.close();
  server.kill();
}
