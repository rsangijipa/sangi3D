import * as THREE from 'three';
import { WebGPURenderer, MeshStandardNodeMaterial, MeshPhysicalNodeMaterial } from 'three/webgpu';
import { color, float, mix, positionLocal, sin } from 'three/tsl';

export type QualityLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA' | 'AUTO';

export interface QualityConfig {
  maxDpr: number;
  shadows: boolean;
  shadowMapSize: number;
  particleScale: number;
}

export const QUALITY_CONFIGS: Record<Exclude<QualityLevel, 'AUTO'>, QualityConfig> = {
  LOW: { maxDpr: 1.0, shadows: false, shadowMapSize: 512, particleScale: 0.45 },
  MEDIUM: { maxDpr: 1.35, shadows: true, shadowMapSize: 1024, particleScale: 0.75 },
  HIGH: { maxDpr: 1.65, shadows: true, shadowMapSize: 1536, particleScale: 1.0 },
  ULTRA: { maxDpr: 2.0, shadows: true, shadowMapSize: 2048, particleScale: 1.3 },
};

export function resolveAutoQuality(): Exclude<QualityLevel, 'AUTO'> {
  if (typeof window === 'undefined') return 'HIGH';
  const narrow = window.matchMedia?.('(max-width: 768px)').matches;
  const cores = typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency || 4) : 4;
  if (narrow || cores <= 4) return 'MEDIUM';
  return 'HIGH';
}

export interface StudioRendererHandle {
  renderer: WebGPURenderer;
  canvas: HTMLCanvasElement;
  backend: 'webgpu' | 'webgl';
  setQuality: (level: QualityLevel) => void;
  setSize: (w: number, h: number) => void;
  render: (scene: THREE.Scene, camera: THREE.Camera) => void;
  dispose: () => void;
}

/**
 * Initializes Three.js 0.187.0 WebGPURenderer (with automatic WebGL2 backend fallback).
 */
export async function createStudioRenderer(
  container: HTMLElement,
  options: { toneMappingExposure?: number; initialQuality?: QualityLevel } = {}
): Promise<StudioRendererHandle> {
  const canvas = document.createElement('canvas');
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  container.appendChild(canvas);

  const renderer = new WebGPURenderer({
    canvas,
    antialias: true,
    alpha: false,
  });

  await renderer.init();

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = options.toneMappingExposure ?? 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;

  const applyQuality = (level: QualityLevel) => {
    const resolved = level === 'AUTO' ? resolveAutoQuality() : level;
    const cfg = QUALITY_CONFIGS[resolved];
    const dpr = Math.min(window.devicePixelRatio || 1, cfg.maxDpr);
    renderer.setPixelRatio(dpr);
    renderer.shadowMap.enabled = cfg.shadows;
  };

  applyQuality(options.initialQuality ?? 'AUTO');
  renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight), false);

  const isWebGPU = Boolean((renderer.backend as { isWebGPUBackend?: boolean } | undefined)?.isWebGPUBackend);

  return {
    renderer,
    canvas,
    backend: isWebGPU ? 'webgpu' : 'webgl',
    setQuality: applyQuality,
    setSize: (w: number, h: number) => {
      renderer.setSize(Math.max(1, w), Math.max(1, h), false);
    },
    render: (scene: THREE.Scene, camera: THREE.Camera) => {
      renderer.render(scene, camera);
    },
    dispose: () => {
      renderer.dispose();
      canvas.remove();
    },
  };
}

/**
 * Procedural TSL Wood Material (oak/walnut grain in shader space).
 */
export function createWoodNodeMaterial(baseHex: number, grainHex: number, roughness = 0.62): MeshStandardNodeMaterial {
  const mat = new MeshStandardNodeMaterial();
  const grain = sin(positionLocal.x.mul(14.0).add(sin(positionLocal.z.mul(6.0)).mul(0.8))).mul(0.5).add(0.5);
  mat.colorNode = mix(color(baseHex), color(grainHex), grain.mul(0.32));
  mat.roughnessNode = float(roughness).add(grain.mul(0.08));
  mat.metalness = 0.02;
  return mat;
}

/**
 * Procedural TSL Brushed Brass/Metal Material.
 */
export function createMetalNodeMaterial(hex = 0xc9a35e, roughness = 0.28, metalness = 0.88): MeshStandardNodeMaterial {
  const mat = new MeshStandardNodeMaterial();
  const streak = sin(positionLocal.y.mul(48.0).add(positionLocal.x.mul(12.0))).mul(0.5).add(0.5);
  mat.colorNode = color(hex).mul(float(0.94).add(streak.mul(0.1)));
  mat.roughnessNode = float(roughness).add(streak.mul(0.06));
  mat.metalness = metalness;
  return mat;
}

/**
 * Procedural TSL Glass/Prism Material.
 */
export function createGlassNodeMaterial(hex = 0xe8f4f0, roughness = 0.08, ior = 1.48): MeshPhysicalNodeMaterial {
  const mat = new MeshPhysicalNodeMaterial({
    color: hex,
    roughness,
    metalness: 0.05,
    transmission: 0.86,
    thickness: 0.08,
    ior,
    transparent: true,
    opacity: 0.92,
  });
  return mat;
}
