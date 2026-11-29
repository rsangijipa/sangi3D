import '../styles/archive.css';
import { el } from './widgets.js';

export function archivePage(kind: string, title: string, description: string) {
  const panel = document.getElementById('panel')!;
  const page = el('section', undefined, `archive-page archive-${kind}`);
  const intro = el('div', undefined, 'archive-intro');
  const heading = el('h2', title);
  heading.id = 'archive-title';
  heading.tabIndex = -1;
  page.setAttribute('aria-labelledby', heading.id);
  const copy = el('div');
  copy.append(heading, el('p', description));
  const controls = el('div', undefined, 'archive-actions');
  intro.append(copy, controls);
  page.append(intro);
  panel.replaceChildren(page);
  return { panel, page, controls, heading };
}

export function archiveStandfirst(title: string, description: string) {
  const card = el('article', undefined, 'archive-card');
  const body = el('div', undefined, 'archive-card-body');
  body.append(el('h3', title), el('p', description));
  card.append(body);
  return { card, body };
}

export function archiveText(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR').trim();
}
