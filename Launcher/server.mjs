// Launcher dos Ambientes 3D — servidor local.
// Serve a pasta "3D" inteira (Ambientes 3D, Cenas 3D e Launcher) e monta o catálogo único em /api/apps.
// Uso: node Launcher/server.mjs [--open] [--port 5170] [--no-prebuild]
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat, readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { ensureBuilt, snapshot } from './web/builder.mjs';
import { scanAll, BASE, CONTENT_ROOTS } from './scripts/lib/roots.mjs';

const ROOT = BASE;
const BUILD = String((await stat(fileURLToPath(import.meta.url))).mtimeMs);
const LAUNCHER_DIR = resolve(fileURLToPath(new URL('./web/', import.meta.url)));
const args = process.argv.slice(2);
// Compatibilidade com os caminhos anteriores à organização das pastas.
const movedPaths = JSON.parse(await readFile(join(LAUNCHER_DIR, 'redirecionamentos.json'), 'utf8').catch(() => '[]'))
  .sort((a, b) => b.origem.length - a.origem.length);
const portArg = args.indexOf('--port');
const START_PORT = Number(portArg >= 0 ? args[portArg + 1] : process.env.LAUNCHER_PORT ?? 5170);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.ico': 'image/x-icon', '.avif': 'image/avif', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
  '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.webm': 'video/webm', '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.hdr': 'application/octet-stream',
  '.exr': 'application/octet-stream', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
};

const exists = (p) => stat(p).then(() => true, () => false);

let cache = { at: 0, data: null, projects: new Map() };
async function getApps() {
  if (!cache.data || Date.now() - cache.at > 5000) {
    const { apps, projects } = await scanAll({ staticMode: false });
    cache = { at: Date.now(), data: apps, projects };
  }
  return cache.data;
}

async function serveFile(req, res, filePath) {
  const file = await stat(filePath);
  if (file.isDirectory()) {
    if (!req.url.split('?')[0].endsWith('/')) {
      res.writeHead(301, { Location: req.url.split('?')[0] + '/' }).end();
      return;
    }
    return serveFile(req, res, join(filePath, 'index.html'));
  }
  const type = MIME[extname(filePath).toLowerCase()] ?? 'application/octet-stream';
  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
  const range = req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : file.size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : file.size - 1;
    start = Math.max(0, start); end = Math.min(end, file.size - 1);
    if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${file.size}` }).end(); return; }
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${file.size}`, 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD') return res.end();
    createReadStream(filePath, { start, end }).on('error', () => res.destroy()).pipe(res);
    return;
  }
  res.writeHead(200, { ...headers, 'Content-Length': file.size });
  if (req.method === 'HEAD') return res.end();
  createReadStream(filePath).on('error', () => res.destroy()).pipe(res);
}

const server = createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }).end(); return; }
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname).replaceAll('\\', '/');
    const oldPath = pathname.slice(1);
    const moved = movedPaths.find((m) => oldPath === m.origem || oldPath.startsWith(m.origem + '/'));
    if (moved) {
      const destination = '/' + encodeURIComponent('Ambientes 3D') + '/' + (moved.destino + oldPath.slice(moved.origem.length)).split('/').map(encodeURIComponent).join('/');
      res.writeHead(302, { Location: destination + new URL(req.url, 'http://127.0.0.1').search }).end();
      return;
    }
    if (pathname === '/api/ping') {
      res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Sangi-Root': encodeURIComponent(ROOT),
        'X-Sangi-Build': BUILD,
      }).end('ambientes-3d');
      return;
    }
    if (pathname === '/api/apps' || pathname === '/api/apps.json') {
      const apps = (await getApps()).map((a) => a.kind === 'project' && cache.projects.has(a.id)
        ? { ...a, build: snapshot(cache.projects.get(a.id).dir) } : a);
      const body = JSON.stringify(apps);
      res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' }).end(body);
      return;
    }
    // /play/<id>: abre o jogo; se precisar compilar, mostra a tela de carregamento.
    const play = pathname.match(/^\/play\/([\w-]+)\/?$/);
    if (play) {
      await getApps();
      const p = cache.projects.get(play[1]);
      if (!p) { res.writeHead(302, { Location: '/' }).end(); return; }
      const snap = await ensureBuilt(p.dir, { priority: true, name: p.name });
      if (snap.state === 'ready') { res.writeHead(302, { Location: p.appUrl, 'Cache-Control': 'no-store' }).end(); return; }
      return await serveFile(req, res, join(LAUNCHER_DIR, 'loading.html'));
    }
    const api = pathname.match(/^\/api\/build\/([\w-]+)(\/retry)?$/);
    if (api) {
      await getApps();
      const p = cache.projects.get(api[1]);
      if (!p) { res.writeHead(404).end(); return; }
      const snap = api[2] ? await ensureBuilt(p.dir, { force: true, priority: true, name: p.name }) : snapshot(p.dir);
      const hasDist = await exists(join(p.dir, 'dist', 'index.html'));
      res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' })
        .end(JSON.stringify({ name: p.name, appUrl: p.appUrl, hasDist, ...snap }));
      return;
    }
    // Apps com launcher próprio (ex.: Bússola do Corpo) voltam para o launcher principal.
    if (/\/dist\/launcher\.html$/i.test(pathname)) { res.writeHead(302, { Location: '/' }).end(); return; }
    if (pathname === '/' || pathname === '/index.html') return await serveFile(req, res, join(LAUNCHER_DIR, 'index.html'));
    const route = pathname.replace(/\/$/, '');
    if (/^\/experiencia\/[^/]+$/.test(route)) return await serveFile(req, res, join(LAUNCHER_DIR, 'index.html'));
    const appRoutes = new Set([
      '/explorar', '/novidades', '/colecoes', '/biblioteca', '/favoritos', '/recentes',
      '/laboratorio', '/objetos-3d', '/educativos', '/temas', '/adultos', '/jogos', '/cenas',
      '/infantil', '/configuracoes', '/diagnostico',
    ]);
    if (appRoutes.has(route)) return await serveFile(req, res, join(LAUNCHER_DIR, 'index.html'));
    const page = {
      '/jogos-classico': 'jogos-classico.html', '/ver': 'ver.html', '/home-classica': 'home-classica.html',
    }[route];
    if (page) return await serveFile(req, res, join(LAUNCHER_DIR, page));
    if (pathname.startsWith('/launcher/')) {
      const p = resolve(LAUNCHER_DIR, '.' + pathname.slice('/launcher'.length));
      if (!p.startsWith(LAUNCHER_DIR + sep)) { res.writeHead(404).end(); return; }
      return await serveFile(req, res, p);
    }
    const p = resolve(ROOT, '.' + pathname);
    if (p !== ROOT && !p.startsWith(ROOT + sep)) { res.writeHead(404).end(); return; }
    if (p.split(sep).includes('node_modules') || p.split(sep).includes('.claude')) { res.writeHead(404).end(); return; }
    // Jogos que importam "/Sistema/shared/..." (caminho absoluto) usam a cópia de qualquer pasta de conteúdo.
    if (!(await exists(p))) {
      for (const folder of CONTENT_ROOTS) {
        const alt = resolve(ROOT, folder, '.' + pathname);
        if (await exists(alt)) return await serveFile(req, res, alt);
      }
    }
    await serveFile(req, res, p);
  } catch {
    if (!res.headersSent) res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Não encontrado');
  }
});

function openBrowser(url) {
  const cmd = process.platform === 'win32' ? ['cmd.exe', ['/d', '/c', 'start', '', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(cmd[0], cmd[1], { windowsHide: true, stdio: 'ignore', detached: true }).on('error', () => { }).unref();
}

// Se o launcher já estiver aberto em outra janela, só abre o navegador nele.
async function alreadyRunning() {
  for (let port = START_PORT; port < START_PORT + 20; port++) {
    const res = await fetch(`http://127.0.0.1:${port}/api/ping`, { signal: AbortSignal.timeout(700) }).catch(() => null);
    if (!res) continue;
    const body = await res.text().catch(() => '');
    // Só reaproveita o servidor aberto se ele serve ESTA pasta (evita abrir um launcher antigo).
    if (body === 'ambientes-3d' && decodeURIComponent(res.headers.get('x-sangi-root') ?? '') === ROOT
      && res.headers.get('x-sangi-build') === BUILD) return `http://127.0.0.1:${port}/`;
  }
  return null;
}

function listen(port, tries = 20) {
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && tries > 0) listen(port + 1, tries - 1);
    else { console.error(err.message); process.exit(1); }
  });
  server.listen(port, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${server.address().port}/`;
    console.log('');
    console.log(`  Launcher dos Ambientes 3D aberto em ${url}`);
    console.log('  Deixe esta janela aberta enquanto joga. Feche-a para desligar.');
    console.log('');
    // Ao abrir: confere todos os projetos e compila em segundo plano os que estão desatualizados.
    if (!args.includes('--no-prebuild')) getApps().then(async (apps) => {
      for (const a of apps) {
        const p = a.kind === 'project' && cache.projects.get(a.id);
        if (p) await ensureBuilt(p.dir, { name: p.name });
      }
    }).catch((err) => console.error('[build] verificação inicial falhou:', err.message));
    if (args.includes('--open')) openBrowser(url);
  });
}

const running = args.includes('--open') && !args.includes('--port') ? await alreadyRunning() : null;
if (running) {
  console.log(`O launcher já está aberto em ${running} — abrindo o navegador.`);
  openBrowser(running);
  setTimeout(() => process.exit(0), 300);
} else {
  listen(START_PORT);
}
