import * as THREE from 'three';
import { createRng, SCENE_SEED } from './prng';

export interface RachisSample {
  s: number;
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  normal: THREE.Vector3; // Adaxial (upper/inner) direction
  binormal: THREE.Vector3; // Lateral (+X right side of frond)
  radius: number;
  theta: number;
  uncoil: number; // 0 = tightly coiled, 1 = fully unrolled at this s
}

export interface PinnaSeed {
  index: number;
  side: -1 | 1; // -1 = left (-X), +1 = right (+X)
  s: number;
  length: number;
  width: number;
  lobeCount: number;
  baseSplayBias: number;
  rollPhaseBias: number;
  pitchJitter: number;
  yawJitter: number;
  twistJitter: number;
  colorShift: number;
  hasSori: boolean;
  soriMaturityBias: number;
}

export interface PinnaPose {
  seed: PinnaSeed;
  anchor: THREE.Vector3;
  tangent: THREE.Vector3;
  normal: THREE.Vector3;
  binormal: THREE.Vector3;
  unfold: number; // 0..1 overall local opening
  splay: number; // 0..1 swing away from rachis
  costaUncoil: number; // 0..1 unrolling of pinna's own tip
  lobeOpen: number; // 0..1 flattening of pinnules
  rachisRadius: number;
}

export const RACHIS_SAMPLES = 140;
export const TOTAL_FROND_LENGTH = 1.48;
export const STIPE_END_S = 0.26;

const _rng = createRng(SCENE_SEED + 777);

const _lateralHarmonics = [
  { amp: 0.016, freq: 1.6, phase: _rng() * Math.PI * 2 },
  { amp: 0.008, freq: 3.1, phase: _rng() * Math.PI * 2 },
  { amp: 0.004, freq: 5.7, phase: _rng() * Math.PI * 2 },
];

const _torsionHarmonics = [
  { amp: 0.055, freq: 1.3, phase: _rng() * Math.PI * 2 },
  { amp: 0.03, freq: 2.9, phase: _rng() * Math.PI * 2 },
];

export const PINNA_SEEDS: PinnaSeed[] = (() => {
  const rng = createRng(SCENE_SEED + 919);
  const seeds: PinnaSeed[] = [];
  const pairCount = 13;

  for (let p = 0; p < pairCount; p++) {
    const t = p / (pairCount - 1);
    const baseS = THREE.MathUtils.lerp(0.28, 0.90, Math.pow(t, 0.94));

    const envelope =
      Math.pow(Math.sin(Math.pow(t, 0.72) * Math.PI * 0.88 + 0.24), 1.1) * (1 - t * 0.64);

    for (const side of [-1, 1] as const) {
      const sOffset = (side === 1 ? 0.008 : -0.004) + (rng() - 0.5) * 0.005;
      const s = THREE.MathUtils.clamp(baseS + sOffset, 0.265, 0.925);
      const lenScale = 0.91 + rng() * 0.18;
      const length = THREE.MathUtils.clamp((0.055 + 0.255 * envelope) * lenScale, 0.04, 0.31);
      const width = length * (0.25 + rng() * 0.05) * (0.85 + 0.25 * (1 - t));
      const lobeCount = Math.max(5, Math.round(5 + 7 * (length / 0.30)));

      seeds.push({
        index: seeds.length,
        side,
        s,
        length,
        width,
        lobeCount,
        baseSplayBias: (rng() - 0.5) * 0.08,
        rollPhaseBias: (rng() - 0.5) * 0.045,
        pitchJitter: (rng() - 0.5) * 0.10,
        yawJitter: (rng() - 0.5) * 0.10,
        twistJitter: (rng() - 0.5) * 0.14,
        colorShift: (rng() - 0.5) * 0.14,
        hasSori: t < 0.72,
        soriMaturityBias: rng() * 0.10,
      });
    }
  }

  return seeds;
})();

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates the variable-curvature parametric rachis curve + parallel-transported frame.
 */
export function evaluateRachisCurve(
  u: number,
  outSamples: RachisSample[],
  windPhase = 0,
  windStrength = 0,
): void {
  const count = outSamples.length;
  const ds = 1 / (count - 1);
  const stepLen = TOTAL_FROND_LENGTH * ds;

  // Acropetal uncoiling front sweeps from base (0.18) past tip (1.10)
  const frontS = THREE.MathUtils.lerp(0.18, 1.10, THREE.MathUtils.clamp(u, 0, 1));

  let px = 0.0;
  let py = -0.01;
  let pz = -0.08;

  // Initial direction: rises cleanly upward (+Y) with gentle forward lean (+Z)
  let theta = 0.08;

  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    const s = i * ds;
    const transitionWidth = 0.22 + s * 0.07;
    const localUncoil = smoothstep(s - transitionWidth * 0.55, s + transitionWidth * 0.45, frontS);

    // Variable-curvature involute coil: tightens progressively toward the meristematic apex
    const bladeProgress = Math.max(0, (s - 0.16) / 0.84);
    const coiledCurvature =
      s < 0.14
        ? 0.35 * (s / 0.14)
        : 1.55 + 11.8 * Math.pow(bladeProgress, 1.38) + 12.5 * Math.pow(bladeProgress, 3.0);

    // Mature frond natural arch
    const openCurvature =
      s < 0.22
        ? 0.35 + 0.55 * (s / 0.22)
        : 0.90 + 0.50 * Math.sin(bladeProgress * Math.PI * 0.85) - 0.32 * bladeProgress;

    const kappa = THREE.MathUtils.lerp(coiledCurvature, openCurvature, localUncoil);

    const windBend =
      windStrength *
      Math.sin(windPhase + s * 2.4) *
      smoothstep(0.16, 0.95, s) *
      (0.25 + 0.75 * localUncoil);

    if (i > 0) {
      theta += (kappa + windBend * 0.55) * stepLen;
    }

    let latSlope = 0;
    for (let h = 0; h < _lateralHarmonics.length; h++) {
      const harm = _lateralHarmonics[h];
      latSlope += harm.amp * Math.cos(s * harm.freq * Math.PI * 2 + harm.phase);
    }
    latSlope += windStrength * 0.02 * Math.cos(windPhase * 0.85 + s * 1.9) * smoothstep(0.2, 1.0, s);

    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    tangent.set(latSlope * (0.35 + 0.65 * localUncoil), cosT, sinT).normalize();

    let twist = 0;
    for (let h = 0; h < _torsionHarmonics.length; h++) {
      const th = _torsionHarmonics[h];
      twist += th.amp * Math.sin(s * th.freq * Math.PI * 2 + th.phase);
    }
    twist *= smoothstep(0.15, 0.9, s);

    binormal.set(Math.cos(twist), -sinT * Math.sin(twist), cosT * Math.sin(twist));
    binormal.addScaledVector(tangent, -binormal.dot(tangent)).normalize();
    normal.crossVectors(binormal, tangent).normalize();

    const baseBulge = Math.exp(-s * 14) * 0.008;
    const radius = 0.020 * Math.pow(1 - s * 0.86, 1.15) + baseBulge + 0.0022;

    const sample = outSamples[i];
    sample.s = s;
    sample.position.set(px, py, pz);
    sample.tangent.copy(tangent);
    sample.normal.copy(normal);
    sample.binormal.copy(binormal);
    sample.radius = radius;
    sample.theta = theta;
    sample.uncoil = localUncoil;

    if (i < count - 1) {
      px += tangent.x * stepLen;
      py += tangent.y * stepLen;
      pz += tangent.z * stepLen;
    }
  }
}

export function sampleRachisAt(
  samples: RachisSample[],
  s: number,
  outPos: THREE.Vector3,
  outTan: THREE.Vector3,
  outNorm: THREE.Vector3,
  outBinorm: THREE.Vector3,
): { radius: number; uncoil: number } {
  const clamped = THREE.MathUtils.clamp(s, 0, 1);
  const fIdx = clamped * (samples.length - 1);
  const i0 = Math.floor(fIdx);
  const i1 = Math.min(samples.length - 1, i0 + 1);
  const alpha = fIdx - i0;

  const a = samples[i0];
  const b = samples[i1];

  outPos.lerpVectors(a.position, b.position, alpha);
  outTan.lerpVectors(a.tangent, b.tangent, alpha).normalize();
  outNorm.lerpVectors(a.normal, b.normal, alpha).normalize();
  outBinorm.lerpVectors(a.binormal, b.binormal, alpha).normalize();

  return {
    radius: THREE.MathUtils.lerp(a.radius, b.radius, alpha),
    uncoil: THREE.MathUtils.lerp(a.uncoil, b.uncoil, alpha),
  };
}

/**
 * Hierarchical pinna kinematics: coiled pinnae tuck neatly into tight miniature coils
 * nestled inside the adaxial flanks without stray spikes poking outside the main spiral.
 */
export function evaluatePinnaPose(
  samples: RachisSample[],
  seed: PinnaSeed,
  outPose: PinnaPose,
): void {
  const { radius, uncoil } = sampleRachisAt(
    samples,
    seed.s,
    outPose.anchor,
    outPose.tangent,
    outPose.normal,
    outPose.binormal,
  );

  const localProgress = THREE.MathUtils.clamp(uncoil + seed.rollPhaseBias, 0, 1);
  const splay = smoothstep(0.18, 0.65, localProgress);
  const costaUncoil = smoothstep(0.32, 0.90, localProgress);
  const lobeOpen = smoothstep(0.45, 0.98, localProgress);

  outPose.anchor
    .addScaledVector(outPose.binormal, seed.side * radius * 0.80)
    .addScaledVector(outPose.normal, radius * 0.36);

  outPose.unfold = localProgress;
  outPose.splay = splay;
  outPose.costaUncoil = costaUncoil;
  outPose.lobeOpen = lobeOpen;
  outPose.rachisRadius = radius;
}
