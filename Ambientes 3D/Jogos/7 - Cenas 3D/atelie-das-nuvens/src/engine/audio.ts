import { WeatherPresetId } from './types';

/**
 * Gentle, sensory-safe procedural Web Audio soundscape & tactile SFX engine.
 * - Starts only after first user interaction.
 * - Uses a master DynamicsCompressor + strict gain ceiling so unexpected loud sounds never occur.
 * - Independent Ambience & Interaction SFX volume controls.
 * - Optional calm Portuguese voice guidance via Web Speech API.
 */
export class CozyAudioEngine {
  private ctx: AudioContext | null = null;
  private masterComp: DynamicsCompressorNode | null = null;
  private ambienceGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private chimeTimer: number | null = null;

  private ambienceVol = 0.45;
  private sfxVol = 0.65;
  private voiceEnabled = false;
  private weather: WeatherPresetId = 'manha';
  private started = false;
  private disposed = false;
  private lastBrushSound = 0;

  // Gentle C-major pentatonic frequencies for soothing chimes
  private readonly pentatonic = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

  public unlock(): void {
    if (this.disposed) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // Sensory-safe compressor & ceiling
      this.masterComp = this.ctx.createDynamicsCompressor();
      this.masterComp.threshold.value = -16;
      this.masterComp.knee.value = 18;
      this.masterComp.ratio.value = 6;
      this.masterComp.attack.value = 0.015;
      this.masterComp.release.value = 0.25;

      const masterCeiling = this.ctx.createGain();
      masterCeiling.gain.value = 0.55;

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = this.ambienceVol * 0.42;

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVol * 0.6;

      this.ambienceGain.connect(this.masterComp);
      this.sfxGain.connect(this.masterComp);
      this.masterComp.connect(masterCeiling);
      masterCeiling.connect(this.ctx.destination);

      this.startAmbienceBed();
      this.started = true;
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private startAmbienceBed(): void {
    if (!this.ctx || !this.ambienceGain) return;

    // Generate soft looping pink noise for gentle high-altitude sky breeze
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const output = buffer.getChannelData(0);

    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.035;
      b6 = white * 0.115926;
    }

    // Smooth loop seam crossfade
    const fade = Math.floor(sampleRate * 0.2);
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      output[i] = output[i] * t + output[length - fade + i] * (1 - t);
    }

    this.windSource = this.ctx.createBufferSource();
    this.windSource.buffer = buffer;
    this.windSource.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 340;
    this.windFilter.Q.value = 0.7;

    this.windSource.connect(this.windFilter);
    this.windFilter.connect(this.ambienceGain);
    this.windSource.start();

    this.scheduleAmbientChime();
  }

  private scheduleAmbientChime(): void {
    if (this.disposed) return;
    const delay = 4500 + Math.random() * 6500;
    this.chimeTimer = window.setTimeout(() => {
      if (!this.disposed && this.ctx && this.ctx.state === 'running' && this.ambienceVol > 0.02) {
        const freq = this.pentatonic[Math.floor(Math.random() * this.pentatonic.length)];
        const mult = this.weather === 'noite' ? 0.5 : this.weather === 'pordosol' ? 0.75 : 1.0;
        this.playSoftTone(freq * mult, 0.08, 2.8, this.ambienceGain!);
      }
      this.scheduleAmbientChime();
    }, delay);
  }

  public setAmbienceVolume(vol: number): void {
    this.ambienceVol = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.ambienceGain) {
      this.ambienceGain.gain.setTargetAtTime(this.ambienceVol * 0.42, this.ctx.currentTime, 0.12);
    }
  }

  public setSfxVolume(vol: number): void {
    this.sfxVol = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVol * 0.6, this.ctx.currentTime, 0.08);
    }
  }

  public setVoiceEnabled(enabled: boolean): void {
    this.voiceEnabled = enabled;
    if (!enabled && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public setWeather(weather: WeatherPresetId): void {
    this.weather = weather;
    if (this.ctx && this.windFilter) {
      const targetFreq =
        weather === 'noite' ? 230 : weather === 'pordosol' ? 300 : weather === 'brisa' ? 420 : 350;
      this.windFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 1.2);
    }
  }

  public speak(text: string): void {
    if (!this.voiceEnabled || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'pt-BR';
      utter.rate = 0.92;
      utter.pitch = 1.04;
      utter.volume = Math.min(0.85, Math.max(0.3, this.sfxVol));
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech synthesis errors on restricted platforms
    }
  }

  private playSoftTone(
    freq: number,
    peakGain: number,
    duration: number,
    dest: AudioNode,
    delaySec = 0
  ): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime + delaySec;

    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    // Subtle warm harmonic shimmer
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2.003, now);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.14;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(dest);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + duration + 0.05);
    osc2.stop(now + duration + 0.05);
  }

  private playAirPuff(centerFreq: number, peakGain: number, duration: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * duration);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * 0.4;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centerFreq, now);
    filter.frequency.exponentialRampToValueAtTime(centerFreq * 1.35, now + duration);
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + duration * 0.28);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
  }

  public playSculptBrush(): void {
    if (!this.started || !this.ctx || !this.sfxGain || this.sfxVol < 0.01) return;
    const nowMs = performance.now();
    if (nowMs - this.lastBrushSound < 150) return;
    this.lastBrushSound = nowMs;

    this.playAirPuff(520 + Math.random() * 180, 0.12, 0.24);
    const note = this.pentatonic[Math.floor(Math.random() * 5) + 2];
    this.playSoftTone(note, 0.05, 0.42, this.sfxGain);
  }

  public playStretch(): void {
    if (!this.started || !this.ctx || !this.sfxGain || this.sfxVol < 0.01) return;
    const nowMs = performance.now();
    if (nowMs - this.lastBrushSound < 180) return;
    this.lastBrushSound = nowMs;
    this.playAirPuff(380 + Math.random() * 120, 0.14, 0.3);
  }

  public playMerge(): void {
    if (!this.started || !this.ctx || !this.sfxGain || this.sfxVol < 0.01) return;
    this.playAirPuff(440, 0.18, 0.45);
    this.playSoftTone(329.63, 0.15, 1.35, this.sfxGain, 0);
    this.playSoftTone(392.0, 0.13, 1.4, this.sfxGain, 0.07);
    this.playSoftTone(523.25, 0.14, 1.6, this.sfxGain, 0.14);
  }

  public playSplit(): void {
    if (!this.started || !this.ctx || !this.sfxGain || this.sfxVol < 0.01) return;
    this.playAirPuff(680, 0.16, 0.34);
    this.playSoftTone(523.25, 0.11, 0.8, this.sfxGain, 0);
    this.playSoftTone(392.0, 0.11, 0.9, this.sfxGain, 0.09);
  }

  public playMorphOrSpawn(): void {
    if (!this.started || !this.ctx || !this.sfxGain || this.sfxVol < 0.01) return;
    this.playSoftTone(392.0, 0.1, 0.75, this.sfxGain, 0);
    this.playSoftTone(440.0, 0.1, 0.85, this.sfxGain, 0.08);
    this.playSoftTone(587.33, 0.11, 1.1, this.sfxGain, 0.16);
  }

  public playGentleTap(): void {
    if (!this.started || !this.ctx || !this.sfxGain || this.sfxVol < 0.01) return;
    this.playSoftTone(329.63, 0.08, 0.35, this.sfxGain, 0);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.chimeTimer !== null) {
      clearTimeout(this.chimeTimer);
      this.chimeTimer = null;
    }
    try {
      this.windSource?.stop();
    } catch {
      // already stopped
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
