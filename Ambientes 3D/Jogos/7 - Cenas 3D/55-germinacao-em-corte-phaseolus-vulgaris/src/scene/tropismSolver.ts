import * as THREE from 'three';
import { clamp01, smoothstep } from './prng';

export const VESSEL_WIDTH = 11.2;
export const VESSEL_HEIGHT = 12.6;
export const VESSEL_DEPTH = 4.4;
export const SOIL_SURFACE_Y = 2.6; // Vessel-local Y of top soil surface
export const SEED_LOCAL_POS = new THREE.Vector3(0.0, 0.9, 1.28);

export const RADICLE_SEGMENTS = 36;
export const HYPOCOTYL_SEGMENTS = 32;
export const LATERAL_ROOT_COUNT = 7;
export const LATERAL_SEGMENTS = 12;

export interface LateralRootSample {
  active: boolean;
  attachT: number; // 0..1 along radicle
  length: number;
  baseRadius: number;
  points: THREE.Vector3[];
  normals: THREE.Vector3[];
}

export interface PlantMorphState {
  day: number;
  imbibition: number; // 0..1 seed swelling
  testaSplit: number; // 0..1 cracking of seed coat
  testaShed: number; // 0..1 sliding/shedding of coat
  radicleLength: number; // cm
  radiclePoints: THREE.Vector3[];
  radicleRadii: number[];
  hypocotylPoints: THREE.Vector3[];
  hypocotylRadii: number[];
  hypocotylHookAngle: number; // radians, 0 = straight, ~2.6 = full hook
  cotyledonPos: THREE.Vector3;
  cotyledonDir: THREE.Vector3;
  cotyledonOpen: number; // 0..1
  cotyledonGreen: number; // 0..1
  cotyledonShrink: number; // 0..1 reserve depletion
  epicotylTop: THREE.Vector3;
  epicotylMid: THREE.Vector3;
  leafGrowth: number; // 0..1
  leafPhototropicYaw: number; // radians toward light
  soilHeave: number; // 0..1 mounding where hook breaches soil
  lateralRoots: LateralRootSample[];
  rootHairZoneStart: number; // cm from radicle base
  rootHairZoneEnd: number; // cm from radicle base
}

interface TiltKeyframe {
  day: number;
  tiltRad: number;
}

/**
 * Computes deterministic growth trajectories with real differential gravitropic & phototropic curvature.
 * Pre-allocates all buffers so per-frame updates generate zero GC garbage.
 */
export class TropismSolver {
  private keyframes: TiltKeyframe[] = [{ day: 0, tiltRad: 0 }];
  private currentTiltRad = 0;

  // Pre-allocated state buffers
  public readonly state: PlantMorphState;

  // Scratch vectors (zero per-frame allocations)
  private readonly _dir = new THREE.Vector3();
  private readonly _target = new THREE.Vector3();
  private readonly _gravLocal = new THREE.Vector3();
  private readonly _upLocal = new THREE.Vector3();
  private readonly _lightLocal = new THREE.Vector3();
  private readonly _latDir = new THREE.Vector3();
  private readonly _sideVec = new THREE.Vector3();

  // Fixed lateral root biological blueprint (seeded deterministically)
  private readonly lateralSpecs = [
    { startDay: 3.6, attachRatio: 0.14, side: -1, zBias: 0.18, maxLen: 2.9 },
    { startDay: 4.1, attachRatio: 0.22, side: 1, zBias: -0.22, maxLen: 2.7 },
    { startDay: 4.8, attachRatio: 0.30, side: -1, zBias: -0.15, maxLen: 2.4 },
    { startDay: 5.5, attachRatio: 0.39, side: 1, zBias: 0.24, maxLen: 2.2 },
    { startDay: 6.4, attachRatio: 0.48, side: -1, zBias: 0.12, maxLen: 1.9 },
    { startDay: 7.3, attachRatio: 0.57, side: 1, zBias: -0.18, maxLen: 1.65 },
    { startDay: 8.4, attachRatio: 0.66, side: -1, zBias: 0.08, maxLen: 1.35 },
  ];

  constructor() {
    const radiclePoints: THREE.Vector3[] = [];
    const radicleRadii: number[] = [];
    for (let i = 0; i <= RADICLE_SEGMENTS; i++) {
      radiclePoints.push(new THREE.Vector3());
      radicleRadii.push(0);
    }

    const hypocotylPoints: THREE.Vector3[] = [];
    const hypocotylRadii: number[] = [];
    for (let i = 0; i <= HYPOCOTYL_SEGMENTS; i++) {
      hypocotylPoints.push(new THREE.Vector3());
      hypocotylRadii.push(0);
    }

    const lateralRoots: LateralRootSample[] = [];
    for (let l = 0; l < LATERAL_ROOT_COUNT; l++) {
      const pts: THREE.Vector3[] = [];
      const nrms: THREE.Vector3[] = [];
      for (let s = 0; s <= LATERAL_SEGMENTS; s++) {
        pts.push(new THREE.Vector3());
        nrms.push(new THREE.Vector3());
      }
      lateralRoots.push({
        active: false,
        attachT: 0,
        length: 0,
        baseRadius: 0.04,
        points: pts,
        normals: nrms,
      });
    }

    this.state = {
      day: 0,
      imbibition: 0,
      testaSplit: 0,
      testaShed: 0,
      radicleLength: 0,
      radiclePoints,
      radicleRadii,
      hypocotylPoints,
      hypocotylRadii,
      hypocotylHookAngle: 0,
      cotyledonPos: new THREE.Vector3(),
      cotyledonDir: new THREE.Vector3(0, 1, 0),
      cotyledonOpen: 0,
      cotyledonGreen: 0,
      cotyledonShrink: 0,
      epicotylTop: new THREE.Vector3(),
      epicotylMid: new THREE.Vector3(),
      leafGrowth: 0,
      leafPhototropicYaw: 0,
      soilHeave: 0,
      lateralRoots,
      rootHairZoneStart: 0,
      rootHairZoneEnd: 0,
    };
  }

  public reset(tiltRad = 0): void {
    this.currentTiltRad = tiltRad;
    this.keyframes = [{ day: 0, tiltRad }];
  }

  /**
   * Records a vessel tilt change at the current biological day so future root/shoot growth
   * bends relative to the new gravity vector while older segments stay anchored in soil.
   */
  public recordTilt(day: number, tiltRad: number): void {
    if (Math.abs(tiltRad - this.currentTiltRad) < 0.0005) return;
    this.currentTiltRad = tiltRad;

    // Remove any future keyframes beyond the current day (since user redirected growth from here)
    while (
      this.keyframes.length > 1 &&
      this.keyframes[this.keyframes.length - 1].day >= day - 0.02
    ) {
      this.keyframes.pop();
    }
    this.keyframes.push({ day: Math.max(0, day), tiltRad });
  }

  private getTiltAtDay(d: number): number {
    let tilt = this.keyframes[0].tiltRad;
    for (let i = 1; i < this.keyframes.length; i++) {
      if (this.keyframes[i].day <= d) {
        tilt = this.keyframes[i].tiltRad;
      } else {
        break;
      }
    }
    return tilt;
  }

  /**
   * Computes full morphological state for a given biological day (0..12),
   * illustrative moisture (0..1), and illustrative light intensity (0..1).
   */
  public solve(
    day: number,
    vesselTiltRad: number,
    moisture: number,
    lightIntensity: number,
  ): PlantMorphState {
    const s = this.state;
    s.day = day;

    // Seed hydration & coat rupture
    const moistureBoost = 0.72 + 0.32 * moisture;
    s.imbibition = smoothstep(0.0, 1.35, day) * (0.65 + 0.35 * moistureBoost);
    s.testaSplit = smoothstep(1.25, 2.35, day);
    s.testaShed = smoothstep(5.5, 7.6, day);

    // 1. RADICLE (Primary Root) — emerges ~Day 1.5, reaches ~6.5 cm by Day 12
    const radGrowth = smoothstep(1.45, 11.4, day);
    const radCurve = Math.pow(radGrowth, 0.82);
    s.radicleLength = radCurve * 6.55;

    const radStart = s.radiclePoints[0];
    radStart.set(
      SEED_LOCAL_POS.x - 0.28,
      SEED_LOCAL_POS.y - 0.16,
      SEED_LOCAL_POS.z + 0.02,
    );

    // Initial emergence direction from micropyle (down-left-slightly forward)
    this._dir.set(-0.42, -0.88, 0.08).normalize();

    const segLen = s.radicleLength / RADICLE_SEGMENTS;
    for (let i = 0; i <= RADICLE_SEGMENTS; i++) {
      const t = i / RADICLE_SEGMENTS;
      // Taper: thicker at hypocotyl collar, tapering toward fine root cap apex
      const baseR = 0.095 * Math.min(1, 0.3 + radGrowth * 1.6);
      let r = baseR * (1 - 0.62 * Math.pow(t, 0.9));
      // Slight swelling right before conical root cap tip
      if (t > 0.93) {
        const capT = (t - 0.93) / 0.07;
        r *= 1 - capT * 0.78;
      }
      s.radicleRadii[i] = Math.max(0.008, r);

      if (i === 0) continue;

      const birthDay = 1.45 + t * Math.max(0.01, day - 1.45);
      const tiltAtBirth = this.getTiltAtDay(birthDay);

      // World gravity (0, -1, 0) transformed into vessel-local space rotated by tiltZ
      this._gravLocal.set(-Math.sin(tiltAtBirth), -Math.cos(tiltAtBirth), 0);

      // Natural slight soil-grain deflection wiggle (deterministic, non-symmetric)
      const wiggleX = Math.sin(t * 14.5 + 0.7) * 0.07 + Math.cos(t * 27.0) * 0.03;
      const wiggleZ = Math.cos(t * 11.2 + 1.4) * 0.045;
      this._target
        .copy(this._gravLocal)
        .addScaledVector(this._sideVec.set(wiggleX, 0, wiggleZ), 1.0)
        .normalize();

      // Gravitropic steering rate: strong enough to clearly bend 90 deg over ~1.4 cm of new growth
      const steer = s.radicleLength > 0.001 ? Math.min(0.45, 0.16 + segLen * 1.45) : 0;
      this._dir.lerp(this._target, steer).normalize();

      const prev = s.radiclePoints[i - 1];
      const curr = s.radiclePoints[i];
      curr.copy(prev).addScaledVector(this._dir, segLen);

      // Keep root softly inside vessel interior bounds
      curr.x = THREE.MathUtils.clamp(curr.x, -VESSEL_WIDTH * 0.43, VESSEL_WIDTH * 0.43);
      curr.y = THREE.MathUtils.clamp(curr.y, -VESSEL_HEIGHT * 0.44, SOIL_SURFACE_Y - 0.15);
      curr.z = THREE.MathUtils.clamp(curr.z, -VESSEL_DEPTH * 0.35, 1.55);
    }

    // Piliferous root hair zone: 0.45 cm behind tip back to ~3.4 cm behind tip (absent near apex!)
    if (s.radicleLength > 0.7) {
      const tipDist = s.radicleLength;
      s.rootHairZoneEnd = Math.max(0, tipDist - 0.42);
      s.rootHairZoneStart = Math.max(0.18, tipDist - 3.6);
    } else {
      s.rootHairZoneStart = 0;
      s.rootHairZoneEnd = 0;
    }

    // 2. LATERAL ROOTS (Acropetal branching along upper primary root)
    for (let l = 0; l < LATERAL_ROOT_COUNT; l++) {
      const spec = this.lateralSpecs[l];
      const lat = s.lateralRoots[l];
      const latGrowth = smoothstep(spec.startDay, spec.startDay + 3.4, day);

      if (latGrowth <= 0.01 || s.radicleLength < 1.2) {
        lat.active = false;
        lat.length = 0;
        continue;
      }

      lat.active = true;
      lat.attachT = spec.attachRatio;
      lat.length = spec.maxLen * Math.pow(latGrowth, 0.85);
      lat.baseRadius = 0.036 * (0.4 + 0.6 * latGrowth);

      // Interpolate attachment position on primary root
      const fIdx = spec.attachRatio * RADICLE_SEGMENTS;
      const idx0 = Math.min(RADICLE_SEGMENTS - 1, Math.floor(fIdx));
      const frac = fIdx - idx0;
      lat.points[0].lerpVectors(s.radiclePoints[idx0], s.radiclePoints[idx0 + 1], frac);

      // Initial outward lateral angle (~65° from vertical)
      this._latDir.set(spec.side * 0.88, -0.35, spec.zBias).normalize();
      const lSegLen = lat.length / LATERAL_SEGMENTS;

      for (let k = 1; k <= LATERAL_SEGMENTS; k++) {
        const lt = k / LATERAL_SEGMENTS;
        const birthDay = spec.startDay + lt * Math.max(0.05, day - spec.startDay);
        const tiltAtBirth = this.getTiltAtDay(birthDay);
        this._gravLocal.set(-Math.sin(tiltAtBirth), -Math.cos(tiltAtBirth), 0);

        // Plagiogravitropism: lateral roots seek ~45° below horizontal rather than straight down
        this._target
          .set(
            this._gravLocal.x * 0.72 + spec.side * 0.55,
            this._gravLocal.y * 0.72 - 0.15,
            spec.zBias * 0.35 + Math.sin(lt * 9.0 + l) * 0.08,
          )
          .normalize();

        this._latDir.lerp(this._target, 0.16).normalize();
        lat.points[k].copy(lat.points[k - 1]).addScaledVector(this._latDir, lSegLen);
        lat.points[k].x = THREE.MathUtils.clamp(lat.points[k].x, -VESSEL_WIDTH * 0.44, VESSEL_WIDTH * 0.44);
        lat.points[k].y = THREE.MathUtils.clamp(lat.points[k].y, -VESSEL_HEIGHT * 0.44, SOIL_SURFACE_Y - 0.15);
        lat.points[k].z = THREE.MathUtils.clamp(lat.points[k].z, 1.05, 1.62);
      }
    }

    // 3. HYPOCOTYL (Embryonic Stem & Protective Hook -> Epigeal Emergence)
    // Grows from Day 2.7 to Day 9.0; hook forms strongly Day 3.2-5.4, straightens Day 5.4-7.6
    const hypoGrow = smoothstep(2.65, 8.6, day);
    const totalHypoLen = hypoGrow * 5.8; // cm total stalk length

    // Hook angle: 0 before emergence, arches up to ~155° (2.65 rad) while plowing soil, then uncurls
    const hookBuild = smoothstep(2.7, 4.3, day);
    const uncurlFactor = smoothstep(5.35, 7.65, day) * (0.35 + 0.65 * lightIntensity);
    s.hypocotylHookAngle = hookBuild * (1 - uncurlFactor) * 2.55;

    // Soil mound heave when the arch pushes through the surface (Day 4.6 - 7.5)
    s.soilHeave = smoothstep(4.5, 5.5, day) * (1 - 0.35 * smoothstep(7.0, 10.0, day));

    // Shoot negative gravitropism & positive phototropism (window is on -X, +Z side)
    this._upLocal.set(Math.sin(vesselTiltRad), Math.cos(vesselTiltRad), 0);
    // Window light pulls emergent stem gently toward -X (left window)
    const photoPull = lightIntensity * 0.28 * smoothstep(5.4, 9.5, day);
    this._lightLocal.set(
      this._upLocal.x - photoPull * Math.cos(vesselTiltRad),
      this._upLocal.y + photoPull * Math.sin(vesselTiltRad),
      0.08 * photoPull,
    ).normalize();

    const hypoStart = s.hypocotylPoints[0];
    hypoStart.copy(radStart);

    // Build hypocotyl path: bottom 72% rises upward against gravity/light; top 28% forms the hook bend
    const hSegLen = totalHypoLen / HYPOCOTYL_SEGMENTS;
    this._dir.set(0.1, 0.99, 0.0).normalize();

    for (let i = 0; i <= HYPOCOTYL_SEGMENTS; i++) {
      const t = i / HYPOCOTYL_SEGMENTS;
      const stemR = (0.115 - 0.028 * t) * Math.min(1, 0.35 + hypoGrow * 1.4);
      s.hypocotylRadii[i] = Math.max(0.015, stemR);

      if (i === 0) continue;

      const birthDay = 2.65 + t * Math.max(0.01, day - 2.65);
      const tiltAtBirth = this.getTiltAtDay(birthDay);
      this._upLocal.set(Math.sin(tiltAtBirth), Math.cos(tiltAtBirth), 0);

      // Above soil surface, phototropism curves shoot toward left window (-X world)
      const worldYApprox = s.hypocotylPoints[i - 1].y;
      const aboveSoil = smoothstep(SOIL_SURFACE_Y - 0.3, SOIL_SURFACE_Y + 0.8, worldYApprox);
      this._target
        .copy(this._upLocal)
        .lerp(this._lightLocal, aboveSoil * 0.85)
        .normalize();

      // Hook curvature concentrates in upper 34% of hypocotyl
      if (t > 0.62 && s.hypocotylHookAngle > 0.01) {
        const hookT = (t - 0.62) / 0.38;
        const bendAngle = s.hypocotylHookAngle * Math.sin(hookT * Math.PI * 0.85);
        // Curve forward-right/downward so cotyledons trail safely behind the arch
        const cosB = Math.cos(bendAngle);
        const sinB = Math.sin(bendAngle);
        const tx = this._target.x * cosB + this._target.y * sinB;
        const ty = -this._target.x * sinB + this._target.y * cosB;
        this._target.set(tx, ty, this._target.z).normalize();
      }

      this._dir.lerp(this._target, 0.24).normalize();
      s.hypocotylPoints[i].copy(s.hypocotylPoints[i - 1]).addScaledVector(this._dir, hSegLen);
    }

    // Cotyledons sit at the tip of the hypocotyl!
    // Before Day 2.7 (before hypocotyl lifts them), keep cotyledons centered at SEED_LOCAL_POS
    const liftBlend = smoothstep(2.65, 3.6, day);
    const tipPos = s.hypocotylPoints[HYPOCOTYL_SEGMENTS];
    s.cotyledonPos.lerpVectors(SEED_LOCAL_POS, tipPos, liftBlend);
    s.cotyledonDir.copy(this._dir);

    // Cotyledon unfolding & greening
    s.cotyledonOpen = smoothstep(5.75, 8.0, day);
    s.cotyledonGreen = smoothstep(5.4, 8.2, day) * (0.25 + 0.75 * lightIntensity);
    s.cotyledonShrink = smoothstep(8.8, 12.0, day);

    // 4. EPICOTYL & PRIMARY LEAVES (Day 7.2 - 12.0)
    const epiGrow = smoothstep(7.1, 11.4, day);
    const epiLen = epiGrow * 2.15;
    s.epicotylMid.copy(s.cotyledonPos).addScaledVector(this._lightLocal, epiLen * 0.48);
    s.epicotylTop.copy(s.cotyledonPos).addScaledVector(this._lightLocal, epiLen);
    s.leafGrowth = smoothstep(7.4, 11.8, day);
    s.leafPhototropicYaw = lightIntensity * 0.32;

    return s;
  }
}
