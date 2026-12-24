#!/usr/bin/env node
// Monta os Mundos Ocultos (Novos/_mundos-src/cenas/*.js) em um HTML autossuficiente por mundo dentro de Novos/.
// Three.js r187, fontes e miniaturas ficam embutidos. Uso: node Launcher/scripts/build-mundos.mjs [trecho-do-nome]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = path.join(ROOT, 'Novos', '_mundos-src'), FONTS = path.join(ROOT, 'Ambientes 3D', 'Sistema', 'shared', 'vendor', 'fonts');
// Precisa de esbuild e three 0.187 instalados em um destes projetos.
const projetos = ['Cenas 3D/Jogos/7 - Cenas 3D/50-anatomia-de-um-maracuja', 'Cenas 3D/Jogos/7 - Cenas 3D/53-cidade-de-cera', 'Ambientes 3D/Jogos/2 - Projetos/expedicao-pelo-igarape'];
let esbuild, base;
for (const p of projetos) try { esbuild = createRequire(path.join(ROOT, p, 'package.json'))('esbuild'); base = path.join(ROOT, p, 'node_modules', 'three'); fs.accessSync(base); break; } catch { esbuild = null; }
if (!esbuild) { console.error('esbuild e three não encontrados em:', projetos.join(', ')); process.exit(1); }
const versao = JSON.parse(fs.readFileSync(path.join(base, 'package.json'), 'utf8')).version;

const ler = p => fs.readFileSync(path.join(SRC, p), 'utf8');
const MUNDOS = [
  { arq: 'borboleta', id: 'butterfly', curto: 'Borboleta', titulo: 'Asa de Borboleta', descricao: 'Da borboleta Morpho pousada no lírio até o telhado de escamas de quitina que cria o azul sem pigmento.',
    macro: '<path d="M12 7v11M12 10C9 4 3 4 3 8s4 6 9 5M12 10c3-6 9-6 9-2s-4 6-9 5M12 13c-4 0-6 6-3 6s3-3 3-6c0 3 0 6 3 6s1-6-3-6M12 7l-2-3M12 7l2-3"/>', micro: '<path d="M8 21C4 17 4 8 8 3c4 5 4 14 0 18zM8 5v14M16 21c-3-3-4-10 0-16 4 6 3 13 0 16zM16 8v11"/>' },
  { arq: 'revelacao', id: 'darkroom', curto: 'Revelação', titulo: 'Bandeja de Revelação', descricao: 'Uma fotografia de montanha surge no revelador, da sala escura aos grãos de prata entre as fibras do papel.',
    macro: '<path d="M3 9h18l-2.500 9h-13zM6 9l1.500-3h9L18 9M8 13h8"/>', micro: '<circle cx="12" cy="12" r="2.400"/><circle cx="6" cy="8" r="1.600"/><circle cx="18" cy="8" r="1.600"/><circle cx="7" cy="17" r="1.600"/><circle cx="17" cy="17" r="1.600"/><circle cx="12" cy="5" r="1.200"/><circle cx="12" cy="20" r="1.200"/>' },
  { arq: 'navio', id: 'bottle', curto: 'Navio na Garrafa', titulo: 'Navio na Garrafa', descricao: 'Atravesse o vidro soprado e pouse no convés de um brigue em miniatura sobre um mar de resina.',
    macro: '<path d="M10 2h4v5c0 2 3 3 3 6v7a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-7c0-3 3-4 3-6zM7 15h10"/>', micro: '<path d="M3 16h18l-3 5H6zM11 14V3M11 4c5 1 7 5 7 9h-7M9 6c-3 2-4 5-4 7h4"/>' },
  { arq: 'expresso', id: 'espresso', curto: 'Café Expresso', titulo: 'Café Expresso', descricao: 'Da xícara fumegante ao interior da crema, entre bolhas de gás, óleos aromáticos e um grão moído poroso.',
    macro: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h1.500a2.500 2.500 0 0 1 0 5H17M3 21.500h15M8 6c-1-1.500 1-2 0-3.500M12.500 6c-1-1.500 1-2 0-3.500"/>', micro: '<path d="M6 19C2 14 6 5 14 4c5 0 6 4 5 7-2 7-9 11-13 8zM6 19c2-6 6-5 7-8s1-5 3-6"/>' }
];
const arquivo = m => m.titulo + '.html';
const mini = m => { const p = path.join(SRC, 'miniaturas', m.arq + '.webp'); return fs.existsSync(p) ? `background-image:url(data:image/webp;base64,${fs.readFileSync(p).toString('base64')})` : ''; };
const nav = atual => MUNDOS.map(m => `<a href="${encodeURIComponent(arquivo(m))}"${m === atual ? ' aria-current="page"' : ''}><i style="${mini(m)}"></i><span>${m.curto}</span></a>`).join('');

const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215';
const fontes = `@font-face{font-family:'Instrument Sans';font-weight:400 700;font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(FONTS, 'f587e7278012a9e7.woff2')).toString('base64')}) format('woff2');unicode-range:${LATIN}}`;
const locais = { name: 'three-local', setup(b) {
  b.onResolve({ filter: /^three$/ }, () => ({ path: path.join(base, 'build', 'three.module.js') }));
  b.onResolve({ filter: /^three\/addons\// }, a => ({ path: path.join(base, 'examples', 'jsm', a.path.slice(13)) }));
} };

const filtro = process.argv[2];
await Promise.all(MUNDOS.filter(m => (!filtro || m.arq.includes(filtro)) && fs.existsSync(path.join(SRC, 'cenas', m.arq + '.js'))).map(async m => {
  const r = await esbuild.build({ stdin: { contents: ['motor.js', `cenas/${m.arq}.js`, 'interface.js'].map(ler).join('\n'), resolveDir: SRC, sourcefile: m.arq + '.js' }, bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, plugins: [locais], legalComments: 'none', logLevel: 'warning' });
  const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
  const troca = { FONTES: fontes, TITULO: m.titulo, DESCRICAO: m.descricao, MUNDO: m.id, MUNDOS: nav(m), IC_MACRO: m.macro, IC_MICRO: m.micro };
  const html = ler('casca.html').replace(/\{\{(\w+)\}\}/g, (_, k) => troca[k]) + `/* Three.js r${versao.split('.')[1]}, licença MIT, (c) three.js authors */\n${js}\n</script>\n</body>\n</html>\n`;
  fs.writeFileSync(path.join(ROOT, 'Novos', arquivo(m)), html);
  console.log(arquivo(m), Math.round(html.length / 1024) + ' KB');
}));
