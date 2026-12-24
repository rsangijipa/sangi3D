#!/usr/bin/env node
// Monta Novos/Atlas Botânico Vivo.html a partir de Novos/_atlas-src/ (sem dependências externas).
// Uso: node Launcher/scripts/build-atlas.mjs [--check] [--tema N]
//   --check   não grava: sai com código 1 se o HTML gerado difere do arquivo atual.
//   --tema N  gera só o tema N em Novos/_atlas-src/out/Atlas Botânico Vivo - Tema N.html (prévia; não catalogado).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = path.join(ROOT, 'Novos', '_atlas-src');
const OUT = path.join(ROOT, 'Novos', 'Atlas Botânico Vivo.html');
const args = process.argv.slice(2);
const check = args.includes('--check');
const temaIdx = args.indexOf('--tema');
const temaArg = temaIdx >= 0 ? Number(args[temaIdx + 1]) : null;

const read = (p) => fs.readFileSync(path.join(SRC, p), 'utf8');
const temasDir = path.join(SRC, 'temas');
const temas = fs.readdirSync(temasDir).filter((f) => /^tema-\d+\.js$/.test(f)).sort();
const num = (f) => Number(f.match(/tema-(\d+)/)[1]);

function build(list) {
  return read('casca-topo.html') + read('motor.js')
    + list.map((f) => read(path.join('temas', f))).join('')
    + read('interface.js') + read('casca-fim.html');
}

if (temaArg !== null) {
  const f = temas.find((n) => num(n) === temaArg);
  if (!f) { console.error('Tema não encontrado:', temaArg); process.exit(1); }
  const outDir = path.join(SRC, 'out');
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, `Atlas Botânico Vivo - Tema ${temaArg}.html`);
  fs.writeFileSync(file, build([f]), 'utf8');
  console.log('Prévia do tema', temaArg, '→', path.relative(ROOT, file));
  process.exit(0);
}

const all = build(temas);
if (check) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (cur !== all) { console.error('Atlas desatualizado: rode node Launcher/scripts/build-atlas.mjs'); process.exit(1); }
  console.log('Atlas em dia:', path.relative(ROOT, OUT), all.length, 'bytes,', temas.length, 'tema(s)');
  process.exit(0);
}
fs.writeFileSync(OUT, all, 'utf8');
console.log('Atlas gerado:', path.relative(ROOT, OUT), all.length, 'bytes,', temas.length, 'tema(s):', temas.join(', '));
