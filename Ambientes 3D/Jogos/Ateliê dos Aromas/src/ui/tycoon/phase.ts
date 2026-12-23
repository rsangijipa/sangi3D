// Phase goals and the step up to the next phase.
import { act } from '../../gameplay/tycoon/runtime';
import { advancePhase, goals, goalsMet } from '../../gameplay/tycoon/Progress';
import { PHASES, type TycoonSave } from '../../gameplay/tycoon/State';
import { button, el, meter } from '../widgets.js';
import { amount, coins, PHASE_NEWS } from './texts';

let news = 0;

export function phaseGoals(panel: HTMLElement, s: TycoonSave): () => void {
  const rows = goals(s).map(goal => {
    const row = el('div', undefined, 'goal') as HTMLElement, value = el('b') as HTMLElement;
    row.append(el('span', goal.label), value);
    meter(row, 0);
    panel.append(row);
    return { value, bar: row.querySelector<HTMLElement>('.meter span')!, row };
  });
  const update = () => goals(s).forEach((goal, i) => {
    const row = rows[i];
    if (!row) return;
    const done = goal.current >= goal.target;
    row.value.textContent = `${done ? '✓ ' : ''}${amount(goal.current)}/${amount(goal.target)}`;
    row.bar.style.width = `${Math.max(0, Math.min(100, goal.current / goal.target * 100))}%`;
    row.row.classList.toggle('done', done);
  });
  update();
  return update;
}

/** Button to move up, with what comes next and what it costs. */
export function phaseGate(panel: HTMLElement, s: TycoonSave): void {
  const { phase } = s.tycoon;
  if (phase >= PHASES.length || !goalsMet(s)) return;
  const next = PHASES[phase], card = el('section', undefined, 'result-card ok') as HTMLElement;
  card.append(el('h3', `Próxima fase: ${next.name}`), el('p', PHASE_NEWS[next.id]),
    el('p', `O aluguel passa de ${coins(PHASES[phase - 1].rent)} para ${coins(next.rent)} por dia.`, 'small'),
    button(`Avançar para ${next.name}`, () => { news = next.id; act(advancePhase); }, 'wide primary'));
  panel.append(card);
}

/** Shown once after moving up. */
export function phaseNews(panel: HTMLElement, s: TycoonSave, dismiss: () => void): void {
  if (news !== s.tycoon.phase) return;
  const card = el('section', undefined, 'result-card ok') as HTMLElement;
  card.append(el('h3', `Bem-vindo à fase ${news}: ${PHASES[news - 1].name}`), el('p', PHASE_NEWS[news]),
    button('Entendi', () => { news = 0; dismiss(); }, 'wide'));
  panel.append(card);
}
