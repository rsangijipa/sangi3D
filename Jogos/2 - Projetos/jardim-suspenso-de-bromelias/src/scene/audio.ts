import { WeatherPresetId } from '../types/garden';

/**
 * Procedural Web Audio rainforest canopy soundscape.
 * Unlocks strictly on first user gesture; enforces gain ceiling + dynamics compressor.
 */
export class CanopyAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private mistGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;

  private enabled = false;
  private volume = 0.65;
  private weather: WeatherPresetId = 'manha';
  private irrigation = false;
  private altitudeMeters = 12;
  private paused = false;

  private wildlifeTimer: number | null = null;
  private dripTimer: number | null = null;

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && this.enabled && !this.paused) {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.008;
      compressor.release.value = 0.2;

      const master = ctx.createGain();
      master.gain.value = 0.0001;
      master.connect(compressor);
      compressor.connect(ctx.destination);
      this.masterGain = master;

      // Shared seamless 3-second pink/brown noise buffer
      const bufferLen = ctx.sampleRate * 3;
      const pinkBuf = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
      const data = pinkBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < bufferLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
        b6 = white * 0.115926;
      }

      // Layer 1: Canopy wind through foliage
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = pinkBuf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 0.7;
      const windLfo = ctx.createOscillator();
      windLfo.frequency.value = 0.14;
      const windLfoGain = ctx.createGain();
      windLfoGain.gain.value = 110;
      windLfo.connect(windLfoGain);
      windLfoGain.connect(windFilter.frequency);
      const windGain = ctx.createGain();
      windGain.gain.value = 0.22;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();
      windLfo.start();
      this.windFilter = windFilter;
      this.windGain = windGain;

      // Layer 2: Tropical rain patter on broad leaves
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = pinkBuf;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1450;
      rainFilter.Q.value = 0.45;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.001;
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(master);
      rainSrc.start();
      this.rainFilter = rainFilter;
      this.rainGain = rainGain;

      // Layer 3: Fine copper nozzle irrigation mist hiss
      const whiteBuf = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
      const wData = whiteBuf.getChannelData(0);
      for (let i = 0; i < bufferLen; i++) wData[i] = (Math.random() * 2 - 1) * 0.18;
      const mistSrc = ctx.createBufferSource();
      mistSrc.buffer = whiteBuf;
      mistSrc.loop = true;
      const mistFilter = ctx.createBiquadFilter();
      mistFilter.type = 'highpass';
      mistFilter.frequency.value = 3800;
      const mistGain = ctx.createGain();
      mistGain.gain.value = 0.0001;
      mistSrc.connect(mistFilter);
      mistFilter.connect(mistGain);
      mistGain.connect(master);
      mistSrc.start();
      this.mistGain = mistGain;

      this.scheduleAmbientEvents();
      this.applyMix();
    } catch {
      // Gracefully continue silently if audio context unavailable
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) this.unlock();
    if (this.ctx) {
      if (enabled && !this.paused && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.applyMix();
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.applyMix();
  }

  public setState(weather: WeatherPresetId, irrigation: boolean, altitudeMeters: number): void {
    this.weather = weather;
    this.irrigation = irrigation;
    this.altitudeMeters = altitudeMeters;
    this.applyMix();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!this.ctx) return;
    if (paused) {
      void this.ctx.suspend();
    } else if (this.enabled) {
      void this.ctx.resume();
    }
  }

  private applyMix(): void {
    if (!this.ctx || !this.masterGain || !this.windGain || !this.rainGain || !this.mistGain) return;
    const now = this.ctx.currentTime;
    const targetMaster = this.enabled && !this.paused ? this.volume * 0.55 : 0.0001;
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.18);

    const altFactor = Math.max(0.6, Math.min(1.45, this.altitudeMeters / 12));
    const windTarget = (this.weather === 'chuva' ? 0.34 : 0.2) * altFactor;
    const rainTarget = this.weather === 'chuva' ? 0.42 : 0.001;
    const mistTarget = this.irrigation ? 0.14 : 0.0001;

    this.windGain.gain.setTargetAtTime(windTarget, now, 0.5);
    this.rainGain.gain.setTargetAtTime(rainTarget, now, 0.6);
    this.mistGain.gain.setTargetAtTime(mistTarget, now, 0.25);

    if (this.windFilter) {
      this.windFilter.frequency.setTargetAtTime(260 + this.altitudeMeters * 14, now, 0.5);
    }
    if (this.rainFilter) {
      this.rainFilter.frequency.setTargetAtTime(this.weather === 'chuva' ? 1650 : 1200, now, 0.5);
    }
  }

  private scheduleAmbientEvents(): void {
    const triggerWildlife = () => {
      if (this.enabled && !this.paused && this.ctx && this.ctx.state === 'running') {
        if (this.weather === 'crepusculo' || this.weather === 'chuva') {
          this.playTreeFrogCall(0.12);
        } else if (Math.random() < 0.6) {
          this.playCanopyBirdCall();
        } else {
          this.playTreeFrogCall(0.07);
        }
      }
      this.wildlifeTimer = window.setTimeout(triggerWildlife, 2800 + Math.random() * 4400);
    };

    const triggerDrip = () => {
      if (
        this.enabled &&
        !this.paused &&
        this.ctx &&
        this.ctx.state === 'running' &&
        (this.weather === 'chuva' || this.irrigation || Math.random() < 0.35)
      ) {
        this.playWaterDrop(0.08 + Math.random() * 0.06, 680 + Math.random() * 520);
      }
      const interval = this.weather === 'chuva' ? 320 + Math.random() * 450 : this.irrigation ? 450 + Math.random() * 500 : 1900 + Math.random() * 2400;
      this.dripTimer = window.setTimeout(triggerDrip, interval);
    };

    this.wildlifeTimer = window.setTimeout(triggerWildlife, 2200);
    this.dripTimer = window.setTimeout(triggerDrip, 1100);
  }

  /** Tactile liquid droplet falling into a bromeliad tank */
  public playWaterDrop(gainAmount = 0.22, baseFreq = 720): void {
    if (!this.enabled || this.paused || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 0.72, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.65, now + 0.085);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainAmount, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** Brass irrigation valve metallic turn */
  public playValveClink(opening: boolean): void {
    if (!this.enabled || this.paused || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const freqs = opening ? [520, 1180, 1890] : [460, 960, 1520];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.02);
      g.gain.setValueAtTime(0.0001, now + idx * 0.02);
      g.gain.linearRampToValueAtTime(0.11 / (idx + 1), now + idx * 0.02 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.02 + 0.24);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * 0.02);
      osc.stop(now + idx * 0.02 + 0.28);
    });
  }

  /** Soft wooden plank / botanical focus chime */
  public playWoodTap(): void {
    if (!this.enabled || this.paused || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(215, now);
    osc.frequency.exponentialRampToValueAtTime(118, now + 0.07);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  private playTreeFrogCall(vol = 0.09): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const pulses = 2 + Math.floor(Math.random() * 2);
    const pitch = 1350 + Math.random() * 480;
    for (let i = 0; i < pulses; i++) {
      const t0 = now + i * 0.14;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitch, t0);
      osc.frequency.exponentialRampToValueAtTime(pitch * 1.24, t0 + 0.055);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.11);
    }
  }

  private playCanopyBirdCall(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const base = 1850 + Math.random() * 650;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.32, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.34);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public dispose(): void {
    if (this.wildlifeTimer !== null) clearTimeout(this.wildlifeTimer);
    if (this.dripTimer !== null) clearTimeout(this.dripTimer);
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
