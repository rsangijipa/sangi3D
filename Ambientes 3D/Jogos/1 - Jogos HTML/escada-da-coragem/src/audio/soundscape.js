/**
 * Procedural Spatial Soundscape (Web Audio API — zero external audio files)
 * Individual volume controls for Breeze, Stream, Birds, and Step Chimes,
 * with stereo panning reacting to camera position relative to the stream.
 */
export class AmbientSoundscape {
  constructor(initialAudioState) {
    this.ctx = null;
    this.masterGain = null;
    this.breezeGain = null;
    this.streamGain = null;
    this.streamPanner = null;
    this.birdsGain = null;
    this.chimesGain = null;
    this.enabled = false;
    this.birdTimer = null;
    this.volumes = {
      master: initialAudioState?.master ?? 0.7,
      breeze: initialAudioState?.breeze ?? 0.65,
      stream: initialAudioState?.stream ?? 0.6,
      birds: initialAudioState?.birds ?? 0.55,
      chimes: initialAudioState?.chimes ?? 0.75
    };
  }

  init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
    } catch {
      this.ctx = null;
      return;
    }

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.0001;
    this.masterGain.connect(this.ctx.destination);

    // 1. Pink-noise buffer shared for breeze & stream
    const bufferSize = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2) * 0.42;
    }

    // Breeze channel
    const breezeSrc = this.ctx.createBufferSource();
    breezeSrc.buffer = buffer;
    breezeSrc.loop = true;
    const breezeFilter = this.ctx.createBiquadFilter();
    breezeFilter.type = 'bandpass';
    breezeFilter.frequency.value = 420;
    breezeFilter.Q.value = 0.7;

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.12;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(breezeFilter.frequency);
    lfo.start();

    this.breezeGain = this.ctx.createGain();
    this.breezeGain.gain.value = this.volumes.breeze * 0.22;
    breezeSrc.connect(breezeFilter);
    breezeFilter.connect(this.breezeGain);
    this.breezeGain.connect(this.masterGain);
    breezeSrc.start();

    // Stream (Riacho) spatial channel
    const streamSrc = this.ctx.createBufferSource();
    streamSrc.buffer = buffer;
    streamSrc.loop = true;
    const streamFilter = this.ctx.createBiquadFilter();
    streamFilter.type = 'bandpass';
    streamFilter.frequency.value = 920;
    streamFilter.Q.value = 0.55;

    const streamLfo = this.ctx.createOscillator();
    streamLfo.frequency.value = 0.32;
    const streamLfoGain = this.ctx.createGain();
    streamLfoGain.gain.value = 210;
    streamLfo.connect(streamLfoGain);
    streamLfoGain.connect(streamFilter.frequency);
    streamLfo.start();

    this.streamGain = this.ctx.createGain();
    this.streamGain.gain.value = this.volumes.stream * 0.16;

    if (this.ctx.createStereoPanner) {
      this.streamPanner = this.ctx.createStereoPanner();
      this.streamPanner.pan.value = -0.45;
      streamSrc.connect(streamFilter);
      streamFilter.connect(this.streamGain);
      this.streamGain.connect(this.streamPanner);
      this.streamPanner.connect(this.masterGain);
    } else {
      streamSrc.connect(streamFilter);
      streamFilter.connect(this.streamGain);
      this.streamGain.connect(this.masterGain);
    }
    streamSrc.start();

    // Birds & Chimes sub-buses
    this.birdsGain = this.ctx.createGain();
    this.birdsGain.gain.value = this.volumes.birds;
    this.birdsGain.connect(this.masterGain);

    this.chimesGain = this.ctx.createGain();
    this.chimesGain.gain.value = this.volumes.chimes;
    this.chimesGain.connect(this.masterGain);
  }

  toggle() {
    if (!this.ctx) this.init();
    if (!this.ctx) return false;
    try {
      if (this.ctx.state === 'suspended') {
        const p = this.ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch {
      return false;
    }

    this.enabled = !this.enabled;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.exponentialRampToValueAtTime(
      this.enabled ? Math.max(0.001, this.volumes.master * 0.75) : 0.0001,
      now + 0.7
    );

    if (this.enabled) {
      this.scheduleBird();
    } else if (this.birdTimer) {
      clearTimeout(this.birdTimer);
      this.birdTimer = null;
    }
    return this.enabled;
  }

  setVolume(channel, value) {
    const v = Math.max(0, Math.min(1, Number(value)));
    this.volumes[channel] = v;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (channel === 'master' && this.enabled) {
      this.masterGain.gain.setTargetAtTime(Math.max(0.0001, v * 0.75), now, 0.08);
    } else if (channel === 'breeze' && this.breezeGain) {
      this.breezeGain.gain.setTargetAtTime(v * 0.22, now, 0.08);
    } else if (channel === 'stream' && this.streamGain) {
      this.streamGain.gain.setTargetAtTime(v * 0.16, now, 0.08);
    } else if (channel === 'birds' && this.birdsGain) {
      this.birdsGain.gain.setTargetAtTime(v, now, 0.08);
    } else if (channel === 'chimes' && this.chimesGain) {
      this.chimesGain.gain.setTargetAtTime(v, now, 0.08);
    }
  }

  updateSpatialListener(cameraPos, streamCenter) {
    if (!this.ctx || !this.enabled || !this.streamPanner) return;
    const dx = streamCenter.x - cameraPos.x;
    const dist = Math.max(1, cameraPos.distanceTo(streamCenter));
    const pan = Math.max(-0.85, Math.min(0.85, dx / 6.0));
    const atten = Math.max(0.25, Math.min(1.2, 5.5 / dist));
    this.streamPanner.pan.setTargetAtTime(pan, this.ctx.currentTime, 0.12);
    if (this.streamGain) {
      this.streamGain.gain.setTargetAtTime(this.volumes.stream * 0.16 * atten, this.ctx.currentTime, 0.12);
    }
  }

  scheduleBird() {
    if (!this.enabled) return;
    const delay = 4200 + Math.random() * 6200;
    this.birdTimer = setTimeout(() => {
      if (this.enabled) {
        this.playDistantBird();
        this.scheduleBird();
      }
    }, delay);
  }

  playDistantBird() {
    if (!this.ctx || !this.enabled || !this.birdsGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const baseFreq = 2200 + Math.random() * 900;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.24, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.94, now + 0.22);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    if (this.ctx.createStereoPanner) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = (Math.random() - 0.5) * 1.4;
      osc.connect(gain);
      gain.connect(panner);
      panner.connect(this.birdsGain);
    } else {
      osc.connect(gain);
      gain.connect(this.birdsGain);
    }
    osc.start(now);
    osc.stop(now + 0.3);
  }

  playStepChime(stepIdx) {
    if (!this.ctx || !this.enabled || !this.chimesGain) return;
    const now = this.ctx.currentTime;
    const notes = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33];
    const freq = notes[stepIdx % notes.length];

    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, now);

    const overGain = this.ctx.createGain();
    overGain.gain.value = 0.18;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);

    osc.connect(gain);
    overtone.connect(overGain);
    overGain.connect(gain);
    gain.connect(this.chimesGain);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 1.0);
    overtone.stop(now + 1.0);
  }
}
