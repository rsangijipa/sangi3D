// Procedural sound design (GDD §15) with Web Audio: no audio files.
// Material SFX (grinding, sieving, pouring, snipping, dough), shop cues (bell,
// reward, disappointment) and a soft ambience (wind bed + occasional birds).
// Everything respects the existing "Som" toggle (G.sound); ASMR mode keeps
// tool sounds and ambience but drops musical cues.
import { G as GState } from '../core/state.js';
import { bus } from '../core/EventBus';

const G = GState as any;
let ctx: AudioContext | null = null;
let master: GainNode;
let noiseBuf: AudioBuffer;
let ambience: { stop(): void } | null = null;
let volume = 0.6;
let audioPaused = false;
type Channel = 'ambience' | 'tools' | 'ui';
let channels: Record<Channel, GainNode>;
const channelVolumes: Record<Channel, number> = { ambience: .7, tools: 1, ui: .7 };
export const getVolume = () => volume * channelVolumes.ui;
export function setChannelVolume(channel: Channel, value: number): void {
  channelVolumes[channel] = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  if (ctx) channels[channel].gain.value = channelVolumes[channel];
  if (channel === 'ui' && channelVolumes.ui === 0 && 'speechSynthesis' in globalThis) speechSynthesis.cancel();
}

export function setVolume(v: number): void {
  volume = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
  if (ctx) master.gain.value = !audioPaused && G.sound ? volume : 0;
  if (volume === 0 && 'speechSynthesis' in globalThis) speechSynthesis.cancel();
}
export function setAudioPaused(paused: boolean): void {
  if (audioPaused === paused) return;
  audioPaused = paused;
  if (paused) { if (ctx) master.gain.value = 0; stopAmbience(); void ctx?.suspend(); if ('speechSynthesis' in globalThis) speechSynthesis.cancel(); }
  else if (G.sound && ctx) { master.gain.value = volume; void ctx.resume(); startAmbience(); }
}
export function uiTone(frequency = 300): void {
  if (!settings.asmr) tone(frequency, .18, .055, 'sine', 0, 'ui');
}
export const settings = { asmr: false };

function ac(): AudioContext | null {
  if (!G.sound || audioPaused) return null;
  if (!ctx) {
    ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
    channels = Object.fromEntries(['ambience', 'tools', 'ui'].map(id => {
      const gain = ctx!.createGain(); gain.gain.value = channelVolumes[id as Channel]; gain.connect(master); return [id, gain];
    })) as Record<Channel, GainNode>;
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  void ctx.resume();
  return ctx;
}

/** Filtered noise burst — the base of most material sounds. */
function noise(dur: number, type: BiquadFilterType, freq: number, q: number, gain: number, attack = 0.005) {
  const c = ac();
  if (!c) return;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  const t = c.currentTime;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(channels.tools);
  src.onended = () => { src.disconnect(); f.disconnect(); g.disconnect(); };
  src.start(t, Math.random());
  src.stop(t + dur + 0.05);
}

function tone(freq: number, dur: number, gain: number, type: OscillatorType = 'sine', delay = 0, channel: Channel = 'ui') {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  const t = c.currentTime + delay;
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(channels[channel]);
  o.onended = () => { o.disconnect(); g.disconnect(); };
  o.start(t);
  o.stop(t + dur + 0.05);
}

export const sfx = {
  /** Stone on stone with crunchy grains. */
  grind: () => { noise(0.22, 'bandpass', 900 + Math.random() * 500, 1.2, 0.35); noise(0.08, 'highpass', 4000, 0.7, 0.12); },
  /** Soft powder falling through mesh. */
  sieve: () => noise(0.3, 'highpass', 5000, 0.5, 0.15, 0.04),
  /** Short liquid splash. */
  drip: () => { noise(0.12, 'bandpass', 1800 + Math.random() * 900, 4, 0.18); tone(700 + Math.random() * 300, 0.07, 0.03, 'sine', 0, 'tools'); },
  /** Wet dough squelch. */
  dough: () => noise(0.25, 'lowpass', 400, 2, 0.35, 0.02),
  /** Scissors / leaves. */
  snip: () => { noise(0.05, 'highpass', 6000, 1, 0.25); noise(0.18, 'bandpass', 2500, 0.8, 0.1, 0.03); },
  /** Watering can. */
  water: () => noise(0.9, 'bandpass', 2200, 0.7, 0.16, 0.1),
  /** Counter bell for a new customer. */
  bell: () => { if (settings.asmr) return; tone(1318, 1.2, 0.12, 'sine'); tone(1975, 0.9, 0.05, 'sine'); },
  /** Delivery reward arpeggio. */
  reward: () => { if (settings.asmr) return; [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 0.08, 'triangle', i * 0.08)); },
  /** Disappointed customer. */
  fail: () => { if (settings.asmr) return; tone(330, 0.3, 0.07, 'triangle'); tone(247, 0.45, 0.07, 'triangle', 0.18); },
  /** Match strike for the test burn. */
  ignite: () => { noise(0.4, 'bandpass', 3000, 0.6, 0.3, 0.01); noise(1.2, 'lowpass', 600, 0.5, 0.08, 0.2); },
};

/** Wind bed plus occasional birdsong, while sound is on. */
export function startAmbience(): void {
  const c = ac();
  if (!c || ambience) return;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 380;
  const g = c.createGain();
  g.gain.value = 0.05;
  const lfo = c.createOscillator();
  const lg = c.createGain();
  lfo.frequency.value = 0.07;
  lg.gain.value = 140;
  lfo.connect(lg).connect(f.frequency);
  src.connect(f).connect(g).connect(channels.ambience);
  src.start();
  lfo.start();
  const birds = setInterval(() => {
    if (!G.sound || Math.random() > 0.35) return;
    const base = 2200 + Math.random() * 1600;
    for (let i = 0; i < 3 + Math.floor(Math.random() * 3); i++) tone(base * (1 + Math.random() * 0.2), 0.09, 0.015, 'sine', i * 0.11, 'ambience');
  }, 4000);
  ambience = { stop: () => { src.stop(); lfo.stop(); src.disconnect(); f.disconnect(); g.disconnect(); lfo.disconnect(); lg.disconnect(); clearInterval(birds); ambience = null; } };
}

export function stopAmbience(): void {
  ambience?.stop();
}

/** Call when the sound toggle changes. */
export function soundChanged(): void {
  if (ctx) master.gain.value = G.sound && !audioPaused ? volume : 0;
  if (G.sound) { if (!audioPaused) void ctx?.resume(); startAmbience(); }
  else { stopAmbience(); void ctx?.suspend(); if ('speechSynthesis' in globalThis) speechSynthesis.cancel(); }
}

// Shop cues from gameplay events.
bus.on('order:new', () => sfx.bell());
bus.on('batch:completed', ({ ok, final }) => (ok ? sfx.reward() : final ? sfx.fail() : undefined));
bus.on('order:expired', () => sfx.fail());
bus.on('garden:harvest', () => sfx.snip());
