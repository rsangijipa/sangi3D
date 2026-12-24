// Monta android-app/www: cópia estática do site, sem dependências de internet.
// Só a cópia é alterada; os jogos originais ficam como estão.
// Uso: node build-www.mjs && npx cap sync android
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { prepareOnlineBuild } from '../Launcher/scripts/prepare-online-build.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WWW = path.join(HERE, 'www');
const MODULES = path.join(HERE, 'node_modules');
const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';

fs.rmSync(WWW, { recursive: true, force: true });
await prepareOnlineBuild({ outDir: WWW, noBuild: true, outputOnly: true, quiet: true });

function* walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'backups') fs.rmSync(full, { recursive: true, force: true });
      else yield* walk(full);
    } else yield full;
  }
}

// O build da Vercel não copia "Novos/", mas o catálogo lista esses estudos.
fs.mkdirSync(path.join(WWW, 'Novos'), { recursive: true });
for (const name of fs.readdirSync(path.join(HERE, '..', 'Novos'))) {
  if (name.endsWith('.html')) fs.copyFileSync(path.join(HERE, '..', 'Novos', name), path.join(WWW, 'Novos', name));
}

for (const file of walk(WWW)) if (/\.(7z|zip)$/i.test(file)) fs.rmSync(file);

// Bibliotecas locais (instaladas como aliases no package.json).
const vendor = (from, to) => fs.cpSync(path.join(MODULES, from), path.join(WWW, 'vendor', to), { recursive: true });
for (const [alias, version] of [['three128', '0.128.0'], ['three160', '0.160.0'], ['three1601', '0.160.1'], ['three168', '0.168.0']]) {
  vendor(`${alias}/build`, `three@${version}/build`);
  for (const sub of ['jsm', 'js']) { // só os addons; exemplos de modelos e texturas ficam fora
    if (fs.existsSync(path.join(MODULES, alias, 'examples', sub))) vendor(`${alias}/examples/${sub}`, `three@${version}/examples/${sub}`);
  }
}
vendor('rapier014', 'rapier3d-compat@0.14.0');

// Fontes do Google: baixa o CSS e os arquivos uma vez e aponta para a cópia local.
const fontCache = path.join(HERE, 'fonts-cache');
fs.mkdirSync(fontCache, { recursive: true });
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);

async function download(url, dest) {
  if (!fs.existsSync(dest)) {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`${res.status} ao baixar ${url}`);
    fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
  }
  return dest;
}

async function localFontCss(url) {
  const name = `${hash(url)}.css`;
  let css = fs.readFileSync(await download(url.replaceAll('&amp;', '&'), path.join(fontCache, `src-${name}`)), 'utf8');
  for (const [remote] of css.matchAll(/https:\/\/fonts\.gstatic\.com\/[^)'"\s]+/g)) {
    const file = `${hash(remote)}${path.extname(remote) || '.woff2'}`;
    await download(remote, path.join(fontCache, file));
    fs.mkdirSync(path.join(WWW, 'vendor', 'fonts'), { recursive: true });
    fs.copyFileSync(path.join(fontCache, file), path.join(WWW, 'vendor', 'fonts', file));
    css = css.replaceAll(remote, `/vendor/fonts/${file}`);
  }
  fs.mkdirSync(path.join(WWW, 'vendor', 'fonts'), { recursive: true });
  fs.writeFileSync(path.join(WWW, 'vendor', 'fonts', name), css);
  return `/vendor/fonts/${name}`;
}

// O servidor do Capacitor não tem os rewrites do vercel.json, então os endereços são trocados nos arquivos.
const REPLACEMENTS = [
  [/https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/three\.js\/r128\/three\.min\.js/g, '/vendor/three@0.128.0/build/three.min.js'],
  [/https:\/\/(?:cdn\.jsdelivr\.net\/npm|unpkg\.com)\/three@(0\.128\.0|0\.160\.0|0\.160\.1|0\.168\.0)\//g, '/vendor/three@$1/'],
  [/https:\/\/cdn\.jsdelivr\.net\/npm\/@dimforge\/rapier3d-compat@0\.14\.0\//g, '/vendor/rapier3d-compat@0.14.0/'],
  [/\/launcher\/(capas|styles|src|ids-antigos\.js|loading\.html)/g, '/$1'],
  [/(["'`])\/Sistema\/shared\//g, '$1/Ambientes%203D/Sistema/shared/'],
  [/(["'`])\/api\/apps(["'`?])/g, '$1/api/apps.json$2'],
  [/(["'`])\/ver\?/g, '$1/ver.html?'],
];
const FONT_CSS = /https:\/\/fonts\.googleapis\.com\/css2?\?[^"'`)\s<>]+/g;

const fonts = new Map();
for (const file of walk(WWW)) {
  if (!/\.(html|js|mjs|css|json)$/i.test(file) || path.relative(WWW, file).startsWith('vendor')) continue;
  const before = fs.readFileSync(file, 'utf8');
  let text = before;
  for (const [pattern, value] of REPLACEMENTS) text = text.replace(pattern, value);
  for (const url of new Set(text.match(FONT_CSS))) {
    if (!fonts.has(url)) fonts.set(url, await localFontCss(url));
    text = text.replaceAll(url, fonts.get(url));
  }
  // integrity não confere com a cópia local.
  text = text.replace(/(<(?:script|link)\b[^>]*\/vendor\/[^>]*?)\s+integrity=(["'])[^"']*\2/g, '$1');
  if (text !== before) fs.writeFileSync(file, text);
}

let total = 0;
for (const file of walk(WWW)) total += fs.statSync(file).size;
console.log(`www pronto: ${(total / 1e6).toFixed(0)} MB, ${fonts.size} folhas de fonte locais.`);
