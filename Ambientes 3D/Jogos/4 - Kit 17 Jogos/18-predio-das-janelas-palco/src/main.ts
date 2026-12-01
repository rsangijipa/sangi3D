/**
 * Prédio das Janelas-Palco — ciclo de vida e integração.
 *
 * Ordem: UI -> verificação WebGPU -> cena (compileAsync) -> loop único -> bridge.
 * Fallback WebGL2 só com escolha explícita do responsável (nunca silencioso).
 */

import { createScene, type SceneHandle } from './scene/index.ts';
import { UIManager, type UIHandlers, type Ajustes } from './ui/layout.ts';
import { gerarSequencia } from './game/generator.ts';
import { estadoInicial, registrarTentativa } from './game/state.ts';
import { sortearAtributos, PALCO_BY_ID, rotuloCurto, ALVO_GATO } from './game/content.ts';
import type { AlvoId, EstadoSessao, MapaAtributos, Modo, Pergunta, RegistroTentativa } from './game/types.ts';
import { TeatroAudio } from './audio.ts';
import {
  PREFERENCIAS_PADRAO,
  apagarTudo,
  baixarCsv,
  carregarPreferencias,
  carregarRegistros,
  csvDe,
  salvarPreferencias,
  salvarRegistros,
  type Preferencias,
} from './storage.ts';
import { attachBridgeLifecycle } from '../../shared/bridge.ts';

const APP_ID = '18-predio-das-janelas-palco';
const PASSO_FIXO = 1 / 60;
const MAX_PASSOS = 5;

type Fase = 'carregando' | 'pronto' | 'pausado' | 'saindo';

class PrédioDasJanelas {
  private root: HTMLElement;
  private viewport: HTMLElement;
  private ui!: UIManager;
  private cena: SceneHandle | null = null;
  private audio = new TeatroAudio();
  private fase: Fase = 'carregando';
  private pausado = false;
  private permitirWebgl = false;

  private semente = 0;
  private atributos: MapaAtributos = sortearAtributos(1);
  private estado!: EstadoSessao;
  private modo: Modo = 'livre';

  private perguntas: Pergunta[] = [];
  private indicePergunta = 0;
  private perguntaAtual: Pergunta | null = null;
  private idTentativa = 0;
  private ajudaUsada: 'nenhuma' | 'dica' | 'repeticao' = 'nenhuma';
  private ultimaResposta: AlvoId | null = null;

  private acúmulo = 0;
  private anterior = 0;
  private fotoPendente = false;
  private prefs: Preferencias = { ...PREFERENCIAS_PADRAO };

  constructor(root: HTMLElement) {
    this.root = root;
    this.viewport = document.createElement('div');
    this.viewport.className = 'viewport';
    this.viewport.id = 'viewport';
    this.root.appendChild(this.viewport);
  }

  async iniciar(): Promise<void> {
    this.prefs = carregarPreferencias();
    this.semente = (Date.now() ^ 0x5f3759df) >>> 0;
    this.atributos = sortearAtributos(this.semente);
    this.estado = estadoInicial(this.semente);

    this.ui = new UIManager(this.root, this.criarHandlers());
    this.ui.setTela('carregando');
    this.ui.setAjustes(this.ajustesDoApp());

    this.ligarBotoesDeTela();
    this.ligarAjustes();
    this.ligarTeclado();
    this.ligarCicloDeVidaExterno();

    await this.tentarCena();
  }

  // ---------------------------------------------------------------- cena ----

  private async tentarCena(): Promise<void> {
    if (!('gpu' in navigator) && !this.permitirWebgl) {
      this.ui.setTela('sem-webgpu');
      this.fase = 'carregando';
      return;
    }
    try {
      this.cena = await createScene(this.viewport, { atributos: this.atributos });
      this.cena.setCortinas(true);
      this.ui.setCurtainsOpen(true);
      this.ui.setTela('pronto');
      this.fase = 'pronto';
      this.ui.setModo(this.modo);
      this.iniciarLoop();
    } catch (erro) {
      const msg = erro instanceof Error ? erro.message : String(erro);
      if (msg.includes('SEM_WEBGPU') && !this.permitirWebgl) {
        this.ui.setTela('sem-webgpu');
      } else {
        this.ui.toast('Não foi possível iniciar a cena 3D.');
        console.error('[prédio] falha ao iniciar cena:', erro);
      }
    }
  }

  private iniciarLoop(): void {
    this.anterior = performance.now();
    const passo = (agora: number) => {
      const bruto = (agora - this.anterior) / 1000;
      this.anterior = agora;
      const dt = Math.min(0.1, Math.max(0, bruto));

      if (!this.pausado && this.fase === 'pronto' && this.cena) {
        this.acúmulo = Math.min(this.acúmulo + dt, PASSO_FIXO * MAX_PASSOS);
        while (this.acúmulo >= PASSO_FIXO) {
          this.cena.atualizar(PASSO_FIXO);
          this.acúmulo -= PASSO_FIXO;
        }
        this.cena.redimensionar(this.viewport.clientWidth, this.viewport.clientHeight);
      }
      if (this.fotoPendente && this.cena) {
        this.fotoPendente = false;
        this.salvarFoto();
      }
      requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }

  // ------------------------------------------------------------- handlers ----

  private criarHandlers(): UIHandlers {
    return {
      onPergunta: () => this.iniciarPergunta(),
      onRepetir: () => this.repetir(),
      onDica: () => this.mostrarDica(),
      onAbrirCortinas: () => this.alternarCortinas(),
      onPausar: () => this.alternarPausa(),
      onReiniciar: () => this.reiniciar(),
      onFoto: () => {
        this.fotoPendente = true;
        this.ui.toast('Foto da cena salva.');
      },
      onAjustes: () => this.ui.setTela('ajustes'),
      onSair: () => this.ui.setTela('sair'),
      onSelecionarAlvo: (alvo) => this.selecionarAlvo(alvo),
      onOpcao: (indice) => this.responderOpcao(indice),
      onModo: (modo) => this.mudarModo(modo),
      onFechar: () => this.ui.setTela(this.fase === 'pronto' ? 'pronto' : 'carregando'),
      onExportarCsv: () => {
        baixarCsv(csvDe(carregarRegistros()));
        this.ui.toast('CSV exportado (sem identificador pessoal).');
      },
      onApagarRegistros: () => {
        apagarTudo();
        this.estado = estadoInicial(this.semente);
        this.ui.setContadores(0, 0);
        this.ui.toast('Registros apagados.');
      },
    };
  }

  /** Botões das telas de estado que não fazem parte da API fixa da UI. */
  private ligarBotoesDeTela(): void {
    const acionar = (seletor: string, fn: () => void) => {
      this.root.addEventListener('click', (ev) => {
        const alvo = (ev.target as HTMLElement | null)?.closest(seletor) as HTMLElement | null;
        if (alvo && this.root.contains(alvo)) {
          ev.preventDefault();
          fn();
        }
      });
    };
    acionar('[data-action="tentar-novamente"]', () => {
      this.permitirWebgl = false;
      void this.tentarCena();
    });
    acionar('[data-action="usar-webgl2"]', () => {
      this.permitirWebgl = true;
      void this.tentarCena();
    });
    acionar('[data-action="voltar"]', () => this.ui.setTela('pronto'));
    acionar('[data-action="fechar"]', () => this.ui.setTela('pronto'));
    acionar('[data-action="proxima"]', () => this.iniciarPergunta());
  }

  /** Painel de ajustes: lê o estado da UI e persiste preferências (sem dados pessoais). */
  private ligarAjustes(): void {
    const sincronizar = () => {
      const a = this.ui.getAjustes();
      this.aplicarPreferencias({
        volume: a.volume,
        ambiente: a.ambiente,
        efeitos: a.efeitos,
        mudo: a.mudo,
        movimentoReduzido: a.movimentoReduzido,
        brilho: a.brilho,
        particulas: a.particulas,
        qualidade: a.qualidade,
        nivel: a.nivel,
        delayDica: a.delayDica,
        repeticoes: a.repeticoes,
        tipoAjuda: a.tipoAjuda,
      });
    };
    this.root.addEventListener('change', sincronizar);
    this.root.addEventListener('input', sincronizar);
  }

  private ligarTeclado(): void {
    window.addEventListener('keydown', (ev) => {
      const alvo = ev.target as HTMLElement | null;
      if (alvo && ['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName)) return;
      const k = ev.key.toLowerCase();
      if (k === 'p' || k === 'escape') {
        this.alternarPausa();
      } else if (k === 'r') {
        this.reiniciar();
      } else if (k === 'f') {
        this.fotoPendente = true;
      } else if (k === 'q') {
        this.iniciarPergunta();
      } else if (k === 'h') {
        this.mostrarDica();
      } else if (k === 'c') {
        this.alternarCortinas();
      }
    });
  }

  private ligarCicloDeVidaExterno(): void {
    const bridge = attachBridgeLifecycle({
      appId: APP_ID,
      onPause: () => this.definirPausa(true),
      onResume: () => this.definirPausa(false),
      onMute: (muted) => {
        this.prefs.mudo = muted;
        this.aplicarAudio();
        this.ui.setAjustes(this.ajustesDoApp());
      },
      onReset: () => this.reiniciar(),
      onQuality: (q) => {
        const mapa: Record<string, Preferencias['qualidade']> = {
          low: 'baixa',
          medium: 'media',
          high: 'alta',
          auto: 'auto',
        };
        const alvo = mapa[String(q).toLowerCase()];
        if (alvo) {
          this.prefs.qualidade = alvo;
          salvarPreferencias(this.prefs);
          this.ui.setAjustes(this.ajustesDoApp());
        }
      },
      onDispose: () => this.finalizar(),
    });
    window.addEventListener('beforeunload', () => {
      bridge();
      this.finalizar();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.audio.suspender();
        this.pausado = true;
      } else {
        this.audio.retomar();
        this.pausado = this.fase !== 'pronto';
        this.anterior = performance.now();
        this.acúmulo = 0;
      }
    });
  }

  // ------------------------------------------------------------- modos ----

  private mudarModo(modo: Modo): void {
    this.modo = modo;
    this.ui.setModo(modo);
    this.audio.definirSomAcao(modo === 'livre');
    if (modo === 'livre') {
      this.perguntaAtual = null;
      this.ui.setPergunta(null);
      this.ui.setDica(null);
    }
  }

  private iniciarPergunta(): void {
    if (this.fase !== 'pronto') return;
    if (!this.perguntas.length || this.indicePergunta >= this.perguntas.length) {
      const sementeBloco = (this.semente + this.perguntas.length * 7919) >>> 0;
      this.perguntas = gerarSequencia(sementeBloco, 6, this.atributos);
      this.indicePergunta = 0;
    }
    const pergunta = this.perguntas[this.indicePergunta];
    this.indicePergunta += 1;
    this.perguntaAtual = pergunta;
    this.idTentativa += 1;
    this.ajudaUsada = 'nenhuma';
    this.ultimaResposta = null;
    this.ui.setPergunta(pergunta);
    this.ui.setDica(null);
    this.ui.setResultado(true, '');
    this.cena?.focar(null);
    this.cena?.destacar(null);
  }

  private repetir(): void {
    if (!this.perguntaAtual) {
      this.iniciarPergunta();
      return;
    }
    this.ajudaUsada = this.ajudaUsada === 'dica' ? 'dica' : 'repeticao';
    this.ui.setPergunta(this.perguntaAtual);
    this.ui.toast('Mesma pergunta, nova tentativa.');
  }

  private mostrarDica(): void {
    if (!this.perguntaAtual) {
      this.iniciarPergunta();
      return;
    }
    this.ajudaUsada = 'dica';
    this.ui.setDica(this.perguntaAtual.dica);
    if (this.prefs.delayDica > 0) {
      window.setTimeout(() => {
        if (this.ajudaUsada === 'dica') this.ui.setDica(this.perguntaAtual?.dica ?? null);
      }, 1000);
    }
  }

  private alternarCortinas(): void {
    this.cortinasAbertas = !this.cortinasAbertas;
    this.cena?.setCortinas(this.cortinasAbertas);
    this.ui.setCurtainsOpen(this.cortinasAbertas);
  }

  private cortinasAbertas = true;

  // ---------------------------------------------------------- respostas ----

  private selecionarAlvo(alvo: AlvoId): void {
    this.cena?.destacar(alvo);
    if (this.modo === 'livre') {
      this.cena?.focar(alvo);
      this.ui.setFoco(alvo);
      return;
    }
    if (!this.perguntaAtual) {
      this.iniciarPergunta();
      return;
    }
    this.avaliarResposta(alvo);
  }

  private responderOpcao(indice: number): void {
    const pergunta = this.perguntaAtual;
    if (!pergunta) return;
    const opcao = pergunta.opcoes[indice];
    if (!opcao) return;
    this.avaliarResposta(opcao.alvo);
  }

  private avaliarResposta(alvo: AlvoId): void {
    const pergunta = this.perguntaAtual;
    if (!pergunta) return;
    const acertou = alvo === pergunta.alvo;
    this.ultimaResposta = alvo;
    const id = `t-${String(this.idTentativa).padStart(4, '0')}`;
    const registro: RegistroTentativa = {
      tentativa: id,
      alvo: pergunta.alvo,
      tipo: pergunta.tipo,
      ajuda: this.ajudaUsada,
      resultado: acertou ? 'acertou' : 'errou',
      ts: Date.now(),
    };
    this.estado = registrarTentativa(this.estado, registro);
    const registros = [...carregarRegistros(), registro];
    salvarRegistros(registros);
    this.ui.setContadores(this.estado.tentativas, this.estado.acertos);

    if (acertou) {
      this.ui.setResultado(true, `Isso! ${this.descreverAlvo(pergunta.alvo)}`);
      this.audio.acerto();
      this.cena?.destacar(pergunta.alvo);
    } else {
      this.ui.setResultado(false, `Vamos ver juntos: ${this.descreverAlvo(pergunta.alvo)}`);
      this.cena?.destacar(pergunta.alvo);
    }
  }

  private descreverAlvo(alvo: AlvoId): string {
    if (alvo === 'gato') return `${ALVO_GATO.nome} está ${ALVO_GATO.rotuloPosicao}.`;
    const palco = PALCO_BY_ID[alvo];
    return `A resposta está ${rotuloCurto(palco)} — ${palco.acao.rotulo}.`;
  }

  // ------------------------------------------------------------- pausa ----

  private alternarPausa(): void {
    this.definirPausa(!this.pausado);
  }

  private definirPausa(pausado: boolean): void {
    this.pausado = pausado;
    this.fase = pausado ? 'pausado' : 'pronto';
    this.ui.setTela(pausado ? 'pausa' : 'pronto');
    if (pausado) this.audio.suspender();
    else this.audio.retomar();
  }

  private reiniciar(): void {
    this.estado = estadoInicial(this.semente);
    this.perguntas = [];
    this.indicePergunta = 0;
    this.perguntaAtual = null;
    this.idTentativa = 0;
    this.ajudaUsada = 'nenhuma';
    this.cena?.focar(null);
    this.cena?.destacar(null);
    this.cena?.setCortinas(true);
    this.cortinasAbertas = true;
    this.ui.setPergunta(null);
    this.ui.setDica(null);
    this.ui.setResultado(true, '');
    this.ui.setContadores(0, 0);
    this.ui.setCurtainsOpen(true);
    this.ui.setFoco(null);
    this.ui.toast('Jogo reiniciado.');
  }

  private finalizar(): void {
    this.fase = 'saindo';
    this.cena?.dispose();
    this.cena = null;
    this.audio.dispose();
  }

  // ------------------------------------------------------------ ajustes ----

  private ajustesDoApp(): Ajustes {
    return {
      volume: this.prefs.volume,
      ambiente: this.prefs.ambiente,
      efeitos: this.prefs.efeitos,
      mudo: this.prefs.mudo,
      movimentoReduzido: this.prefs.movimentoReduzido,
      brilho: this.prefs.brilho,
      particulas: this.prefs.particulas,
      qualidade: this.prefs.qualidade,
      nivel: this.prefs.nivel,
      delayDica: this.prefs.delayDica,
      repeticoes: this.prefs.repeticoes,
      tipoAjuda: this.prefs.tipoAjuda,
    };
  }

  private aplicarAudio(): void {
    this.audio.aplicarNiveis({
      geral: this.prefs.volume,
      ambiente: this.prefs.ambiente,
      efeitos: this.prefs.efeitos,
      mudo: this.prefs.mudo,
    });
  }

  /** Atualiza preferências a partir da UI (chamado pelo painel de ajustes). */
  aplicarPreferencias(prefs: Preferencias): void {
    this.prefs = prefs;
    salvarPreferencias(prefs);
    this.aplicarAudio();
  }

  // -------------------------------------------------------------- foto ----

  private salvarFoto(): void {
    const canvas = this.viewport.querySelector('canvas');
    if (!canvas) return;
    try {
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'predio-das-janelas-palco.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }, 'image/png');
    } catch (erro) {
      console.warn('[prédio] falha ao salvar foto:', erro);
    }
  }
}

const app = new PrédioDasJanelas(document.getElementById('app') as HTMLElement);
void app.iniciar();
