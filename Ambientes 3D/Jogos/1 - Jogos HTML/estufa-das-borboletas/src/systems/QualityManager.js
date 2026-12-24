/**
 * Gerenciador de qualidade gráfica e adaptação automática com histerese.
 * Perfis: Leve, Equilibrado, Alto, Cinema e Auto.
 */

export const QUALITY_PROFILES = ['Leve', 'Equilibrado', 'Alto', 'Cinema', 'Auto'];

export class QualityManager {
  constructor(renderer, sunLight, particleSystem) {
    this.renderer = renderer;
    this.sunLight = sunLight;
    this.particleSystem = particleSystem;
    this.profile = 'Equilibrado';
    this.dpr = 1;
    this.frameMs = 16.7;
    this.fps = 60;
    this.lastAdapt = 0;
    this.manual = false;
    this.shadowEvery = 1;
  }

  /** Aplica o perfil correspondente ao nível do aparelho (modo automático). */
  applyLevel(level) {
    const name = level === 'leve' ? 'Leve' : level === 'ultra' ? 'Cinema' : 'Equilibrado';
    this.apply(name);
    this.manual = false;
    if (level === 'medio') {
      this.dpr = Math.min(window.devicePixelRatio || 1, 1.1);
      this.renderer.setPixelRatio(this.dpr);
      this.resizeShadow(768);
      this.particleSystem?.setQualityScale(0.45);
      this.shadowEvery = 4;
    }
  }

  resizeShadow(size) {
    if (!this.sunLight) return;
    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }
    this.sunLight.shadow.mapSize.set(size, size);
    this.renderer.shadowMap.needsUpdate = true;
  }

  apply(profileName) {
    this.manual = true;
    this.shadowEvery = 1;
    this.profile = QUALITY_PROFILES.includes(profileName) ? profileName : 'Equilibrado';
    const maxDpr = window.devicePixelRatio || 1;
    const isLight = this.profile === 'Leve';
    const isHigh = this.profile === 'Alto';
    const isCinema = this.profile === 'Cinema';

    this.dpr = Math.min(maxDpr, isCinema ? 2.0 : isHigh ? 1.5 : isLight ? 0.8 : 1.2);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.shadowMap.enabled = !isLight;

    this.resizeShadow(isCinema ? 2048 : isHigh ? 1536 : 1024);

    if (this.particleSystem) {
      const pScale = isLight ? 0.35 : isCinema ? 1.0 : isHigh ? 0.85 : 0.65;
      this.particleSystem.setQualityScale(pScale);
    }
  }

  recordFrame(time, dt) {
    this.frameMs = this.frameMs * 0.96 + dt * 1000 * 0.04;
    this.fps = 1000 / Math.max(1, this.frameMs);

    // Histerese para evitar oscilação no modo Automático
    if (this.profile === 'Auto' && time - this.lastAdapt > 3.5) {
      this.lastAdapt = time;
      const maxDpr = Math.min(window.devicePixelRatio || 1, window.S3D?.nivel === 'ultra' ? 2 : 1.5);
      let nextDpr = this.dpr;
      if (this.fps < 30) nextDpr = Math.max(0.75, this.dpr - 0.15);
      else if (this.fps > 54) nextDpr = Math.min(maxDpr, this.dpr + 0.1);

      if (Math.abs(nextDpr - this.dpr) > 0.02) {
        this.dpr = nextDpr;
        this.renderer.setPixelRatio(this.dpr);
        if (this.particleSystem) {
          this.particleSystem.setQualityScale(this.fps < 34 ? 0.4 : 0.8);
        }
      }
    }
  }

  getMetricsText() {
    if (!this.renderer) return 'Visualização alternativa';
    const info = this.renderer.info.render;
    return `${Math.round(this.fps)} fps · ${info.calls} chamadas · ${info.triangles.toLocaleString('pt-BR')} triângulos`;
  }
}
