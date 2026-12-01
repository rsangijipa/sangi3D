// Raízes do projeto 3D: a pasta-mãe "3D" guarda as pastas de conteúdo e a pasta Launcher.
// Cada pasta de conteúdo tem a mesma estrutura: Jogos/<n> - <Coleção>/ e Sistema/shared.
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanCatalog } from './catalog.mjs';

export const BASE = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const LAUNCHER = join(BASE, 'Launcher');
export const WEB = join(LAUNCHER, 'web');
export const COVER_DIR = join(WEB, 'capas');
export const CATALOG_FILE = join(LAUNCHER, 'api', 'apps.json');
export const ONLINE_DIR = join(LAUNCHER, 'publicacao');
// Pastas de conteúdo (ordem = ordem de varredura). Nova pasta? Basta incluir aqui.
// 'Cenas 3D' removido após migração para 'Ambientes 3D/Jogos/7 - Cenas 3D' (fonte canônica).
export const CONTENT_ROOTS = ['Ambientes 3D'];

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
  const ids = new Set();
  for (const a of apps) if (ids.has(a.id)) throw new Error(`id duplicado no catálogo: ${a.id}`);
  else ids.add(a.id);
  return { apps, projects };
}
