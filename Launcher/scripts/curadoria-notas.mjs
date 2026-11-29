// Curadoria automática: nota de 0 a 100 por experiência.
// Uso: node Launcher/scripts/curadoria-notas.mjs
// Saída: Documentos/Curadoria/CURADORIA_NOTAS.md e .json
// A nota mede sinais objetivos no código/arquivos (não substitui jogar). Ver CRITERIOS no relatório.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const absRef = (ref) => {
  for (const f of ['', 'Ambientes 3D', 'Cenas 3D']) { const c = path.join(ROOT, f, ref); if (fs.existsSync(c)) return c; }
  return path.join(ROOT, ref);
};
const apps = JSON.parse(fs.readFileSync(path.join(ROOT, 'Launcher', 'api', 'apps.json'), 'utf8'));
const curadoriaSrc = fs.readFileSync(path.join(ROOT, 'Ambientes 3D', 'Sistema', 'shared', 'launcher-curadoria.js'), 'utf8');
const mobileIds = new Set([...curadoriaSrc.matchAll(/'([a-z0-9][^']*)'/g)].map((m) => m[1]));

const TEXT_EXT = new Set(['.html', '.js', '.mjs', '.css', '.ts', '.tsx']);
const SKIP_DIR = new Set(['node_modules', 'vendor', '.git', 'versoes', 'capturas', 'dist']);
const MAX_FILE = 8_000_000;

// remove blobs (base64, linhas minificadas enormes = bibliotecas embutidas)
function readClean(f) {
  return fs.readFileSync(f, 'utf8')
    .replace(/data:[a-z/+.-]+;base64,[A-Za-z0-9+/=]+/g, 'data:')
    .split('\n').filter((l) => l.length < 4000).join('\n');
}
// segue scripts/imports locais (ex.: /Sistema/shared/engine) até 2 níveis, sem vendor
function followImports(file, seen, depth = 0) {
  if (depth > 2 || !fs.existsSync(file)) return [];
  const out = [];
  for (const m of readClean(file).matchAll(/(?:src=|from\s+|import\(\s*)["']([^"']+\.m?js)["']/g)) {
    const ref = m[1];
    if (/^https?:/.test(ref) || /vendor|three(\.module|-r\d+)?(\.min)?\.js|cdn/i.test(ref)) continue;
    const abs = ref.startsWith('/') ? absRef(decodeURIComponent(ref)) : path.resolve(path.dirname(file), decodeURIComponent(ref));
    if (!abs.startsWith(ROOT) || seen.has(abs) || !fs.existsSync(abs) || fs.statSync(abs).size > MAX_FILE) continue;
    seen.add(abs);
    out.push(readClean(abs), ...followImports(abs, seen, depth + 1));
  }
  return out;
}

function collect(dir, out = [], depth = 0) {
  if (depth > 4 || !fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP_DIR.has(e.name)) collect(path.join(dir, e.name), out, depth + 1); }
    else if (TEXT_EXT.has(path.extname(e.name).toLowerCase())) out.push(path.join(dir, e.name));
  }
  return out;
}

function resolveApp(app) {
  const entry = path.join(ROOT, decodeURIComponent(app.url.split('?')[0]).replace(/^\//, ''));
  const dir = path.dirname(entry);
  const siblings = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.html')) : [];
  let files;
  let root = dir;
  if (path.basename(dir) === 'dist') {
    root = path.dirname(dir);
    files = fs.existsSync(path.join(root, 'src')) ? [path.join(root, 'index.html'), ...collect(path.join(root, 'src'))] : collect(dir);
  }
  else if (siblings.length > 1 || path.basename(dir) === path.basename(path.join(ROOT, 'Ambientes 3D', 'Jogos', '1 - Jogos HTML'))) files = [entry];
  else files = collect(dir);
  const seen = new Set(files);
  const good = files.filter((f) => fs.existsSync(f) && fs.statSync(f).size < MAX_FILE);
  const text = [...good.map(readClean), ...good.filter((f) => /\.(html|m?js)$/.test(f)).flatMap((f) => followImports(f, seen))].join('\n');
  const base = path.basename(entry, '.html');
  const extra = fs.existsSync(root) ? fs.readdirSync(root).map((f) => f.toLowerCase()) : [];
  return { text, bytes: Buffer.byteLength(text), files: files.length, root, extra, base };
}

const count = (t, re) => (t.match(re) || []).length;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// satura suavemente: 0 -> 0, ref -> ~63% do máximo, muito acima -> máximo
const sat = (v, ref, max) => Math.round(max * (1 - Math.exp(-v / ref)));

function score(app) {
  const r = resolveApp(app);
  const t = r.text;
  const s = {};

  // 1. Riqueza de conteúdo (20)
  s.conteudo = sat(r.bytes / 1000, 140, 20);

  // 2. Visual 3D (25)
  const three = /THREE\.|from ['"]three|three(\.module|-r\d+)?(\.min)?\.js|WebGLRenderer|WebGPURenderer/.test(t);
  let v = three ? 6 : 0;
  v += Math.min(5, count(t, /(Directional|Point|Spot|Hemisphere|Ambient|RectArea)Light/g));
  v += /shadowMap|castShadow/.test(t) ? 3 : 0;
  v += Math.min(4, count(t, /MeshStandardMaterial|MeshPhysicalMaterial|ShaderMaterial|onBeforeCompile|MeshToonMaterial/g) ? 4 : 0);
  v += /EffectComposer|UnrealBloom|bloom|fog|Fog\(|FogExp2|toneMapping|environment/i.test(t) ? 3 : 0;
  v += /InstancedMesh|BufferGeometry|Points\(|particle/i.test(t) ? 2 : 0;
  v += /requestAnimationFrame|setAnimationLoop/.test(t) ? 2 : 0;
  s.visual = clamp(v, 0, 25);

  // 3. Interatividade (25)
  const ev = count(t, /addEventListener\(|onclick|onpointer|\.on\(['"]/g);
  let i = sat(ev, 18, 12);
  i += /OrbitControls|pointerdown|pointermove|touchstart|wheel|drag/i.test(t) ? 4 : 0;
  i += /<(input|select|button)[ >]|type=["']range["']/i.test(t) ? 3 : 0;
  i += /score|pontos|nível|nivel|level|missão|missao|objetivo|desafio|meta|progress/i.test(t) ? 4 : 0;
  i += /keydown|keyup|KeyboardEvent/.test(t) ? 2 : 0;
  s.interacao = clamp(i, 0, 25);

  // 4. Experiência e acessibilidade (15)
  let x = 0;
  x += /name=["']viewport["']/.test(t) ? 2 : 0;
  x += mobileIds.has(app.id) ? 4 : 0;
  x += /AudioContext|new Audio\(|\.mp3|\.ogg|\.wav|SpeechSynthesis/i.test(t) ? 2 : 0;
  x += /localStorage|indexedDB|sessionStorage/.test(t) ? 2 : 0;
  x += /aria-|role=["']|prefers-reduced-motion|<label/i.test(t) ? 3 : 0;
  x += /como (jogar|usar)|controles|instru|dica|tutorial|ajuda/i.test(t) ? 2 : 0;
  s.experiencia = clamp(x, 0, 15);

  // 5. Acabamento (10)
  let a = 0;
  a += app.thumb ? 3 : 0;
  a += app.description && app.description.length > 40 ? 2 : 0;
  a += r.extra.some((f) => /readme|relatorio|qa/.test(f)) ? 2 : 0;
  a += /<title>[^<]{4,}<\/title>/.test(t) ? 1 : 0;
  a += /@media|clamp\(|min\(|vw|vh/.test(t) ? 2 : 0;
  s.acabamento = clamp(a, 0, 10);

  // 6. Robustez / autonomia (5)
  let b = 5;
  const cdn = count(t, /https?:\/\/(cdn|unpkg|cdnjs|fonts\.googleapis)/g);
  b -= Math.min(2, cdn > 0 ? 1 + (cdn > 4 ? 1 : 0) : 0);
  b -= count(t, /TODO|FIXME|XXX/g) > 2 ? 1 : 0;
  b -= app.status !== 'ready' ? 3 : 0;
  b += /try\s*{[\s\S]*catch|webglcontextlost|onerror/.test(t) ? 0 : -1;
  s.robustez = clamp(b, 0, 5);

  const total = Object.values(s).reduce((p, c) => p + c, 0);
  return { id: app.id, nome: app.name, colecao: app.collection, kind: app.kind, total, ...s, kb: Math.round(r.bytes / 1000) };
}

const rows = apps.filter((a) => a.url).map(score).sort((p, q) => q.total - p.total || p.nome.localeCompare(q.nome));
const faixa = (n) => (n >= 90 ? 'S — Destaque' : n >= 82 ? 'A — Muito bom' : n >= 72 ? 'B — Bom' : n >= 62 ? 'C — Regular' : 'D — Revisar');

const outDir = path.join(ROOT, 'Ambientes 3D', 'Documentos', 'Curadoria');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'CURADORIA_NOTAS.json'), JSON.stringify(rows.map((r) => ({ ...r, faixa: faixa(r.total) })), null, 1));

const avg = (a) => (a.reduce((p, c) => p + c, 0) / a.length).toFixed(1);
const porColecao = {};
rows.forEach((r) => (porColecao[r.colecao] ||= []).push(r.total));
const dist = {};
rows.forEach((r) => (dist[faixa(r.total)] = (dist[faixa(r.total)] || 0) + 1));

let md = `# Curadoria — nota 0 a 100\n\nGerado por \`node Launcher/scripts/curadoria-notas.mjs\` em ${new Date().toISOString().slice(0, 10)}. ${rows.length} experiências.\n\n`;
md += `> Nota automática a partir de sinais no código e nos arquivos. Mede riqueza, recursos 3D, interatividade, experiência, acabamento e robustez. **Não substitui jogar**: use como triagem para decidir o que revisar primeiro.\n\n`;
md += `## Critérios (100 pontos)\n\n| Critério | Máx. | O que conta |\n|---|---|---|\n`;
md += `| Conteúdo | 20 | volume de código/conteúdo (curva suave) |\n| Visual 3D | 25 | Three.js, luzes, sombras, materiais, névoa/bloom, partículas, loop de animação |\n| Interatividade | 25 | eventos, controles, sliders/botões, metas/pontuação, teclado/toque |\n| Experiência | 15 | viewport, menu mobile curado, áudio, salvamento, acessibilidade, instruções |\n| Acabamento | 10 | miniatura, descrição, README/QA, título, layout responsivo |\n| Robustez | 5 | independência de CDN, tratamento de erro, pendências no código |\n\n`;
md += `## Faixas\n\n${Object.entries(dist).sort().map(([k, v]) => `- **${k}**: ${v}`).join('\n')}\n\n`;
md += `## Média por coleção\n\n| Coleção | Qtd | Média |\n|---|---|---|\n${Object.entries(porColecao).sort((a, b) => avg(b[1]) - avg(a[1])).map(([c, l]) => `| ${c} | ${l.length} | ${avg(l)} |`).join('\n')}\n\n`;
md += `## Ranking completo\n\n| # | Nota | Faixa | Experiência | Coleção | Cont. | 3D | Inter. | Exp. | Acab. | Rob. |\n|---|---|---|---|---|---|---|---|---|---|---|\n`;
rows.forEach((r, i) => {
  md += `| ${i + 1} | **${r.total}** | ${faixa(r.total).split(' ')[0]} | ${r.nome} | ${r.colecao} | ${r.conteudo} | ${r.visual} | ${r.interacao} | ${r.experiencia} | ${r.acabamento} | ${r.robustez} |\n`;
});
fs.writeFileSync(path.join(outDir, 'CURADORIA_NOTAS.md'), md);

console.log(`Curadoria: ${rows.length} experiências · média ${avg(rows.map((r) => r.total))}`);
console.log('Faixas:', dist);
console.log('Top 10:', rows.slice(0, 10).map((r) => `${r.total} ${r.nome}`).join(' | '));
console.log('Bottom 8:', rows.slice(-8).map((r) => `${r.total} ${r.nome}`).join(' | '));
