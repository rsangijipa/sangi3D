// Raízes do projeto 3D: a pasta-mãe "3D" guarda as pastas de conteúdo e a pasta Launcher.
// Cada pasta de conteúdo tem a mesma estrutura: Jogos/<n> - <Coleção>/ e Sistema/shared.
import { dirname, join, resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { scanCatalog } from './catalog.mjs';

export const BASE = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const LAUNCHER = join(BASE, 'Launcher');
export const WEB = join(LAUNCHER, 'web');
export const COVER_DIR = join(WEB, 'capas');
export const CATALOG_FILE = join(LAUNCHER, 'api', 'apps.json');
export const ONLINE_DIR = join(LAUNCHER, 'publicacao');
// Pastas de conteúdo (ordem = ordem de varredura). Nova pasta? Basta incluir aqui.
export const CONTENT_ROOTS = ['Ambientes 3D', 'Cenas 3D'];

const enc = (folder) => '/' + encodeURIComponent(folder);
const pre = (folder, url) => (typeof url === 'string' && url.startsWith('/') && !url.startsWith('/launcher/') && !url.startsWith('/play/') ? enc(folder) + url : url);
const prePath = (folder, p) => (typeof p === 'string' && p ? `${folder}/${p.replaceAll('\\', '/')}` : p);
const strip = (folder, url) => (typeof url === 'string' && url.startsWith(enc(folder) + '/') ? url.slice(enc(folder).length) : url);
const stripPath = (folder, p) => (typeof p === 'string' && p.startsWith(folder + '/') ? p.slice(folder.length + 1) : p);

function map(app, fu, fp) {
  const out = { ...app };
  for (const k of ['url', 'direct', 'thumb', 'doc']) if (k in out) out[k] = fu(out[k]);
  if ('path' in out) out.path = fp(out.path);
  if (Array.isArray(out.versions)) out.versions = out.versions.map((v) => ({ ...v, url: fu(v.url), path: fp(v.path) }));
  return out;
}

/** Varre todas as pastas de conteúdo e devolve o catálogo único, com URLs a partir de "3D/". */
export async function scanAll({ base = BASE, staticMode = false, existingCatalog = null } = {}) {
  const apps = [];
  const projects = new Map();
  for (const folder of CONTENT_ROOTS) {
    const prev = existingCatalog
      ? existingCatalog.filter((a) => stripPath(folder, a.path) !== a.path).map((a) => map(a, (u) => strip(folder, u), (p) => stripPath(folder, p)))
      : null;
    const res = await scanCatalog({ rootDir: join(base, folder), coverDir: join(base, 'Launcher', 'web', 'capas'), staticMode, existingCatalog: prev });
    for (const a of res.apps) apps.push(map(a, (u) => pre(folder, u), (p) => prePath(folder, p)));
    for (const [id, p] of res.projects) projects.set(id, { ...p, appUrl: pre(folder, p.appUrl) });
  }

  // Varre também arquivos HTML avulsos em "Novos/"
  const { readdir, readFile, stat } = await import('node:fs/promises');
  const novosDir = join(base, 'Novos');
  try {
    const entries = await readdir(novosDir, { withFileTypes: true });
    for (const ent of entries) {
      if (!ent.isFile() || !ent.name.toLowerCase().endsWith('.html')) continue;
      const fullPath = join(novosDir, ent.name);
      const st = await stat(fullPath);
      const sobre = (await readFile(fullPath, 'utf8')).match(/<meta\s+name="description"\s+content="([^"]*)"/i)?.[1];
      const baseName = ent.name.replace(/\.html$/i, '');
      const slug = baseName
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const url = '/Novos/' + encodeURIComponent(ent.name);
      const title = baseName.replace(/^\d+-/, '');
      const name = apps.some((app) => app.name === title) ? `${title} — Novos Estudos 3D` : title;
      const cover = `novos-${slug}.webp`;
      apps.push({
        id: `novos-${slug}`,
        name,
        fullTitle: baseName,
        collection: 'Novos Estudos 3D',
        kind: 'html',
        status: 'ready',
        engine: 'Three.js',
        description: sobre || 'Estudo 3D interativo em botânica, materiais e geometria orgânica.',
        url,
        direct: url,
        ...(existsSync(join(base, 'Launcher', 'web', 'capas', cover)) ? { thumb: `/launcher/capas/${cover}` } : {}),
        path: `Novos/${ent.name}`,
        mtime: st.mtimeMs
      });
    }
  } catch (error) {
    // A pasta é opcional; outras falhas devem interromper a geração.
    if (error.code !== 'ENOENT' || error.path !== novosDir) throw error;
  }

  const ids = new Set();
  for (const a of apps) if (ids.has(a.id)) throw new Error(`id duplicado no catálogo: ${a.id}`);
  else ids.add(a.id);
  return { apps, projects };
}
