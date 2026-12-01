// src/audio.js — áudio sintetizado (sininho, rodinhas, acerto) sem arquivos externos.
// Todo o som é opcional: o jogo funciona inteiro em modo silencioso.

export function criarAudio() {
  let ctx = null;
  let mestre = null;
  let volume = 0.6;
  let silencioso = false;
  let ruido = null;
  let ruidoGanho = null;

  function garantirContexto() {
    if (!ctx) {
      const Contexto = window.AudioContext || window.webkitAudioContext;
      if (!Contexto) return null;
      ctx = new Contexto();
      mestre = ctx.createGain();
      mestre.gain.value = silencioso ? 0 : volume;
      mestre.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tom(frequencia, duracao = 0.2, tipo = 'sine', ganho = 0.14, atraso = 0, frequenciaFinal = null) {
    const c = garantirContexto();
    if (!c) return;
    const t0 = c.currentTime + atraso;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = tipo;
    osc.frequency.setValueAtTime(frequencia, t0);
    if (frequenciaFinal) osc.frequency.exponentialRampToValueAtTime(Math.max(40, frequenciaFinal), t0 + duracao);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(ganho, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duracao);
    osc.connect(g);
    g.connect(mestre);
    osc.start(t0);
    osc.stop(t0 + duracao + 0.05);
  }

  function barulho(duracao = 0.3, ganho = 0.06, frequencia = 900) {
    const c = garantirContexto();
    if (!c) return;
    const tamanho = Math.floor(c.sampleRate * duracao);
    const buffer = c.createBuffer(1, tamanho, c.sampleRate);
    const dados = buffer.getChannelData(0);
    for (let i = 0; i < tamanho; i++) dados[i] = (Math.random() * 2 - 1) * (1 - i / tamanho);
    const fonte = c.createBufferSource();
    const filtro = c.createBiquadFilter();
    const g = c.createGain();
    fonte.buffer = buffer;
    filtro.type = 'bandpass';
    filtro.frequency.value = frequencia;
    filtro.Q.value = 0.8;
    g.gain.value = ganho;
    fonte.connect(filtro);
    filtro.connect(g);
    g.connect(mestre);
    fonte.start(c.currentTime);
  }

  const api = {
    desbloquear() { garantirContexto(); },
    definirVolume(valor) {
      volume = Math.max(0, Math.min(1, Number(valor) || 0));
      if (mestre && !silencioso) mestre.gain.value = volume;
    },
    definirSilencioso(valor) {
      silencioso = !!valor;
      if (mestre) mestre.gain.value = silencioso ? 0 : volume;
    },
    estaSilencioso: () => silencioso,
    tocar(nome) {
      if (silencioso) return;
      switch (nome) {
        case 'sino':
          tom(880, 0.5, 'triangle', 0.12);
          tom(1320, 0.35, 'sine', 0.06, 0.02);
          break;
        case 'acerto':
          [523, 659, 784, 1047].forEach((f, i) => tom(f, 0.26, 'triangle', 0.11, i * 0.08));
          break;
        case 'erro':
          tom(260, 0.24, 'sine', 0.09, 0, 200);
          break;
        case 'clique':
          tom(720, 0.05, 'triangle', 0.07, 0, 620);
          break;
        case 'entregar':
          barulho(0.18, 0.05, 1400);
          break;
        case 'coleta':
          tom(420, 0.12, 'sine', 0.1, 0, 640);
          break;
        case 'fim':
          [523, 659, 784, 1047, 1319].forEach((f, i) => tom(f, 0.5, 'triangle', 0.1, i * 0.12));
          break;
        default:
          break;
      }
    },
    iniciarRodinhas() {
      const c = garantirContexto();
      if (!c || ruido) return;
      const tamanho = Math.floor(c.sampleRate * 1.2);
      const buffer = c.createBuffer(1, tamanho, c.sampleRate);
      const dados = buffer.getChannelData(0);
      for (let i = 0; i < tamanho; i++) dados[i] = (Math.random() * 2 - 1) * 0.6;
      ruido = c.createBufferSource();
      ruido.buffer = buffer;
      ruido.loop = true;
      const filtro = c.createBiquadFilter();
      filtro.type = 'bandpass';
      filtro.frequency.value = 620;
      filtro.Q.value = 0.7;
      ruidoGanho = c.createGain();
      ruidoGanho.gain.value = 0.0;
      ruido.connect(filtro);
      filtro.connect(ruidoGanho);
      ruidoGanho.connect(mestre);
      ruido.start();
    },
    ajustarRodinhas(intensidade) {
      if (!ruidoGanho || !ctx) return;
      ruidoGanho.gain.setTargetAtTime(silencioso ? 0 : 0.05 * Math.max(0, Math.min(1, intensidade)), ctx.currentTime, 0.08);
    },
    pararRodinhas() {
      if (!ruido || !ctx) return;
      ruidoGanho.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
      const atual = ruido;
      ruido = null;
      setTimeout(() => { try { atual.stop(); } catch { /* já parado */ } }, 400);
    },
    dispose() {
      api.pararRodinhas();
      try { ctx?.close?.(); } catch { /* contexto já fechado */ }
      ctx = null;
    },
  };
  return api;
}
