#!/usr/bin/env node
// Monta as cenas macro de Novos/_macro-src/cenas/*.js em HTMLs únicos dentro de Novos/ (Three.js e fontes embutidos).
// Uso: node Launcher/scripts/build-macro.mjs [trecho-do-nome]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = path.join(ROOT, 'Novos', '_macro-src'), SHARED = path.join(ROOT, 'Ambientes 3D', 'Sistema', 'shared', 'vendor'), THREE_DIR = path.join(SHARED, 'three-0.160.0');
const candidatos = ['Cenas 3D/Jogos/7 - Cenas 3D/50-anatomia-de-um-maracuja', 'Ambientes 3D/Jogos/Ateliê dos Aromas', 'Ambientes 3D/Jogos/2 - Projetos/jardim-dos-ciclos'];
let esbuild;
for (const c of candidatos) try { esbuild = createRequire(path.join(ROOT, c, 'package.json'))('esbuild'); break; } catch { /* tenta o próximo */ }
if (!esbuild) { console.error('esbuild não encontrado em:', candidatos.join(', ')); process.exit(1); }

const ler = p => fs.readFileSync(path.join(SRC, p), 'utf8');
const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215';
const fonte = (nome, arq, peso) => `@font-face{font-family:'${nome}';font-weight:${peso};font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(SHARED, 'fonts', arq)).toString('base64')}) format('woff2');unicode-range:${LATIN}}`;
const fontes = fonte('Instrument Sans', 'f587e7278012a9e7.woff2', '400 700') + fonte('Newsreader', 'f24c3215230ad7ff.woff2', '400 600');
const locais = { name: 'three-local', setup(b) {
  b.onResolve({ filter: /^three$/ }, () => ({ path: path.join(THREE_DIR, 'build', 'three.module.js') }));
  b.onResolve({ filter: /^three\/addons\// }, a => ({ path: path.join(THREE_DIR, 'examples', 'jsm', a.path.slice(13)) }));
} };

const filtro = process.argv[2];
for (const arq of fs.readdirSync(path.join(SRC, 'cenas')).filter(f => f.endsWith('.js') && (!filtro || f.includes(filtro)))) {
  const cena = ler(path.join('cenas', arq)), pega = k => cena.match(new RegExp(`^const ${k} = '([^']+)'`, 'm'))?.[1];
  const titulo = pega('TITULO'), descricao = pega('DESCRICAO');
  if (!titulo || !descricao) { console.error(arq, 'sem TITULO ou DESCRICAO'); process.exit(1); }
  const r = await esbuild.build({ stdin: { contents: ler('motor.js') + '\n' + cena + '\n' + ler('interface.js'), resolveDir: SRC, sourcefile: arq }, bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, plugins: [locais], legalComments: 'none', logLevel: 'warning' });
  const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
  const html = ler('casca.html').replace('{{FONTES}}', () => fontes).replaceAll('{{TITULO}}', titulo).replaceAll('{{DESCRICAO}}', descricao)
    + '/* Three.js r160, licença MIT, (c) 2010-2023 three.js authors */\n' + js + '\n</script>\n</body>\n</html>\n';
  fs.writeFileSync(path.join(ROOT, 'Novos', titulo + '.html'), html);
  console.log(titulo + '.html', Math.round(html.length / 1024) + ' KB');
}
