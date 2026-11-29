import { QUALITY_PROFILE_SPECS } from './config.ts';
import type { QualityProfileId, QualitySetting } from './types.ts';

export interface GpuDetectionResult {
  isSoftwareGl: boolean;
  rendererName: string;
  detectedProfile: QualityProfileId;
}

/**
 * Probes WebGL2 renderer string once and disposes the probe context cleanly.
 * Never detects software rendering from user-agent.
 */
export function detectHardwareGpu(): GpuDetectionResult {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      return {
        isSoftwareGl: true,
        rendererName: 'Unavailable',
        detectedProfile: 'economico',
      };
    }

    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererName = String(gl.getParameter(param) || 'WebGL');
    gl.getExtension('WEBGL_lose_context')?.loseContext();

    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
      rendererName,
    );
    if (isSoftwareGl) {
      return {
        isSoftwareGl: true,
        rendererName,
        detectedProfile: 'economico',
      };
    }

    const isMobileOrIntegrated = /Intel|Mali|Adreno|Apple GPU|PowerVR|UHD|Iris/i.test(
      rendererName,
    );
    const isSmallViewport =
      typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 760;

    if (isMobileOrIntegrated || isSmallViewport) {
      return {
        isSoftwareGl: false,
        rendererName,
        detectedProfile: 'equilibrado',
      };
    }

    return {
      isSoftwareGl: false,
      rendererName,
      detectedProfile: 'alto',
    };
  } catch {
    return {
      isSoftwareGl: true,
      rendererName: 'Fallback',
      detectedProfile: 'economico',
    };
  }
}

const PROFILE_ORDER: QualityProfileId[] = [
  'economico',
  'equilibrado',
  'alto',
  'cinematografico',
];

/**
 * Adaptive performance monitor with hysteresis and dynamic resolution scaling.
 */
export class AdaptiveQualityController {
  private samplesMs: number[] = [];
  private maxSamples = 60;
  private cooldownFrames = 0;
  private resolutionScale = 1.0;
  public activeProfile: QualityProfileId;
  public readonly detectedProfile: QualityProfileId;
  public readonly isSoftwareGl: boolean;
  private setting: QualitySetting;

  constructor(detection: GpuDetectionResult, initialSetting: QualitySetting = 'auto') {
    this.isSoftwareGl = detection.isSoftwareGl;
    this.detectedProfile = detection.detectedProfile;
    this.setting = initialSetting;
    this.activeProfile =
      initialSetting === 'auto' ? detection.detectedProfile : initialSetting;
  }

  public setSetting(setting: QualitySetting): boolean {
    this.setting = setting;
    const next = setting === 'auto' ? this.detectedProfile : setting;
    const changed = next !== this.activeProfile;
    this.activeProfile = next;
    this.resolutionScale = 1.0;
    this.samplesMs = [];
    this.cooldownFrames = 45;
    return changed;
  }

  public getSetting(): QualitySetting {
    return this.setting;
  }

  public getResolutionScale(): number {
    return this.resolutionScale;
  }

  public getEffectivePixelRatio(viewportW: number, viewportH: number): number {
    if (this.isSoftwareGl) return 1.0;
    const spec = QUALITY_PROFILE_SPECS[this.activeProfile];
    const dpr = Math.min(window.devicePixelRatio || 1, spec.pixelRatioCap);
    const pixelsAtDpr = viewportW * viewportH * dpr * dpr;
    const budgetRatio =
      pixelsAtDpr > spec.maxPixelBudget
        ? Math.sqrt(spec.maxPixelBudget / pixelsAtDpr)
        : 1.0;
    return Math.max(0.65, dpr * budgetRatio * this.resolutionScale);
  }

  /**
   * Records frame duration (ms) and returns true if profile tier changed.
   */
  public recordFrame(frameMs: number): {
    profileChanged: boolean;
    scaleChanged: boolean;
  } {
    if (frameMs <= 0 || frameMs > 250) {
      return { profileChanged: false, scaleChanged: false };
    }

    this.samplesMs.push(frameMs);
    if (this.samplesMs.length > this.maxSamples) {
      this.samplesMs.shift();
    }

    if (this.cooldownFrames > 0) {
      this.cooldownFrames--;
      return { profileChanged: false, scaleChanged: false };
    }

    if (this.samplesMs.length < 30 || this.isSoftwareGl) {
      return { profileChanged: false, scaleChanged: false };
    }

    const avg =
      this.samplesMs.reduce((acc, v) => acc + v, 0) / this.samplesMs.length;
    let scaleChanged = false;
    let profileChanged = false;

    // Dynamic resolution adjustment with hysteresis
    if (avg > 24 && this.resolutionScale > 0.72) {
      this.resolutionScale = Math.max(0.72, Number((this.resolutionScale * 0.9).toFixed(2)));
      scaleChanged = true;
      this.cooldownFrames = 45;
    } else if (avg < 16.5 && this.resolutionScale < 1.0) {
      this.resolutionScale = Math.min(1.0, Number((this.resolutionScale + 0.05).toFixed(2)));
      scaleChanged = true;
      this.cooldownFrames = 60;
    }

    // Profile tier hysteresis only in 'auto' mode
    if (this.setting === 'auto') {
      const idx = PROFILE_ORDER.indexOf(this.activeProfile);
      if (avg > 34 && idx > 0) {
        this.activeProfile = PROFILE_ORDER[idx - 1];
        this.resolutionScale = 1.0;
        profileChanged = true;
        this.cooldownFrames = 90;
        this.samplesMs = [];
      } else if (avg < 13.5 && idx < PROFILE_ORDER.length - 1 && idx < PROFILE_ORDER.indexOf(this.detectedProfile)) {
        this.activeProfile = PROFILE_ORDER[idx + 1];
        profileChanged = true;
        this.cooldownFrames = 120;
        this.samplesMs = [];
      }
    }

    return { profileChanged, scaleChanged };
  }

  public getMetrics(): { fps: number; p95FrameMs: number } {
    if (this.samplesMs.length === 0) {
      return { fps: 60, p95FrameMs: 16.6 };
    }
    const sorted = [...this.samplesMs].sort((a, b) => a - b);
    const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
    const avg = sorted.reduce((a, b) => a + b, 0) / sorted.length;
    return {
      fps: Math.min(120, Math.round(1000 / Math.max(1, avg))),
      p95FrameMs: Number(p95.toFixed(1)),
    };
  }
}
