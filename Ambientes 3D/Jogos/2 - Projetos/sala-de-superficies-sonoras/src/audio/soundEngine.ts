import { MATERIAL_SPECS } from '../config/materialsConfig';
import type {
  AudioSettings,
  LightingMood,
  MaterialId,
  SimulationParams,
  ToolId,
} from '../types/experience';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private effectsGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private ambientOscA: OscillatorNode | null = null;
  private ambientOscB: OscillatorNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;

  private activeScrape: {
    gain: GainNode;
    filter: BiquadFilterNode;
    source: AudioBufferSourceNode;
    resOsc: OscillatorNode;
    resGain: GainNode;
    material: MaterialId;
  } | null = null;

  private settings: AudioSettings = {
    muted: false,
    ambientVolume: 0.32,
    effectsVolume: 0.78,
  };

  private freqData = new Uint8Array(128);
  private lastPeakHz = 0;

  ensureInitialized(): boolean {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return true;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return false;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.18;

      const master = ctx.createGain();
      master.gain.value = this.settings.muted ? 0 : 0.85;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.76;
      this.freqData = new Uint8Array(analyser.frequencyBinCount);

      const effects = ctx.createGain();
      effects.gain.value = this.settings.effectsVolume;

      const ambient = ctx.createGain();
      ambient.gain.value = this.settings.ambientVolume * 0.16;

      effects.connect(compressor);
      ambient.connect(compressor);
      compressor.connect(analyser);
      analyser.connect(master);
      master.connect(ctx.destination);

      this.compressor = compressor;
      this.masterGain = master;
      this.effectsGain = effects;
      this.ambientGain = ambient;
      this.analyser = analyser;

      this.noiseBuffer = this.createNoiseBuffer(ctx, 2.0);
      this.startAmbientBed(ctx, ambient);

      return true;
    } catch {
      return false;
    }
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Subtle pink-ish warmth mixed with white noise
      last = (last + 0.06 * white) / 1.06;
      data[i] = white * 0.65 + last * 1.4;
    }
    return buffer;
  }

  private startAmbientBed(ctx: AudioContext, dest: GainNode): void {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 240;
    filter.Q.value = 0.7;

    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.value = 98;

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 146.83;

    const subGainB = ctx.createGain();
    subGainB.gain.value = 0.35;

    oscA.connect(filter);
    oscB.connect(subGainB);
    subGainB.connect(filter);
    filter.connect(dest);

    oscA.start();
    oscB.start();

    this.ambientOscA = oscA;
    this.ambientOscB = oscB;
    this.ambientFilter = filter;
  }

  updateMood(mood: LightingMood): void {
    if (!this.ctx || !this.ambientFilter || !this.ambientOscA || !this.ambientOscB)
      return;
    const now = this.ctx.currentTime;
    const freqByMood: Record<LightingMood, [number, number, number]> = {
      manha: [110, 164.81, 320],
      tarde: [98, 146.83, 240],
      noite: [73.42, 110, 175],
    };
    const [f1, f2, cutoff] = freqByMood[mood];
    this.ambientOscA.frequency.setTargetAtTime(f1, now, 0.8);
    this.ambientOscB.frequency.setTargetAtTime(f2, now, 0.8);
    this.ambientFilter.frequency.setTargetAtTime(cutoff, now, 0.8);
  }

  updateSettings(next: AudioSettings): void {
    this.settings = { ...next };
    if (!this.ctx || !this.masterGain || !this.effectsGain || !this.ambientGain)
      return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(next.muted ? 0 : 0.85, now, 0.03);
    this.effectsGain.gain.setTargetAtTime(next.effectsVolume, now, 0.04);
    this.ambientGain.gain.setTargetAtTime(
      next.ambientVolume * 0.16,
      now,
      0.06
    );
  }

  triggerInteraction(
    materialId: MaterialId,
    tool: ToolId,
    params: SimulationParams,
    velocityScale = 1.0
  ): number {
    const spec = MATERIAL_SPECS[materialId];
    const effectiveForce = Math.min(
      1.2,
      Math.max(0.1, params.force * velocityScale)
    );
    const fundamentalHz = spec.modalFrequenciesHz[0] * params.tension;
    this.lastPeakHz = Math.round(fundamentalHz);

    if (!this.ensureInitialized() || !this.ctx || !this.effectsGain) {
      return this.lastPeakHz;
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const decayTime = Math.max(
      0.09,
      params.damping * spec.sustainMultiplier * (tool === 'touch' ? 1.45 : 1.0)
    );

    if (tool === 'touch') {
      // Soft warm harmonic swell + damped low pulse
      const modes = spec.modalFrequenciesHz.slice(0, 3);
      modes.forEach((baseHz, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(baseHz * params.tension, now);

        const amp =
          0.22 * effectiveForce * spec.modalAmplitudes[i] / (i * 0.7 + 1);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(amp, now + 0.045);
        gain.gain.exponentialRampToValueAtTime(
          0.0001,
          now + decayTime * (1.2 - i * 0.2)
        );

        osc.connect(gain);
        gain.connect(this.effectsGain!);
        osc.start(now);
        osc.stop(now + decayTime * 1.25 + 0.05);
      });
      return this.lastPeakHz;
    }

    // Strike / Compare: transient exciter + modal bank tailored to material
    const transient = ctx.createBufferSource();
    transient.buffer = this.noiseBuffer;
    const transFilter = ctx.createBiquadFilter();
    transFilter.type = 'bandpass';
    transFilter.frequency.setValueAtTime(
      materialId === 'tecido'
        ? 480
        : materialId === 'pedra'
          ? 1900
          : materialId === 'madeira'
            ? 1250
            : 2900,
      now
    );
    transFilter.Q.value = materialId === 'pedra' ? 1.4 : 2.2;

    const transGain = ctx.createGain();
    const transAmp =
      effectiveForce *
      (materialId === 'pedra'
        ? 0.55
        : materialId === 'tecido'
          ? 0.35
          : materialId === 'madeira'
            ? 0.32
            : 0.22);
    transGain.gain.setValueAtTime(transAmp, now);
    transGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    transient.connect(transFilter);
    transFilter.connect(transGain);
    transGain.connect(this.effectsGain);
    transient.start(now);
    transient.stop(now + 0.04);

    // Modal partials
    spec.modalFrequenciesHz.forEach((baseHz, i) => {
      const freq = Math.min(12000, baseHz * params.tension);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      // Metal gets subtle beating pair on upper modes; wood/stone/glass clean sine/tri
      if (materialId === 'metal' && i >= 1 && i <= 3) {
        osc.type = 'sine';
        const beatOsc = ctx.createOscillator();
        beatOsc.type = 'sine';
        beatOsc.frequency.setValueAtTime(freq * 1.0065, now);
        const beatGain = ctx.createGain();
        const modeAmp = 0.14 * effectiveForce * spec.modalAmplitudes[i];
        beatGain.gain.setValueAtTime(0.0001, now);
        beatGain.gain.linearRampToValueAtTime(modeAmp * 0.65, now + 0.004);
        beatGain.gain.exponentialRampToValueAtTime(
          0.0001,
          now + Math.max(0.08, decayTime / (1 + i * 0.35))
        );
        beatOsc.connect(beatGain);
        beatGain.connect(this.effectsGain!);
        beatOsc.start(now);
        beatOsc.stop(now + decayTime + 0.08);
      } else {
        osc.type = materialId === 'madeira' && i === 0 ? 'triangle' : 'sine';
      }

      osc.frequency.setValueAtTime(freq, now);
      // Slight pitch drop on stretched fabric membrane impact
      if (materialId === 'tecido' && i === 0) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(45, freq * 0.84),
          now + 0.14
        );
      }

      const modeDecay = Math.max(0.06, decayTime / (1 + i * 0.55));
      const modeAmp =
        (materialId === 'vidro' ? 0.24 : 0.28) *
        effectiveForce *
        spec.modalAmplitudes[i] *
        (0.55 + 0.45 * spec.brightness + (1 - i * 0.12));

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(Math.max(0.001, modeAmp), now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + modeDecay);

      osc.connect(gain);
      gain.connect(this.effectsGain!);
      osc.start(now);
      osc.stop(now + modeDecay + 0.05);
    });

    return this.lastPeakHz;
  }

  startOrUpdateScrape(
    materialId: MaterialId,
    speedNorm: number,
    params: SimulationParams
  ): number {
    const spec = MATERIAL_SPECS[materialId];
    const centerHz = Math.min(
      5200,
      spec.modalFrequenciesHz[1] * params.tension * (0.85 + speedNorm * 0.65)
    );
    this.lastPeakHz = Math.round(centerHz);

    if (!this.ensureInitialized() || !this.ctx || !this.effectsGain || !this.noiseBuffer) {
      return this.lastPeakHz;
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (!this.activeScrape || this.activeScrape.material !== materialId) {
      this.stopScrape();

      const source = ctx.createBufferSource();
      source.buffer = this.noiseBuffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = centerHz;
      filter.Q.value =
        materialId === 'metal' || materialId === 'vidro' ? 7.5 : 2.6;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      // Subtle resonant whistle/hum for glass & metal scrape
      const resOsc = ctx.createOscillator();
      resOsc.type = 'sine';
      resOsc.frequency.value = spec.modalFrequenciesHz[0] * params.tension;
      const resGain = ctx.createGain();
      resGain.gain.value = 0.0001;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.effectsGain);

      resOsc.connect(resGain);
      resGain.connect(this.effectsGain);

      source.start(now);
      resOsc.start(now);

      this.activeScrape = {
        gain,
        filter,
        source,
        resOsc,
        resGain,
        material: materialId,
      };
    }

    const frictionAmp =
      Math.min(0.45, speedNorm * params.force * (0.35 + params.roughness * spec.frictionGrain));
    this.activeScrape.filter.frequency.setTargetAtTime(centerHz, now, 0.03);
    this.activeScrape.gain.gain.setTargetAtTime(
      Math.max(0.0001, frictionAmp),
      now,
      0.03
    );

    const harmonicSing =
      materialId === 'vidro' || materialId === 'metal'
        ? frictionAmp * 0.35
        : frictionAmp * 0.06;
    this.activeScrape.resOsc.frequency.setTargetAtTime(
      spec.modalFrequenciesHz[0] * params.tension,
      now,
      0.04
    );
    this.activeScrape.resGain.gain.setTargetAtTime(
      Math.max(0.0001, harmonicSing),
      now,
      0.04
    );

    return this.lastPeakHz;
  }

  stopScrape(): void {
    if (!this.activeScrape || !this.ctx) return;
    const scrape = this.activeScrape;
    this.activeScrape = null;
    const now = this.ctx.currentTime;
    try {
      scrape.gain.gain.setTargetAtTime(0.0001, now, 0.03);
      scrape.resGain.gain.setTargetAtTime(0.0001, now, 0.03);
      setTimeout(() => {
        try {
          scrape.source.stop();
          scrape.resOsc.stop();
          scrape.source.disconnect();
          scrape.resOsc.disconnect();
          scrape.gain.disconnect();
          scrape.resGain.disconnect();
        } catch {
          // Ignore already stopped
        }
      }, 90);
    } catch {
      // Ignore
    }
  }

  getSpectrumBytes(out?: Uint8Array): Uint8Array {
    if (!this.analyser) {
      if (out) {
        out.fill(0);
        return out;
      }
      return this.freqData;
    }
    const target = out ?? this.freqData;
    this.analyser.getByteFrequencyData(
      target as Uint8Array<ArrayBuffer>
    );
    return target;
  }

  getLastPeakHz(): number {
    return this.lastPeakHz;
  }

  pause(): void {
    this.stopScrape();
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend();
    }
  }

  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  dispose(): void {
    this.stopScrape();
    try {
      this.ambientOscA?.stop();
      this.ambientOscB?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore
    }
    this.ctx = null;
  }
}
