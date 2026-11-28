// Gerenciador de perfis gráficos, resolução dinâmica, shadows adaptativos e pausa em abas ocultas.

export const QUALITY_PROFILES = {
  economic: { id: 'economic', label: 'Econômico', pixelBudget: 350000, shadowSize: 512, shadows: false, physicsHz: 20, stemSegments: 6, petalDetail: 0.6, particles: 0, maxStems: 24 },
  light: { id: 'light', label: 'Leve', pixelBudget: 600000, shadowSize: 512, shadows: true, physicsHz: 30, stemSegments: 8, petalDetail: 0.75, particles: 20, maxStems: 32 },
  balanced: { id: 'balanced', label: 'Equilibrado', pixelBudget: 1200000, shadowSize: 1024, shadows: true, physicsHz: 45, stemSegments: 10, petalDetail: 1.0, particles: 45, maxStems: 42 },
  high: { id: 'high', label: 'Alto', pixelBudget: 2200000, shadowSize: 2048, shadows: true, physicsHz: 60, stemSegments: 12, petalDetail: 1.15, particles: 70, maxStems: 56 },
  cinema: { id: 'cinema', label: 'Cinema', pixelBudget: 3600000, shadowSize: 2048, shadows: true, physicsHz: 60, stemSegments: 14, petalDetail: 1.3, particles: 100, maxStems: 64 },
};

export class QualityManager {
  constructor(initialMode = 'auto') {
    this.mode = initialMode;
    this.detected = this.detectAuto();
    this.frameMs = 16.6;
    this.fps = 60;
    this._frames = 0;
    this._lastFpsTime = performance.now();
    this._slowFrames = 0;
    this._listeners = new Set();
  }

  detectAuto() {
    const nav = typeof navigator !== 'undefined' ? navigator : {};
    const win = typeof window !== 'undefined' ? window : { innerWidth: 1280 };
    const cores = nav.hardwareConcurrency || 4;
    const mem = nav.deviceMemory || 4;
    const isMobile = /Mobi|Android|iPhone|iPad/i.test(nav.userAgent || '') || win.innerWidth < 800;
    if (isMobile && (cores <= 4 || mem <= 3)) return 'light';
    if (isMobile) return 'balanced';
    if (cores >= 8 && mem >= 8) return 'high';
    return 'balanced';
  }

  get activeKey() {
    return this.mode === 'auto' ? this.detected : (QUALITY_PROFILES[this.mode] ? this.mode : 'balanced');
  }

  get profile() {
    return QUALITY_PROFILES[this.activeKey];
  }

  setMode(mode) {
    this.mode = mode;
    this.detected = this.detectAuto();
    this.notify();
  }

  recordFrame(dtMs) {
    this.frameMs = this.frameMs * 0.9 + dtMs * 0.1;
    this._frames++;
    const now = performance.now();
    if (now - this._lastFpsTime >= 500) {
      this.fps = Math.round((this._frames * 1000) / (now - this._lastFpsTime));
      this._frames = 0;
      this._lastFpsTime = now;

      // Adaptação automática se estiver em modo 'auto' e FPS cair abaixo de 24
      if (this.mode === 'auto') {
        if (this.fps < 24) {
          this._slowFrames++;
          if (this._slowFrames >= 3) {
            const order = ['cinema', 'high', 'balanced', 'light', 'economic'];
            const idx = order.indexOf(this.detected);
            if (idx >= 0 && idx < order.length - 1) {
              this.detected = order[idx + 1];
              this._slowFrames = 0;
              this.notify();
            }
          }
        } else {
          this._slowFrames = 0;
        }
      }
    }
  }

  computePixelRatio(width, height) {
    const winDpr = typeof window !== 'undefined' ? window.devicePixelRatio : 1;
    const dpr = Math.min(winDpr || 1, 2);
    const budget = this.profile.pixelBudget;
    const rawPixels = Math.max(1, width * height);
    const maxScale = Math.sqrt(budget / rawPixels);
    return Math.max(0.65, Math.min(dpr, maxScale));
  }

  onChange(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  notify() {
    for (const fn of this._listeners) fn(this.profile, this.activeKey);
  }
}
