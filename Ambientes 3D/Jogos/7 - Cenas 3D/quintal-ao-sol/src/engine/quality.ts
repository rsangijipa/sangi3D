import type { QualityLevel } from '../types';

export interface QualityProfile {
  level: QualityLevel;
  msaaSamples: number;
  enableGTAO: boolean;
  enableBloom: boolean;
  enableChromaticAberration: boolean;
  enableRectAreaLight: boolean;
  shadowMapSize: number;
  pixelBudget: number;
  maxTextureSize: number;
  particleFactor: number;
  grassCount: number;
}

export const QUALITY_PROFILES: Record<QualityLevel, QualityProfile> = {
  cinema: {
    level: 'cinema',
    msaaSamples: 4,
    enableGTAO: true,
    enableBloom: true,
    enableChromaticAberration: true,
    enableRectAreaLight: true,
    shadowMapSize: 2048,
    pixelBudget: 3_600_000,
    maxTextureSize: 1024,
    particleFactor: 1.0,
    grassCount: 720,
  },
  equilibrada: {
    level: 'equilibrada',
    msaaSamples: 2,
    enableGTAO: false,
    enableBloom: true,
    enableChromaticAberration: false,
    enableRectAreaLight: false,
    shadowMapSize: 1024,
    pixelBudget: 1_150_000,
    maxTextureSize: 512,
    particleFactor: 0.68,
    grassCount: 440,
  },
  leve: {
    level: 'leve',
    msaaSamples: 0,
    enableGTAO: false,
    enableBloom: false,
    enableChromaticAberration: false,
    enableRectAreaLight: false,
    shadowMapSize: 512,
    pixelBudget: 550_000,
    maxTextureSize: 512,
    particleFactor: 0.4,
    grassCount: 260,
  },
};

export interface GpuDetectionResult {
  isSoftwareGl: boolean;
  isMobile: boolean;
  rendererName: string;
  detectedQuality: QualityLevel;
}

export function detectQuality(): GpuDetectionResult {
  const isMobile =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

  let rendererName = 'unknown';
  let isSoftwareGl = false;

  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) {
      isSoftwareGl = true;
      rendererName = 'no-webgl';
    } else {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      rendererName = String(gl.getParameter(param) || 'unknown');
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Microsoft Basic/i.test(
        rendererName
      );
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    isSoftwareGl = true;
  }

  let detectedQuality: QualityLevel = 'cinema';
  if (isSoftwareGl) {
    detectedQuality = 'leve';
  } else if (
    isMobile ||
    /Intel|UHD|Iris|Mali|Adreno|PowerVR|Apple GPU/i.test(rendererName)
  ) {
    detectedQuality = 'equilibrada';
  }

  return {
    isSoftwareGl,
    isMobile,
    rendererName,
    detectedQuality,
  };
}

/**
 * Adaptive pixel-budget resolution controller:
 * Keeps total pixel count within tier budget, drops 10% when frame > 24ms,
 * slowly recovers when frame < 17ms.
 */
export class DynamicResolutionController {
  private scale = 1.0;
  private emaFrameMs = 16.6;
  private cooldown = 0;

  reset() {
    this.scale = 1.0;
    this.emaFrameMs = 16.6;
    this.cooldown = 0.6;
  }

  getScale(): number {
    return this.scale;
  }

  computePixelRatio(
    width: number,
    height: number,
    quality: QualityLevel,
    isSoftwareGl: boolean
  ): number {
    if (isSoftwareGl) return 1.0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const budget = QUALITY_PROFILES[quality].pixelBudget;
    const cssArea = Math.max(1, width * height);
    const maxRatioForBudget = Math.sqrt(budget / cssArea);
    const baseRatio = Math.min(dpr, maxRatioForBudget);
    return Math.max(0.55, Math.min(2.0, baseRatio * this.scale));
  }

  sample(frameMs: number, dt: number): boolean {
    if (frameMs <= 0 || frameMs > 250) return false;
    this.emaFrameMs = this.emaFrameMs * 0.88 + frameMs * 0.12;
    this.cooldown -= dt;
    if (this.cooldown > 0) return false;

    const prev = this.scale;
    if (this.emaFrameMs > 24) {
      this.scale = Math.max(0.62, this.scale * 0.9);
      this.cooldown = 0.9;
    } else if (this.emaFrameMs < 17 && this.scale < 1.0) {
      this.scale = Math.min(1.0, this.scale + 0.03);
      this.cooldown = 1.8;
    }
    return Math.abs(this.scale - prev) > 0.005;
  }
}
