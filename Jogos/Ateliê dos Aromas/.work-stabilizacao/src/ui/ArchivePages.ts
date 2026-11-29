// Two dedicated reference pages: batch history and the aroma almanac.
import { G as GState, fresh, plantable } from '../core/state.js';
import { color, names } from '../data/catalog.js';
import { RECIPES } from '../data/recipes.js';
import { familyOf } from '../education/LessonManager';
import { PACKAGING } from '../gameplay/production.js';
import { archivePage, archiveStandfirst, archiveText } from './ArchiveLayout';
import { lotIllustration, recipeIllustration } from './Illustrations';
import { button, el, line, meter, note } from './widgets.js';

const G = GState as any;
const gardenIngredients = new Set(plantable());

interface RecordedLot {
  recipe: number;
  shape?: string;
  packaging?: string;
  ingredients?: Record<string, number>;
  name?: string;
  q: number;
  day: number;
  mode?: string;
  unit?: string;
  inspection?: Record<string, number>;
}

const MILESTONES = [
  ['Dosagem', 'dose'], ['Moagem', 'grind'], ['Peneiração', 'sieve'], ['Mistura', 'mix'],
  ['Hidratação', 'hydration'], ['Modelagem', 'shape'], ['Cura', 'cure'], ['Acendimento', 'ignition'],
  ['Regularidade', 'regularity'], ['Continuidade', 'continuity'], ['Integridade', 'integrity'],
  ['Formação de cinzas', 'ash'], ['Perfil aromático', 'aroma'],
];
const entryTitle = (lot: RecordedLot) => lot.name || RECIPES[lot.recipe]?.name || 'Mistura autoral';
const packagingName = (lot: RecordedLot) => PACKAGING[lot.packaging as keyof typeof PACKAGING]?.label;
let historyQuery = '';
let historyFilter = '';
let catalog = false;
let visibleLots = 24;
let openedLot: RecordedLot | null = null;
let archiveScroll = 0;

function downloadLog(lots: RecordedLot[]) {
  const link = el('a') as HTMLAnchorElement;
  link.href = URL.createObjectURL(new Blob([JSON.stringify(lots, null, 2)], { type: 'application/json' }));
  link.download = 'diario-aromas.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function imageOfLot(lot: RecordedLot, galleryArt?: WeakMap<RecordedLot, HTMLCanvasElement>) {
  const existing = galleryArt?.get(lot);
  if (existing) return existing;
  const illustration = lotIllustration(lot);
  illustration.classList.add('archive-art');
  galleryArt?.set(lot, illustration);
  return illustration;
}

function renderLotDetail(lot: RecordedLot, rerender: () => void) {
  const { panel, page, controls } = archivePage('collection', entryTitle(lot), `${lot.shape ?? 'Formato não registrado'} · dia ${lot.day} · qualidade ${lot.q}%`);
  controls.append(button('Voltar à coleção', () => {
    openedLot = null;
    renderCollection(rerender);
    panel.scrollTop = archiveScroll;
    document.getElementById('archive-title')?.focus({ preventScroll: true });
  }));
  const split = el('div', undefined, 'archive-detail');
  const record = el('section');
  if (packagingName(lot)) line(record, 'Embalagem', packagingName(lot));
  const amounts = Object.entries(lot.ingredients ?? {}).filter(([, count]) => count > 0);
  if (amounts.length) {
    record.append(el('h3', 'Ingredientes do lote'));
    for (const [name, amount] of amounts) line(record, name, `${amount} ${lot.unit ?? 'un.'}`);
  }
  if (lot.inspection) {
    record.append(el('h3', 'Inspeção virtual'));
    for (const [label, key] of MILESTONES) if (key in lot.inspection) line(record, label, `${lot.inspection[key]}%`);
    line(record, 'Qualidade final', `${lot.q}%`);
  } else note(record, 'Este lote foi registrado antes da inclusão do relatório de inspeção.');
  split.append(imageOfLot(lot), record);
  page.append(split);
  return panel;
}

export function renderCollection(rerender: () => void): HTMLElement {
  const lots: RecordedLot[] = G.S.collection ?? [];
  if (openedLot && lots.includes(openedLot)) return renderLotDetail(openedLot, rerender);
  openedLot = null;
  const recipesTried = new Set(lots.filter(lot => lot.mode !== 'free' && RECIPES[lot.recipe]).map(lot => lot.recipe));
  const { panel, page, controls } = archivePage('collection', 'Coleção do artesão', `${lots.length} ${lots.length === 1 ? 'lote concluído' : 'lotes concluídos'} · ${recipesTried.size} de ${RECIPES.length} receitas experimentadas`);
  controls.append(button('Exportar diário JSON', () => downloadLog(lots)));
  meter(page, recipesTried.size / RECIPES.length * 100);

  const tabs = el('div', undefined, 'archive-tabs');
  for (const [isCatalog, title] of [[false, 'Lotes produzidos'], [true, 'Catálogo de descobertas']] as const) {
    const tab = button(title, () => {
      catalog = isCatalog;
      renderCollection(rerender);
      document.querySelector<HTMLButtonElement>('.archive-tabs [aria-pressed="true"]')?.focus();
    }, catalog === isCatalog ? 'active' : '');
    tab.setAttribute('aria-pressed', String(catalog === isCatalog));
    tabs.append(tab);
  }
  page.append(tabs);

  if (catalog) {
    const gallery = el('div', undefined, 'archive-grid');
    RECIPES.forEach((recipe, index) => {
      const tried = recipesTried.has(index);
      const { card } = archiveStandfirst(recipe.name, tried ? 'Receita experimentada' : 'A preparar');
      const img = el('img', undefined, 'archive-art') as HTMLImageElement;
      img.src = recipeIllustration(recipe.id);
      img.alt = `Ilustração da receita ${recipe.name}`;
      img.loading = 'lazy';
      img.decoding = 'async';
      card.prepend(img);
      gallery.append(card);
    });
    page.append(gallery);
  } else if (!lots.length) {
    const { card, body } = archiveStandfirst('Seu primeiro lote', 'Quando você concluir uma produção na oficina, a ilustração e a inspeção do lote aparecerão aqui.');
    body.append(button('Abrir livro de receitas', () => { G.tab = 'Receitas'; rerender(); }, 'primary'));
    page.append(card);
  } else {
    const form = el('div', undefined, 'archive-filter');
    const search = el('input') as HTMLInputElement;
    search.type = 'text';
    search.placeholder = 'Buscar lote pelo nome ou ingrediente';
    search.setAttribute('aria-label', 'Buscar lotes');
    search.value = historyQuery;
    const filter = el('select') as HTMLSelectElement;
    filter.setAttribute('aria-label', 'Formato do lote');
    for (const [value, text] of [['', 'Todos os formatos'], ['Cone', 'Cone'], ['Bolinha', 'Bolinha'], ['Vareta', 'Vareta']]) {
      const option = el('option', text) as HTMLOptionElement;
      option.value = value;
      filter.append(option);
    }
    filter.value = historyFilter;
    form.append(search, filter);
    const gallery = el('div', undefined, 'archive-grid');
    const status = el('p', undefined, 'archive-stat');
    status.setAttribute('aria-live', 'polite');
    const galleryArt = new WeakMap<RecordedLot, HTMLCanvasElement>();
    const more = button('Mostrar mais lotes', () => { visibleLots += 24; populate(); });
    const populate = () => {
      gallery.replaceChildren();
      const query = archiveText(historyQuery);
      const found = lots.filter(lot => (!historyFilter || lot.shape === historyFilter) && archiveText([entryTitle(lot), ...Object.keys(lot.ingredients ?? {})].join(' ')).includes(query));
      status.textContent = `${found.length} ${found.length === 1 ? 'lote encontrado' : 'lotes encontrados'}`;
      for (const lot of found.slice(0, visibleLots)) {
        const packageLabel = packagingName(lot);
        const { card, body } = archiveStandfirst(entryTitle(lot), `${lot.shape ?? 'Lote'} · qualidade ${lot.q}% · dia ${lot.day}${packageLabel ? ' · ' + packageLabel : ''}`);
        card.prepend(imageOfLot(lot, galleryArt));
        body.append(button('Ver registro', () => {
          archiveScroll = panel.scrollTop;
          openedLot = lot;
          renderCollection(rerender);
          panel.scrollTop = 0;
          document.getElementById('archive-title')?.focus();
        }, 'primary'));
        gallery.append(card);
      }
      if (!found.length) note(gallery, 'Nenhum lote atende aos filtros selecionados.');
      more.hidden = found.length <= visibleLots;
    };
    search.oninput = () => { historyQuery = search.value; visibleLots = 24; populate(); };
    filter.onchange = () => { historyFilter = filter.value; visibleLots = 24; populate(); };
    page.append(form, status, gallery, more);
    populate();
  }

  const footer = el('div', undefined, 'archive-footer');
  footer.append(button('Reiniciar jogo', () => {
    if (confirm('Apagar todo o progresso?')) {
      G.S = fresh();
      G.tab = 'Oficina';
      rerender();
    }
  }));
  page.append(footer);
  return panel;
}

const LUNAR = [
  ['Lua nova', 'Mirra, sálvia branca e cedro · introspecção'],
  ['Lua crescente', 'Alecrim, canela e eucalipto · ação'],
  ['Lua cheia', 'Louro, jasmim e olíbano · gratidão'],
  ['Lua minguante', 'Lavanda, patchouli e arruda · encerramento'],
];

const CULTURAL = [
  ['Oxalá', 'Olíbano, benjoim e alfazema'],
  ['Iemanjá', 'Jasmim, rosas brancas e algas'],
  ['Xangô', 'Canela, cravo e sândalo'],
  ['Ogum', 'Arruda, alecrim e louro'],
  ['Oxum', 'Mel, baunilha e camomila'],
  ['Iansã', 'Maracujá, cravo e anis'],
  ['Obaluaiê / Omolu', 'Mirra, arruda e erva-doce'],
];

const AROMA = [
  ['Topo', '30% na referência da apostila · notas frescas percebidas primeiro.'],
  ['Corpo', '50% na referência da apostila · notas centrais da mistura.'],
  ['Base', '20% na referência da apostila · notas persistentes, como resinas e madeiras.'],
];

const almanacTabs = ['Ingredientes', 'Pirâmide olfativa', 'Ciclos lunares', 'Referências culturais'] as const;
let almanacTab: (typeof almanacTabs)[number] = 'Ingredientes';
let ingredientQuery = '';
let ingredientFamily = '';

function renderIngredients(page: HTMLElement) {
  const form = el('div', undefined, 'archive-filter');
  const search = el('input') as HTMLInputElement;
  search.type = 'text';
  search.placeholder = 'Buscar ingrediente';
  search.setAttribute('aria-label', 'Buscar ingrediente');
  search.value = ingredientQuery;
  const family = el('select') as HTMLSelectElement;
  family.setAttribute('aria-label', 'Família do ingrediente');
  for (const label of ['Todas as famílias', 'Base ou aglutinante', 'floral', 'herbal', 'cítrico', 'especiado', 'resinoso', 'amadeirado']) {
    const option = el('option', label) as HTMLOptionElement;
    option.value = label === 'Todas as famílias' ? '' : label;
    family.append(option);
  }
  family.value = ingredientFamily;
  form.append(search, family);
  const gallery = el('div', undefined, 'archive-grid');
  const count = el('p', undefined, 'archive-stat');
  count.setAttribute('aria-live', 'polite');
  const populate = () => {
    gallery.replaceChildren();
    const query = archiveText(ingredientQuery);
    let shown = 0;
    for (const name of names as string[]) {
      const group = familyOf(name) ?? 'Base ou aglutinante';
      if ((ingredientFamily && ingredientFamily !== group) || !archiveText(name).includes(query)) continue;
      shown++;
      const fromGarden = gardenIngredients.has(name);
      const recipes = RECIPES.filter(recipe => name in recipe.items);
      const usage = fromGarden ? 'Cultivável na horta' : 'Disponível no Mercado';
      const { card, body } = archiveStandfirst(name, `${group} · ${usage}`);
      const mark = el('i', undefined, 'dot');
      mark.style.background = color(name);
      mark.setAttribute('aria-hidden', 'true');
      const heading = body.querySelector('h3');
      heading?.prepend(mark, ' ');
      const where = recipes.slice(0, 3).map(recipe => recipe.name).join(', ');
      body.append(el('p', `${recipes.length} ${recipes.length === 1 ? 'receita' : 'receitas'}: ${where}${recipes.length > 3 ? '…' : '.'}`));
      gallery.append(card);
    }
    count.textContent = `${shown} ${shown === 1 ? 'ingrediente' : 'ingredientes'}`;
    if (!shown) note(gallery, 'Nenhum ingrediente atende aos filtros selecionados.');
  };
  search.oninput = () => { ingredientQuery = search.value; populate(); };
  family.onchange = () => { ingredientFamily = family.value; populate(); };
  page.append(form, count, gallery);
  populate();
}

export function renderAlmanac(): HTMLElement {
  const { panel, page } = archivePage('almanac', 'Almanaque dos aromas', 'Consulte os ingredientes do ateliê, as notas de uma mistura e as referências culturais da apostila.');
  const tabs = el('div', undefined, 'archive-tabs');
  for (const title of almanacTabs) {
    const selected = almanacTab === title;
    const tab = button(title, () => {
      almanacTab = title;
      renderAlmanac();
      document.querySelector<HTMLButtonElement>('.archive-tabs [aria-pressed="true"]')?.focus();
    }, selected ? 'active' : '');
    tab.setAttribute('aria-pressed', String(selected));
    tabs.append(tab);
  }
  page.append(tabs);

  if (almanacTab === 'Ingredientes') renderIngredients(page);
  else {
    const cards = almanacTab === 'Pirâmide olfativa' ? AROMA : almanacTab === 'Ciclos lunares' ? LUNAR : CULTURAL;
    const gallery = el('div', undefined, 'archive-grid');
    for (const [title, text] of cards) gallery.append(archiveStandfirst(title, text).card);
    page.append(gallery);
    if (almanacTab === 'Referências culturais') note(page, 'As associações variam entre tradições e casas religiosas. O jogo apresenta referências culturais da apostila, e a orientação sobre ritos pertence a cada comunidade.');
  }
  note(page, 'Fonte: Compêndio Completo dos Incensos Artesanais, páginas 5–8 e 16–18.');
  return panel;
}
