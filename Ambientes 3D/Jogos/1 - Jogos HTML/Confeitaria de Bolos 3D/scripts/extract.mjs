import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const match = html.match(/id="offlineEngine">([^<]+)</);
if (!match) throw new Error('offlineEngine not found');
fs.mkdirSync(path.join(dir, 'scripts'), { recursive: true });
fs.writeFileSync(path.join(dir, 'scripts/offline-engine.txt'), match[1].trim(), 'utf8');
fs.copyFileSync(
  path.join(dir, 'index.html'),
  'C:/Users/aless/.gemini/antigravity/brain/0584d885-5ea7-4c0f-99b7-95f5e0987925/scratch/original_index.html'
);
console.log('Extracted offline-engine.txt:', match[1].trim().length, 'chars');
