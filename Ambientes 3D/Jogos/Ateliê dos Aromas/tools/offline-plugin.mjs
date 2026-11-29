import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

/** @returns {import('vite').Plugin} */
export function offline() {
  return {
    name: 'atelie-offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const worker = readFileSync(new URL('../src/pwa/sw.js', import.meta.url), 'utf8');
      const publicFiles = ['manifest.webmanifest', 'icon.svg'];
      const files = [...new Set(['index.html', ...publicFiles, ...Object.keys(bundle)])].sort();
      const revision = createHash('sha256').update(worker).update(JSON.stringify(files));
      for (const [name, asset] of Object.entries(bundle).sort(([a], [b]) => a.localeCompare(b, 'en'))) {
        revision.update(name).update(asset.type === 'chunk' ? asset.code : asset.source);
      }
      for (const file of publicFiles) revision.update(readFileSync(new URL(`../public/${file}`, import.meta.url)));
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: worker.replace('__RELEASE__', revision.digest('hex').slice(0, 12))
          .replace("'__PRECACHE__'", JSON.stringify(files)),
      });
    },
  };
}
