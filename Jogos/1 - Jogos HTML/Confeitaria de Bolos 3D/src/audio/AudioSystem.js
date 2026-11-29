import { clamp } from '../core/Utils.js';

export function createAudioSystem() {
  let ctx = null;
  let masterGain = null;
  let sfxGain = null;
  let ambientGain = null;
  let musicGain = null;
  let mixerOsc = null;
  let mixerGain = null;
  let ambientTimer = null;

  let muted = true;
  let volumes = { sfx: 0.75, ambient: 0.35, music: 0.25 };
  let lastPlay = 0;

  function ensureContext() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      masterGain = ctx.createGain();
      sfxGain = ctx.createGain();
      ambientGain = ctx.createGain();
      musicGain = ctx.createGain();

      sfxGain.connect(masterGain);
      ambientGain.connect(masterGain);
      musicGain.connect(masterGain);
      masterGain.connect(comp).connect(ctx.destination);
      applyVolumes();
      return true;
    } catch {
      return false;
    }
  }

  function applyVolumes() {
    if (!ctx) return;
    const now = ctx.currentTime;
    masterGain.gain.setTargetAtTime(muted ? 0 : 1, now, 0.02);
    sfxGain.gain.setTargetAtTime(volumes.sfx, now, 0.02);
    ambientGain.gain.setTargetAtTime(volumes.ambient, now, 0.02);
    musicGain.gain.setTargetAtTime(volumes.music, now, 0.02);
  }

  function setMuted(nextMuted) {
    muted = nextMuted;
    if (!muted && ensureContext()) {
      void ctx.resume().catch(() => {});
      startAmbiance();
    }
    applyVolumes();
  }

  function setVolume(channel, val) {
    volumes[channel] = clamp(val, 0, 1);
    applyVolumes();
  }

  function playNoiseBurst(duration, filterFreq, gainVal, q = 1.2) {
    if (muted || !ensureContext()) return;
    const now = ctx.currentTime;
    const bufSize = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter).connect(gain).connect(sfxGain);
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  function play(kind, intensity = 1) {
    if (muted || performance.now() - lastPlay < 55) return;
    if (!ensureContext()) return;
    void ctx.resume().catch(() => {});
    lastPlay = performance.now();
    const now = ctx.currentTime;

    if (kind === 'sift') {
      playNoiseBurst(0.18, 2800, 0.06 * intensity, 2.5);
      return;
    }
    if (kind === 'crack') {
      playNoiseBurst(0.05, 1900, 0.14, 1.0);
      return;
    }
    if (kind === 'pour') {
      playNoiseBurst(0.26, 950, 0.07 * intensity, 1.8);
      return;
    }
    if (kind === 'spatula') {
      playNoiseBurst(0.11, 1350, 0.055 * intensity, 1.4);
      return;
    }
    if (kind === 'cut') {
      playNoiseBurst(0.12, 2200, 0.09, 2.0);
      return;
    }
    if (kind === 'sprinkle') {
      playNoiseBurst(0.04, 4200, 0.05, 3.0);
      return;
    }

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const freqMap = {
      layers: 165,
      filling: 320,
      coat: 250,
      decor: 510,
      view: 420,
      ding: 1180,
      clink: 880,
      turntable: 110,
    };
    const f = (freqMap[kind] ?? 330) * (0.94 + Math.random() * 0.12);
    osc.type = kind === 'ding' || kind === 'clink' ? 'sine' : kind === 'layers' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(f, now);
    if (kind !== 'ding') osc.frequency.exponentialRampToValueAtTime(f * 0.68, now + 0.14);

    const dur = kind === 'ding' ? 0.55 : 0.15;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.06 * intensity, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(g).connect(sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function updateMixerHum(speed) {
    if (muted || !ctx) return;
    if (speed <= 0) {
      if (mixerGain) mixerGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      return;
    }
    if (!mixerOsc) {
      mixerOsc = ctx.createOscillator();
      mixerOsc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      mixerGain = ctx.createGain();
      mixerGain.gain.value = 0;
      mixerOsc.connect(filter).connect(mixerGain).connect(sfxGain);
      mixerOsc.start();
    }
    mixerOsc.frequency.setTargetAtTime(55 + speed * 24, ctx.currentTime, 0.05);
    mixerGain.gain.setTargetAtTime(0.018 + speed * 0.004, ctx.currentTime, 0.05);
  }

  function startAmbiance() {
    if (ambientTimer || !ctx) return;
    const notes = [261.63, 329.63, 392.0, 493.88, 523.25];
    let step = 0;
    ambientTimer = setInterval(() => {
      if (muted || !ctx || document.hidden) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(notes[step % notes.length], now);
      step += 2;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.018, now + 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
      osc.connect(g).connect(musicGain);
      osc.start(now);
      osc.stop(now + 2.5);
    }, 2800);
  }

  function dispose() {
    if (ambientTimer) clearInterval(ambientTimer);
    ambientTimer = null;
    void ctx?.close().catch(() => {});
    ctx = null;
  }

  return {
    get muted() {
      return muted;
    },
    get volumes() {
      return volumes;
    },
    setMuted,
    setVolume,
    play,
    updateMixerHum,
    dispose,
  };
}
