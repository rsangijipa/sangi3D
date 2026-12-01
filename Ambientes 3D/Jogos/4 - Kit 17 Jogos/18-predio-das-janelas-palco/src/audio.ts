/**
 * Áudio procedural do Prédio das Janelas-Palco.
 *
 * - Web Audio puro (sem arquivos externos).
 * - Contexto só é criado/libertado após gesto do usuário.
 * - Barramento: master -> compressor -> destino.
 * - Ambiente, efeitos e UI têm ganhos separados.
 * - O som que entrega a resposta (ação do boneco) fica DESLIGADO por padrão
 *   no modo pergunta — a informação é sempre legível pela pose.
 */

export interface NiveisAudio {
  geral: number;
  ambiente: number;
  efeitos: number;
  mudo: boolean;
}

type Sleeper = 'regar' | 'cozinhar' | 'ler' | 'tambor' | 'dormir' | 'escovar';

export class TeatroAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambienteGain: GainNode | null = null;
  private efeitosGain: GainNode | null = null;
  private ambienteNodes: AudioNode[] = [];
  private iniciado = false;
  private niveis: NiveisAudio = { geral: 0.8, ambiente: 0.45, efeitos: 0.6, mudo: false };
  private somAcaoLiberado = false;

  get pronto(): boolean {
    return this.iniciado && this.ctx !== null;
  }

  /** Cria o contexto após um gesto do usuário. Idempotente. */
  async iniciar(): Promise<void> {
    if (this.iniciado) {
      await this.ctx?.resume();
      return;
    }
    const Ctor: typeof AudioContext =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;

    const ctx = new Ctor();
    const master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 24;
    comp.ratio.value = 6;
    comp.attack.value = 0.005;
    comp.release.value = 0.22;

    const ambienteGain = ctx.createGain();
    const efeitosGain = ctx.createGain();
    ambienteGain.connect(master);
    efeitosGain.connect(master);
    master.connect(comp);
    comp.connect(ctx.destination);

    this.ctx = ctx;
    this.master = master;
    this.ambienteGain = ambienteGain;
    this.efeitosGain = efeitosGain;
    this.iniciado = true;

    this.aplicarNiveis(this.niveis);
    this.criarAmbiente();
    if (ctx.state === 'suspended') await ctx.resume();
  }

  aplicarNiveis(n: Partial<NiveisAudio>): void {
    this.niveis = { ...this.niveis, ...n };
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.ambienteGain || !this.efeitosGain) return;
    const t = ctx.currentTime;
    const geral = this.niveis.mudo ? 0 : this.niveis.geral;
    this.master.gain.setTargetAtTime(geral, t, 0.05);
    this.ambienteGain.gain.setTargetAtTime(this.niveis.ambiente, t, 0.08);
    this.efeitosGain.gain.setTargetAtTime(this.niveis.efeitos, t, 0.05);
  }

  /** Habilita/desabilita os sons das ações dos bonecos (resposta sonora). */
  definirSomAcao(liberado: boolean): void {
    this.somAcaoLiberado = liberado;
  }

  suspender(): void {
    void this.ctx?.suspend();
  }

  retomar(): void {
    if (this.ctx?.state === 'suspended') void this.ctx.resume();
  }

  dispose(): void {
    for (const node of this.ambienteNodes) {
      try {
        (node as OscillatorNode).stop?.();
      } catch {
        /* nó já parado */
      }
      node.disconnect();
    }
    this.ambienteNodes = [];
    void this.ctx?.close();
    this.ctx = null;
    this.iniciado = false;
  }

  /** Tecido de ambiente: sopro suave de "sala de teatro" + drone discreto. */
  private criarAmbiente(): void {
    const ctx = this.ctx;
    if (!ctx || !this.ambienteGain) return;

    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const dados = buffer.getChannelData(0);
    let ultimo = 0;
    for (let i = 0; i < bufferSize; i += 1) {
      const branco = Math.random() * 2 - 1;
      ultimo = ultimo * 0.985 + branco * 0.015;
      dados[i] = ultimo * 3.2;
    }
    const ruido = ctx.createBufferSource();
    ruido.buffer = buffer;
    ruido.loop = true;
    const filtro = ctx.createBiquadFilter();
    filtro.type = 'bandpass';
    filtro.frequency.value = 420;
    filtro.Q.value = 0.6;
    const ganhoRuido = ctx.createGain();
    ganhoRuido.gain.value = 0.5;
    ruido.connect(filtro);
    filtro.connect(ganhoRuido);
    ganhoRuido.connect(this.ambienteGain);
    ruido.start();
    this.ambienteNodes.push(ruido, filtro, ganhoRuido);

    const drone = ctx.createOscillator();
    drone.type = 'sine';
    drone.frequency.value = 96;
    const ganhoDrone = ctx.createGain();
    ganhoDrone.gain.value = 0.035;
    drone.connect(ganhoDrone);
    ganhoDrone.connect(this.ambienteGain);
    drone.start();
    this.ambienteNodes.push(drone, ganhoDrone);
  }

  private tocarEnvelopos(
    construir: (ctx: AudioContext, saida: GainNode) => void,
    duracao: number
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.efeitosGain) return;
    const saida = ctx.createGain();
    saida.gain.setValueAtTime(0.0001, ctx.currentTime);
    saida.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 0.012);
    saida.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duracao);
    saida.connect(this.efeitosGain);
    construir(ctx, saida);
    setTimeout(() => saida.disconnect(), (duracao + 0.2) * 1000);
  }

  /** Clique de interface (curto, discreto). */
  clique(): void {
    this.tocarEnvelopos((ctx, saida) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(520, ctx.currentTime + 0.06);
      osc.connect(saida);
      osc.start();
      osc.stop(ctx.currentTime + 0.08);
    }, 0.09);
  }

  /** Acorde curto de acerto (sem som punitivo). */
  acerto(): void {
    this.tocarEnvelopos((ctx, saida) => {
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + 0.02 + i * 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
        osc.connect(g);
        g.connect(saida);
        osc.start(ctx.currentTime + i * 0.05);
        osc.stop(ctx.currentTime + 0.6);
      });
    }, 0.7);
  }

  /**
   * Som da ação do boneco. Só é emitido quando `definirSomAcao(true)` foi chamado
   * (modo livre). No modo pergunta permanece desligado por padrão.
   */
  acao(qual: Sleeper): void {
    if (!this.somAcaoLiberado) return;
    switch (qual) {
      case 'regar':
        this.tocarEnvelopos((ctx, saida) => {
          const ruido = ctx.createBufferSource();
          const buf = ctx.createBuffer(1, ctx.sampleRate * 0.7, ctx.sampleRate);
          const dados = buf.getChannelData(0);
          for (let i = 0; i < dados.length; i += 1) dados[i] = (Math.random() * 2 - 1) * (1 - i / dados.length);
          ruido.buffer = buf;
          const filtro = ctx.createBiquadFilter();
          filtro.type = 'highpass';
          filtro.frequency.value = 1800;
          ruido.connect(filtro);
          filtro.connect(saida);
          ruido.start();
        }, 0.7);
        break;
      case 'cozinhar':
        this.tocarEnvelopos((ctx, saida) => {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(320, ctx.currentTime);
          osc.frequency.linearRampToValueAtTime(180, ctx.currentTime + 0.25);
          osc.connect(saida);
          osc.start();
          osc.stop(ctx.currentTime + 0.3);
        }, 0.3);
        break;
      case 'ler':
        this.tocarEnvelopos((ctx, saida) => {
          const ruido = ctx.createBufferSource();
          const buf = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate);
          const dados = buf.getChannelData(0);
          for (let i = 0; i < dados.length; i += 1) dados[i] = (Math.random() * 2 - 1) * 0.6;
          ruido.buffer = buf;
          const filtro = ctx.createBiquadFilter();
          filtro.type = 'bandpass';
          filtro.frequency.value = 3200;
          ruido.connect(filtro);
          filtro.connect(saida);
          ruido.start();
        }, 0.25);
        break;
      case 'tambor':
        this.tocarEnvelopos((ctx, saida) => {
          const osc = ctx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(160, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(70, ctx.currentTime + 0.18);
          osc.connect(saida);
          osc.start();
          osc.stop(ctx.currentTime + 0.22);
        }, 0.22);
        break;
      case 'dormir':
        this.tocarEnvelopos((ctx, saida) => {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.value = 130;
          const lfo = ctx.createOscillator();
          lfo.frequency.value = 0.25;
          const gLfo = ctx.createGain();
          gLfo.gain.value = 18;
          lfo.connect(gLfo);
          gLfo.connect(osc.frequency);
          osc.connect(saida);
          osc.start();
          lfo.start();
          osc.stop(ctx.currentTime + 0.9);
          lfo.stop(ctx.currentTime + 0.9);
        }, 0.9);
        break;
      case 'escovar':
        this.tocarEnvelopos((ctx, saida) => {
          const ruido = ctx.createBufferSource();
          const buf = ctx.createBuffer(1, ctx.sampleRate * 0.45, ctx.sampleRate);
          const dados = buf.getChannelData(0);
          for (let i = 0; i < dados.length; i += 1) dados[i] = (Math.random() * 2 - 1) * 0.5;
          ruido.buffer = buf;
          const filtro = ctx.createBiquadFilter();
          filtro.type = 'bandpass';
          filtro.frequency.value = 2400;
          ruido.connect(filtro);
          filtro.connect(saida);
          ruido.start();
        }, 0.45);
        break;
    }
  }
}
