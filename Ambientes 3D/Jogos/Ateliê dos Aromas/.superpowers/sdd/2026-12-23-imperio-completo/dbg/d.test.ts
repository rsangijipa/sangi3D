import { it } from 'vitest';
import { play } from '../../../../tests/tycoon/bot';
import { masteredCount } from '../../../../src/gameplay/tycoon/Progress';
it('d', () => { for (const seed of [1,2,3]) { const { state: s, days } = play('equilibrado', seed*7919, 18); const t = s.tycoon;
 console.log(days, t.phase, Math.round(t.phaseProfit), masteredCount(s)); console.log(t.history.map(h=>[h.day,'v',h.sales,'e',h.orders,'l',Math.round(h.profit),'u',h.units,'rep',h.rep,'perd',h.missed].join(' ')).join('\n')); } }, 60000);
