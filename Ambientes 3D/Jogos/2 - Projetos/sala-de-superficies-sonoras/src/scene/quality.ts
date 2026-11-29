import type { QualitySelection, QualityTier } from '../types/experience';

export interface QualityProfileSpec {
  tier: QualityTier;
  label: string;
  pixelBudgetMp: number;
  maxPixelRatio: number;
  msaaSamples: number;
  enableGTAO: boolean;
  enableBloom: boolean;
  enableRectAreaLight: boolean;
  enableChromaticAberration: boolean;
  shadowMapSize: number;
  textureSize: number;
  heroTextureSize: number;
  particleFactor: number;
}

export const QUALITY_PROFILES: Record<QualityTier, QualityProfileSpec> = {
  economico: {
    tier: 'economico',
    label: 'Econômico',
    pixelBudgetMp: 0.55,
    maxPixelRatio: 1.0,
    msaaSamples: 0,
    enableGTAO: false,
    enableBloom: false,
    enableRectAreaLight: false,
    enableChromaticAberration: false,
    shadowMapSize: 512,
    textureSize: 256,
    heroTextureSize: 512,
    particleFactor: 0.35,
  },
  equilibrado: {
    tier: 'equilibrado',
    label: 'Equilibrado',
    pixelBudgetMp: 1.15,
    maxPixelRatio: 1.35,
    msaaSamples: 2,
    enableGTAO: false,
    enableBloom: true,
    enableRectAreaLight: false,
    enableChromaticAberration: false,
    shadowMapSize: 1024,
    textureSize: 512,
    heroTextureSize: 512,
    particleFactor: 0.65,
  },
  alto: {
    tier: 'alto',
    label: 'Alto',
    pixelBudgetMp: 2.1,
    maxPixelRatio: 1.75,
    msaaSamples: 2,
    enableGTAO: false,
    enableBloom: true,
    enableRectAreaLight: false,
    enableChromaticAberration: false,
    shadowMapSize: 1536,
    textureSize: 512,
    heroTextureSize: 512,
    particleFactor: 0.85,
  },
  cinematografico: {
    tier: 'cinematografico',
    label: 'Cinematográfico',
    pixelBudgetMp: 3.6,
    maxPixelRatio: 2.0,
    msaaSamples: 4,
    enableGTAO: true,
    enableBloom: true,
    enableRectAreaLight: true,
    enableChromaticAberration: true,
    shadowMapSize: 2048,
    textureSize: 512,
    heroTextureSize: 1024,
    particleFactor: 1.0,
  },
};

export interface GpuDetectionResult {
  isSoftwareGl: boolean;
  detectedTier: QualityTier;
  gpuString: string;
}

export function detectQuality(): GpuDetectionResult {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      return {
        isSoftwareGl: true,
        detectedTier: 'economico',
        gpuString: 'WebGL indisponível',
      };
    }

    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpuString = String(gl.getParameter(param) || 'GPU padrão');
    gl.getExtension('WEBGL_lose_context')?.loseContext();

    const isSoftware =
      /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuString);
    if (isSoftware) {
      return {
        isSoftwareGl: true,
        detectedTier: 'economico',
        gpuString,
      };
    }

    const isMobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(
      navigator.userAgent
    );
    const isIntegratedOrMobileGpu =
      /Intel|Mali|Adreno|PowerVR|Apple GPU/i.test(gpuString) || isMobileUa;

    if (isIntegratedOrMobileGpu) {
      return {
        isSoftwareGl: false,
        detectedTier: 'equilibrado',
        gpuString,
      };
    }

    return {
      isSoftwareGl: false,
      detectedTier: 'cinematografico',
      gpuString,
    };
  } catch {
    return {
      isSoftwareGl: true,
      detectedTier: 'economico',
      gpuString: 'Fallback seguro',
    };
  }
}

export function resolveEffectiveQuality(
  selection: QualitySelection,
  detected: GpuDetectionResult
): QualityProfileSpec {
  if (detected.isSoftwareGl) {
    return QUALITY_PROFILES.economico;
  }
  const tier = selection === 'auto' ? detected.detectedTier : selection;
  return QUALITY_PROFILES[tier];
}

export class AdaptiveResolutionController {
  private scale = 1.0;
  private overBudgetFrames = 0;
  private underBudgetFrames = 0;
  private frameTimes: number[] = [];

  recordFrame(frameTimeMs: number): boolean {
    this.frameTimes.push(frameTimeMs);
    if (this.frameTimes.length > 90) {
      this.frameTimes.shift();
    }

    let changed = false;
    if (frameTimeMs > 24) {
      this.overBudgetFrames++;
      this.underBudgetFrames = 0;
      if (this.overBudgetFrames >= 12 && this.scale > 0.6) {
        this.scale = Math.max(0.6, Number((this.scale * 0.9).toFixed(2)));
        this.overBudgetFrames = 0;
        changed = true;
      }
    } else if (frameTimeMs < 17) {
      this.underBudgetFrames++;
      this.overBudgetFrames = 0;
      if (this.underBudgetFrames >= 45 && this.scale < 1.0) {
        this.scale = Math.min(1.0, Number((this.scale + 0.05).toFixed(2)));
        this.underBudgetFrames = 0;
        changed = true;
      }
    } else {
      this.overBudgetFrames = Math.max(0, this.overBudgetFrames - 1);
      this.underBudgetFrames = Math.max(0, this.underBudgetFrames - 1);
    }
    return changed;
  }

  getScale(): number {
    return this.scale;
  }

  reset(): void {
    this.scale = 1.0;
    this.overBudgetFrames = 0;
    this.underBudgetFrames = 0;
    this.frameTimes = [];
  }

  getP95FrameTime(): number {
    if (this.frameTimes.length === 0) return 16.6;
    const sorted = [...this.frameTimes].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
    return sorted[idx];
  }

  computeTargetPixelRatio(
    width: number,
    height: number,
    profile: QualityProfileSpec
  ): number {
    const baseDpr = Math.min(window.devicePixelRatio || 1, profile.maxPixelRatio);
    const pixelsAtBase = width * height * baseDpr * baseDpr;
    const budgetPixels = profile.pixelBudgetMp * 1_000_000;
    const budgetCap =
      pixelsAtBase > budgetPixels
        ? Math.sqrt(budgetPixels / Math.max(1, width * height))
        : baseDpr;
    return Math.max(0.65, Math.min(baseDpr, budgetCap) * this.scale);
  }
}
