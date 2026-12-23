import { CATEGORIES, categoryBySlug, enrich, fold } from './categories.js';
import { rankApps } from './search.js';
import { store } from './storage.js';
import { esc, grid, section, categoryTile, categoryUrl, detail, detailUrl } from './views.js';
import { loadCatalog } from './catalog.js';

const $ = s => document.querySelector(s);
const view = $('#view');
const sidebar = $('#sidebar');
const palette = $('#command-dialog');
const paletteInput = $('#command-input');
const paletteResults = $('#command-results');
const FEATURED = 'ateli-dos-aromas';
// Destaques da página inicial, nesta ordem.
const HIGHLIGHTS = ['ateli-dos-aromas', '5-sangi3d-15-experiencias-05-trem-sem-destino', '5-sangi3d-15-experiencias-14-refugio-da-chuva', '2-projetos-expedicao-pelo-igarape', '2-projetos-jardim-dos-ciclos', '2-projetos-territorio-dos-vinculos-index-html', '4-kit-17-jogos-15-casa-das-memorias'];
// Endereços das versões anteriores do launcher.
const OLD_ROUTES = { '/cenas': '/explorar?categoria=paisagens', '/jogos': '/explorar?categoria=oficinas', '/objetos-3d': '/explorar?categoria=flores', '/educativos': '/explorar?categoria=ciencia', '/infantil': '/explorar', '/adultos': '/explorar', '/temas': '/explorar', '/laboratorio': '/explorar', '/novidades': '/explorar?ordem=recentes', '/biblioteca': '/favoritos' };

let all = [], catalog = [], hits = [], selection = 0, toastTimer;
const aliases = () => window.SANGI_ID_ALIASES || {};
const byId = id => all.find(a => a.id === id) || all.find(a => a.id === aliases()[id]);
const inCategory = c => catalog.filter(a => a.category === c);
const recentApps = () => store.recent().map(x => byId(x.id)).filter(Boolean);
const searchText = a => fold([a.title, a.name, a.description, a.category.name, a.collection, a.subtitle, a.id].join(' '));
const byTitle = (a, b) => a.title.localeCompare(b.title, 'pt-BR');
const params = () => new URLSearchParams(location.search);
// Modo leve: automático em tela pequena, economia de dados ou aparelho fraco;
// a preferência salva (true/false) sempre vence a detecção.
const lightMode = () => {
  const pref = store.preferences().lightMode;
  if (typeof pref === 'boolean') return pref;
  return matchMedia('(max-width: 700px)').matches || !!navigator.connection?.saveData || (navigator.hardwareConcurrency || 8) <= 4;
};
const applyLightMode = () => { document.documentElement.dataset.light = lightMode() ? 'true' : 'false'; };

function head(title, text = '', eyebrow = '') {
  return `<header class="page-head">${eyebrow ? `<div class="eyebrow">${esc(eyebrow)}</div>` : ''}<h1>${esc(title)}</h1>${text ? `<p>${esc(text)}</p>` : ''}</header>`;
}

function crumbs(items) {
  $('#breadcrumbs').innerHTML = [['/', 'Início'], ...items].map(([href, label], i, list) =>
    i === list.length - 1 ? `<strong>${esc(label)}</strong>` : `<a href="${href}">${esc(label)}</a><span>›</span>`).join('');
}

function home() {
  crumbs([]);
  const feature = byId(FEATURED) || catalog.find(a => a.thumb) || catalog[0];
  const hero = feature ? `<section class="hero" style="--image:url(&quot;${esc(feature.thumb || '')}&quot;)"><div>
    <div class="eyebrow">Destaque · ${esc(feature.category.name)}</div><h1>${esc(feature.title)}</h1><p>${esc(feature.description)}</p>
    <div class="actions"><button class="btn primary big" type="button" data-launch="${esc(feature.id)}">▶ Abrir agora</button>
    <a class="btn big" href="${detailUrl(feature)}">Detalhes</a><button class="btn big" type="button" data-random>⚄ Surpreenda-me</button></div></div></section>` : '';
  const newest = [...catalog].sort((a, b) => (b.mtime || 0) - (a.mtime || 0)).slice(0, 10);
  const highlights = HIGHLIGHTS.map(byId).filter(Boolean);
  const collections = [...new Set(catalog.map(a => a.collection).filter(Boolean))];
  // No modo leve a abertura fica curta: destaques e categorias, sem renderizar
  // o catálogo inteiro (81 cards) de uma vez no celular.
  const catalogByCollection = lightMode() ? '' : collections.map(name =>
    section(name, catalog.filter(a => a.collection === name).sort(byTitle), '/explorar')).join('');
  return `${hero}
    ${section('Destaques', highlights, '/explorar')}
    <section class="section"><div class="section-head"><h2>Escolha uma categoria</h2><a class="more" href="/explorar">Ver as ${catalog.length} experiências →</a></div>
    <div class="cat-grid">${CATEGORIES.map(c => categoryTile(c, inCategory(c))).join('')}</div></section>
    ${section('Continue de onde parou', recentApps().slice(0, 10), '/recentes')}
    ${section('Seus favoritos', catalog.filter(a => store.isFavorite(a.id)), '/favoritos')}
    ${section('Atualizadas recentemente', newest, '/explorar?ordem=recentes')}
    ${catalogByCollection}`;
}

function results() {
  const p = params(), category = categoryBySlug(p.get('categoria')), q = p.get('q') || '';
  let list = category ? inCategory(category) : [...catalog];
  if (q) list = rankApps(q, list, searchText);
  else if (p.get('ordem') === 'recentes') list.sort((a, b) => (b.mtime || 0) - (a.mtime || 0));
  else list.sort(byTitle);
  return list;
}

function explore() {
  const p = params(), category = categoryBySlug(p.get('categoria')), list = results();
  crumbs(category ? [['/explorar', 'Explorar'], ['', category.name]] : [['', 'Explorar']]);
  const chip = (href, label, active, color = '') => `<a class="chip${active ? ' active' : ''}" href="${href}"${color ? ` style="--cat:${color}"` : ''}>${esc(label)}</a>`;
  return `<div${category ? ` class="cat-page" style="--cat:${category.color}"` : ''}>
    ${head(category ? `${category.icon} ${category.name}` : 'Explorar', category ? category.description : 'Todas as experiências. Filtre por categoria ou busque por nome, assunto e coleção.')}
    <nav class="chips" aria-label="Categorias">${chip('/explorar', `Todas (${catalog.length})`, !category)}${CATEGORIES.map(c => chip(categoryUrl(c), `${c.name} (${inCategory(c).length})`, c === category, c.color)).join('')}</nav>
    <div class="toolbar"><input id="page-search" type="search" value="${esc(p.get('q') || '')}" placeholder="Buscar por nome, assunto ou coleção" aria-label="Buscar nesta lista">
      <select id="sort" aria-label="Ordenar"><option value="">A–Z</option><option value="recentes"${p.get('ordem') === 'recentes' ? ' selected' : ''}>Mais recentes</option></select>
      <span class="count" id="count">${list.length} resultados</span></div>
    <div id="results">${grid(list)}</div></div>`;
}

function collections() {
  const own = store.collections(), selected = own.find(c => c.id === params().get('colecao'));
  if (selected) {
    crumbs([['/colecoes', 'Coleções'], ['', selected.name]]);
    return `${head(selected.name, 'Coleção pessoal salva neste dispositivo.')}<div class="toolbar"><button class="btn" type="button" data-remove-collection="${esc(selected.id)}">Excluir coleção</button></div>${grid(selected.ids.map(byId).filter(Boolean), 'Use “＋ Coleção” na página de um jogo.')}`;
  }
  crumbs([['', 'Coleções']]);
  return `${head('Coleções', 'Monte suas próprias listas.')}<div class="toolbar"><button class="btn primary" type="button" id="create-collection">＋ Nova coleção</button></div>
    ${own.length ? `<div class="cat-grid">${own.map(c => `<a class="cat-tile" href="/colecoes?colecao=${encodeURIComponent(c.id)}"><strong>${esc(c.name)}</strong><span class="cat-count">${c.ids.length} itens →</span></a>`).join('')}</div>` : '<div class="empty"><strong>Nenhuma coleção</strong><p>Crie uma e adicione jogos pela página de detalhes.</p></div>'}`;
}

function settings() {
  crumbs([['', 'Configurações']]);
  const light = store.preferences().theme === 'light';
  return `${head('Configurações', 'Valem só para este navegador.')}<div class="cat-grid">
    <section class="panel"><h3>Aparência</h3><button class="btn" type="button" data-theme-toggle>Tema ${light ? 'claro' : 'escuro'} (trocar)</button></section>
    <section class="panel"><h3>Qualidade das cenas</h3><p>Definição, texturas e partículas das experiências 3D. Auto escolhe pelo aparelho; vale também no menu de cada cena.</p><div class="actions">${[['auto','Auto'],['alta','Alta'],['equilibrada','Equilibrada'],['leve','Leve']].map(([v,l])=>`<button class="btn" type="button" data-quality="${v}" aria-pressed="${(localStorage.getItem('sangi3d.qualidade')||'auto')===v}">${l}</button>`).join('')}</div></section>
    <section class="panel"><h3>Modo leve</h3><p>Para celular e conexões lentas: menos efeitos, capas preguiçosas e abertura mais curta. Liga sozinho em tela pequena.</p><button class="btn" type="button" data-light-toggle>Modo leve ${lightMode() ? 'ligado' : 'desligado'} (trocar)</button></section>
    <section class="panel"><h3>Seus dados</h3><p>Favoritos, histórico e coleções.</p><div class="actions"><button class="btn" type="button" id="export-data">Exportar</button><label class="btn">Importar<input hidden id="import-data" type="file" accept="application/json"></label></div></section></div>`;
}

function page() {
  const path = location.pathname.replace(/\/$/, '') || '/';
  const match = path.match(/^\/experiencia\/([^/]+)$/);
  if (match) {
    const app = byId(decodeURIComponent(match[1]));
    if (!app) { crumbs([['', 'Não encontrada']]); return head('Experiência indisponível', 'Ela não existe mais no catálogo.') + '<a class="btn primary" href="/explorar">Explorar tudo</a>'; }
    crumbs([[categoryUrl(app.category), app.category.name], ['', app.title]]);
    return detail(app, inCategory(app.category).sort(byTitle));
  }
  if (path === '/explorar') return explore();
  if (path === '/favoritos') { crumbs([['', 'Favoritos']]); return head('Favoritos', 'O que você marcou com ★.') + grid(catalog.filter(a => store.isFavorite(a.id)), 'Toque em ☆ em um jogo para guardá-lo aqui.'); }
  if (path === '/recentes') { crumbs([['', 'Recentes']]); return head('Recentes', 'Abertos neste dispositivo.') + grid(recentApps(), 'Abra um jogo e ele aparece aqui.'); }
  if (path === '/colecoes') return collections();
  if (path === '/configuracoes' || path === '/diagnostico') return settings();
  return home();
}

function render() {
  const old = OLD_ROUTES[location.pathname.replace(/\/$/, '')];
  if (old) history.replaceState({}, '', old);
  document.documentElement.dataset.theme = store.preferences().theme || 'dark';
  applyLightMode();
  sidebar.classList.toggle('collapsed', !!store.preferences().sidebarCollapsed);
  view.innerHTML = page();
  const here = location.pathname + (params().has('categoria') ? `?categoria=${params().get('categoria')}` : '');
  document.querySelectorAll('[data-route]').forEach(a => {
    const active = a.dataset.route === here;
    a.classList.toggle('active', active);
    if (active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  document.title = `${view.querySelector('h1')?.textContent || 'Sangi3D'} · Sangi3D`;
}

function navigate(href) {
  history.pushState({}, '', href);
  sidebar.classList.remove('mobile-open');
  render();
  window.scrollTo(0, 0);
}

function setQuery(key, value) {
  const url = new URL(location.href);
  if (value) url.searchParams.set(key, value); else url.searchParams.delete(key);
  history.replaceState({}, '', url);
  const list = results();
  $('#results').innerHTML = grid(list);
  $('#count').textContent = `${list.length} resultados`;
}

function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2100);
}

function start(app) {
  if (!app) return;
  store.markRecent(app.id);
  location.href = `/ver?u=${encodeURIComponent(app.url)}&b=${encodeURIComponent(location.pathname + location.search)}&t=${encodeURIComponent(app.title)}`;
}

function renderPalette() {
  const q = paletteInput.value;
  hits = (q ? rankApps(q, catalog, searchText) : [...recentApps(), ...catalog]).filter((a, i, l) => l.indexOf(a) === i).slice(0, 10);
  paletteResults.innerHTML = hits.length ? hits.map((a, i) => `<button type="button" class="command-result${i === selection ? ' selected' : ''}" data-launch="${esc(a.id)}">${a.thumb ? `<img src="${esc(a.thumb)}" alt="">` : `<span class="symbol">${a.category.icon}</span>`}<span>${esc(a.title)}<small>${esc(a.category.name)}${a.collection ? ` · ${esc(a.collection)}` : ''}</small></span></button>`).join('') : '<div class="empty"><strong>Nenhum resultado</strong></div>';
}

function openPalette(value = '') {
  if (!palette.open) palette.showModal();
  paletteInput.value = value;
  selection = 0;
  renderPalette();
  paletteInput.focus();
}

function exportData() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(store.export(), null, 2)], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'sangi3d-preferencias.json' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function importData(input) {
  try { store.import(JSON.parse(await input.files[0].text())); toast('Dados importados'); render(); }
  catch { toast('Não foi possível importar esse arquivo'); }
  input.value = '';
}

document.addEventListener('click', e => {
  const link = e.target.closest('a[href]');
  if (link) {
    const url = new URL(link.href, location.origin);
    if (e.ctrlKey || e.metaKey || e.shiftKey || link.target || url.origin !== location.origin || url.pathname.startsWith('/launcher/')) return;
    e.preventDefault();
    navigate(url.pathname + url.search);
    return;
  }
  const b = e.target.closest('button');
  if (!b) { if (e.target === palette) palette.close(); return; }
  const d = b.dataset;
  if (d.launch) { if (palette.open) palette.close(); start(byId(d.launch)); }
  else if (d.favorite) { store.toggleFavorite(d.favorite); const y = window.scrollY; render(); window.scrollTo(0, y); }
  else if (d.collectionAdd) {
    const c = store.createCollection(prompt('Nome da coleção (nova ou existente):') || '');
    if (c && store.addToCollection(c.id, d.collectionAdd)) toast(`Adicionado a “${c.name}”`);
  }
  else if ('random' in d) start(catalog[Math.floor(Math.random() * catalog.length)]);
  else if (b.id === 'create-collection') { if (store.createCollection(prompt('Nome da coleção:') || '')) render(); }
  else if (d.removeCollection) { if (confirm('Excluir esta coleção?')) { store.removeCollection(d.removeCollection); navigate('/colecoes'); } }
  else if (b.id === 'export-data') exportData();
  else if (d.quality) { try { if (d.quality === 'auto') localStorage.removeItem('sangi3d.qualidade'); else localStorage.setItem('sangi3d.qualidade', d.quality); } catch {} toast(`Qualidade das cenas: ${d.quality}`); render(); }
  else if ('lightToggle' in d || b.id === 'light-toggle') { store.updatePreferences({ lightMode: !lightMode() }); toast(`Modo leve ${lightMode() ? 'ligado' : 'desligado'}`); render(); }
  else if (b.id === 'theme-toggle' || 'themeToggle' in d) { store.updatePreferences({ theme: document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark' }); render(); }
  else if (b.id === 'side-collapse') { store.updatePreferences({ sidebarCollapsed: !store.preferences().sidebarCollapsed }); render(); }
  else if (b.id === 'mobile-menu') sidebar.classList.toggle('mobile-open');
  else if (b.id === 'open-search' || b.id === 'mobile-search') openPalette();
});

document.addEventListener('input', e => {
  if (e.target === paletteInput) { selection = 0; renderPalette(); }
  else if (e.target.id === 'page-search') setQuery('q', e.target.value);
});
document.addEventListener('change', e => {
  if (e.target.id === 'sort') setQuery('ordem', e.target.value);
  else if (e.target.id === 'import-data') importData(e.target);
});
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); }
  if (e.key === 'Escape') sidebar.classList.remove('mobile-open');
});
paletteInput.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    selection = Math.max(0, Math.min(hits.length - 1, selection + (e.key === 'ArrowDown' ? 1 : -1)));
    renderPalette();
    paletteResults.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
  }
  if (e.key === 'Enter' && hits[selection]) start(hits[selection]);
});
window.addEventListener('popstate', render);
// Voltar do player pelo cache do navegador: atualiza "recentes".
window.addEventListener('pageshow', e => { if (e.persisted) render(); });

async function init() {
  document.documentElement.dataset.theme = store.preferences().theme || 'dark';
  try {
    const { apps } = await loadCatalog();
    // Itens sem jogo (só documento de conceito) ficam fora do launcher.
    all = apps.filter(a => a.status === 'ready' && a.url).map(enrich);
    catalog = all;
    document.querySelectorAll('[data-count]').forEach(el => { el.textContent = inCategory(categoryBySlug(el.dataset.count)).length; });
    render();
  } catch {
    view.innerHTML = head('Catálogo indisponível', 'Inicie o servidor com Abrir Launcher.cmd e recarregue a página.');
  }
}
init();
