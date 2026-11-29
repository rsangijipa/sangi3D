import { expect, it } from 'vitest';
import { offline } from '../tools/offline-plugin.mjs';

function generated(order: string[], changed = false) {
  const assets: Record<string, any> = {
    'a.js': { type: 'chunk', code: changed ? 'export const a=2;' : 'export const a=1;' },
    'b.css': { type: 'asset', source: 'body{color:white}' },
  };
  let result = '';
  const plugin = offline() as any;
  plugin.generateBundle.call({ emitFile: (asset: any) => { result = asset.source; } }, {}, Object.fromEntries(order.map(k => [k, assets[k]])));
  return result;
}
it('generates identical precache and revision regardless of bundle insertion order', () => {
  expect(generated(['a.js', 'b.css'])).toBe(generated(['b.css', 'a.js']));
});
it('changes the revision when asset content changes', () => {
  expect(generated(['a.js', 'b.css'])).not.toBe(generated(['a.js', 'b.css'], true));
});
