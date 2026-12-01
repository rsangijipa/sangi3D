// Empacota src/ em um único index.html autossuficiente (sem CDN, sem rede).
// Uso: node scripts/build.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const require = createRequire(import.meta.url);

// esbuild vem da coleção vizinha (sem package.json nesta pasta, para o catálogo continuar standalone)
const esbuildDir = path.resolve(here, '..', '..', '..', '..', 'Jogos', '4 - Kit 17 Jogos', 'node_modules', 'esbuild');
const esbuild = require(esbuildDir);

const result = await esbuild.build({
  entryPoints: [path.join(root, 'src', 'main.js')],
  bundle: true,
  format: 'iife',
  target: ['es2020'],
  minify: true,
  charset: 'utf8',
  legalComments: 'none',
  write: false,
  logLevel: 'info',
});

let code = result.outputFiles[0].text;
code = code.replace(/<\/script/gi, '<\\/script');

const shell = fs.readFileSync(path.join(root, 'src', 'shell.html'), 'utf8');
const html = shell.replace('/*__BUNDLE__*/', () =>
  '\n/* Three.js r187 e o aplicativo desta experiência, empacotados localmente. Licença MIT: Copyright © 2010-2026 three.js authors — texto em Sistema/shared/vendor/LICENSE. */\n' + code + '\n');
fs.writeFileSync(path.join(root, 'index.html'), html, 'utf8');
console.log('index.html gerado (' + (html.length / 1024).toFixed(0) + ' kB).');
