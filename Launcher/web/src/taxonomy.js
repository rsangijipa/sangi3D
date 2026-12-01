const fold = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export const TOPICS = [
  ['Natureza', /natureza|floresta|bosque|jardim|planta|folha|flor|rio|oceano|chuva|orvalho|raiz|semente|germinacao|fungo|borboleta|abelha|passaro|beija flor|botan/],
  ['Botânica', /botan|planta|folha|flor|orquidea|ixora|jardim|semente|germinacao|musgo/],
  ['Animais', /animal|bicho|gato|coelho|abelha|borboleta|passaro|beija flor|aranha|ourico|lagartixa/],
  ['Arquitetura', /arquitet|casa|construcao|maquete|lamela|edificio/],
  ['Cidade', /cidade|urbano|praca|rua|predio|neon/],
  ['Ciência', /ciencia|biolog|anatom|paleont|fisica|mecan|engenharia|experimento|geodo/],
  ['Arte', /arte|atelie|pintura|aquarela|ceramica|escultura|criativ/],
  ['Tecnologia', /tecnolog|robot|codigo|digital|maquina|simulador|interativo/],
  ['Água', /agua|chuva|rio|oceano|lago|poco|onda|aquatic|submers/],
  ['Materiais', /material|textura|madeira|cera|metal|vidro|rocha|geodo|casca|pinha|maracuja|castanha|tecido/],
  ['Emoções', /emoc|sentir|coragem|ansiedade|vinculo|pensamento|terapeut|tcc|expressao/],
  ['Sensorial', /som|musica|ritmo|toque|luz|sombra|aroma|olfato|sensorial|audioreativo/],
  ['Contemplação', /contemplac|medit|zen|calma|silencio|observacao|pausa|refugio/],
  ['Fantasia', /fantasia|magico|imagin|sonho|impossivel/],
  ['Espaço', /espaco|planeta|orbita|estrela|cosmos|universo/],
];

const textOf = app => fold([app.name, app.fullTitle, app.subtitle, app.description, app.collection, app.path, app.id].join(' '));
export function topicTags(app) { const text = textOf(app); return TOPICS.filter(([, re]) => re.test(text)).map(([name]) => name); }
export function classify(app, kidsIds = new Set(), gameIds = new Set()) {
  const t = textOf(app), path = String(app.path ?? ''), collection = fold(app.collection);
  const kid = kidsIds.has(app.id);
  const object = collection === 'cenas 3d' || /objeto|material|macro|folha|flor|planta|geometria|arquitet|lamela|pinha|casca|geodo|orquidea|ixora|galho|orvalho|maracuja|teia|castanha|baculo|vitoria regia|escultura/.test(t);
  const education = /educa|alfabet|matemat|ciencia|biolog|historia|paleont|anatom|botan|aprend|escola|didat|maker|terapeut|tcc|expressao e desenvolvimento/.test(t);
  const adult = collection === 'adultos e marcas' || path.includes('6 - Adultos e Marcas');
  const lab = ['concept','prototype','source','broken'].includes(app.status) || /arquivado/.test(collection);
  const type = app.kind === 'concept' ? 'Conceito' : app.kind === 'project' || app.kind === 'build' ? 'Projeto' : collection === 'cenas 3d' ? 'Cena 3D' : app.kind === 'game' || gameIds.has(app.id) ? 'Jogo' : object ? 'Estudo 3D' : education ? 'Recurso educativo' : 'Experiência';
  const primary = kid ? 'Kids' : adult ? 'Adultos e marcas' : object ? 'Objetos 3D' : education ? 'Educativos' : gameIds.has(app.id) ? 'Jogos' : lab ? 'Laboratório' : 'Experiências';
  const purpose = education ? 'Aprendizagem indicada pelos metadados' : /terapeut|tcc|emoc/.test(t) ? 'Desenvolvimento emocional (sem alegação clínica)' : '';
  const interaction = /puzzle|quebra cabeca|enig|desafio/.test(t) ? 'Puzzles' : /simulador|simulacao/.test(t) ? 'Simulação' : /contemplac|zen|medit/.test(t) ? 'Observação / contemplação' : /orbita|exploracao|explorar/.test(t) ? 'Exploração' : '';
  return { primary, type, topics: topicTags(app), purpose, interaction, kid, object, education, adult, lab };
}
export function searchableText(app, kidsIds, gameIds, aliases = {}) {
  const c = classify(app, kidsIds, gameIds);
  const oldIds = Object.entries(aliases).filter(([, current]) => current === app.id).map(([old]) => old);
  return fold([textOf(app), c.primary, c.type, c.topics.join(' '), c.purpose, c.interaction, oldIds.join(' ')].join(' '));
}
export { fold };
