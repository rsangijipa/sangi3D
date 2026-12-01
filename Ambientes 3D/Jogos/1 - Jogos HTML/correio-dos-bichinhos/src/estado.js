// src/estado.js — lógica pura de O Correio dos Bichinhos.
// Sem DOM, sem Three.js: importável em Node para testes unitários.

export const VERSAO_DADOS = 1;
export const CHAVE_ARMAZENAMENTO = 'correio-dos-bichinhos:v1';

export const SIMBOLOS = [
  { id: 'coracao', nome: 'Coração' },
  { id: 'estrela', nome: 'Estrela' },
  { id: 'gota', nome: 'Gota' },
  { id: 'folha', nome: 'Folha' },
  { id: 'circulo', nome: 'Bolinha' },
  { id: 'losango', nome: 'Losango' },
];

export const ANIMAIS = [
  { id: 'bia', nome: 'Bia', especie: 'Coelha', simbolo: 'coracao', cor: '#f3a3b5', caixa: 'barril', casa: 'casa' },
  { id: 'tico', nome: 'Tico', especie: 'Gato', simbolo: 'circulo', cor: '#f2c46b', caixa: 'caixote', casa: 'sobrado' },
  { id: 'pipo', nome: 'Pipó', especie: 'Patinho', simbolo: 'gota', cor: '#8fd3e8', caixa: 'arco', casa: 'domo' },
  { id: 'nut', nome: 'Nut', especie: 'Esquilo', simbolo: 'folha', cor: '#d98f5a', caixa: 'fuso', casa: 'torre' },
  { id: 'tatu', nome: 'Tatu', especie: 'Tatu', simbolo: 'estrela', cor: '#b7a3d8', caixa: 'gota', casa: 'redonda' },
  { id: 'raposia', nome: 'Raposia', especie: 'Raposa', simbolo: 'losango', cor: '#ef8a5d', caixa: 'chapeu', casa: 'tenda' },
];

export const NIVEIS = {
  1: {
    id: 1,
    nome: 'Nível 1 — o símbolo',
    descricao: 'Encontre o envelope pelo desenho do símbolo e leve até a casa certa.',
    entregasNaPartida: 5,
    exigeNome: false,
    rotaOrdenada: false,
    pistas: 2,
  },
  2: {
    id: 2,
    nome: 'Nível 2 — símbolo e nome',
    descricao: 'Agora o envelope tem nome: o símbolo E o nome precisam ser o mesmo.',
    entregasNaPartida: 5,
    exigeNome: true,
    rotaOrdenada: false,
    pistas: 2,
  },
  3: {
    id: 3,
    nome: 'Nível 3 — rota organizada',
    descricao: 'Três encomendas: organize no carrinho e siga a ordem da rota.',
    entregasNaPartida: 3,
    exigeNome: true,
    rotaOrdenada: true,
    pistas: 1,
  },
};

export const MODOS = {
  iniciante: { id: 'iniciante', nome: 'Iniciante', descricao: 'Uma encomenda por vez, sem pressa.' },
  avancado: { id: 'avancado', nome: 'Avançado', descricao: 'Organize duas ou três encomendas antes de sair.' },
  livre: { id: 'livre', nome: 'Livre', descricao: 'Explore a vila e entregue o que quiser.' },
};

export const simboloPorId = (id) => SIMBOLOS.find((s) => s.id === id) ?? null;
export const animalPorId = (id) => ANIMAIS.find((a) => a.id === id) ?? null;

/* ------------------------------------------------------------------ utilidades */

export function criarRng(seed = 1) {
  let s = (Number(seed) || 1) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function embaralhar(lista, rng) {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

/* ------------------------------------------------------------------ envelopes */

export function criarEnvelopes({ quantidade = 6, rng = criarRng(1), exigeNome = false } = {}) {
  const animais = embaralhar(ANIMAIS, rng).slice(0, Math.max(1, Math.min(quantidade, ANIMAIS.length)));
  return animais.map((animal, indice) => ({
    id: `envelope-${animal.id}`,
    indice,
    simboloId: animal.simbolo,
    nome: exigeNome ? animal.nome : null,
    destinatarioId: animal.id,
    cor: animal.cor,
  }));
}

/* ------------------------------------------------------------------ casamento (regras puras) */

export function casamentoEnvelope(pedido, envelope, nivel = 1) {
  if (!pedido || !envelope) return false;
  if (envelope.simboloId !== pedido.simboloId) return false;
  if (NIVEIS[nivel]?.exigeNome) return envelope.nome === pedido.nome;
  return true;
}

export function casamentoDestino(pedido, mailbox) {
  if (!pedido || !mailbox) return false;
  return mailbox.destinatarioId === pedido.destinatarioId;
}

/* ------------------------------------------------------------------ partida */

export function criarPartida({
  nivel = 1,
  modo = 'iniciante',
  seed = Date.now(),
  envelopes = null,
  memoria = null,
} = {}) {
  const configNivel = NIVEIS[nivel] ?? NIVEIS[1];
  const rng = criarRng(seed);
  const config = { nivel: configNivel.id, modo: MODOS[modo] ? modo : 'iniciante', seed };

  const estado = {
    fase: 'pedido',
    nivel: configNivel.id,
    modo: config.modo,
    pedidos: [],
    pedidoAtual: null,
    envelopeSelecionado: null,
    envelopesSelecionados: [],
    entregas: [],
    tentativas: 0,
    pistasUsadas: 0,
    pistasDisponiveis: configNivel.pistas,
    concluida: false,
    ultimoErro: null,
  };

  const ouvintes = new Map();
  const emitir = (evento, detalhe = {}) => {
    for (const fn of ouvintes.get(evento) ?? []) fn(detalhe);
    for (const fn of ouvintes.get('*') ?? []) fn({ evento, ...detalhe });
  };

  const modoAvancado = () => estado.modo === 'avancado';
  const modoLivre = () => estado.modo === 'livre';

  function novoPedido(indice, usados = new Set(estado.pedidos.map((p) => p.destinatarioId))) {
    const disponiveis = ANIMAIS.filter((a) => !usados.has(a.id));
    if (!disponiveis.length) return null;
    const pool = disponiveis;
    const animal = pool[Math.floor(rng() * pool.length)];
    return {
      id: `pedido-${indice}`,
      indice,
      destinatarioId: animal.id,
      nome: animal.nome,
      simboloId: animal.simbolo,
      envelopeId: `envelope-${animal.id}`,
    };
  }

  function montarPedidos() {
    const total = modoAvancado() ? configNivel.entregasNaPartida : modoLivre() ? 6 : configNivel.entregasNaPartida;
    const pedidos = [];
    const usados = new Set();
    for (let i = 0; i < total; i++) {
      const p = novoPedido(i, usados);
      if (!p) break;
      usados.add(p.destinatarioId);
      pedidos.push(p);
    }
    estado.pedidos = pedidos;
    estado.pedidoAtual = pedidos[0] ?? null;
  }

  function iniciar() {
    estado.fase = 'pedido';
    estado.envelopeSelecionado = null;
    estado.envelopesSelecionados = [];
    estado.ultimoErro = null;
    emitir('estado:pedido', { pedido: estado.pedidoAtual, fase: estado.fase });
    return estado.pedidoAtual;
  }

  function escolherEnvelope(envelopeId) {
    if (estado.fase !== 'pedido') return { ok: false, motivo: 'fora-de-fase' };
    const envelope = (envelopes ?? []).find((e) => e.id === envelopeId);
    if (!envelope) return { ok: false, motivo: 'envelope-desconhecido' };

    const pedido = estado.pedidoAtual;
    const livre = modoLivre();
    const valido = livre ? true : casamentoEnvelope(pedido, envelope, config.nivel);
    if (!valido) {
      estado.tentativas += 1;
      estado.ultimoErro = 'envelope-errado';
      emitir('entrega:erro', { tipo: 'envelope', envelope, pedido, tentativas: estado.tentativas });
      return { ok: false, motivo: 'envelope-errado' };
    }

    estado.envelopeSelecionado = envelope;

    if (modoAvancado()) {
      estado.envelopesSelecionados.push(envelope);
      const restantes = estado.pedidos.filter(
        (p) => !estado.envelopesSelecionados.some((e) => e.id === p.envelopeId),
      );
      estado.envelopeSelecionado = null;
      if (!restantes.length) {
        estado.fase = 'pronto';
        emitir('estado:pronto', { envelopes: [...estado.envelopesSelecionados], fase: estado.fase });
        return { ok: true, pronto: true };
      }
      estado.pedidoAtual = restantes[0];
      estado.fase = 'pedido';
      emitir('estado:pedido', { pedido: estado.pedidoAtual, fase: estado.fase });
      return { ok: true, proximo: estado.pedidoAtual };
    }

    estado.fase = 'selecao';
    emitir('estado:selecao', { envelope, pedido, fase: estado.fase });
    return { ok: true, envelope };
  }

  function escolherDestino(mailboxId) {
    if (estado.fase !== 'selecao') return { ok: false, motivo: 'fora-de-fase' };
    const mailbox = mailboxPorId(mailboxId);
    if (!mailbox) return { ok: false, motivo: 'caixa-desconhecida' };
    const pedido = estado.pedidoAtual;
    const valido = modoLivre() ? true : casamentoDestino(pedido, mailbox);
    if (!valido) {
      estado.tentativas += 1;
      estado.ultimoErro = 'destino-errado';
      emitir('entrega:erro', { tipo: 'destino', mailbox, pedido, tentativas: estado.tentativas });
      return { ok: false, motivo: 'destino-errado' };
    }
    estado.fase = 'deslocamento';
    emitir('estado:deslocamento', { envelope: estado.envelopeSelecionado, destino: mailbox, fase: estado.fase });
    return { ok: true, destino: mailbox };
  }

  function registrarEntrega({ mailboxId, parada = false, pedidoId = null, envelopeId = null }) {
    const pedido = (pedidoId && estado.pedidos.find((p) => p.id === pedidoId))
      ?? estado.pedidoAtual;
    if (!pedido) return null;
    const mailbox = mailboxPorId(mailboxId);
    const envelope = (envelopeId && (envelopes ?? []).find((e) => e.id === envelopeId))
      ?? estado.envelopeSelecionado
      ?? (envelopes ?? []).find((e) => e.id === pedido.envelopeId)
      ?? null;
    const registro = {
      pedidoId: pedido.id,
      destinatarioId: pedido.destinatarioId,
      envelopeId: envelope?.id ?? pedido.envelopeId,
      mailboxId,
      parada,
      em: Date.now(),
    };
    estado.entregas.push(registro);
    estado.fase = 'entrega';
    estado.envelopeSelecionado = null;
    emitir('estado:entrega', { pedido, envelope, mailbox, registro, fase: estado.fase });
    emitir('entrega:ok', { pedido, envelope, mailbox, registro });
    return registro;
  }

  function avancarPedido() {
    if (estado.fase !== 'entrega') return null;
    let proximos = estado.pedidos.filter((p) => !estado.entregas.some((e) => e.pedidoId === p.id));
    if (!proximos.length && modoLivre()) {
      const novo = novoPedido(estado.pedidos.length);
      if (novo) {
        estado.pedidos.push(novo);
        proximos = [novo];
      }
    }
    if (!proximos.length) {
      estado.concluida = true;
      estado.fase = 'concluido';
      emitir('estado:concluido', { entregas: [...estado.entregas], fase: estado.fase });
      return null;
    }
    estado.pedidoAtual = proximos[0];
    estado.fase = 'pedido';
    emitir('estado:pedido', { pedido: estado.pedidoAtual, fase: estado.fase });
    return estado.pedidoAtual;
  }

  function proximaParada() {
    if (!modoAvancado()) return { ok: false, motivo: 'fora-do-avancado' };
    const proximos = estado.pedidos.filter((p) => !estado.entregas.some((e) => e.pedidoId === p.id));
    if (!proximos.length) {
      estado.concluida = true;
      estado.fase = 'concluido';
      emitir('estado:concluido', { entregas: [...estado.entregas], fase: estado.fase });
      return { ok: false, motivo: 'rota-concluida' };
    }
    estado.pedidoAtual = proximos[0];
    const envelope = (envelopes ?? []).find((e) => e.id === proximos[0].envelopeId) ?? null;
    estado.fase = 'deslocamento';
    emitir('estado:deslocamento', {
      envelope,
      destino: mailboxPorId(proximos[0].destinatarioId),
      envelopeId: envelope?.id ?? null,
      pedidoId: proximos[0].id,
      fase: estado.fase,
    });
    return { ok: true, pedido: proximos[0], envelope };
  }

  function sairParaEntrega() {
    if (estado.fase !== 'pronto') return { ok: false, motivo: 'fora-de-fase' };
    estado.fase = 'deslocamento';
    emitir('estado:deslocamento', {
      envelope: null,
      destino: null,
      envelopes: [...estado.envelopesSelecionados],
      rota: estado.envelopesSelecionados.map((e) => e.destinatarioId),
      fase: estado.fase,
    });
    return { ok: true, rota: estado.envelopesSelecionados.map((e) => e.destinatarioId) };
  }

  function usarPista() {
    if (estado.pistasDisponiveis <= 0) return { ok: false, motivo: 'sem-pistas' };
    estado.pistasDisponiveis -= 1;
    estado.pistasUsadas += 1;
    const pedido = estado.pedidoAtual;
    const envelope = (envelopes ?? []).find((e) => e.id === pedido?.envelopeId) ?? null;
    emitir('pista:usada', { pedido, envelope, restantes: estado.pistasDisponiveis });
    return { ok: true, envelope, restantes: estado.pistasDisponiveis };
  }

  function desfazer() {
    if (modoAvancado()) return { ok: false, motivo: 'indisponivel-no-avancado' };
    const ultima = estado.entregas.pop();
    if (!ultima) return { ok: false, motivo: 'nada-para-desfazer' };
    estado.concluida = false;
    const pedido = estado.pedidos.find((p) => p.id === ultima.pedidoId) ?? null;
    estado.pedidoAtual = pedido ?? estado.pedidoAtual;
    estado.envelopeSelecionado = (envelopes ?? []).find((e) => e.id === ultima.envelopeId) ?? null;
    estado.fase = pedido ? 'selecao' : 'pedido';
    emitir('entrega:desfeita', { entrega: ultima, pedido: estado.pedidoAtual, fase: estado.fase });
    return { ok: true, entrega: ultima };
  }

  function reiniciar() {
    estado.fase = 'pedido';
    estado.pedidos = [];
    estado.pedidoAtual = null;
    estado.envelopeSelecionado = null;
    estado.envelopesSelecionados = [];
    estado.entregas = [];
    estado.tentativas = 0;
    estado.pistasUsadas = 0;
    estado.pistasDisponiveis = configNivel.pistas;
    estado.concluida = false;
    estado.ultimoErro = null;
    montarPedidos();
    emitir('estado:reiniciado', { fase: estado.fase });
    return iniciar();
  }

  function trocarNivel(novoNivel) {
    if (!NIVEIS[novoNivel]) return { ok: false, motivo: 'nivel-desconhecido' };
    config.nivel = NIVEIS[novoNivel].id;
    estado.nivel = NIVEIS[novoNivel].id;
    estado.pistasDisponiveis = NIVEIS[novoNivel].pistas;
    const pedido = reiniciar();
    return { ok: true, pedido };
  }

  /* ------------------------------------------------------------ caixa de correio da vila */

  function mailboxPorId(id) {
    const animal = animalPorId(id);
    if (!animal) return null;
    return {
      id: animal.id,
      destinatarioId: animal.id,
      nome: animal.nome,
      simboloId: animal.simbolo,
      forma: animal.caixa,
      cor: animal.cor,
    };
  }

  const todosMailboxes = () => ANIMAIS.map((a) => mailboxPorId(a.id));

  /* ------------------------------------------------------------ persistência */

  function salvar(armazenamento = memoria) {
    const dados = {
      versao: VERSAO_DADOS,
      nivel: estado.nivel,
      modo: estado.modo,
      entregas: estado.entregas.length,
      tentativas: estado.tentativas,
      pistasUsadas: estado.pistasUsadas,
      concluida: estado.concluida,
    };
    try {
      armazenamento?.setItem(CHAVE_ARMAZENAMENTO, JSON.stringify(dados));
    } catch { /* armazenamento indisponível */ }
    return dados;
  }

  function carregar(armazenamento = memoria) {
    try {
      const bruto = armazenamento?.getItem(CHAVE_ARMAZENAMENTO);
      if (!bruto) return null;
      const dados = JSON.parse(bruto);
      if (!dados || dados.versao !== VERSAO_DADOS) return null;
      return dados;
    } catch {
      return null;
    }
  }

  function apagar(armazenamento = memoria) {
    try {
      armazenamento?.removeItem(CHAVE_ARMAZENAMENTO);
    } catch { /* armazenamento indisponível */ }
    return true;
  }

  montarPedidos();

  return {
    estado,
    config,
    envelopes: envelopes ?? [],
    todosMailboxes,
    mailboxPorId,
    on(evento, fn) {
      if (!ouvintes.has(evento)) ouvintes.set(evento, new Set());
      ouvintes.get(evento).add(fn);
      return () => ouvintes.get(evento)?.delete(fn);
    },
    off(evento, fn) { ouvintes.get(evento)?.delete(fn); },
    emit: emitir,
    iniciar,
    escolherEnvelope,
    escolherDestino,
    registrarEntrega,
    avancarPedido,
    proximaParada,
    sairParaEntrega,
    usarPista,
    desfazer,
    reiniciar,
    trocarNivel,
    salvar,
    carregar,
    apagar,
  };
}
