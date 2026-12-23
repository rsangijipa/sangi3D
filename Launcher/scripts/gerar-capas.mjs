// Launcher/scripts/gerar-capas.mjs
// Fotografa cada experiência sem os controles e grava a capa leve em Launcher/web/capas/mini/<id>.webp (960x600).
// Quem não tem cena 3D em tela cheia ganha a capa do catálogo, só que reduzida.
// Uso (com o launcher aberto): node Launcher/scripts/gerar-capas.mjs [trecho-do-id] [--port 5170] [--workers 4] [--out pasta]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../../Ambientes 3D/Sistema/test/lib/playwright-resolver.mjs';
import { enrich } from '../web/src/categories.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const filter = args.find((a, i) => !a.startsWith('--') && !String(args[i - 1]).startsWith('--'));
const BASE = `http://localhost:${opt('--port', 5170)}`;
const OUT = path.resolve(ROOT, opt('--out', 'Launcher/web/capas/mini'));
fs.mkdirSync(OUT, { recursive: true });

const apps = (await (await fetch(BASE + '/api/apps')).json()).filter(a => a.url && a.status === 'ready').map(enrich)
  .filter(a => !filter || new RegExp(filter).test(a.id));
const { browser } = await launchBrowser({ headless: true, channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });

async function shoot(app) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message.slice(0, 120)));
  let kind = 'cena';
  try {
    await page.goto(BASE + app.url, { waitUntil: 'load', timeout: 40000 });
    await page.waitForTimeout(6500);
    // fecha tutoriais e telas de entrada, que às vezes escurecem ou desfocam a cena
    for (const name of [/^pular/i, /^(entendi|explorar|entrar|começar|iniciar)/i]) {
      const b = page.getByRole('button', { name }).first();
      if (await b.isVisible().catch(() => false)) await b.click({ timeout: 1500 }).catch(() => {});
    }
    await page.waitForTimeout(1500);
    let source = '';
    // cenas pesadas ainda estão na tela de carregamento: repete até a foto ter conteúdo
    for (let i = 0; i < 7 && !source; i++) {
      const clip = await page.evaluate(() => {
        if (!window.S3D?.clean(true)) return null;
        const r = [...document.querySelectorAll('canvas')].map(c => c.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0];
        const x = Math.max(0, r.left), y = Math.max(0, r.top);
        return { x, y, width: Math.min(innerWidth, r.right) - x, height: Math.min(innerHeight, r.bottom) - y };
      });
      if (clip && clip.width > 200 && clip.height > 150) {
        await page.waitForTimeout(400);
        const png = await page.screenshot({ clip, timeout: 30000 });
        if (png.length > clip.width * clip.height * 0.06) { source = 'data:image/png;base64,' + png.toString('base64'); break; }
        await page.evaluate(() => window.S3D.clean(false));
      }
      await page.waitForTimeout(5000);
    }
    if (!source && app.thumb) { source = new URL(app.thumb, BASE).href; kind = 'capa antiga'; }
    if (source) {
      const tool = await ctx.newPage();
      await tool.goto(BASE + '/launcher/styles/app.css');
      const data = await tool.evaluate(async src => {
        const img = await createImageBitmap(await (await fetch(src)).blob());
        const c = Object.assign(document.createElement('canvas'), { width: 960, height: 600 });
        const k = Math.max(960 / img.width, 600 / img.height), g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, (960 - img.width * k) / 2, (600 - img.height * k) / 2, img.width * k, img.height * k);
        return c.toDataURL('image/webp', 0.8).split(',')[1];
      }, source);
      fs.writeFileSync(path.join(OUT, `${app.id}.webp`), Buffer.from(data, 'base64'));
    }
  } catch (e) { errors.push(e.message.split('\n')[0].slice(0, 140)); }
  await ctx.close();
  if (errors.length || kind !== 'cena') console.log(`${app.id}: ${kind} ${errors.join(' ; ')}`);
}
let next = 0;
await Promise.all(Array.from({ length: Number(opt('--workers', 4)) }, async () => { while (next < apps.length) await shoot(apps[next++]); }));
await browser.close();
console.log(`${apps.length} capas em ${path.relative(ROOT, OUT)}`);
