import { it } from 'vitest';
import { play } from '../../../tests/tycoon/bot';
const N = Number(process.env.SIM_RUNS ?? 20), styles = (process.env.STYLES ?? 'equilibrado,precoAlto,precoBaixo,poucoAtendimento').split(',');
const q = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))];
it('sim', () => { for (const style of styles) { const rs = Array.from({ length: N }, (_, i) => play(style as any, (i + 1) * 7919, 200));
  console.log(style, 'travou', rs.filter(r => r.stuck).length, 'empr', rs.reduce((a, r) => a + r.loans, 0), 'rein', rs.reduce((a, r) => a + r.restarts, 0),
    [0,1,2,3,4,5].map(i => { const a = rs.map(r => r.days[i]).filter(x => x != null); return `F${i+1} ${q(a,.1)}-${q(a,.5)}-${q(a,.9)}`; }).join(' | '), 'total', q(rs.map(r => r.days.reduce((a, b) => a + b, 0)), .5)); } }, 600000);
