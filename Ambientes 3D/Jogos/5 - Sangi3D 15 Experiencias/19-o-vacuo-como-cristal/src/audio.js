// Áudio sintetizado localmente (Web Audio): ambiência de sala científica + feedback discreto.
// Ativado somente após gesto do usuário; volumes separados; mudo persistente.

export function createAudio() {
  let ctx = null, master = null, ambientGain = null, effectsGain = null, noiseSource = null;
  let muted = true;
  const levels = { ambient: 0.45, effects: 0.55 };

  function ensure() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw new Error('Web Audio indisponível neste navegador.');
    if (!ctx) {
      ctx = new Audio();
      master = ctx.createGain();
      master.gain.value = 0;
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp).connect(ctx.destination);

      ambientGain = ctx.createGain();
      ambientGain.gain.value = 0;
      effectsGain = ctx.createGain();
      effectsGain.gain.value = 0;
      ambientGain.connect(master);
      effectsGain.connect(master);

      // ruído marrom filtrado: zumbido de sala de instrumentação
      const seconds = 4, rate = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, seconds * rate, rate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.2;
      }
      noiseSource = ctx.createBufferSource();
      noiseSource.buffer = buffer;
      noiseSource.loop = true;
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 220;
      noiseSource.connect(lowpass).connect(ambientGain);
      noiseSource.start();

      const hum = ctx.createOscillator();
      hum.type = 'sine';
      hum.frequency.value = 48;
      const humGain = ctx.createGain();
      humGain.gain.value = 0.05;
      hum.connect(humGain).connect(ambientGain);
      hum.start();
    }
    if (ctx.state === 'suspended' && !muted) ctx.resume().catch(() => {});
    return true;
  }

  function applyVolumes() {
    if (!ctx) return;
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(muted ? 0 : 1, t, 0.04);
    ambientGain.gain.setTargetAtTime(levels.ambient * 0.34, t, 0.1);
    effectsGain.gain.setTargetAtTime(levels.effects * 0.5, t, 0.05);
  }

  function setMuted(value) {
    muted = !!value;
    if (muted && ctx) ctx.suspend().catch(() => {});
    else if (ctx) ctx.resume().catch(() => {});
    applyVolumes();
  }

  function blip(freq = 720, dur = 0.06, type = 'triangle', gain = 0.5) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    env.gain.setValueAtTime(0, ctx.currentTime);
    env.gain.linearRampToValueAtTime(gain, ctx.currentTime + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + dur);
    osc.connect(env).connect(effectsGain);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
  }

  return {
    ensure, setMuted, applyVolumes,
    tick: () => blip(640 + Math.random() * 60, 0.045, 'square', 0.22),
    blip: (ok) => blip(ok ? 880 : 300, 0.14, 'triangle', 0.6),
    chime: () => { blip(660, 0.16); setTimeout(() => blip(990, 0.2), 110); },
    setLevels(next) {
      if (next && typeof next === 'object') {
        if (Number.isFinite(next.ambient)) levels.ambient = Math.min(1, Math.max(0, next.ambient));
        if (Number.isFinite(next.effects)) levels.effects = Math.min(1, Math.max(0, next.effects));
        applyVolumes();
      }
      return { ...levels };
    },
    levels: () => ({ ...levels }),
    isMuted: () => muted,
    suspend: () => { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); },
    resume: () => { if (ctx && !muted) ctx.resume().catch(() => {}); },
    dispose: () => { try { noiseSource?.stop(); } catch { /* segue */ } try { ctx?.close(); } catch { /* segue */ } ctx = null; },
  };
}
