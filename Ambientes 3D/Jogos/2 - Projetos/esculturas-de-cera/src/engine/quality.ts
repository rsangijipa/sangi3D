import { QUALITY_PROFILES } from '../config/waxConfig';
import type { QualitySetting, QualityTier } from '../types/wax';

export interface GPUDetectionResult {
  isSoftwareGl: boolean;
  isIntegratedOrMobile: boolean;
  detectedTier: QualityTier;
  rendererName: string;
}

export function detectQuality(): GPUDetectionResult {
  let isSoftwareGl = false;
  let rendererName = 'WebGL2';

  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) {
      return {
        isSoftwareGl: true,
        isIntegratedOrMobile: true,
        detectedTier: 'economico',
        rendererName: 'Software Fallback',
      };
    }

    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const param = debugInfo ? debugInfo.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    rendererName = String(gl.getParameter(param) || 'WebGL2');
    gl.getExtension('WEBGL_lose_context')?.loseContext();

    isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
      rendererName,
    );
  } catch {
    isSoftwareGl = true;
  }

  const isMobileUa =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const isIntegrated = /Intel|Mali|Adreno|PowerVR|Apple GPU/i.test(rendererName);
  const isIntegratedOrMobile = isMobileUa || isIntegrated;

  let detectedTier: QualityTier = 'cinematografico';
  if (isSoftwareGl) {
    detectedTier = 'economico';
  } else if (isIntegratedOrMobile) {
    detectedTier = 'equilibrado';
  }

  return {
    isSoftwareGl,
    isIntegratedOrMobile,
    detectedTier,
    rendererName,
  };
}

export function resolveQualityTier(
  setting: QualitySetting,
  detected: QualityTier,
): QualityTier {
  return setting === 'auto' ? detected : setting;
}

export class AdaptiveResolutionController {
  private scale = 1.0;
  private frameTimesMs: number[] = [];
  private cooldownFrames = 0;

  reset(): void {
    this.scale = 1.0;
    this.frameTimesMs.length = 0;
    this.cooldownFrames = 0;
  }

  recordFrame(frameTimeMs: number, tier: QualityTier): {
    scaleChanged: boolean;
    scale: number;
    p95Ms: number;
  } {
    this.frameTimesMs.push(frameTimeMs);
    if (this.frameTimesMs.length > 60) {
      this.frameTimesMs.shift();
    }

    const sorted = [...this.frameTimesMs].sort((a, b) => a - b);
    const p95Index = Math.min(
      sorted.length - 1,
      Math.floor(sorted.length * 0.95),
    );
    const p95Ms = sorted[p95Index] ?? frameTimeMs;

    if (this.cooldownFrames > 0) {
      this.cooldownFrames -= 1;
      return { scaleChanged: false, scale: this.scale, p95Ms };
    }

    const prevScale = this.scale;
    const minScale = tier === 'economico' ? 0.65 : 0.6;

    if (this.frameTimesMs.length >= 20) {
      if (p95Ms > 24.5 && this.scale > minScale) {
        this.scale = Math.max(minScale, Number((this.scale * 0.9).toFixed(2)));
        this.cooldownFrames = 30;
      } else if (p95Ms < 16.8 && this.scale < 1.0) {
        this.scale = Math.min(1.0, Number((this.scale + 0.05).toFixed(2)));
        this.cooldownFrames = 45;
      }
    }

    return {
      scaleChanged: Math.abs(this.scale - prevScale) > 0.005,
      scale: this.scale,
      p95Ms,
    };
  }

  computeEffectivePixelRatio(
    width: number,
    height: number,
    tier: QualityTier,
    devicePixelRatio: number,
  ): number {
    const profile = QUALITY_PROFILES[tier];
    const baseDpr = Math.min(devicePixelRatio || 1, profile.maxPixelRatio);
    const areaPx = Math.max(1, width * height);
    const budgetPx = profile.pixelBudgetMp * 1_000_000;
    const budgetCapDpr = Math.sqrt(budgetPx / areaPx);
    return Math.max(0.5, Math.min(baseDpr, budgetCapDpr) * this.scale);
  }
}
