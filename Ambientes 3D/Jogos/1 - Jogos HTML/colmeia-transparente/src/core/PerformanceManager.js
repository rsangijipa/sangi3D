/**
 * PerformanceManager.js — Manages 5 graphic profiles, dynamic pixel ratio,
 * FPS/frame-time telemetry, and WebGL diagnostics.
 */
import { GRAPHIC_PROFILES } from './Config.js';

export class PerformanceManager {
  constructor() {
    this.profile = 'Equilibrado';
    this.frameAvg = 1 / 60;
    this.fps = 60;
    this._autoTimer = 0;
    this._currentDpr = Math.min(1.5, window.devicePixelRatio || 1);
  }

  getConfig() {
    if (this.profile === 'Automático') return GRAPHIC_PROFILES['Equilibrado'];
    return GRAPHIC_PROFILES[this.profile] || GRAPHIC_PROFILES['Equilibrado'];
  }

  setProfile(name) {
    if (GRAPHIC_PROFILES[name]) this.profile = name;
  }

  tick(dt, renderer, onResize) {
    if (dt <= 0 || dt > 0.25) return;
    this.frameAvg = this.frameAvg * 0.94 + dt * 0.06;
    this.fps = Math.round(1 / Math.max(0.001, this.frameAvg));

    if (this.profile === 'Automático' && renderer) {
      this._autoTimer += dt;
      if (this._autoTimer > 2.5) {
        this._autoTimer = 0;
        const maxDpr = Math.min(1.6, window.devicePixelRatio || 1);
        let next = this._currentDpr;
        if (this.frameAvg > 0.032) next = Math.max(0.7, this._currentDpr - 0.15);
        else if (this.frameAvg < 0.018) next = Math.min(maxDpr, this._currentDpr + 0.1);
        if (Math.abs(next - this._currentDpr) > 0.04) {
          this._currentDpr = next;
          renderer.setPixelRatio(next);
          onResize?.();
        }
      }
    }
  }

  getDiagnostics(renderer, state, particleCount) {
    const info = renderer?.info;
    return {
      fps: this.fps,
      frameTimeMs: (this.frameAvg * 1000).toFixed(1),
      drawCalls: info?.render?.calls ?? 0,
      triangles: info?.render?.triangles ?? 0,
      geometries: info?.memory?.geometries ?? 0,
      textures: info?.memory?.textures ?? 0,
      bees: state?.agents?.length ?? 0,
      particles: particleCount ?? 0,
      profile: this.profile,
      jsHeapMB: performance?.memory ? (performance.memory.usedJSHeapSize / 1048576).toFixed(1) : 'N/D',
    };
  }
}
