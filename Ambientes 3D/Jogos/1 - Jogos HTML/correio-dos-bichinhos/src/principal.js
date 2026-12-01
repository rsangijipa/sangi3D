// src/principal.js — orquestração: estado + cena + interface + áudio + entrada.

import * as THREE from 'three';
import {
  CHAVE_ARMAZENAMENTO,
  MODOS,
  NIVEIS,
  criarEnvelopes,
  criarPartida,
  criarRng,
} from './estado.js';
import { criarCena } from './cena.js';
import { criarAudio } from './audio.js';
import { criarInterface } from './interface.js';
import { criarEntrada } from './entrada.js';

const CHAVE_PREFERENCIAS = 'correio-dos-bichinhos:preferencias:v1';
const PREFERENCIAS_PADRAO = {
  volume: 0.6,
  silencioso: false,
  movimentoReduzido: false,
  qualidade: 'equilibrado',
  pistasAtivas: true,
  nivel: 1,
  modo: 'iniciante',
};

function lerPreferencias() {
  try {
    const bruto = localStorage.getItem(CHAVE_PREFERENCIAS);
    if (!bruto) return { ...PREFERENCIAS_PADRAO };
    const dados = JSON.parse(bruto);
    return { ...PREFERENCIAS_PADRAO, ...(dados && typeof dados === 'object' ? dados : {}) };
  } catch {
    return { ...PREFERENCIAS_PADRAO };
  }
}

function gravarPreferencias(pref) {
  try {
    localStorage.setItem(CHAVE_PREFERENCIAS, JSON.stringify(pref));
  } catch { /* armazenamento indisponível */ }
}

const prefs = lerPreferencias();
const audio = criarAudio();
audio.definirVolume(prefs.volume);
audio.definirSilencioso(prefs.silencioso);

let partida = null;
let cena = null;
let entrada = null;
let pausado = false;
let envelopeFocado = -1;
let casaFocada = null;
let relogioEntrega = 0;
let modoFallback = false;

const ui = criarInterface({
  aoEscolherEnvelope: (id) => escolherEnvelope(id),
  aoRepetir: () => repetirInstrucao(),
  aoAlternarSom: () => {
    prefs.silencioso = !prefs.silencioso;
    audio.definirSilencioso(prefs.silencioso);
    ui.definirPrefSilencioso(prefs.silencioso);
    gravarPreferencias(prefs);
  },
  aoPausar: () => alternarPausa(),
  aoContinuar: () => alternarPausa(false),
  aoReiniciar: () => reiniciarPartida(),
  aoVoltarVila: () => ui.esconderFim(),
  aoApagarDados: () => {
    try {
      localStorage.removeItem(CHAVE_ARMAZENAMENTO);
      localStorage.removeItem(CHAVE_PREFERENCIAS);
    } catch { /* armazenamento indisponível */ }
    ui.status('Dados apagados neste aparelho.');
  },
  aoVolume: (valor) => {
    prefs.volume = valor;
    audio.definirVolume(valor);
    gravarPreferencias(prefs);
  },
  aoQualidade: (valor) => {
    prefs.qualidade = valor;
    cena?.definirQualidade(valor);
    gravarPreferencias(prefs);
  },
  aoNivel: (valor) => {
    prefs.nivel = valor;
    gravarPreferencias(prefs);
    novaPartida();
  },
  aoModo: (valor) => {
    prefs.modo = valor;
    gravarPreferencias(prefs);
    novaPartida();
  },
  aoSilencioso: () => {
    prefs.silencioso = !prefs.silencioso;
    audio.definirSilencioso(prefs.silencioso);
    ui.definirPrefSilencioso(prefs.silencioso);
    gravarPreferencias(prefs);
  },
  aoMovimento: () => {
    prefs.movimentoReduzido = !prefs.movimentoReduzido;
    cena?.definirMovimentoReduzido(prefs.movimentoReduzido);
    ui.dom.btnMovimento.setAttribute('aria-pressed', String(prefs.movimentoReduzido));
    gravarPreferencias(prefs);
  },
  aoPistas: () => {
    prefs.pistasAtivas = !prefs.pistasAtivas;
    ui.dom.btnPistas.setAttribute('aria-pressed', String(prefs.pistasAtivas));
    gravarPreferencias(prefs);
  },
  aoSem3D: () => {
    modoFallback = true;
    ui.status('Modo simplificado: escolha o envelope e depois o nome da casa na lista.', 8000);
  },
});

ui.definirPreferencias(prefs);
ui.dom.btnMovimento.setAttribute('aria-pressed', String(prefs.movimentoReduzido));

function rotuloSimbolo(id) {
  return {
    coracao: 'coração', estrela: 'estrela', gota: 'gota', folha: 'folha', circulo: 'bolinha', losango: 'losango',
  }[id] ?? id;
}

function nomeFormaCaixa(forma) {
  return {
    barril: 'barril', caixote: 'caixote', arco: 'meio-redonda', fuso: 'fuso', gota: 'gota', chapeu: 'chapéu',
  }[forma] ?? forma;
}

/* ------------------------------------------------------------------ partida */

function novaPartida() {
  const nivel = NIVEIS[prefs.nivel] ? prefs.nivel : 1;
  const modo = MODOS[prefs.modo] ? prefs.modo : 'iniciante';
  const envelopes = criarEnvelopes({
    quantidade: 6,
    rng: criarRng(Date.now() % 100000),
    exigeNome: NIVEIS[nivel].exigeNome,
  });
  partida = criarPartida({ nivel, modo, envelopes });
  ligarEventos();
  ui.definirNivelRotulo(NIVEIS[nivel].nome.split('—')[0].trim());
  ui.mostrarCartoes(partida.envelopes);
  partida.iniciar();
  atualizarCenaDaPartida();
}

function reiniciarPartida() {
  envelopeFocado = -1;
  casaFocada = null;
  document.getElementById('btn-sair-rota')?.remove();
  partida.reiniciar();
  cena?.limparDestaques();
  cena?.carregarEnvelopes([]);
  ui.esconderFim();
  atualizarCenaDaPartida();
}

function atualizarCenaDaPartida() {
  if (!cena || !partida) return;
  for (const mb of cena.mailboxes.values()) {
    if (mb.simboloEntregue) {
      mb.simbolo.visible = true;
      mb.simboloEntregue = false;
    }
  }
}

/* ------------------------------------------------------------------ eventos do estado */

function ligarEventos() {
  partida.on('estado:pedido', ({ pedido }) => {
    const nivel = partida.estado.nivel;
    const texto = nivel === 1
      ? `Procure o envelope com o símbolo ${rotuloSimbolo(pedido.simboloId)}.`
      : `Para ${pedido.nome}: símbolo ${rotuloSimbolo(pedido.simboloId)}.`;
    ui.mostrarPedido({ simboloId: pedido.simboloId, texto, nome: rotuloSimbolo(pedido.simboloId) });
    ui.atualizarProgresso(partida.estado.entregas.length, partida.estado.pedidos.length);
    ui.definirDica('Toque no envelope com o símbolo pedido.');
    ui.mostrarCartoes(partida.envelopes, { selectedId: null, usados: idsEntregues() });
    ui.status(`Pedido: ${texto}`, 6000);
    if (nivel === 3 || partida.estado.modo === 'avancado') {
      const atual = partida.estado.modo === 'avancado'
        ? partida.estado.envelopesSelecionados.length
        : 0;
      ui.atualizarRota(partida.estado.pedidos.map((p) => ({ simboloId: p.simboloId, nome: p.nome })), atual);
    } else {
      ui.atualizarRota([]);
    }
  });

  partida.on('estado:selecao', ({ envelope, pedido }) => {
    audio.tocar('coleta');
    cena?.carregarEnvelopes([envelope]);
    ui.definirDica(`Agora entregue na casa de ${pedido.nome}.`);
    ui.status(`Envelope de ${pedido.nome} no carrinho. Encontre a casa dele.`, 6000);
    casaFocada = null;
    if (!cena) {
      ui.mostrarCasasAlternativas(partida.todosMailboxes(), (id) => escolherCasa(id));
      ui.status('Sem 3D: toque no nome da casa para entregar.', 8000);
    }
  });

  partida.on('estado:deslocamento', (detalhe) => {
    // rota organizada: a partida conduz as paradas uma a uma
    if (!detalhe.destino && detalhe.rota?.length) {
      partida.proximaParada();
      return;
    }
    const destino = detalhe.destino;
    if (!destino) return;
    audio.tocar('sino');
    audio.iniciarRodinhas();
    ui.definirDica('O carrinho está na estrada…');
    const mailbox = cena?.mailboxes.get(destino.id);
    if (!cena) {
      // modo simplificado: sem animação de estrada, a entrega é registrada na hora
      partida.registrarEntrega({
        mailboxId: destino.id,
        pedidoId: detalhe.pedidoId ?? partida.estado.pedidoAtual?.id ?? null,
        envelopeId: detalhe.envelopeId ?? detalhe.envelope?.id ?? null,
      });
      partida.salvar();
      relogioEntrega = 1.2;
      return;
    }
    if (mailbox) {
      cena.andarAte(mailbox.t, () => {
        audio.pararRodinhas();
        audio.tocar('entregar');
        partida.registrarEntrega({
          mailboxId: destino.id,
          pedidoId: detalhe.pedidoId ?? partida.estado.pedidoAtual?.id ?? null,
          envelopeId: detalhe.envelopeId ?? detalhe.envelope?.id ?? null,
        });
        cena?.registrarAgradecimento(destino.id);
        audio.tocar('acerto');
        partida.salvar();
        relogioEntrega = partida.estado.modo === 'avancado' ? 2.6 : 2.2;
      });
    }
  });

  partida.on('estado:entrega', ({ pedido, mailbox }) => {
    ui.atualizarProgresso(partida.estado.entregas.length, partida.estado.pedidos.length);
    ui.status(`${pedido.nome} recebeu a encomenda! Obrigado, correio!`, 5000);
    ui.definirDica('Que tal a próxima encomenda?');
    ui.mostrarCartoes(partida.envelopes, { selectedId: null, usados: idsEntregues() });
    if (partida.estado.modo === 'avancado') {
      const restantes = partida.estado.pedidos.length - partida.estado.entregas.length;
      ui.status(`Uma parada concluída. Faltam ${restantes} para a rota.`, 5000);
    }
  });

  partida.on('estado:pronto', () => {
    ui.status('Tudo no carrinho! Aperte “Sair para a entrega”.', 8000);
    ui.definirDica('Rota pronta. O carrinho vai passar nas três casas.');
    mostrarBotaoRota();
  });

  partida.on('estado:concluido', () => {
    audio.tocar('fim');
    ui.mostrarFim(`Você entregou ${partida.estado.entregas.length} encomendas com ${partida.estado.tentativas} tentativa(s) de errado.`);
    ui.atualizarProgresso(partida.estado.entregas.length, partida.estado.pedidos.length);
  });

  partida.on('entrega:erro', ({ tipo, envelope, pedido }) => {
    audio.tocar('erro');
    if (tipo === 'envelope') {
      ui.status(`Ops! Esse envelope não é para ${pedido.nome}. Tente de novo — sem perda.`, 5000);
      ui.definirDica('Procure o símbolo pedido e toque no envelope certo.');
      tremerCartao(envelope?.id);
    } else {
      ui.status(`Essa casa é de outra família. Procure a de ${pedido.nome}.`, 5000);
      ui.definirDica('Procure a caixa de correio com o símbolo pedido.');
    }
  });

  partida.on('entrega:desfeita', ({ pedido }) => {
    ui.status(`Entrega desfeita. ${pedido?.nome ?? ''} está esperando de novo.`, 5000);
    ui.atualizarProgresso(partida.estado.entregas.length, partida.estado.pedidos.length);
    ui.mostrarCartoes(partida.envelopes, { selectedId: null, usados: idsEntregues() });
    cena?.limparDestaques();
  });

  partida.on('pista:usada', ({ pedido }) => {
    const nivel = partida.estado.nivel;
    let texto = '';
    if (nivel === 1) {
      const mailbox = partida.mailboxPorId(pedido.destinatarioId);
      texto = `Pista: a casa de ${pedido.nome} tem a caixa em forma de ${nomeFormaCaixa(mailbox.forma)}.`;
    } else {
      texto = `Pista: o envelope certo é o de ${pedido.nome} (símbolo ${rotuloSimbolo(pedido.simboloId)}).`;
    }
    ui.status(`${texto} Restam ${partida.estado.pistasDisponiveis} pista(s).`, 7000);
  });
}

function idsEntregues() {
  return partida ? partida.estado.entregas.map((e) => e.envelopeId) : [];
}

function tremerCartao(envelopeId) {
  const botao = ui.cartoes().find((b) => b.dataset.envelope === envelopeId);
  if (!botao || !botao.animate) return;
  botao.animate(
    [{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }],
    { duration: 260, easing: 'ease-in-out' },
  );
}

function mostrarBotaoRota() {
  if (document.getElementById('btn-sair-rota')) return;
  const botao = document.createElement('button');
  botao.id = 'btn-sair-rota';
  botao.type = 'button';
  botao.className = 'btn';
  botao.textContent = '🚚 Sair para a entrega';
  botao.style.marginTop = '8px';
  botao.addEventListener('click', () => {
    botao.remove();
    partida.sairParaEntrega();
  });
  document.getElementById('rota').appendChild(botao);
}

/* ------------------------------------------------------------------ ações do jogador */

function escolherEnvelope(id) {
  audio.desbloquear();
  audio.tocar('clique');
  const resultado = partida.escolherEnvelope(id);
  if (resultado.ok) {
    envelopeFocado = partida.envelopes.findIndex((e) => e.id === id);
    ui.mostrarCartoes(partida.envelopes, { selectedId: id, usados: idsEntregues() });
    // no modo organizado o carrinho leva todas as encomendas já escolhidas
    cena?.carregarEnvelopes(
      partida.estado.modo === 'avancado'
        ? partida.estado.envelopesSelecionados
        : [resultado.envelope ?? partida.estado.envelopeSelecionado].filter(Boolean),
    );
  }
}

function escolherCasa(id) {
  audio.desbloquear();
  audio.tocar('clique');
  const resultado = partida.escolherDestino(id);
  if (!resultado.ok) return;
  casaFocada = null;
  cena?.limparDestaques();
}

function repetirInstrucao() {
  audio.desbloquear();
  const pedido = partida.estado.pedidoAtual;
  if (!pedido) return;
  const texto = partida.estado.nivel === 1
    ? `Procure o envelope com o símbolo ${rotuloSimbolo(pedido.simboloId)}.`
    : `Para ${pedido.nome}: símbolo ${rotuloSimbolo(pedido.simboloId)}.`;
  ui.status(`Repeatindo: ${texto}`, 7000);
  audio.tocar('clique');
  if (window.speechSynthesis && !prefs.silencioso) {
    try {
      const fala = new SpeechSynthesisUtterance(texto);
      fala.lang = 'pt-BR';
      fala.rate = 0.95;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(fala);
    } catch { /* leitura de voz indisponível */ }
  }
}

function alternarPausa(valor) {
  pausado = valor === undefined ? !pausado : !!valor;
  ui.mostrarPausa(pausado);
}

function usarPista() {
  if (!prefs.pistasAtivas) {
    ui.status('As pistas estão desligadas nos ajustes.');
    return;
  }
  const r = partida.usarPista();
  if (!r.ok) ui.status('Não há mais pistas nesta rodada.');
}

function desfazer() {
  const r = partida.desfazer();
  if (!r.ok) ui.status('Nada para desfazer agora.');
}

function navegarCasas(direcao) {
  if (!cena || partida.estado.fase !== 'selecao') return;
  const ids = [...cena.mailboxes.keys()];
  if (!ids.length) return;
  const atual = ids.indexOf(casaFocada);
  const proximo = ids[(atual + direcao + ids.length) % ids.length];
  casaFocada = proximo;
  cena.destacar(proximo);
  const mailbox = partida.mailboxPorId(proximo);
  ui.status(`Casa ${ids.indexOf(proximo) + 1} de ${ids.length}: caixa em forma de ${nomeFormaCaixa(mailbox.forma)}. Enter entrega aqui.`, 6000);
}

function navegarEnvelopes(direcao) {
  const cartoes = ui.cartoes();
  if (!cartoes.length) return;
  envelopeFocado = (envelopeFocado + direcao + cartoes.length) % cartoes.length;
  const botao = cartoes[envelopeFocado];
  botao.focus();
  botao.setAttribute('aria-pressed', 'true');
  ui.status(`Envelope ${envelopeFocado + 1} de ${cartoes.length}. Enter escolhe.`, 4000);
}

function confirmar() {
  if (!partida) return;
  if (partida.estado.fase === 'pedido') {
    const cartoes = ui.cartoes();
    const botao = envelopeFocado >= 0 ? cartoes[envelopeFocado] : cartoes[0];
    if (botao) escolherEnvelope(botao.dataset.envelope);
    return;
  }
  if (partida.estado.fase === 'selecao' && casaFocada) {
    escolherCasa(casaFocada);
  }
}

/* ------------------------------------------------------------------ cena e laço principal */

function criarCenaSePossivel() {
  try {
    return criarCena({
      THREE,
      container: document.getElementById('palco'),
      qualidade: prefs.qualidade,
      movimentoReduzido: prefs.movimentoReduzido,
      callbacks: {},
    });
  } catch (erro) {
    console.warn('WebGL indisponível, usando modo simplificado:', erro);
    return null;
  }
}

function iniciar() {
  cena = criarCenaSePossivel();
  modoFallback = !cena;
  if (cena) {
    entrada = criarEntrada({
      THREE,
      renderer: cena.renderer,
      camera: cena.camera,
      cena,
      callbacks: {
        aoEscolherCaixa: (id) => escolherCasa(id),
        aoNavegarCasas: (d) => navegarCasas(d),
        aoNavegarEnvelopes: (d) => navegarEnvelopes(d),
        aoConfirmar: () => confirmar(),
        aoToque: () => audio.desbloquear(),
      },
    });
    ui.esconderCarregando();
  } else {
    ui.mostrarErro();
    document.getElementById('carregando').style.display = 'none';
  }

  novaPartida();

  if (modoFallback) {
    ui.status('Modo simplificado: escolha o envelope e depois o nome da casa na lista.', 8000);
  }

  document.getElementById('btn-ajustes').addEventListener('click', () => ui.abrirAjustes());
  document.getElementById('btn-pista').addEventListener('click', () => usarPista());
  document.getElementById('btn-desfazer').addEventListener('click', () => desfazer());

  let ultimo = performance.now();
  function laco(agora) {
    requestAnimationFrame(laco);
    const dt = Math.min(0.05, (agora - ultimo) / 1000);
    ultimo = agora;
    if (document.hidden || pausado) return;

    if (relogioEntrega > 0) {
      relogioEntrega -= dt;
      if (relogioEntrega <= 0) {
        if (partida.estado.modo === 'avancado') {
          const proxima = partida.proximaParada();
          if (!proxima.ok) ui.mostrarFim('Rota concluída! Todos os bichinhos receberam as encomendas.');
        } else {
          partida.avancarPedido();
        }
      }
    }

    if (cena) {
      cena.atualizar(dt);
      cena.renderer.render(cena.cena, cena.camera);
    }
  }
  requestAnimationFrame(laco);

  addEventListener('resize', () => cena?.redimensionar());
  addEventListener('beforeunload', () => {
    audio.dispose();
    entrada?.destruir();
    cena?.dispose();
  });
}
/* ------------------------------------------------------------------ gancho de QA
   Usado pelos testes automatizados do repositório (e por depuração manual).
   Não altera o fluxo do jogo. */
window.__correio = {
  estado: () => (partida ? JSON.parse(JSON.stringify(partida.estado)) : null),
  pedido: () => (partida?.estado.pedidoAtual ? { ...partida.estado.pedidoAtual } : null),
  envelopes: () => (partida ? partida.envelopes.map((e) => ({ ...e })) : []),
  caixaPorSimbolo: (simbolo) => (partida
    ? [...partida.todosMailboxes()].find((m) => m.simboloId === simbolo)?.id ?? null
    : null),
  telaDe: (id) => {
    if (!cena) return null;
    const mb = cena.mailboxes.get(id);
    if (!mb) return null;
    const vetor = mb.simbolo.getWorldPosition(new THREE.Vector3()).project(cena.camera);
    const rect = cena.renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + ((vetor.x + 1) / 2) * rect.width,
      y: rect.top + ((1 - vetor.y) / 2) * rect.height,
    };
  },
  podeEntregar: () => partida?.estado.fase ?? null,
};

iniciar();
