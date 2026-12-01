import type { MineralLayerId } from '../types/mineralogy';

/**
 * Subtle procedural Web Audio synthesizer for optical instrument clicks,
 * artistic mineral tap resonances, and gentle geological stage transitions.
 * Strictly initialized after user gesture, with master compressor and gain ceiling.
 */
export class MineralAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private enabled = true;
  private volume = 0.45;
  private lastTickTime = 0;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.ratio.value = 6;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume * 0.42;

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        enabled ? this.volume * 0.42 : 0.0001,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx && this.enabled) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.42, this.ctx.currentTime, 0.04);
    }
  }

  /** Crisp, understated mechanical click for bench instruments (loupe, UV, raking lamp) */
  playInstrumentClick(active = true): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.compressor) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = active ? 640 : 420;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.48, now + 0.045);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.055);

    osc.connect(gain);
    gain.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /**
   * Artistic tactile tap resonance differentiated by mineral family.
   * Explicitly artistic UI feedback (not physical acoustic spectroscopy).
   */
  playMineralTap(layerId: MineralLayerId): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.compressor) return;
    const now = ctx.currentTime;

    // Timbre profiles: dry matte thud for basalt -> vitreous crystalline shimmer for amethyst
    const profiles: Record<
      MineralLayerId,
      { freqs: number[]; decay: number; type: OscillatorType; gain: number }
    > = {
      basalt: { freqs: [148, 212], decay: 0.11, type: 'sine', gain: 0.24 },
      celadonite: { freqs: [220, 345], decay: 0.14, type: 'triangle', gain: 0.18 },
      agate: { freqs: [520, 815, 1290], decay: 0.24, type: 'sine', gain: 0.17 },
      chalcedony: { freqs: [660, 1020, 1540], decay: 0.30, type: 'sine', gain: 0.16 },
      milky_quartz: { freqs: [840, 1340, 2110], decay: 0.34, type: 'sine', gain: 0.15 },
      amethyst: { freqs: [1174, 1762, 2680, 3520], decay: 0.52, type: 'sine', gain: 0.14 },
      accessories: { freqs: [988, 1525, 2240], decay: 0.42, type: 'sine', gain: 0.15 },
    };

    const p = profiles[layerId];
    p.freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? p.type : 'sine';
      // Slight subtle detune for crystalline beating
      osc.frequency.setValueAtTime(f + (idx % 2 === 0 ? 0.8 : -0.7), now);

      const amp = p.gain / (1 + idx * 0.9);
      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + p.decay / (1 + idx * 0.35));

      osc.connect(gain);
      gain.connect(this.compressor!);
      osc.start(now);
      osc.stop(now + p.decay + 0.04);
    });
  }

  /** Subtle detent tick when scrubbing geological time stages or cut plane */
  playStageDetent(stageIndex: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.compressor) return;
    const now = ctx.currentTime;
    if (now - this.lastTickTime < 0.09) return;
    this.lastTickTime = now;

    const pentatonic = [293.66, 349.23, 440.0, 523.25, 659.25];
    const freq = pentatonic[Math.max(0, Math.min(4, stageIndex - 1))];

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + 0.34);

    osc.connect(gain);
    gain.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
    }
  }
}
