import * as THREE from 'three';
import { LightingPreset } from '../types/meadow';
import { SkyStyleConfig } from './effects';
import { GradeParams } from './postprocessing';

export interface LightingState {
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPosition: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  ambientColor: THREE.Color;
  ambientIntensity: number;
  fogColor: THREE.Color;
  fogDensity: number;
  sky: SkyStyleConfig;
  grade: Omit<GradeParams, 'brightness'>;
}

function makePreset(
  spec: {
    sunColor: number;
    sunIntensity: number;
    sunPos: [number, number, number];
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    ambientColor: number;
    ambientIntensity: number;
    fogColor: number;
    fogDensity: number;
    zenith: number;
    horizon: number;
    groundTint: number;
    cloudColor: number;
    starVisibility: number;
    sunbeamOpacity: number;
    fireflyBlend: number;
    exposure: number;
    saturation: number;
    contrast: number;
    lift: [number, number, number];
    gain: [number, number, number];
    vignette: number;
    bloomStrength: number;
  },
): LightingState {
  const sunPosition = new THREE.Vector3(...spec.sunPos);
  return {
    sunColor: new THREE.Color(spec.sunColor),
    sunIntensity: spec.sunIntensity,
    sunPosition,
    hemiSky: new THREE.Color(spec.hemiSky),
    hemiGround: new THREE.Color(spec.hemiGround),
    hemiIntensity: spec.hemiIntensity,
    ambientColor: new THREE.Color(spec.ambientColor),
    ambientIntensity: spec.ambientIntensity,
    fogColor: new THREE.Color(spec.fogColor),
    fogDensity: spec.fogDensity,
    sky: {
      zenith: new THREE.Color(spec.zenith),
      horizon: new THREE.Color(spec.horizon),
      groundTint: new THREE.Color(spec.groundTint),
      sunColor: new THREE.Color(spec.sunColor),
      cloudColor: new THREE.Color(spec.cloudColor),
      sunDirection: sunPosition.clone().normalize(),
      starVisibility: spec.starVisibility,
      sunbeamOpacity: spec.sunbeamOpacity,
      fireflyBlend: spec.fireflyBlend,
    },
    grade: {
      exposure: spec.exposure,
      saturation: spec.saturation,
      contrast: spec.contrast,
      lift: spec.lift,
      gain: spec.gain,
      vignette: spec.vignette,
      bloomStrength: spec.bloomStrength,
    },
  };
}

/**
 * Calibrated sun vs fill balance for rich shadows & cozy vibrancy without blown-out highlights:
 * Notice morning/daylight has restrained exposure so bright white petals never clip.
 */
export const LIGHTING_CONFIGS: Record<LightingPreset, LightingState> = {
  manha: makePreset({
    sunColor: 0xfff0cc,
    sunIntensity: 3.1,
    sunPos: [22, 16, 12],
    hemiSky: 0x9fd0f0,
    hemiGround: 0x5c7344,
    hemiIntensity: 0.72,
    ambientColor: 0xdbe9f2,
    ambientIntensity: 0.22,
    fogColor: 0xdcebe6,
    fogDensity: 0.0115,
    zenith: 0x4f93d6,
    horizon: 0xdfeee8,
    groundTint: 0x8ea67c,
    cloudColor: 0xfffcf5,
    starVisibility: 0.0,
    sunbeamOpacity: 0.075,
    fireflyBlend: 0.0,
    exposure: 0.96,
    saturation: 1.07,
    contrast: 1.03,
    lift: [0.004, 0.006, 0.01],
    gain: [1.01, 1.0, 0.98],
    vignette: 0.18,
    bloomStrength: 0.18,
  }),
  tarde: makePreset({
    sunColor: 0xffe4b0,
    sunIntensity: 3.55,
    sunPos: [18, 22, -14],
    hemiSky: 0x8bc2eb,
    hemiGround: 0x5b6e3c,
    hemiIntensity: 0.65,
    ambientColor: 0xf2ebdc,
    ambientIntensity: 0.2,
    fogColor: 0xd9e8dc,
    fogDensity: 0.01,
    zenith: 0x3f84cf,
    horizon: 0xdbeae0,
    groundTint: 0x89a072,
    cloudColor: 0xfffaf0,
    starVisibility: 0.0,
    sunbeamOpacity: 0.068,
    fireflyBlend: 0.0,
    exposure: 0.98,
    saturation: 1.09,
    contrast: 1.04,
    lift: [0.004, 0.004, 0.002],
    gain: [1.02, 1.0, 0.96],
    vignette: 0.2,
    bloomStrength: 0.19,
  }),
  pordosol: makePreset({
    sunColor: 0xffa863,
    sunIntensity: 4.1, // Grazing angle compensated in intensity
    sunPos: [-26, 8.2, -13],
    hemiSky: 0xd69cb8,
    hemiGround: 0x4e4233,
    hemiIntensity: 0.56,
    ambientColor: 0x7e6478,
    ambientIntensity: 0.2,
    fogColor: 0xe6b99c,
    fogDensity: 0.013,
    zenith: 0x4b5c94,
    horizon: 0xf2b588,
    groundTint: 0x6b5c4c,
    cloudColor: 0xffd5b0,
    starVisibility: 0.14,
    sunbeamOpacity: 0.105,
    fireflyBlend: 0.25,
    exposure: 1.02,
    saturation: 1.12,
    contrast: 1.06,
    lift: [0.01, 0.004, 0.008],
    gain: [1.06, 0.98, 0.91],
    vignette: 0.24,
    bloomStrength: 0.25,
  }),
  brisa_azul: makePreset({
    sunColor: 0xb9ccff,
    sunIntensity: 1.65,
    sunPos: [-16, 15, 18],
    hemiSky: 0x5c78ad,
    hemiGround: 0x26332c,
    hemiIntensity: 0.58,
    ambientColor: 0x3d5173,
    ambientIntensity: 0.26,
    fogColor: 0x3b4d70,
    fogDensity: 0.0135,
    zenith: 0x162447,
    horizon: 0x485d87,
    groundTint: 0x24332a,
    cloudColor: 0x7b8eb5,
    starVisibility: 0.95,
    sunbeamOpacity: 0.02,
    fireflyBlend: 1.0,
    exposure: 1.14,
    saturation: 1.04,
    contrast: 1.05,
    lift: [0.006, 0.008, 0.016],
    gain: [0.94, 0.98, 1.08],
    vignette: 0.28,
    bloomStrength: 0.34,
  }),
};

export function cloneLightingState(src: LightingState): LightingState {
  return {
    sunColor: src.sunColor.clone(),
    sunIntensity: src.sunIntensity,
    sunPosition: src.sunPosition.clone(),
    hemiSky: src.hemiSky.clone(),
    hemiGround: src.hemiGround.clone(),
    hemiIntensity: src.hemiIntensity,
    ambientColor: src.ambientColor.clone(),
    ambientIntensity: src.ambientIntensity,
    fogColor: src.fogColor.clone(),
    fogDensity: src.fogDensity,
    sky: {
      zenith: src.sky.zenith.clone(),
      horizon: src.sky.horizon.clone(),
      groundTint: src.sky.groundTint.clone(),
      sunColor: src.sky.sunColor.clone(),
      cloudColor: src.sky.cloudColor.clone(),
      sunDirection: src.sky.sunDirection.clone(),
      starVisibility: src.sky.starVisibility,
      sunbeamOpacity: src.sky.sunbeamOpacity,
      fireflyBlend: src.sky.fireflyBlend,
    },
    grade: {
      exposure: src.grade.exposure,
      saturation: src.grade.saturation,
      contrast: src.grade.contrast,
      lift: [...src.grade.lift] as [number, number, number],
      gain: [...src.grade.gain] as [number, number, number],
      vignette: src.grade.vignette,
      bloomStrength: src.grade.bloomStrength,
    },
  };
}

export function lerpLightingState(
  from: LightingState,
  to: LightingState,
  t: number,
  out: LightingState,
): void {
  const s = t * t * (3 - 2 * t); // smoothstep
  out.sunColor.copy(from.sunColor).lerp(to.sunColor, s);
  out.sunIntensity = THREE.MathUtils.lerp(from.sunIntensity, to.sunIntensity, s);
  out.sunPosition.copy(from.sunPosition).lerp(to.sunPosition, s);
  out.hemiSky.copy(from.hemiSky).lerp(to.hemiSky, s);
  out.hemiGround.copy(from.hemiGround).lerp(to.hemiGround, s);
  out.hemiIntensity = THREE.MathUtils.lerp(from.hemiIntensity, to.hemiIntensity, s);
  out.ambientColor.copy(from.ambientColor).lerp(to.ambientColor, s);
  out.ambientIntensity = THREE.MathUtils.lerp(from.ambientIntensity, to.ambientIntensity, s);
  out.fogColor.copy(from.fogColor).lerp(to.fogColor, s);
  out.fogDensity = THREE.MathUtils.lerp(from.fogDensity, to.fogDensity, s);

  out.sky.zenith.copy(from.sky.zenith).lerp(to.sky.zenith, s);
  out.sky.horizon.copy(from.sky.horizon).lerp(to.sky.horizon, s);
  out.sky.groundTint.copy(from.sky.groundTint).lerp(to.sky.groundTint, s);
  out.sky.sunColor.copy(from.sky.sunColor).lerp(to.sky.sunColor, s);
  out.sky.cloudColor.copy(from.sky.cloudColor).lerp(to.sky.cloudColor, s);
  out.sky.sunDirection.copy(out.sunPosition).normalize();
  out.sky.starVisibility = THREE.MathUtils.lerp(from.sky.starVisibility, to.sky.starVisibility, s);
  out.sky.sunbeamOpacity = THREE.MathUtils.lerp(from.sky.sunbeamOpacity, to.sky.sunbeamOpacity, s);
  out.sky.fireflyBlend = THREE.MathUtils.lerp(from.sky.fireflyBlend, to.sky.fireflyBlend, s);

  out.grade.exposure = THREE.MathUtils.lerp(from.grade.exposure, to.grade.exposure, s);
  out.grade.saturation = THREE.MathUtils.lerp(from.grade.saturation, to.grade.saturation, s);
  out.grade.contrast = THREE.MathUtils.lerp(from.grade.contrast, to.grade.contrast, s);
  out.grade.vignette = THREE.MathUtils.lerp(from.grade.vignette, to.grade.vignette, s);
  out.grade.bloomStrength = THREE.MathUtils.lerp(from.grade.bloomStrength, to.grade.bloomStrength, s);
  for (let i = 0; i < 3; i++) {
    out.grade.lift[i] = THREE.MathUtils.lerp(from.grade.lift[i], to.grade.lift[i], s);
    out.grade.gain[i] = THREE.MathUtils.lerp(from.grade.gain[i], to.grade.gain[i], s);
  }
}
