import { store } from './storage.js';
import { classify } from './taxonomy.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const title = a => String(a.name || a.fullTitle || 'Experiência').replace(/^\d+\.\s*/, '');
export const STATUS_LABELS = { ready: 'Disponível', concept: 'Conceito', prototype: 'Protótipo', source: 'Código-fonte', broken: 'Indisponível' };
export const statusLabel = status => STATUS_LABELS[status] || (status ? String(status) : 'Não informado');

export function card(app, { compact = false, kidsIds = new Set(), gameIds = new Set() } = {}) {
  const c = classify(app, kidsIds, gameIds);
  const fav = store.isFavorite(app.id);
  const cover = app.thumb
    ? `<img loading="lazy" decoding="async" src="${esc(app.thumb)}" alt="" onerror="this.style.display='none';this.nextElementSibling.hidden=false"><span class="cover-fallback" hidden>${esc(title(app))}</span>`
    : `<span class="cover-fallback">${esc(title(app))}</span>`;
  const launch = app.url
    ? `<a class="button primary small" href="${esc(app.url)}" data-launch="${esc(app.id)}">Iniciar</a>`
    : `<span class="button small" aria-disabled="true">Indisponível</span>`;
  const summary = app.description || app.subtitle || app.collection || '';
  return `<article class="experience-card${compact ? ' compact-card' : ''}" data-card="${esc(app.id)}">
    <a class="cover" data-category="${esc(c.primary)}" href="/experiencia/${encodeURIComponent(app.id)}" data-detail="${esc(app.id)}">${cover}</a>
    <div class="card-info">
      <h3 class="card-title"><a href="/experiencia/${encodeURIComponent(app.id)}" data-detail="${esc(app.id)}">${esc(title(app))}</a></h3>
      <div class="card-sub">${esc(summary)}</div>
      <div class="card-tags"><span class="tag">${esc(c.primary)}</span><i class="tag-dot" aria-hidden="true"></i><span class="tag">${esc(statusLabel(app.status))}</span></div>
    </div>
    <div class="card-actions">
      <button class="mini-action" type="button" data-favorite="${esc(app.id)}" aria-pressed="${fav}" aria-label="${fav ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}" title="${fav ? 'Remover dos favoritos' : 'Favoritar'}">${fav ? '★' : '☆'}</button>
      <button class="mini-action" type="button" data-collection-add="${esc(app.id)}" aria-label="Adicionar a uma coleção" title="Adicionar a uma coleção">＋</button>
    </div>
    <div class="card-overlay">${launch}<a class="button quiet small" href="/experiencia/${encodeURIComponent(app.id)}" data-detail="${esc(app.id)}">Detalhes</a></div>
  </article>`;
}

export function shelf(titleText, apps, opts = {}, sub = '') {
  if (!apps.length) return '';
  return `<section class="section"><div class="section-head"><h2>${esc(titleText)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}<a class="push button small" href="/explorar">Ver catálogo →</a></div><div class="shelf">${apps.map(a => card(a, opts)).join('')}</div></section>`;
}

export function detailMarkup(app, { kidsIds = new Set(), gameIds = new Set() } = {}) {
  const c = classify(app, kidsIds, gameIds);
  const fav = store.isFavorite(app.id);
  const summary = app.description || app.subtitle || `Experiência da coleção ${app.collection || 'Sangi3D'}.`;
  const usageRows = [
    ['Proposta', c.purpose || c.type],
    ['Interação', c.interaction || 'Navegação e exploração interativa no navegador'],
    ['Controles', app.controls || 'Mouse ou toque para interagir e girar a câmera'],
    ['Registro de validação', app.validation || 'Pendente de registro nesta versão e dispositivo'],
  ];
  const techRows = [
    ['Identificador', app.id],
    ['Categoria', c.primary],
    ['Tipo', c.type],
    ['Coleção', app.collection],
    ['Status no catálogo', `${statusLabel(app.status)} (${app.status || '—'})`],
    ['Tecnologia', app.engine],
    ['Versão', app.version],
    ['Caminho', app.path],
    ['Plataformas', app.platforms ? Object.entries(app.platforms).map(([k, v]) => `${k}: ${v}`).join(', ') : null],
    ['Tags', c.topics.join(', ') || null],
  ].filter(([, v]) => v);
  return `<div class="detail-page">
    <button class="button small" data-back>← Voltar</button>
    <div class="page-head">
      <div class="eyebrow">${esc(c.primary)} · ${esc(c.type)} · ${esc(statusLabel(app.status))}</div>
      <h1 class="page-title">${esc(title(app))}</h1>
      <p class="page-desc">${esc(summary)}</p>
    </div>
    ${app.thumb ? `<img class="detail-cover" src="${esc(app.thumb)}" alt="Capa de ${esc(title(app))}" loading="lazy">` : ''}
    <div class="hero-actions">
      ${app.url ? `<a class="button primary" href="${esc(app.url)}" data-launch="${esc(app.id)}">Iniciar experiência</a>` : ''}
      <button class="button" data-favorite="${esc(app.id)}" aria-pressed="${fav}">${fav ? '★ Favorito' : '☆ Favoritar'}</button>
      ${app.url ? `<a class="button" href="/ver?u=${encodeURIComponent(app.url)}&b=${encodeURIComponent(location.pathname)}&t=${encodeURIComponent(title(app))}">Abrir no player</a>` : ''}
    </div>
    <section class="section">
      <div class="section-head"><h2>Como usar</h2></div>
      <dl class="detail-meta">${usageRows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    </section>
    <details class="tech-details">
      <summary>Diagnóstico técnico e metadados</summary>
      <dl class="detail-meta">${techRows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    </details>
  </div>`;
}
