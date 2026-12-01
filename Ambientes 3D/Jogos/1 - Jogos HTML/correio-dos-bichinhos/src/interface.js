// src/interface.js — HUD, cartões de encomenda, ajustes, pausa e mensagens da partida.

const FORMAS = {
  coracao: '<path d="M50 84C24 66 12 50 12 34 12 20 22 10 35 10c8 0 13 4 15 9 2-5 7-9 15-9 13 0 23 10 23 24 0 16-12 32-38 50z"/>',
  estrela: '<path d="M50 8l11 24 26 3-19 18 5 26-23-13-23 13 5-26L13 35l26-3z"/>',
  gota: '<path d="M50 8c14 20 26 32 26 46a26 26 0 1 1-52 0c0-14 12-26 26-46z"/>',
  folha: '<path d="M50 10c24 15 32 43 0 80C18 53 26 25 50 10z"/><path d="M50 22v56" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".5"/>',
  circulo: '<circle cx="50" cy="50" r="38"/>',
  losango: '<path d="M50 8 84 50 50 92 16 50z"/>',
};

export function svgSimbolo(id, tamanho = 64) {
  const forma = FORMAS[id] ?? FORMAS.circulo;
  return `<svg viewBox="0 0 100 100" width="${tamanho}" height="${tamanho}" aria-hidden="true" fill="currentColor" focusable="false"><g>${forma}</g></svg>`;
}

export function criarInterface(callbacks = {}) {
  const el = (id) => document.getElementById(id);
  const dom = {
    nivelRotulo: el('nivel-rotulo'),
    pedidoSimbolo: el('pedido-simbolo'),
    pedidoTexto: el('pedido-texto'),
    pedidoContagem: el('pedido-contagem'),
    progresso: el('progresso'),
    rotaLista: el('rota-lista'),
    cartoes: el('cartoes'),
    dica: el('dica'),
    status: el('status'),
    pausa: el('pausa'),
    ajustes: el('ajustes'),
    fim: el('fim'),
    fimTexto: el('fim-texto'),
    erroWebgl: el('erro-webgl'),
    carregando: el('carregando'),
    btnSom: el('btn-som'),
    btnSilencioso: el('btn-silencioso'),
    btnMovimento: el('btn-movimento'),
    btnPistas: el('btn-pistas'),
    btnRepetir: el('btn-repetir'),
    btnPausa: el('btn-pausa'),
    btnContinuar: el('btn-continuar'),
    btnReiniciar: el('btn-reiniciar'),
    btnOutraRodada: el('btn-outra-rodada'),
    btnVoltarVila: el('btn-voltar-vila'),
    btnApagar: el('btn-apagar'),
    btnFecharAjustes: el('btn-fechar-ajustes'),
    btnRecarregar: el('btn-recarregar'),
    volume: el('volume'),
    qualidade: el('qualidade'),
    nivel: el('nivel'),
    modo: el('modo'),
  };

  let mensagemTimer = 0;
  let estadoPausado = false;

  function status(texto, ms = 4200) {
    dom.status.textContent = texto;
    dom.status.style.opacity = texto ? '1' : '0';
    clearTimeout(mensagemTimer);
    if (texto && ms > 0) mensagemTimer = setTimeout(() => { dom.status.style.opacity = '0'; }, ms);
  }

  function mostrarPedido({ simboloId, texto, nome }) {
    dom.pedidoSimbolo.innerHTML = svgSimbolo(simboloId, 74);
    dom.pedidoTexto.textContent = texto;
    dom.pedidoSimbolo.setAttribute('aria-label', nome ? `Símbolo ${nome}` : '');
  }

  function mostrarCartoes(envelopes, { selectedId = null, usados = [] } = {}) {
    dom.cartoes.innerHTML = '';
    for (const envelope of envelopes) {
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.className = 'envelope';
      botao.dataset.envelope = envelope.id;
      botao.setAttribute('aria-pressed', String(envelope.id === selectedId));
      botao.setAttribute('aria-label', envelope.nome
        ? `Envelope para ${envelope.nome}, símbolo ${rotuloSimbolo(envelope.simboloId)}`
        : `Envelope com o símbolo ${rotuloSimbolo(envelope.simboloId)}`);
      botao.innerHTML = `${svgSimbolo(envelope.simboloId, 52)}<b>${envelope.nome ?? rotuloSimbolo(envelope.simboloId)}</b>${envelope.nome ? `<small>símbolo ${rotuloSimbolo(envelope.simboloId)}</small>` : ''}`;
      if (usados.includes(envelope.id)) botao.classList.add('usado');
      botao.addEventListener('click', () => callbacks.aoEscolherEnvelope?.(envelope.id));
      dom.cartoes.appendChild(botao);
    }
  }

  function rotuloSimbolo(id) {
    return {
      coracao: 'coração', estrela: 'estrela', gota: 'gota', folha: 'folha', circulo: 'bolinha', losango: 'losango',
    }[id] ?? id;
  }

  function atualizarRota(paradas, atual = 0) {
    dom.rotaLista.innerHTML = '';
    const lista = dom.rotaLista;
    if (lista) lista.classList.toggle('vazio', !paradas.length);
    if (!paradas.length) {
      const item = document.createElement('li');
      item.textContent = 'Rota livre: entregue quando quiser.';
      dom.rotaLista.appendChild(item);
      return;
    }
    paradas.forEach((parada, indice) => {
      const item = document.createElement('li');
      if (indice === atual) item.classList.add('atual');
      item.innerHTML = `<span class="passo">${indice + 1}</span>${svgSimbolo(parada.simboloId, 22)}<span>${parada.nome ?? rotuloSimbolo(parada.simboloId)}</span>`;
      dom.rotaLista.appendChild(item);
    });
  }

  function mostrarCasasAlternativas(lista, aoEscolher) {
    dom.rotaLista.innerHTML = '';
    for (const casa of lista) {
      const item = document.createElement('li');
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.className = 'btn';
      botao.textContent = casa.nome;
      botao.addEventListener('click', () => aoEscolher(casa.id));
      item.appendChild(botao);
      dom.rotaLista.appendChild(item);
    }
  }

  function atualizarProgresso(entregues, total) {
    const pct = total ? Math.min(100, (entregues / total) * 100) : 0;
    dom.progresso.style.width = `${pct}%`;
    dom.pedidoContagem.textContent = `${entregues} de ${total} entregas`;
  }

  function definirNivelRotulo(texto) { dom.nivelRotulo.textContent = texto; }
  function definirDica(texto) { dom.dica.textContent = texto; }

  function abrirOverlay(elemento) { elemento.classList.add('aberta'); }
  function fecharOverlay(elemento) { elemento.classList.remove('aberta'); }

  function mostrarPausa(valor) {
    estadoPausado = valor;
    if (valor) abrirOverlay(dom.pausa); else fecharOverlay(dom.pausa);
  }

  function mostrarFim(texto) {
    dom.fimTexto.textContent = texto;
    abrirOverlay(dom.fim);
  }

  function esconderFim() { fecharOverlay(dom.fim); }
  function mostrarErro() { abrirOverlay(dom.erroWebgl); }
  function esconderErro() { fecharOverlay(dom.erroWebgl); }
  function esconderCarregando() { dom.carregando.style.display = 'none'; }

  function atualizarRotuloSom(silencioso) {
    const rotulo = dom.btnSom.querySelector('.rotulo');
    if (rotulo) rotulo.textContent = silencioso ? ' Som: off' : ' Som: on';
    else dom.btnSom.textContent = silencioso ? 'Som: off' : 'Som: on';
  }

  function definirPreferencias(pref) {
    dom.volume.value = String(Math.round((pref.volume ?? 0.6) * 100));
    dom.btnSilencioso.setAttribute('aria-pressed', String(!!pref.silencioso));
    dom.btnMovimento.setAttribute('aria-pressed', String(!!pref.movimentoReduzido));
    dom.btnPistas.setAttribute('aria-pressed', String(pref.pistasAtivas !== false));
    dom.btnSom.setAttribute('aria-pressed', String(!pref.silencioso));
    atualizarRotuloSom(pref.silencioso);
    dom.qualidade.value = pref.qualidade ?? 'equilibrado';
    dom.nivel.value = String(pref.nivel ?? 1);
    dom.modo.value = pref.modo ?? 'iniciante';
  }

  function definirPrefSilencioso(valor) {
    dom.btnSilencioso.setAttribute('aria-pressed', String(!!valor));
    dom.btnSom.setAttribute('aria-pressed', String(!valor));
    atualizarRotuloSom(!!valor);
  }

  dom.btnRepetir.addEventListener('click', () => callbacks.aoRepetir?.());
  dom.btnSom.addEventListener('click', () => callbacks.aoAlternarSom?.());
  dom.btnPausa.addEventListener('click', () => callbacks.aoPausar?.());
  dom.btnContinuar.addEventListener('click', () => callbacks.aoContinuar?.());
  dom.btnReiniciar.addEventListener('click', () => { fecharOverlay(dom.pausa); callbacks.aoReiniciar?.(); });
  dom.btnOutraRodada.addEventListener('click', () => { esconderFim(); callbacks.aoReiniciar?.(); });
  dom.btnVoltarVila.addEventListener('click', () => { esconderFim(); callbacks.aoVoltarVila?.(); });
  dom.btnApagar.addEventListener('click', () => callbacks.aoApagarDados?.());
  dom.btnFecharAjustes.addEventListener('click', () => fecharOverlay(dom.ajustes));
  dom.btnRecarregar.addEventListener('click', () => window.location.reload());
  document.getElementById('btn-sem-3d')?.addEventListener('click', () => {
    fecharOverlay(dom.erroWebgl);
    callbacks.aoSem3D?.();
  });
  dom.volume.addEventListener('input', (e) => callbacks.aoVolume?.(Number(e.target.value) / 100));
  dom.qualidade.addEventListener('change', (e) => callbacks.aoQualidade?.(e.target.value));
  dom.nivel.addEventListener('change', (e) => callbacks.aoNivel?.(Number(e.target.value)));
  dom.modo.addEventListener('change', (e) => callbacks.aoModo?.(e.target.value));
  dom.btnSilencioso.addEventListener('click', () => callbacks.aoSilencioso?.());
  dom.btnMovimento.addEventListener('click', () => callbacks.aoMovimento?.());
  dom.btnPistas.addEventListener('click', () => callbacks.aoPistas?.());

  return {
    dom,
    status,
    mostrarPedido,
    mostrarCartoes,
    atualizarRota,
    mostrarCasasAlternativas,
    atualizarProgresso,
    definirNivelRotulo,
    definirDica,
    mostrarPausa,
    estaPausada: () => estadoPausado,
    mostrarFim,
    esconderFim,
    mostrarErro,
    esconderErro,
    esconderCarregando,
    abrirAjustes: () => abrirOverlay(dom.ajustes),
    fecharAjustes: () => fecharOverlay(dom.ajustes),
    definirPreferencias,
    definirPrefSilencioso,
    svgSimbolo,
    rotuloSimbolo,
    cartoes: () => [...dom.cartoes.querySelectorAll('.envelope')],
  };
}
