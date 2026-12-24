// Launcher/scripts/prepare-online-build.mjs
// Compila os projetos desatualizados e monta a pasta "Launcher/publicacao/" (fora do git) para publicar na Vercel.
// A pasta repete os mesmos endereços do launcher local:
//   index.html, loading.html, ids-antigos.js, capas/  (o vercel.json reescreve /launcher/* para /*)
//   "<pasta de conteúdo>/Jogos/", "<pasta de conteúdo>/Sistema/shared/", Novos/*.html, api/apps.json
//   O vercel.json (na pasta 3D) reescreve /launcher/* para /* e /Sistema/shared/* para "Ambientes 3D/Sistema/shared/*".
// Uso: node Launcher/scripts/prepare-online-build.mjs [--rebuild] [--install-deps] [--output-only] [--no-build] [--out <pasta>]
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { isBuildProject, needsBuild, hasInstalledDependencies, readPackage } from '../web/builder.mjs';
import { generateCatalog, ROOT } from './generate-catalog.mjs';
import { CONTENT_ROOTS } from './lib/roots.mjs';

const IGNORE_NAMES = new Set([
  'node_modules', '.git', '.vite', '_versoes', '.tmp', 'tmp',
  '.dist-launcher-backup', '.launcher-build', '.hyperframes', '.cache',
]);

const LAUNCHER_FILES = ['index.html', 'home-classica.html', 'jogos.html', 'jogos-classico.html', 'ver.html', 'cenas.html', 'infantil.html', 'infantil.json', 'jogos.json', 'loading.html', 'ids-antigos.js'];

function fileHash(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function copyFileIfChanged(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (fs.existsSync(dest)) {
    const srcStat = fs.statSync(src);
    const destStat = fs.statSync(dest);
    if (srcStat.size === destStat.size && fileHash(src) === fileHash(dest)) {
      return false;
    }
  }
  fs.copyFileSync(src, dest);
  return true;
}

function syncDir(src, dest, ignoreSet = IGNORE_NAMES) {
  if (!fs.existsSync(src)) return;
  const srcLstat = fs.lstatSync(src);
  if (srcLstat.isSymbolicLink()) return;
  if (ignoreSet.has(path.basename(src))) return;

  if (!srcLstat.isDirectory()) {
    copyFileIfChanged(src, dest);
    return;
  }

  fs.mkdirSync(dest, { recursive: true });
  const srcEntries = fs.readdirSync(src, { withFileTypes: true });
  const validNames = new Set();

  for (const entry of srcEntries) {
    if (ignoreSet.has(entry.name)) continue;
    if (entry.isSymbolicLink()) continue;
    validNames.add(entry.name);
  }

  for (const existing of fs.readdirSync(dest, { withFileTypes: true })) {
    if (!validNames.has(existing.name)) {
      fs.rmSync(path.join(dest, existing.name), { recursive: true, force: true });
    }
  }

  for (const name of validNames) {
    syncDir(path.join(src, name), path.join(dest, name), ignoreSet);
  }
}

async function findBuildProjects(gamesDir) {
  const found = [];
  const skipWalk = new Set([...IGNORE_NAMES, 'dist', 'src', 'public', 'assets', 'capturas', 'demonstracao', 'shared', 'test', 'tests', 'scripts']);
  async function walk(dir, depth) {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    const files = entries.filter((e) => e.isFile()).map((e) => e.name);
    const dirs = entries.filter((e) => e.isDirectory() && !e.isSymbolicLink()).map((e) => e.name);
    if (dir !== gamesDir && await isBuildProject(dir, files)) { found.push(dir); return; }
    if (depth >= 3) return;
    for (const d of dirs) {
      if (skipWalk.has(d) || d.startsWith('_') || d.startsWith('.')) continue;
      await walk(path.join(dir, d), depth + 1);
    }
  }
  await walk(gamesDir, 0);
  return found;
}

function syncSharedToHtmlCollections(rootDir) {
  rootDir = path.join(rootDir, 'Ambientes 3D');
  const sharedDir = path.join(rootDir, 'Sistema', 'shared');
  const copies = [
    ['imersivo.js', path.join(rootDir, 'Jogos', '1 - Jogos HTML', 'shared')],
    ['imersivo.js', path.join(rootDir, 'Jogos', '9 - Arquivados', 'shared')],
    ['sangi-bridge.js', path.join(rootDir, 'Jogos', '1 - Jogos HTML', 'shared')],
  ];
  for (const [name, destDir] of copies) {
    const src = path.join(sharedDir, name);
    if (fs.existsSync(src) && fs.existsSync(path.dirname(destDir))) copyFileIfChanged(src, path.join(destDir, name));
  }
}

export async function prepareOnlineBuild({
  rootDir = ROOT,
  outDir = path.join(rootDir, 'Launcher', 'publicacao'),
  rebuild = false,
  noBuild = false,
  installDeps = false,
  outputOnly = false,
  quiet = false,
} = {}) {
  const log = (...args) => { if (!quiet) console.log(...args); };
  const launcherDir = path.join(rootDir, 'Launcher', 'web');

  if (!noBuild) {
    const run = (command, dir) => spawnSync(command, {
      cwd: dir, shell: true, windowsHide: true, stdio: quiet ? 'pipe' : 'inherit',
      env: { ...process.env, BROWSER: 'none', FORCE_COLOR: '0', NO_COLOR: '1' },
    });
    const buildProjects = [];
    for (const folder of CONTENT_ROOTS) buildProjects.push(...await findBuildProjects(path.join(rootDir, folder, 'Jogos')));
    // Raízes de dependências compartilhadas (ex.: "Kit 17 Jogos/package.json" com three para "../shared"):
    // pastas-pai de projetos de build que têm package.json com deps mas não são projetos de build.
    if (installDeps) {
      const roots = new Set(buildProjects.map((dir) => path.dirname(dir)));
      for (const dir of roots) {
        if (!fs.existsSync(path.join(dir, 'package.json'))) continue;
        const pkg = await readPackage(dir);
        const deps = Object.keys({ ...pkg?.dependencies, ...pkg?.devDependencies });
        if (!deps.length || pkg?.scripts?.build || await hasInstalledDependencies(dir, deps)) continue;
        const command = fs.existsSync(path.join(dir, 'package-lock.json')) ? 'npm ci' : 'npm install';
        log(`[build] Instalando dependências compartilhadas de ${path.relative(rootDir, dir)}...`);
        const install = run(command + ' --include=dev --no-audit --no-fund', dir);
        if (install.status !== 0) throw new Error(`Falha ao instalar dependências compartilhadas de ${path.relative(rootDir, dir)} (exit ${install.status})`);
      }
    }
    for (const dir of buildProjects) {
      if (!rebuild && !(await needsBuild(dir))) continue;
      const pkg = await readPackage(dir);
      const deps = Object.keys({ ...pkg?.dependencies, ...pkg?.devDependencies });
      if (deps.length && !(await hasInstalledDependencies(dir, deps))) {
        if (!installDeps) throw new Error(`Dependências ausentes para compilar ${path.relative(rootDir, dir)}`);
        const command = fs.existsSync(path.join(dir, 'package-lock.json')) ? 'npm ci' : 'npm install';
        log(`[build] Instalando dependências de ${path.relative(rootDir, dir)}...`);
        const install = run(command + ' --include=dev --no-audit --no-fund', dir);
        if (install.status !== 0) throw new Error(`Falha ao instalar dependências de ${path.relative(rootDir, dir)} (exit ${install.status})`);
      }
      log(`[build] Compilando ${path.relative(rootDir, dir)}...`);
      const res = run('npm run build', dir);
      if (res.status !== 0) throw new Error(`Falha ao compilar ${path.relative(rootDir, dir)} (exit ${res.status})`);
    }
  }

  log('--- 1. Sincronizando Sistema/shared/*.js nas pastas de jogos HTML ---');
  syncSharedToHtmlCollections(rootDir);

  log(`--- 2. Montando ${path.relative(rootDir, outDir) || outDir} (removendo arquivos que sobraram) ---`);
  fs.mkdirSync(outDir, { recursive: true });
  const keep = new Set([...LAUNCHER_FILES, 'capas', 'src', 'styles', ...CONTENT_ROOTS, 'Novos', 'api']);
  for (const e of fs.readdirSync(outDir)) if (!keep.has(e)) fs.rmSync(path.join(outDir, e), { recursive: true, force: true });
  for (const name of LAUNCHER_FILES) {
    const src = path.join(launcherDir, name);
    if (fs.existsSync(src)) copyFileIfChanged(src, path.join(outDir, name));
  }
  syncDir(path.join(launcherDir, 'src'), path.join(outDir, 'src'));
  syncDir(path.join(launcherDir, 'styles'), path.join(outDir, 'styles'));
  syncDir(path.join(launcherDir, 'capas'), path.join(outDir, 'capas'));
  for (const folder of CONTENT_ROOTS) {
    syncDir(path.join(rootDir, folder, 'Jogos'), path.join(outDir, folder, 'Jogos'));
    fs.mkdirSync(path.join(outDir, folder, 'Sistema'), { recursive: true });
    for (const e of fs.readdirSync(path.join(outDir, folder, 'Sistema'))) {
      if (e !== 'shared') fs.rmSync(path.join(outDir, folder, 'Sistema', e), { recursive: true, force: true });
    }
    syncDir(path.join(rootDir, folder, 'Sistema', 'shared'), path.join(outDir, folder, 'Sistema', 'shared'));
  }

  // Novos/ entra no catálogo só pelos HTMLs soltos; as subpastas são fontes e capturas.
  const novos = path.join(rootDir, 'Novos');
  const soltos = fs.existsSync(novos)
    ? fs.readdirSync(novos, { withFileTypes: true }).filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.html'))
    : [];
  fs.rmSync(path.join(outDir, 'Novos'), { recursive: true, force: true });
  for (const e of soltos) {
    copyFileIfChanged(path.join(novos, e.name), path.join(outDir, 'Novos', e.name));
    // Das pastas _*-src entram só as imagens que o HTML cita.
    const citadas = fs.readFileSync(path.join(novos, e.name), 'utf8').match(/_[\w-]+-src\/[\w.-]+\.(?:jpe?g|png|webp|svg)\b/g) || [];
    for (const ref of new Set(citadas)) {
      if (fs.existsSync(path.join(novos, ref))) copyFileIfChanged(path.join(novos, ref), path.join(outDir, 'Novos', ref));
    }
  }

  log('--- 3. Gerando catálogo estático ---');
  const onlineCatalog = path.join(outDir, 'api', 'apps.json');
  const apps = await generateCatalog({
    rootDir, quiet,
    outFiles: outputOnly ? [onlineCatalog] : [path.join(rootDir, 'Launcher', 'api', 'apps.json'), onlineCatalog],
  });
  log(`--- Publicação pronta em ${outDir} (${apps.length} jogos). ---`);
  return apps;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const argv = process.argv.slice(2);
  const args = new Set(argv);
  const outIdx = argv.indexOf('--out');
  prepareOnlineBuild({
    outDir: outIdx >= 0 ? path.resolve(argv[outIdx + 1]) : undefined,
    rebuild: args.has('--rebuild'),
    noBuild: args.has('--no-build'),
    installDeps: args.has('--install-deps'),
    outputOnly: args.has('--output-only'),
  }).catch((err) => {
    console.error('❌ Erro em prepare-online-build:', err.message || err);
    process.exit(1);
  });
}
