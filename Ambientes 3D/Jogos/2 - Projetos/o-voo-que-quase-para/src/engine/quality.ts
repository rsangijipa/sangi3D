export type QualityTier = 'cinema' | 'equilibrada' | 'leve';
export type QualitySetting = 'auto' | QualityTier;

export interface QualityProfile {
  tier: QualityTier;
  label: string;
  msaaSamples: number;
  useGTAO: boolean;
  useChromaticAberration: boolean;
  useRectAreaLight: boolean;
  useBloom: boolean;
  shadowMapSize: number;
  shadowsEnabled: boolean;
  pixelBudget: number;
  maxDpr: number;
  pollenCount: number;
  foliageInstances: number;
  textureSize: number;
  heroTextureSize: number;
}

export const QUALITY_PROFILES: Record<QualityTier, QualityProfile> = {
  cinema: {
    tier: 'cinema',
    label: 'Cinema',
    msaaSamples: 4,
    useGTAO: true,
    useChromaticAberration: true,
    useRectAreaLight: true,
    useBloom: true,
    shadowMapSize: 2048,
    shadowsEnabled: true,
    pixelBudget: 3_600_000,
    maxDpr: 2.0,
    pollenCount: 220,
    foliageInstances: 96,
    textureSize: 512,
    heroTextureSize: 1024,
  },
  equilibrada: {
    tier: 'equilibrada',
    label: 'Equilibrada',
    msaaSamples: 2,
    useGTAO: false,
    useChromaticAberration: false,
    useRectAreaLight: false,
    useBloom: true,
    shadowMapSize: 1024,
    shadowsEnabled: true,
    pixelBudget: 1_150_000,
    maxDpr: 1.5,
    pollenCount: 120,
    foliageInstances: 64,
    textureSize: 512,
    heroTextureSize: 512,
  },
  leve: {
    tier: 'leve',
    label: 'Leve',
    msaaSamples: 0,
    useGTAO: false,
    useChromaticAberration: false,
    useRectAreaLight: false,
    useBloom: false,
    shadowMapSize: 512,
    shadowsEnabled: false,
    pixelBudget: 550_000,
    maxDpr: 1.0,
    pollenCount: 60,
    foliageInstances: 40,
    textureSize: 256,
    heroTextureSize: 256,
  },
};

export interface GpuDetectionResult {
  tier: QualityTier;
  isSoftwareGl: boolean;
  gpuName: string;
}

let cachedDetection: GpuDetectionResult | null = null;

export function detectQuality(): GpuDetectionResult {
  if (cachedDetection) return cachedDetection;

  if (typeof document === 'undefined') {
    cachedDetection = { tier: 'equilibrada', isSoftwareGl: false, gpuName: 'SSR' };
    return cachedDetection;
  }

  let gpuName = 'Unknown GPU';
  let isSoftwareGl = false;

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      cachedDetection = { tier: 'leve', isSoftwareGl: true, gpuName: 'No WebGL' };
      return cachedDetection;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    gpuName = String(gl.getParameter(param) || 'WebGL GPU');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Mesa OffScreen/i.test(gpuName);
  } catch {
    isSoftwareGl = true;
  }

  const isMobile =
    typeof navigator !== 'undefined' &&
    (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      (navigator.maxTouchPoints > 1 && window.innerWidth < 1024));

  let tier: QualityTier = 'cinema';
  if (isSoftwareGl) {
    tier = 'leve';
  } else if (isMobile || /Intel|Mali|Adreno|PowerVR|Apple GPU/i.test(gpuName)) {
    tier = 'equilibrada';
  } else {
    tier = 'cinema';
  }

  cachedDetection = { tier, isSoftwareGl, gpuName };
  return cachedDetection;
}

export function resolveQualityProfile(setting: QualitySetting): QualityProfile {
  if (setting === 'auto') {
    const { tier } = detectQuality();
    return QUALITY_PROFILES[tier];
  }
  return QUALITY_PROFILES[setting];
}

/**
 * Dynamic resolution controller with hysteresis:
 * - Caps pixels by profile pixelBudget
 * - Drops 10% when EMA frame time exceeds 24 ms
 * - Rises slowly (+4%) when EMA frame time stays below 17 ms
 */
export class DynamicResolutionScaler {
  private scale = 1.0;
  private emaFrameMs = 16.6;
  private cooldownFrames = 0;
  private readonly minScale = 0.55;
  private readonly maxScale = 1.0;

  reset(): void {
    this.scale = 1.0;
    this.emaFrameMs = 16.6;
    this.cooldownFrames = 20;
  }

  sample(frameMs: number, profile: QualityProfile, viewportW: number, viewportH: number): number | null {
    // Clamp outlier spikes (e.g. tab wake)
    const clamped = Math.min(Math.max(frameMs, 4), 100);
    this.emaFrameMs = this.emaFrameMs * 0.88 + clamped * 0.12;

    if (this.cooldownFrames > 0) {
      this.cooldownFrames--;
      return null;
    }

    const prevScale = this.scale;
    if (this.emaFrameMs > 24.0 && this.scale > this.minScale) {
      this.scale = Math.max(this.minScale, this.scale * 0.9);
      this.cooldownFrames = 24;
    } else if (this.emaFrameMs < 17.0 && this.scale < this.maxScale) {
      this.scale = Math.min(this.maxScale, this.scale + 0.04);
      this.cooldownFrames = 45;
    }

    if (Math.abs(this.scale - prevScale) > 0.015) {
      return this.computePixelRatio(profile, viewportW, viewportH);
    }
    return null;
  }

  computePixelRatio(profile: QualityProfile, viewportW: number, viewportH: number): number {
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const baseDpr = Math.min(dpr, profile.maxDpr);
    const area = Math.max(1, viewportW * viewportH);
    const budgetDpr = Math.sqrt(profile.pixelBudget / area);
    const capped = Math.min(baseDpr, budgetDpr);
    return Math.max(0.5, capped * this.scale);
  }

  getCurrentScale(): number {
    return this.scale;
  }

  getEmaFrameMs(): number {
    return this.emaFrameMs;
  }
}
