// Illustrated recipe catalog with a full recipe view and persistent favourites.
import { G as GState, save } from '../core/state.js';
import { button, el, line, note } from './widgets.js';
import { archivePage, archiveStandfirst, archiveText } from './ArchiveLayout';
import { recipeIllustration } from './Illustrations';
import { BASES, color, names } from '../data/catalog.js';
import { RECIPES } from '../data/recipes.js';
import { cureSeconds } from '../gameplay/Batches';
import { doughProfile } from '../gameplay/StationQuality';
import { familyOf } from '../education/LessonManager';

const G = GState as any;
type Recipe = (typeof RECIPES)[number];
type StartRecipe = (i: number, mode?: string) => void;
const filters = { q: '', collection: 'all', ingredient: '', family: '', level: '', favs: false };
let open: number | null = null;
let listPosition = 0;

export function difficulty(recipe: Pick<Recipe, 'unit' | 'oil'>): string {
  return recipe.unit !== 'g' ? 'Iniciante' : recipe.oil ? 'Avançado' : 'Intermediário';
}

export function families(recipe: Pick<Recipe, 'items'>): string[] {
  return [...new Set(Object.keys(recipe.items).map(familyOf).filter((family): family is string => Boolean(family)))];
}

const favourites = (): number[] => (G.S.favs ??= []);

function matches(recipe: Recipe, index: number) {
  const q = archiveText(filters.q);
  if (q && !archiveText([recipe.name, ...Object.keys(recipe.items)].join(' ')).includes(q)) return false;
  if (filters.collection === 'g' && recipe.unit !== 'g') return false;
  if (filters.collection === 'col' && recipe.unit === 'g') return false;
  if (filters.ingredient && !(filters.ingredient in recipe.items)) return false;
  if (filters.family && !families(recipe).includes(filters.family)) return false;
  if (filters.level && difficulty(recipe) !== filters.level) return false;
  if (filters.favs && !favourites().includes(index)) return false;
  return true;
}

function select(label: string, options: [string, string][], value: string, onChange: (v: string) => void) {
  const control = el('select') as HTMLSelectElement;
  control.setAttribute('aria-label', label);
  for (const [key, text] of options) {
    const option = el('option', text) as HTMLOptionElement;
    option.value = key;
    control.append(option);
  }
  control.value = value;
  control.onchange = () => onChange(control.value);
  return control;
}

function recipeArt(recipe: Recipe, loading: 'lazy' | 'eager') {
  const img = el('img', undefined, 'archive-art') as HTMLImageElement;
  img.src = recipeIllustration(recipe.id);
  img.alt = `Ilustração da receita ${recipe.name}`;
  img.loading = loading;
  img.decoding = 'async';
  return img;
}

function favouriteButton(recipe: Recipe, index: number, onChange?: () => void) {
  const toggle = button('', () => {
    const saved = favourites();
    const position = saved.indexOf(index);
    if (position >= 0) saved.splice(position, 1);
    else saved.push(index);
    save();
    update();
    onChange?.();
  });
  const update = () => {
    const active = favourites().includes(index);
    toggle.textContent = active ? '★ Favorita' : '☆ Favoritar';
    toggle.setAttribute('aria-label', `Favorita: ${recipe.name}`);
    toggle.setAttribute('aria-pressed', String(active));
  };
  update();
  return toggle;
}

function describe(recipe: Recipe) {
  return `${difficulty(recipe)} · ${families(recipe).join(', ') || 'base'} · ${recipe.unit === 'g' ? 'gramas' : 'colheres'}`;
}

function renderRecipe(index: number, startRecipe: StartRecipe) {
  const recipe = RECIPES[index];
  const { panel, page, controls } = archivePage('recipes', recipe.name, describe(recipe));
  controls.append(
    button('Voltar às receitas', () => {
      open = null;
      renderRecipeBook(startRecipe);
      panel.scrollTop = listPosition;
      document.getElementById(`recipe-${index}`)?.focus({ preventScroll: true });
    }),
    favouriteButton(recipe, index),
  );

  const detail = el('div', undefined, 'archive-detail');
  const ingredients = el('section');
  ingredients.append(el('h3', 'Ingredientes'));
  for (const [name, quantity] of Object.entries(recipe.items)) {
    const row = el('div', undefined, 'line');
    const dot = el('i', undefined, 'dot');
    dot.style.background = color(name);
    const item = el('div', undefined, 'item');
    const family = familyOf(name);
    item.append(dot, el('span', `${name}${BASES.includes(name) ? ' (base)' : family ? ` · ${family}` : ''}`));
    row.append(item, el('b', `${quantity} ${recipe.unit}`));
    ingredients.append(row);
  }
  if (recipe.oil) line(ingredients, 'Óleo / extrato', recipe.oil);
  line(ingredients, 'Secagem (apostila)', recipe.dry);
  line(ingredients, 'Secagem no jogo', `${cureSeconds(index, G.S.campaign?.cureMultiplier ?? 1)} s${G.S.campaign ? " nesta fase" : ""}`);
  const hydration = doughProfile(index);
  line(ingredients, 'Hidratação no jogo', `${hydration.low}–${hydration.high}%`);
  line(ingredients, 'Fonte', `Apostila · p. ${recipe.page}`);
  if (recipe.approx) note(ingredients, 'Quantidades adotadas no jogo para uma receita sem dosagem definida na apostila.');
  const actions = el('div', undefined, 'archive-actions archive-footer');
  actions.append(
    button('Preparar na oficina', () => startRecipe(index), 'primary'),
    button('Fazer prática guiada', () => startRecipe(index, 'lesson')),
  );
  ingredients.append(actions);
  detail.append(recipeArt(recipe, 'eager'), ingredients);
  page.append(detail);
  return panel;
}

export function renderRecipeBook(startRecipe: StartRecipe): HTMLElement {
  if (open !== null) return renderRecipe(open, startRecipe);
  const { panel, page, controls } = archivePage('recipes', 'Livro de receitas', `Explore ${RECIPES.length} fórmulas da apostila, consulte as fichas e leve uma receita à bancada.`);
  controls.append(button('Criar mistura livre', () => startRecipe(G.S.recipe, 'free'), 'primary'));

  const search = el('input') as HTMLInputElement;
  search.type = 'text';
  search.placeholder = 'Buscar por nome ou ingrediente';
  search.setAttribute('aria-label', 'Buscar receitas');
  search.value = filters.q;
  const count = el('p', undefined, 'archive-stat');
  count.setAttribute('aria-live', 'polite');
  const gallery = el('div', undefined, 'archive-grid');
  const populate = () => {
    gallery.replaceChildren();
    let shown = 0;
    RECIPES.forEach((recipe, index) => {
      if (!matches(recipe, index)) return;
      shown++;
      const { card, body } = archiveStandfirst(recipe.name, describe(recipe));
      card.prepend(recipeArt(recipe, 'lazy'));
      const actions = el('div', undefined, 'archive-actions');
      const details = button('Ver ficha', () => {
        open = index;
        listPosition = panel.scrollTop;
        renderRecipeBook(startRecipe);
        panel.scrollTop = 0;
        document.getElementById('archive-title')?.focus();
      }, 'primary');
      details.id = `recipe-${index}`;
      actions.append(details, favouriteButton(recipe, index, () => { if (filters.favs) populate(); }));
      body.append(actions);
      gallery.append(card);
    });
    count.textContent = `${shown} ${shown === 1 ? 'receita' : 'receitas'}`;
    if (!shown) note(gallery, 'Nenhuma receita atende aos filtros selecionados.');
  };
  search.oninput = () => { filters.q = search.value; populate(); };

  const form = el('div', undefined, 'archive-filter');
  const toggle = button('Só favoritas', () => {
    filters.favs = !filters.favs;
    toggle.setAttribute('aria-pressed', String(filters.favs));
    toggle.classList.toggle('active', filters.favs);
    populate();
  }, filters.favs ? 'active' : '');
  toggle.setAttribute('aria-pressed', String(filters.favs));
  form.append(
    search,
    select('Coleção', [['all', 'Todas as coleções'], ['g', 'Fórmulas em gramas'], ['col', 'Iniciantes em colheres']], filters.collection, (value) => { filters.collection = value; populate(); }),
    select('Dificuldade', [['', 'Toda dificuldade'], ['Iniciante', 'Iniciante'], ['Intermediário', 'Intermediário'], ['Avançado', 'Avançado']], filters.level, (value) => { filters.level = value; populate(); }),
    select('Nota aromática', [['', 'Toda nota'], ['floral', 'Floral'], ['herbal', 'Herbal'], ['cítrico', 'Cítrica'], ['especiado', 'Especiada'], ['resinoso', 'Resinosa'], ['amadeirado', 'Amadeirada']], filters.family, (value) => { filters.family = value; populate(); }),
    select('Ingrediente', [['', 'Todo ingrediente'], ...names.map((name: string): [string, string] => [name, name])], filters.ingredient, (value) => { filters.ingredient = value; populate(); }),
    toggle,
  );
  page.append(form, count, gallery);
  populate();
  return panel;
}
