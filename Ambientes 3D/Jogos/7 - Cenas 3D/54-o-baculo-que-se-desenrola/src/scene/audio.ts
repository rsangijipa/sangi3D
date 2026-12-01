import type { MoistureStateId } from '../types/botany';

export class BotanicalAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private breezeGain: GainNode | null = null;
  private breezeFilter: BiquadFilterNode | null = null;
  private enabled = false;
  private volume = 0.35;
  private moisture: MoistureStateId = 'umido';
  private dripTimer: number | null = null;
  private lastRustleMs = 0;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) {
      this.ensureContext();
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      this.updateLevels();
      this.scheduleNextDrip();
    } else {
      if (this.dripTimer !== null) {
        window.clearTimeout(this.dripTimer);
        this.dripTimer = null;
      }
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.updateLevels();
  }

  public setMoisture(moisture: MoistureStateId): void {
    this.moisture = moisture;
    this.updateLevels();
  }

  public triggerFibrousRustle(intensity: number): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const nowMs = performance.now();
    if (nowMs - this.lastRustleMs < 90) return;
    this.lastRustleMs = nowMs;

    const now = this.ctx.currentTime;
    const dur = 0.09;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.sin((i / data.length) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.25;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400 + intensity * 900;
    filter.Q.value = 2.4;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.06 * Math.min(1, intensity), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  private ensureContext(): void {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.ratio.value = 4;

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(compressor);
    compressor.connect(ctx.destination);

    // Filtered pink-ish woodland breeze noise loop
    const len = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      ch[i] = (b0 + b1 + b2 + white * 0.015) * 0.35;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.7;

    const breezeGain = ctx.createGain();
    breezeGain.gain.value = 0.16;

    noise.connect(filter);
    filter.connect(breezeGain);
    breezeGain.connect(master);
    noise.start();

    this.ctx = ctx;
    this.masterGain = master;
    this.breezeGain = breezeGain;
    this.breezeFilter = filter;
  }

  private updateLevels(): void {
    if (!this.ctx || !this.masterGain || !this.breezeGain || !this.breezeFilter) return;
    const now = this.ctx.currentTime;
    const targetMaster = this.enabled ? this.volume * 0.5 : 0;
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.15);

    const freq = this.moisture === 'seco' ? 620 : this.moisture === 'umido' ? 430 : 320;
    this.breezeFilter.frequency.setTargetAtTime(freq, now, 0.4);
    this.breezeGain.gain.setTargetAtTime(this.moisture === 'seco' ? 0.12 : 0.18, now, 0.3);
  }

  private scheduleNextDrip(): void {
    if (!this.enabled) return;
    const delay = this.moisture === 'apos_chuva' ? 650 + Math.random() * 1400 : 2400 + Math.random() * 4200;
    this.dripTimer = window.setTimeout(() => {
      if (this.enabled && this.moisture !== 'seco') {
        this.playWaterDrop();
      }
      this.scheduleNextDrip();
    }, delay);
  }

  private playWaterDrop(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const f0 = 720 + Math.random() * 520;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 1.65, now + 0.055);

    const amp = this.moisture === 'apos_chuva' ? 0.065 : 0.03;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(amp, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public dispose(): void {
    this.setEnabled(false);
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
