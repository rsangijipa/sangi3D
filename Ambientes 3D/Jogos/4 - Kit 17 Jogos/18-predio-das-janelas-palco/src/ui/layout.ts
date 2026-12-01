/**
 * HUD do Prédio das Janelas-Palco.
 *
 * Camada HTML/CSS sobre o canvas 3D. Não conhece Three.js: recebe dados
 * prontos e devolve eventos por callbacks. A UI nunca inicia gestos na cena.
 */

import type { AlvoId, Modo, Pergunta } from '../game/types.ts';

export interface Ajustes {
  volume: number;
  ambiente: number;
  efeitos: number;
  mudo: boolean;
  movimentoReduzido: boolean;
  brilho: number;
  particulas: number;
  qualidade: 'auto' | 'baixa' | 'media' | 'alta';
  nivel: number;
  delayDica: number;
  repeticoes: number;
  tipoAjuda: 'visual' | 'verbal' | 'modelo' | 'nenhum';
}

export interface UIHandlers {
  onPergunta(): void;
  onRepetir(): void;
  onDica(): void;
  onAbrirCortinas(): void;
  onPausar(): void;
  onReiniciar(): void;
  onFoto(): void;
  onAjustes(): void;
  onSair(): void;
  onSelecionarAlvo(alvo: AlvoId): void;
  onOpcao(indice: number): void;
  onModo(modo: Modo): void;
  onFechar(): void;
  onExportarCsv?(): void;
  onApagarRegistros?(): void;
}

const ICONES: Record<string, string> = {
  pergunta:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.1 9a3 3 0 1 1 4.2 2.7c-.8.4-1.3 1.1-1.3 2v.4"/><circle cx="12" cy="17.6" r="0.9" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="9"/></svg>',
  repetir:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v4h-4"/></svg>',
  dica: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 1 3.6 10.8c-.6.5-.9 1.1-1 1.7H9.4c-.1-.6-.4-1.2-1-1.7A6 6 0 0 1 12 3Z"/></svg>',
  cortinas:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h18"/><path d="M6 4c0 5-2 6-2 9 0 2 1 3 1 3"/><path d="M12 4c0 5-2 6-2 9 0 2 1 3 1 3"/><path d="M18 4c0 5-2 6-2 9 0 2 1 3 1 3"/></svg>',
  pausar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg>',
  reiniciar:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v4h4"/></svg>',
  foto:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l1.5-2h7L17 8h3v11H4Z"/><circle cx="12" cy="13" r="3.2"/></svg>',
  ajustes:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/></svg>',
  sair: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h5v16h-5"/><path d="M10 8 6 12l4 4"/><path d="M6 12h8"/></svg>',
};

function botao(acao: string, rotulo: string, icone: string): string {
  return `<button class="btn" type="button" data-action="${acao}" aria-label="${rotulo}">${ICONES[icone] ?? ''}<span>${rotulo}</span></button>`;
}

function painelAjustes(): string {
  const linha = (id: string, rotulo: string, extra = '') =>
    `<label class="campo" for="aj-${id}"><span>${rotulo}</span>${extra}</label>`;
  const range = (id: string, min: string, max: string, passo: string, valor: string) =>
    `<input id="aj-${id}" type="range" min="${min}" max="${max}" step="${passo}" value="${valor}" />`;
  return `
    ${linha('volume', 'Volume geral', range('volume', '0', '1', '0.05', '0.8'))}
    ${linha('ambiente', 'Ambiente', range('ambiente', '0', '1', '0.05', '0.45'))}
    ${linha('efeitos', 'Efeitos', range('efeitos', '0', '1', '0.05', '0.6'))}
    ${linha('brilho', 'Brilho', range('brilho', '0.6', '1.6', '0.05', '1'))}
    ${linha('particulas', 'Intensidade de partículas', range('particulas', '0', '1', '0.05', '0.6'))}
    ${linha('mudo', 'Mudo', '<input id="aj-mudo" type="checkbox" />')}
    ${linha('movimento', 'Movimento reduzido', '<input id="aj-movimento" type="checkbox" />')}
    ${linha(
      'qualidade',
      'Qualidade',
      `<select id="aj-qualidade"><option value="auto">Auto</option><option value="baixa">Baixa</option><option value="media">Média</option><option value="alta">Alta</option></select>`,
    )}
    ${linha('nivel', 'Campo de opções (2 a 8)', range('nivel', '2', '8', '1', '4'))}
    ${linha('delay', 'Atraso da dica (s)', range('delay', '0', '20', '1', '6'))}
    ${linha('repeticoes', 'Repetições automáticas', range('repeticoes', '0', '5', '1', '2'))}
    ${linha(
      'ajuda',
      'Tipo de ajuda',
      `<select id="aj-ajuda"><option value="visual">Visual</option><option value="verbal">Verbal</option><option value="modelo">Modelo</option><option value="nenhum">Nenhuma</option></select>`,
    )}`;
}

export class UIManager {
  private root: HTMLElement;
  private handlers: UIHandlers;
  private el!: HTMLElement;

  private telaCarregando!: HTMLElement;
  private telaSemWebgpu!: HTMLElement;
  private painelPausa!: HTMLElement;
  private painelAjustes!: HTMLElement;
  private painelSair!: HTMLElement;
  private faixa!: HTMLElement;
  private elPergunta!: HTMLElement;
  private elDica!: HTMLElement;
  private elResultado!: HTMLElement;
  private elOpcoes!: HTMLElement;
  private elContadores!: HTMLElement;
  private elToast!: HTMLElement;
  private botaoCortinas!: HTMLButtonElement;
  private botaoModo: Record<Modo, HTMLButtonElement> = {} as Record<Modo, HTMLButtonElement>;

  private ajustes: Ajustes = {
    volume: 0.8,
    ambiente: 0.45,
    efeitos: 0.6,
    mudo: false,
    movimentoReduzido: false,
    brilho: 1,
    particulas: 0.6,
    qualidade: 'auto',
    nivel: 4,
    delayDica: 6,
    repeticoes: 2,
    tipoAjuda: 'visual',
  };

  private timerToast: number | undefined;

  constructor(root: HTMLElement, handlers: UIHandlers) {
    this.root = root;
    this.handlers = handlers;
    this.montar();
  }

  // --------------------------------------------------------------- DOM ----

  private montar(): void {
    this.el = document.createElement('div');
    this.el.className = 'hud';
    this.el.innerHTML = `
      <div class="hud-top">
        <div class="brand">
          <h1>Prédio das Janelas-Palco</h1>
          <p>Coleção Sangi3D</p>
        </div>
        <div class="honesty" title="Legenda de fidelidade do modelo">● real &nbsp;◐ aproximado &nbsp;✦ ficção</div>
        <div class="top-actions">
          <div class="dock" role="group" aria-label="Modo de jogo">
            <button class="btn" type="button" data-modo="livre" aria-label="Modo livre"><span>Livre</span></button>
            <button class="btn" type="button" data-modo="guiado" aria-label="Modo guiado"><span>Guiado</span></button>
            <button class="btn" type="button" data-modo="aplicador" aria-label="Modo aplicador"><span>Aplicador</span></button>
          </div>
          ${botao('ajustes', 'Ajustes', 'ajustes')}
          ${botao('sair', 'Sair', 'sair')}
        </div>
      </div>

      <div class="question-bar" aria-live="polite" hidden>
        <p class="question-text" id="pergunta-texto"></p>
        <p class="hint-text" id="pergunta-dica" hidden></p>
        <p class="result-text" id="pergunta-resultado" hidden></p>
        <div class="opcoes" id="pergunta-opcoes" role="group" aria-label="Opções de resposta"></div>
        <div class="contadores" id="contadores" aria-live="polite"></div>
      </div>

      <div class="hud-bottom">
        <div class="dock">
          ${botao('pergunta', 'Pergunta', 'pergunta')}
          ${botao('repetir', 'Repetir', 'repetir')}
          ${botao('dica', 'Dica', 'dica')}
          ${botao('cortinas', 'Abrir cortinas', 'cortinas')}
        </div>
        <div class="dock right">
          ${botao('pausar', 'Pausar', 'pausar')}
          ${botao('reiniciar', 'Reiniciar', 'reiniciar')}
          ${botao('foto', 'Foto', 'foto')}
        </div>
      </div>
    `;
    this.root.appendChild(this.el);

    this.faixa = this.el.querySelector('.question-bar') as HTMLElement;
    this.elPergunta = this.el.querySelector('#pergunta-texto') as HTMLElement;
    this.elDica = this.el.querySelector('#pergunta-dica') as HTMLElement;
    this.elResultado = this.el.querySelector('#pergunta-resultado') as HTMLElement;
    this.elOpcoes = this.el.querySelector('#pergunta-opcoes') as HTMLElement;
    this.elContadores = this.el.querySelector('#contadores') as HTMLElement;
    this.botaoCortinas = this.el.querySelector('[data-action="cortinas"]') as HTMLButtonElement;

    for (const modo of ['livre', 'guiado', 'aplicador'] as Modo[]) {
      this.botaoModo[modo] = this.el.querySelector(`[data-modo="${modo}"]`) as HTMLButtonElement;
    }

    // Telas e painéis
    this.telaCarregando = this.criarTela(
      'carregando',
      `<div class="girando" aria-hidden="true"></div><p>Montando o palco de teatro…</p>`,
    );
    this.telaSemWebgpu = this.criarTela(
      'sem-webgpu',
      `<div class="sem-webgpu">
        <svg viewBox="0 0 120 160" role="img" aria-label="Ilustração de um prédio com seis janelas">
          <rect x="20" y="20" width="80" height="120" rx="6" fill="#3b2f24" stroke="#e0a33c" stroke-width="2"/>
          ${[0, 1, 2]
            .map(
              (n) =>
                `<rect x="${n % 2 === 0 ? 30 : 64}" y="${32 + n * 34}" width="26" height="24" rx="3" fill="#f0c063"/>`,
            )
            .join('')}
          <rect x="16" y="140" width="88" height="8" rx="3" fill="#5c4a38"/>
        </svg>
        <h2>Este teatro precisa de WebGPU</h2>
        <p>O navegador atual não expõe WebGPU, então a cena 3D não foi iniciada para evitar
        uma tela preta. Use um navegador com WebGPU (Chrome/Edge 113+, Firefox 141+) ou
        escolha explicitamente o modo de compatibilidade abaixo.</p>
        <div class="painel-acoes">
          <button class="btn" type="button" data-action="tentar-novamente">Tentar novamente</button>
          <button class="btn" type="button" data-action="voltar">Voltar</button>
          <button class="btn" type="button" data-action="usar-webgl2">Continuar em WebGL2</button>
        </div>
      </div>`,
    );

    this.painelPausa = this.criarPainel(
      'pausa',
      'Pausa',
      `<p>O teatro está pausado. Nada se move, nada é pontuado e nada é cobrado.</p>
       <div class="painel-acoes">
         <button class="btn" type="button" data-action="fechar">Continuar</button>
         <button class="btn" type="button" data-action="reiniciar">Reiniciar</button>
       </div>`,
    );

    this.painelAjustes = this.criarPainel(
      'ajustes',
      'Ajustes',
      `${painelAjustes()}
       <div class="painel-acoes">
         <button class="btn" type="button" data-action="fechar">Fechar</button>
         <button class="btn" type="button" data-action="exportar-csv">Exportar CSV</button>
         <button class="btn" type="button" data-action="apagar-registros">Apagar registros</button>
       </div>`,
    );

    this.painelSair = this.criarPainel(
      'sair',
      'Sair',
      `<p>Deseja encerrar a sessão? Nada é salvo além das suas preferências.</p>
       <div class="painel-acoes">
         <button class="btn" type="button" data-action="fechar">Voltar ao teatro</button>
         <button class="btn" type="button" data-action="sair-confirmar">Encerrar</button>
       </div>`,
    );

    this.elToast = document.createElement('div');
    this.elToast.className = 'toast';
    this.elToast.setAttribute('role', 'status');
    this.elToast.setAttribute('aria-live', 'polite');
    this.elToast.hidden = true;
    this.root.appendChild(this.elToast);

    this.ligarEventos();
  }

  private criarTela(nome: string, html: string): HTMLElement {
    const el = document.createElement('div');
    el.className = 'tela';
    el.dataset.tela = nome;
    el.hidden = true;
    el.innerHTML = html;
    this.root.appendChild(el);
    return el;
  }

  private criarPainel(nome: string, titulo: string, corpo: string): HTMLElement {
    const el = document.createElement('div');
    el.className = 'tela';
    el.dataset.tela = nome;
    el.hidden = true;
    el.innerHTML = `<div class="painel" role="dialog" aria-modal="true" aria-label="${titulo}">
        <h2>${titulo}</h2>${corpo}</div>`;
    this.root.appendChild(el);
    return el;
  }

  private ligarEventos(): void {
    this.root.addEventListener('click', (ev) => {
      const alvo = ev.target as HTMLElement | null;
      if (!alvo) return;

      const modo = alvo.closest('[data-modo]') as HTMLElement | null;
      if (modo) {
        this.handlers.onModo(modo.dataset.modo as Modo);
        return;
      }

      const botao = alvo.closest('[data-action]') as HTMLElement | null;
      if (!botao) return;
      const acao = botao.dataset.action;
      switch (acao) {
        case 'pergunta':
          this.handlers.onPergunta();
          break;
        case 'repetir':
          this.handlers.onRepetir();
          break;
        case 'dica':
          this.handlers.onDica();
          break;
        case 'cortinas':
          this.handlers.onAbrirCortinas();
          break;
        case 'pausar':
          this.handlers.onPausar();
          break;
        case 'reiniciar':
          this.handlers.onReiniciar();
          break;
        case 'foto':
          this.handlers.onFoto();
          break;
        case 'ajustes':
          this.handlers.onAjustes();
          break;
        case 'sair':
          this.handlers.onSair();
          break;
        case 'fechar':
          this.handlers.onFechar();
          break;
        case 'exportar-csv':
          this.exportarCsv();
          break;
        case 'apagar-registros':
          this.apagarRegistros();
          break;
        default:
          break;
      }
    });

    window.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        const aberto = this.painelAberto();
        if (aberto) {
          ev.preventDefault();
          this.handlers.onFechar();
        }
      }
    });
  }

  private painelAberto(): boolean {
    return [this.painelPausa, this.painelAjustes, this.painelSair].some((p) => !p.hidden);
  }

  // -------------------------------------------------------------- API -----

  setPergunta(p: Pergunta | null): void {
    if (!p) {
      this.faixa.hidden = true;
      this.elOpcoes.innerHTML = '';
      this.elDica.hidden = true;
      this.elResultado.hidden = true;
      return;
    }
    this.faixa.hidden = false;
    this.elPergunta.textContent = p.enunciado;
    this.elOpcoes.innerHTML = '';
    p.opcoes.forEach((opcao, indice) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-opcao';
      b.textContent = opcao.texto;
      b.dataset.alvo = opcao.alvo;
      b.dataset.indice = String(indice);
      b.setAttribute('aria-label', `Opção ${indice + 1}: ${opcao.texto}`);
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.handlers.onOpcao(indice);
      });
      this.elOpcoes.appendChild(b);
    });
    this.elDica.hidden = true;
    this.elResultado.hidden = true;
  }

  setDica(texto: string | null): void {
    if (!texto) {
      this.elDica.hidden = true;
      this.elDica.textContent = '';
      return;
    }
    this.elDica.hidden = false;
    this.elDica.textContent = `Dica: ${texto}`;
  }

  setModo(modo: Modo): void {
    (Object.keys(this.botaoModo) as Modo[]).forEach((m) => {
      this.botaoModo[m]?.classList.toggle('ativo', m === modo);
      this.botaoModo[m]?.setAttribute('aria-pressed', String(m === modo));
    });
  }

  setResultado(ok: boolean, texto: string): void {
    if (!texto) {
      this.elResultado.hidden = true;
      this.elResultado.textContent = '';
      this.elResultado.className = 'result-text';
      this.elOpcoes.querySelectorAll('.btn-opcao').forEach((b) => {
        b.classList.remove('certa', 'errada');
      });
      return;
    }
    this.elResultado.hidden = false;
    this.elResultado.textContent = texto;
    this.elResultado.className = `result-text ${ok ? 'ok' : 'erro'}`;
  }

  setContadores(tentativas: number, acertos: number): void {
    this.elContadores.textContent = `${tentativas} tentativa(s) · ${acertos} acerto(s)`;
  }

  setCurtainsOpen(abertas: boolean): void {
    const rotulo = this.botaoCortinas.querySelector('span');
    if (rotulo) rotulo.textContent = abertas ? 'Fechar cortinas' : 'Abrir cortinas';
    this.botaoCortinas.classList.toggle('ativo', !abertas);
  }

  setFoco(alvo: AlvoId | null): void {
    this.elOpcoes.querySelectorAll('.btn-opcao').forEach((b) => {
      b.classList.toggle('destaque', Boolean(alvo) && (b as HTMLElement).dataset.alvo === alvo);
    });
  }

  setTela(tela: 'carregando' | 'pronto' | 'sem-webgpu' | 'pausa' | 'ajustes' | 'sair'): void {
    this.telaCarregando.hidden = tela !== 'carregando';
    this.telaSemWebgpu.hidden = tela !== 'sem-webgpu';
    this.painelPausa.hidden = tela !== 'pausa';
    this.painelAjustes.hidden = tela !== 'ajustes';
    this.painelSair.hidden = tela !== 'sair';
    this.el.style.visibility = tela === 'sem-webgpu' || tela === 'carregando' ? 'hidden' : 'visible';
    if (tela === 'ajustes') this.sincronizarControles();
  }

  setAjustes(v: Ajustes): void {
    this.ajustes = { ...v };
    this.sincronizarControles();
  }

  getAjustes(): Ajustes {
    const painel = this.painelAjustes;
    const valor = (id: string): string => (painel.querySelector(`#aj-${id}`) as HTMLInputElement | null)?.value ?? '';
    const marcado = (id: string): boolean =>
      (painel.querySelector(`#aj-${id}`) as HTMLInputElement | null)?.checked ?? false;
    const numero = (id: string, padrao: number, min: number, max: number): number => {
      const n = Number(valor(id));
      if (!Number.isFinite(n)) return padrao;
      return Math.min(max, Math.max(min, n));
    };
    const qualidade = valor('qualidade');
    const ajuda = valor('ajuda');
    return {
      volume: numero('volume', this.ajustes.volume, 0, 1),
      ambiente: numero('ambiente', this.ajustes.ambiente, 0, 1),
      efeitos: numero('efeitos', this.ajustes.efeitos, 0, 1),
      mudo: marcado('mudo'),
      movimentoReduzido: marcado('movimento'),
      brilho: numero('brilho', this.ajustes.brilho, 0.6, 1.6),
      particulas: numero('particulas', this.ajustes.particulas, 0, 1),
      qualidade:
        qualidade === 'baixa' || qualidade === 'media' || qualidade === 'alta' ? qualidade : 'auto',
      nivel: Math.round(numero('nivel', this.ajustes.nivel, 2, 8)),
      delayDica: numero('delay', this.ajustes.delayDica, 0, 20),
      repeticoes: Math.round(numero('repeticoes', this.ajustes.repeticoes, 0, 5)),
      tipoAjuda:
        ajuda === 'verbal' || ajuda === 'modelo' || ajuda === 'nenhum' ? ajuda : 'visual',
    };
  }

  exportarCsv(): void {
    this.handlers.onExportarCsv?.();
  }

  apagarRegistros(): void {
    this.handlers.onApagarRegistros?.();
  }

  toast(texto: string): void {
    this.elToast.textContent = texto;
    this.elToast.hidden = false;
    if (this.timerToast) window.clearTimeout(this.timerToast);
    this.timerToast = window.setTimeout(() => {
      this.elToast.hidden = true;
    }, 2800);
  }

  // --------------------------------------------------------- internos -----

  private sincronizarControles(): void {
    const painel = this.painelAjustes;
    const definir = (id: string, valor: string | number | boolean): void => {
      const el = painel.querySelector(`#aj-${id}`) as HTMLInputElement | null;
      if (!el) return;
      if (typeof valor === 'boolean') el.checked = valor;
      else el.value = String(valor);
    };
    definir('volume', this.ajustes.volume);
    definir('ambiente', this.ajustes.ambiente);
    definir('efeitos', this.ajustes.efeitos);
    definir('brilho', this.ajustes.brilho);
    definir('particulas', this.ajustes.particulas);
    definir('mudo', this.ajustes.mudo);
    definir('movimento', this.ajustes.movimentoReduzido);
    definir('qualidade', this.ajustes.qualidade);
    definir('nivel', this.ajustes.nivel);
    definir('delay', this.ajustes.delayDica);
    definir('repeticoes', this.ajustes.repeticoes);
    definir('ajuda', this.ajustes.tipoAjuda);
  }
}
