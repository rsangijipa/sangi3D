/**
 * CoreEngine.js — Fixed-timestep orchestrator, Sangi3D bridge lifecycle,
 * pause/resume synchronization, and WebGL context loss recovery.
 */
import { SIM_CONFIG } from './Config.js';

export class CoreEngine {
  constructor({ sim, save, missions, perf, bus }) {
    this.sim = sim;
    this.save = save;
    this.missions = missions;
    this.perf = perf;
    this.bus = bus;

    this.state = null;
    this.paused = false;
    this.speed = 1;
    this.audioEngine = null;
    this.sceneAdapter = null;
    this.ui = null;

    this._rafId = 0;
    this._lastNow = performance.now();
    this._acc = 0;
    this._uiAcc = 0;
    this._disposed = false;
  }

  init(initialState) {
    this.state = initialState;
    this.missions.syncFromState(this.state);
    this._bindSangiBridge();
    this._startLoop();
  }

  setPaused(p) {
    this.paused = !!p;
    this.audioEngine?.setPaused(this.paused);
    this.bus.emit('engine:pause', this.paused);
  }

  setSpeed(s) {
    this.speed = Math.max(0.25, Math.min(8, Number(s) || 1));
    this.bus.emit('engine:speed', this.speed);
  }

  mutateState(fn, label) {
    this.save.pushUndo(this.state);
    fn(this.state);
    this.missions.syncFromState(this.state);
    this.sceneAdapter?.rebuildDynamic();
    this.ui?.renderAll();
    if (label) this.bus.emit('toast', label);
  }

  replaceState(newState, label) {
    this.save.pushUndo(this.state);
    this.state = newState;
    this.missions.syncFromState(this.state);
    this.sceneAdapter?.rebuildDynamic();
    this.ui?.renderAll();
    if (label) this.bus.emit('toast', label);
  }

  _startLoop() {
    const tick = (now) => {
      if (this._disposed) return;
      this._rafId = requestAnimationFrame(tick);

      const dt = Math.min(0.1, Math.max(0, (now - this._lastNow) / 1000));
      this._lastNow = now;

      if (document.hidden) return;

      if (!this.paused && this.state) {
        this._acc += dt * this.speed;
        let steps = 0;
        while (this._acc >= SIM_CONFIG.dt && steps++ < 24) {
          this.sim.step(this.state, SIM_CONFIG.dt);
          this._acc -= SIM_CONFIG.dt;
        }
      }

      this.perf.tick(dt, this.sceneAdapter?.renderer, () => this.sceneAdapter?.resize());
      this.audioEngine?.tick(dt, this.state, this.sceneAdapter?.camera);
      this.sceneAdapter?.draw(dt, this.paused);

      this._uiAcc += dt;
      if (this._uiAcc >= 0.22) {
        this._uiAcc = 0;
        const mInfo = this.missions.evaluate(this.state);
        this.ui?.tickUpdate(mInfo);
      }
    };
    this._rafId = requestAnimationFrame(tick);
  }

  _bindSangiBridge() {
    window.addEventListener('sangi:pause', () => this.setPaused(true));
    window.addEventListener('sangi:resume', () => this.setPaused(false));
    window.addEventListener('sangi:mute', (e) => {
      this.audioEngine?.setMuted(Boolean(e.detail?.muted));
    });
    window.addEventListener('sangi:dispose', () => this.dispose());
  }

  dispose() {
    this._disposed = true;
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this.audioEngine?.dispose();
    this.sceneAdapter?.dispose();
  }
}
