// Full-page Escola do Artesão with the original lesson, practice, and demo flows.
import { G as GState } from '../core/state.js';
import { button, el, line, meter, note } from './widgets.js';
import { archivePage, archiveStandfirst } from './ArchiveLayout';
import { color, names } from '../data/catalog.js';
import { RECIPES } from '../data/recipes.js';
import { toast, tone } from '../audio/feedback.js';
import { MODULES, NOTES, SCHOOL_NOTE, certified, completeModule, isDone, progress, runDemo, school_, stopDemo, type Module } from '../education/LessonManager';

const G = GState as any;
type View =
  | { mode: 'list' }
  | { mode: 'module'; id: string }
  | { mode: 'quiz'; id: string; answers: number[] }
  | { mode: 'identify'; id: string; options: string[]; answer: string; family: string; result?: string }
  | { mode: 'log' };

let view: View = { mode: 'list' };
const moduleById = (id: string) => MODULES.find((module) => module.id === id);
const shuffle = <T>(entries: T[]) => entries.map(value => [Math.random(), value] as const).sort((a, b) => a[0] - b[0]).map((entry) => entry[1]);

function chips(container: HTMLElement, ingredients: string[]) {
  const row = el('div', undefined, 'chips');
  for (const name of ingredients) {
    const chip = el('span', undefined, 'chip');
    const dot = el('i', undefined, 'dot');
    dot.style.background = color(name);
    chip.append(dot, el('span', name));
    row.append(chip);
  }
  container.append(row);
}

function newIdentify(module: Module, family: string): View {
  const answer = shuffle(NOTES[family])[0];
  const others = shuffle(names.filter((name: string) => !NOTES[family].includes(name) && Object.values(NOTES).some(list => list.includes(name)))).slice(0, 3);
  return { mode: 'identify', id: module.id, options: shuffle([answer, ...others]), answer, family };
}

export function renderSchool(rerender: () => void, newBatch: (recipe: number, mode: string, moduleId?: string) => void): HTMLElement {
  const go = (next: View) => {
    view = next;
    rerender();
    document.getElementById('panel')!.scrollTop = 0;
    document.getElementById('archive-title')?.focus();
  };
  const { done, total } = progress();
  if (view.mode === 'list') {
    const { panel, page, controls } = archivePage('school', 'Escola do artesão', 'Estude as técnicas do ateliê, acompanhe as demonstrações e pratique no seu ritmo.');
    controls.append(button('Diário de aprendizagem', () => go({ mode: 'log' })));
    page.append(el('p', `${done} de ${total} módulos concluídos`, 'archive-stat'));
    meter(page, done / total * 100);
    if (certified()) note(page, 'Certificado de Mestre Artesão conquistado. Todos os módulos foram concluídos.');
    const grid = el('div', undefined, 'archive-grid');
    for (const module of MODULES) {
      const { card, body } = archiveStandfirst(module.title, module.summary);
      const score = school_().done[module.id];
      if (score != null) body.append(el('p', `Concluído · melhor nota ${score}%`, 'archive-stat'));
      const actions = el('div', undefined, 'archive-actions');
      actions.append(button(isDone(module.id) ? 'Rever módulo' : 'Estudar', () => go({ mode: 'module', id: module.id }), 'primary'));
      body.append(actions);
      grid.append(card);
    }
    page.append(grid);
    note(page, SCHOOL_NOTE);
    return panel;
  }

  if (view.mode === 'log') {
    const { panel, page, controls } = archivePage('school', 'Diário de aprendizagem', `${done} de ${total} módulos concluídos`);
    controls.append(button('Voltar aos módulos', () => go({ mode: 'list' })));
    const log = school_().log;
    if (!log.length) note(page, 'Conclua um questionário para registrar aqui.');
    const practices = school_().practices ?? [];
    if (practices.length) {
      page.append(el('h3', 'Práticas realizadas'));
      for (const attempt of practices.slice(0, 30)) line(page, moduleById(attempt.id)?.title ?? attempt.id, `${RECIPES[attempt.recipe]?.name ?? 'Receita histórica'} · ${attempt.quality}% · dia ${attempt.day}`);
    }
    for (const attempt of log.slice(0, 30)) line(page, moduleById(attempt.id)?.title ?? attempt.id, `${attempt.score}% · dia ${attempt.day}`);
    return panel;
  }

  const module = moduleById(view.id)!;
  if (view.mode === 'module') {
    const { panel, page, controls } = archivePage('school', module.title, module.summary);
    controls.append(button('Voltar aos módulos', () => { stopDemo(); go({ mode: 'list' }); }));
    const layout = el('div', undefined, 'archive-detail archive-lesson');
    const reading = el('article', undefined, 'archive-reading');
    reading.append(el('h3', 'Leitura'));
    for (const text of module.sections) reading.append(el('p', text));
    if (module.materials?.length) {
      reading.append(el('h3', 'Materiais'));
      chips(reading, module.materials);
    }
    const { card, body } = archiveStandfirst('Atividades', 'Pratique o conteúdo e confira seu entendimento no questionário.');
    const practice = el('div', undefined, 'archive-actions');
    if (module.demo?.length) {
      practice.append(button('Ver demonstração 3D', () => {
        document.body.classList.add('collapsed');
        G.tab = 'Escola';
        runDemo(module, () => document.body.classList.remove('collapsed'));
      }));
    }
    if (module.practice?.kind === 'identify') {
      const family = module.practice.category;
      practice.append(button('Identificar ingredientes', () => go(newIdentify(module, family))));
    } else if (module.practice?.kind === 'batch') {
      const recipeId = module.practice.recipe;
      const index = RECIPES.findIndex(recipe => recipe.id === recipeId);
      if (index >= 0) practice.append(button(`Praticar ${RECIPES[index].name}`, () => { stopDemo(); newBatch(index, 'lesson', module.id); }));
    }
    body.append(practice);
    body.append(button(isDone(module.id) ? 'Refazer questionário' : 'Abrir questionário', () => {
      go({ mode: 'quiz', id: module.id, answers: module.quiz.map(() => -1) });
    }, 'wide primary'));
    layout.append(reading, card);
    page.append(layout);
    return panel;
  }

  if (view.mode === 'identify') {
    const current = view;
    const { panel, page, controls } = archivePage('school', 'Identificar ingredientes', `Qual destes ingredientes tem nota ${current.family}?`);
    controls.append(button('Voltar ao módulo', () => go({ mode: 'module', id: module.id })));
    if (current.result) note(page, current.result);
    const choices = el('div', undefined, 'archive-actions');
    for (const ingredient of current.options) {
      choices.append(button(ingredient, () => {
        if (ingredient === current.answer) {
          toast(`Isso! ${ingredient} tem nota ${current.family}.`);
          tone(660);
          const next = newIdentify(module, current.family);
          if (next.mode === 'identify') next.result = `Resposta correta: ${ingredient}.`;
          go(next);
        } else {
          toast(`${ingredient} não tem nota ${current.family}. Tente de novo.`);
          tone(150);
        }
      }));
    }
    page.append(choices);
    return panel;
  }

  const current = view;
  const { panel, page, controls } = archivePage('school', `Questionário · ${module.title}`, `${module.quiz.length} perguntas`);
  controls.append(button('Voltar ao módulo', () => go({ mode: 'module', id: module.id })));
  const form = el('form', undefined, 'archive-rubric archive-reading') as HTMLFormElement;
  module.quiz.forEach((question, index) => {
    const field = el('fieldset');
    field.append(el('legend', `${index + 1}. ${question.q}`));
    question.o.forEach((option, answer) => {
      const label = el('label');
      const input = el('input') as HTMLInputElement;
      input.type = 'radio';
      input.name = `question-${index}`;
      input.value = String(answer);
      input.required = true;
      input.checked = current.answers[index] === answer;
      input.onchange = () => { current.answers[index] = answer; };
      label.append(input, el('span', option));
      field.append(label);
    });
    form.append(field);
  });
  const submit = button('Enviar respostas', null, 'primary');
  submit.type = 'submit';
  form.append(submit);
  form.onsubmit = event => {
    event.preventDefault();
    const right = module.quiz.filter((question, index) => question.a === current.answers[index]).length;
    const score = Math.round(right / module.quiz.length * 100);
    if (score >= 50) {
      const { first } = completeModule(module.id, score);
      toast(`${score}% de acertos${first ? ' · +15 XP · +8 ◈' : ''}`);
      tone(700);
    } else {
      toast(`${score}% de acertos. Releia o módulo e tente de novo.`);
      tone(150);
    }
    go({ mode: 'module', id: module.id });
  };
  page.append(form);
  return panel;
}
