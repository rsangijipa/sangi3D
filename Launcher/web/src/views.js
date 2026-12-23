import { store } from './storage.js';

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const detailUrl = a => `/experiencia/${encodeURIComponent(a.id)}`;
export const categoryUrl = c => `/explorar?categoria=${c.slug}`;

// Capa gerada de reserva (não é screenshot): aparece se o app não tiver
// thumb no catálogo ou se a imagem falhar ao carregar.
function cover(a) {
  const fallback = `<span class="cover-fallback"${a.thumb ? ' hidden' : ''}><span class="cover-fallback-icon">${a.category.icon}</span><strong>${esc(a.title)}</strong><small>${esc(a.collection || a.category.name)}</small></span>`;
  return (a.thumb ? `<img loading="lazy" decoding="async" fetchpriority="low" src="${esc(a.thumb)}" alt="" onerror="this.hidden=true;this.nextElementSibling.hidden=false">` : '') + fallback;
}

function favButton(a) {
  const fav = store.isFavorite(a.id);
  const label = fav ? 'Remover dos favoritos' : 'Favoritar';
  return `<button class="btn icon" type="button" data-favorite="${esc(a.id)}" aria-pressed="${fav}" aria-label="${label}: ${esc(a.title)}" title="${label}">${fav ? '★' : '☆'}</button>`;
}

export function card(a) {
  return `<article class="card" style="--cat:${a.category.color}">
    <a class="cover" href="${detailUrl(a)}" tabindex="-1" aria-hidden="true">${cover(a)}</a>
    <div class="card-body">
      <a class="card-cat" href="${categoryUrl(a.category)}">${esc(a.category.name)}</a>
      <h3><a href="${detailUrl(a)}">${esc(a.title)}</a></h3>
      <p>${esc(a.description)}</p>
      <div class="card-actions">
        <button class="btn primary grow" type="button" data-launch="${esc(a.id)}">▶ Abrir</button>
        <a class="btn" href="${detailUrl(a)}">Detalhes</a>
        ${favButton(a)}
      </div>
    </div>
  </article>`;
}

export const grid = (items, empty = 'Ajuste a busca ou escolha outra categoria.') => items.length
  ? `<div class="grid">${items.map(card).join('')}</div>`
  : `<div class="empty"><strong>Nada por aqui ainda</strong><p>${esc(empty)}</p><a class="btn primary" href="/explorar">Explorar tudo</a></div>`;

export const section = (title, items, link = '') => items.length
  ? `<section class="section"><div class="section-head"><h2>${esc(title)}</h2>${link ? `<a class="more" href="${link}">Ver todos →</a>` : ''}</div><div class="shelf">${items.map(card).join('')}</div></section>`
  : '';

export function categoryTile(c, items) {
  const thumbs = items.filter(a => a.thumb).slice(0, 3);
  return `<a class="cat-tile" href="${categoryUrl(c)}" style="--cat:${c.color}">
    <span class="cat-art">${thumbs.map(a => `<img loading="lazy" src="${esc(a.thumb)}" alt="" onerror="this.remove()">`).join('')}</span>
    <span class="cat-icon">${c.icon}</span>
    <strong>${esc(c.name)}</strong><small>${esc(c.description)}</small>
    <span class="cat-count">${items.length} ${items.length === 1 ? 'experiência' : 'experiências'} →</span>
  </a>`;
}

export function detail(a, siblings) {
  const i = siblings.findIndex(x => x.id === a.id);
  const prev = siblings[(i - 1 + siblings.length) % siblings.length];
  const next = siblings[(i + 1) % siblings.length];
  const fav = store.isFavorite(a.id);
  return `<article class="detail" style="--cat:${a.category.color}">
    <div class="detail-top">
      <div class="cover">${cover(a)}</div>
      <div>
        <a class="card-cat" href="${categoryUrl(a.category)}">${a.category.icon} ${esc(a.category.name)}</a>
        <h1>${esc(a.title)}</h1>
        <p class="lead">${esc(a.description)}</p>
        <div class="actions">
          <button class="btn primary big" type="button" data-launch="${esc(a.id)}">▶ Abrir experiência</button>
          <button class="btn big" type="button" data-favorite="${esc(a.id)}" aria-pressed="${fav}">${fav ? '★ Nos favoritos' : '☆ Favoritar'}</button>
          <button class="btn big" type="button" data-collection-add="${esc(a.id)}">＋ Coleção</button>
        </div>
        <p class="hint">Use mouse ou toque para interagir e girar a câmera. O botão “Voltar” do player retorna para cá.</p>
      </div>
    </div>
    ${siblings.length > 1 ? `<nav class="pager" aria-label="Outras da categoria"><a class="btn" href="${detailUrl(prev)}">← ${esc(prev.title)}</a><a class="btn" href="${detailUrl(next)}">${esc(next.title)} →</a></nav>` : ''}
    ${section(`Mais em ${a.category.name}`, siblings.filter(x => x.id !== a.id).slice(0, 8), categoryUrl(a.category))}
  </article>`;
}
