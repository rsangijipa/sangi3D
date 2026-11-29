import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');
const offlineEngine = fs.readFileSync(path.join(root, 'scripts/offline-engine.txt'), 'utf8').trim();
const css = fs.readFileSync(path.join(srcDir, 'styles.css'), 'utf8');
const bodyHtml = fs.readFileSync(path.join(srcDir, 'template.html'), 'utf8');

// Topological / explicit module order so all ES modules bundle cleanly into a single standalone module script
const moduleOrder = [
  'core/Config.js',
  'core/Utils.js',
  'core/QualityManager.js',
  'core/Engine.js',
  'core/Diagnostics.js',
  'scene/Materials.js',
  'scene/Lighting.js',
  'food/Ingredients.js',
  'food/FoodGeometry.js',
  'food/Decorations.js',
  'sim/FoodPhysics.js',
  'sim/ThermalSimulation.js',
  'sim/MixingSimulation.js',
  'sim/CreamSimulation.js',
  'sim/CuttingSystem.js',
  'sim/PipingSystem.js',
  'fx/ParticleSystem.js',
  'audio/AudioSystem.js',
  'scene/World.js',
  'input/CameraController.js',
  'input/InteractionController.js',
  'game/RecipeSystem.js',
  'game/OrderSystem.js',
  'game/ProgressionSystem.js',
  'storage/SaveSystem.js',
  'ui/Accessibility.js',
  'ui/Fallback2D.js',
  'ui/UI.js',
  'main.js',
];

function stripModuleSyntax(code) {
  // Remove import statements (both single-line and multi-line)
  let out = code.replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '');
  // Replace `export default` or `export ` keywords
  out = out.replace(/^\s*export\s+default\s+/gm, '');
  out = out.replace(/^\s*export\s+(?=(const|let|var|function|async\s+function|class)\b)/gm, '');
  out = out.replace(/^\s*export\s*\{[^}]*\};?\s*$/gm, '');
  return out;
}

const bundledModules = moduleOrder
  .map((rel) => {
    const full = path.join(srcDir, rel);
    const code = fs.readFileSync(full, 'utf8');
    return `// === MODULE: ${rel} ===\n${stripModuleSyntax(code)}\n`;
  })
  .join('\n');

const standaloneHtml = `<!DOCTYPE html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
    <meta
      name="description"
      content="Maison Amélie 3D — Simulador avançado de confeitaria artesanal em Three.js. Prepare ingredientes, misture, asse, monte, espatule e decore bolos."
    />
    <title>Confeitaria de Bolos 3D | Maison Amélie</title>
    <link rel="icon" href="data:;base64,iVBORw0KGgo=" />
    <style>
${css}
    </style>
    <script type="importmap">
      {
        "imports": {
          "three": "https://cdn.jsdelivr.net/npm/three@0.168.0/build/three.module.js",
          "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.168.0/examples/jsm/"
        }
      }
    </script>
  </head>
  <body>
${bodyHtml}
    <script type="module">
${bundledModules}
    </script>
    <!-- Motor integrado Three.js r168 (MIT License - Copyright 2010-2024 three.js authors) -->
    <script type="application/octet-stream" id="offlineEngine">${offlineEngine}</script>
  </body>
</html>
`;

fs.writeFileSync(path.join(root, 'index.html'), standaloneHtml, 'utf8');

const devHtml = `<!DOCTYPE html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
    <meta
      name="description"
      content="Maison Amélie 3D — Simulador avançado de confeitaria artesanal (Desenvolvimento Modular)."
    />
    <title>Confeitaria de Bolos 3D | Maison Amélie (Dev)</title>
    <link rel="icon" href="data:;base64,iVBORw0KGgo=" />
    <link rel="stylesheet" href="./src/styles.css" />
    <script type="importmap">
      {
        "imports": {
          "three": "https://cdn.jsdelivr.net/npm/three@0.168.0/build/three.module.js",
          "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.168.0/examples/jsm/"
        }
      }
    </script>
  </head>
  <body>
${bodyHtml}
    <script type="module" src="./src/main.js"></script>
    <script type="application/octet-stream" id="offlineEngine">${offlineEngine}</script>
  </body>
</html>
`;

fs.writeFileSync(path.join(root, 'dev.html'), devHtml, 'utf8');
console.log('Built index.html (' + standaloneHtml.length + ' bytes) and dev.html');

// Launcher/catálogo esperam dist/index.html para projetos com package.json.
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.copyFileSync(path.join(root, 'index.html'), path.join(root, 'dist', 'index.html'));
console.log('Copied index.html -> dist/index.html');
