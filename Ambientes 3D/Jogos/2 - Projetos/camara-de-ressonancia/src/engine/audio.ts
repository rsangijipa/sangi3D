import { MATERIAL_SPECS, type MaterialId, type SculptureNodeKind } from '../types/resonance';

export class AcousticAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private timeData: Uint8Array<ArrayBuffer> | null = null;

  // Continuous exciter nodes
  private exciterOsc1: OscillatorNode | null = null;
  private exciterOsc2: OscillatorNode | null = null;
  private exciterFilter: BiquadFilterNode | null = null;
  private exciterGain: GainNode | null = null;

  private muted = false;
  private volume = 0.65;
  private unlocked = false;

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolume(): number {
    return this.volume;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      const target = muted ? 0 : this.volume * 0.72;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.72, this.ctx.currentTime, 0.04);
    }
  }

  public unlock(): boolean {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(14, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.004, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.2, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : this.volume * 0.72, this.ctx.currentTime);

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.timeData = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.setupExciter();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.unlocked = true;
    return true;
  }

  private setupExciter(): void {
    if (!this.ctx || !this.compressor) return;
    this.exciterOsc1 = this.ctx.createOscillator();
    this.exciterOsc2 = this.ctx.createOscillator();
    this.exciterOsc1.type = 'sine';
    this.exciterOsc2.type = 'triangle';

    this.exciterFilter = this.ctx.createBiquadFilter();
    this.exciterFilter.type = 'bandpass';
    this.exciterFilter.frequency.value = 320;
    this.exciterFilter.Q.value = 2.4;

    this.exciterGain = this.ctx.createGain();
    this.exciterGain.gain.value = 0;

    const subMix = this.ctx.createGain();
    subMix.gain.value = 0.25;

    this.exciterOsc1.connect(this.exciterFilter);
    this.exciterOsc2.connect(subMix);
    subMix.connect(this.exciterFilter);
    this.exciterFilter.connect(this.exciterGain);
    this.exciterGain.connect(this.compressor);

    this.exciterOsc1.start();
    this.exciterOsc2.start();
  }

  public updateContinuousExciter(
    active: boolean,
    frequency: number,
    resonantMatch: number,
    material: MaterialId,
    amplitude: number,
  ): void {
    if (!this.ctx || !this.exciterOsc1 || !this.exciterOsc2 || !this.exciterFilter || !this.exciterGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const spec = MATERIAL_SPECS[material];
    const safeFreq = Math.max(40, Math.min(1800, frequency));

    this.exciterOsc1.frequency.setTargetAtTime(safeFreq, now, 0.03);
    this.exciterOsc2.frequency.setTargetAtTime(safeFreq * (1.5 + spec.brightness * 0.5), now, 0.03);
    this.exciterFilter.frequency.setTargetAtTime(safeFreq * (1.15 + resonantMatch * 1.4), now, 0.04);
    this.exciterFilter.Q.setTargetAtTime(1.5 + resonantMatch * (1 - spec.baseDamping) * 8.0, now, 0.05);

    const targetGain = active ? (0.045 + resonantMatch * 0.14) * amplitude : 0;
    this.exciterGain.gain.setTargetAtTime(targetGain, now, 0.06);
  }

  public playStringPluck(
    frequency: number,
    material: MaterialId,
    velocity = 0.85,
    bridgeRatio = 0.5,
  ): void {
    if (!this.ctx || !this.compressor || this.muted) return;
    const now = this.ctx.currentTime;
    const spec = MATERIAL_SPECS[material];
    const baseFreq = Math.max(55, Math.min(1600, frequency));
    const sustain = (1.6 - spec.baseDamping * 1.8) * (0.7 + velocity * 0.5);

    const groupGain = this.ctx.createGain();
    groupGain.gain.setValueAtTime(0.0001, now);
    groupGain.gain.exponentialRampToValueAtTime(0.24 * velocity, now + 0.008);
    groupGain.gain.exponentialRampToValueAtTime(0.0008, now + Math.max(0.35, sustain));
    groupGain.connect(this.compressor);

    const harmonics = [1, 2, 3, 4, 5, 6];
    harmonics.forEach((h, idx) => {
      if (!this.ctx) return;
      // Pluck position suppresses harmonics with nodes at bridgeRatio
      const modalWeight = Math.abs(Math.sin(Math.PI * h * Math.max(0.08, Math.min(0.92, bridgeRatio))));
      const amp = (1 / Math.pow(h, 1.35 - spec.brightness * 0.45)) * (0.35 + modalWeight * 0.65);
      if (amp < 0.02) return;

      const osc = this.ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      // Slight inharmonicity in stiff steel strings
      const stiff = 1 + (material === 'steel' ? 0.0006 * h * h : 0.00015 * h * h);
      osc.frequency.setValueAtTime(baseFreq * h * stiff, now);

      const hGain = this.ctx.createGain();
      const hDecay = Math.max(0.18, sustain / (1 + idx * (0.45 + spec.baseDamping)));
      hGain.gain.setValueAtTime(amp * 0.55, now);
      hGain.gain.exponentialRampToValueAtTime(0.0005, now + hDecay);

      osc.connect(hGain);
      hGain.connect(groupGain);
      osc.start(now);
      osc.stop(now + hDecay + 0.05);
    });
  }

  public playMembraneStrike(
    frequency: number,
    radialRatio: number,
    material: MaterialId,
    velocity = 0.9,
  ): void {
    if (!this.ctx || !this.compressor || this.muted) return;
    const now = this.ctx.currentTime;
    const spec = MATERIAL_SPECS[material];
    const baseFreq = Math.max(45, Math.min(900, frequency));
    const decay = Math.max(0.35, (1.4 - spec.baseDamping * 1.6) * (0.8 + velocity * 0.3));

    // Bessel zero ratios of an ideal circular membrane
    const besselRatios = [1.0, 1.593, 2.135, 2.295, 2.653, 2.917];
    const centerBias = 1 - Math.min(1, Math.max(0, radialRatio));

    besselRatios.forEach((ratio, idx) => {
      if (!this.ctx || !this.compressor) return;
      const modeWeight = idx === 0 ? 0.55 + centerBias * 0.45 : (0.25 + (1 - centerBias) * 0.75) / (1 + idx * 0.45);
      const osc = this.ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';

      const f0 = baseFreq * ratio;
      // Subtle downward pitch bend on initial membrane tension excursion
      osc.frequency.setValueAtTime(f0 * (1 + 0.08 * velocity), now);
      osc.frequency.exponentialRampToValueAtTime(f0, now + 0.065);

      const g = this.ctx.createGain();
      const modeDecay = decay / (1 + idx * 0.35);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.2 * velocity * modeWeight, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0005, now + modeDecay);

      osc.connect(g);
      g.connect(this.compressor);
      osc.start(now);
      osc.stop(now + modeDecay + 0.05);
    });
  }

  public playNaturalStrike(
    kind: SculptureNodeKind,
    frequency: number,
    material: MaterialId,
    velocity = 0.85,
  ): void {
    if (!this.ctx || !this.compressor || this.muted) return;
    const now = this.ctx.currentTime;
    const spec = MATERIAL_SPECS[material];
    const baseFreq = Math.max(80, Math.min(2200, frequency));

    let partials: { ratio: number; gain: number; decay: number }[];
    if (kind === 'bowl' || material === 'brass' || material === 'copper') {
      // Singing bowl / metallic plate beating partials
      partials = [
        { ratio: 1.0, gain: 0.32, decay: 3.2 },
        { ratio: 1.0035, gain: 0.24, decay: 3.1 }, // Acoustic beating!
        { ratio: 2.756, gain: 0.14, decay: 2.1 },
        { ratio: 2.761, gain: 0.11, decay: 2.0 },
        { ratio: 5.404, gain: 0.06, decay: 1.2 },
      ];
    } else if (kind === 'crystal' || material === 'crystal') {
      partials = [
        { ratio: 1.0, gain: 0.28, decay: 3.8 },
        { ratio: 1.0018, gain: 0.2, decay: 3.7 },
        { ratio: 2.758, gain: 0.12, decay: 2.6 },
        { ratio: 5.41, gain: 0.07, decay: 1.7 },
      ];
    } else if (kind === 'chime' || material === 'spruce') {
      partials = [
        { ratio: 1.0, gain: 0.38, decay: 1.15 },
        { ratio: 3.98, gain: 0.13, decay: 0.35 },
        { ratio: 8.95, gain: 0.04, decay: 0.12 },
      ];
    } else {
      partials = [
        { ratio: 1.0, gain: 0.3, decay: 1.8 },
        { ratio: 2.12, gain: 0.15, decay: 1.1 },
        { ratio: 3.48, gain: 0.08, decay: 0.6 },
      ];
    }

    const dampScale = 1.25 - spec.baseDamping * 0.9;
    partials.forEach((p) => {
      if (!this.ctx || !this.compressor) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * p.ratio, now);

      const g = this.ctx.createGain();
      const d = Math.max(0.15, p.decay * dampScale);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(p.gain * velocity, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0004, now + d);

      osc.connect(g);
      g.connect(this.compressor);
      osc.start(now);
      osc.stop(now + d + 0.05);
    });
  }

  public playTactileTick(pitch = 480): void {
    if (!this.ctx || !this.compressor || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.6, now + 0.025);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.035, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
    osc.connect(g);
    g.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.032);
  }

  public sampleRmsEnergy(): number {
    if (!this.analyser || !this.timeData || this.muted) return 0;
    this.analyser.getByteTimeDomainData(this.timeData);
    let sumSq = 0;
    for (let i = 0; i < this.timeData.length; i++) {
      const v = (this.timeData[i] - 128) / 128;
      sumSq += v * v;
    }
    return Math.min(1, Math.sqrt(sumSq / this.timeData.length) * 3.5);
  }

  public dispose(): void {
    try {
      this.exciterOsc1?.stop();
      this.exciterOsc2?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore close errors during unmount
    }
    this.ctx = null;
  }
}
