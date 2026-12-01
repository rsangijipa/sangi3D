import {
  getStyleInfo,
  PINWHEEL_SIZES,
  PinwheelSize,
  PinwheelStyle,
  WindState,
} from '../types/meadow';

export interface LocalGust {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  strength: number;
  radius: number;
  age: number;
  maxAge: number;
}

export interface PinwheelPhysicsState {
  id: string;
  x: number;
  z: number;
  style: PinwheelStyle;
  size: PinwheelSize;
  /** Current yaw angle (radians) that the pinwheel faces into */
  heading: number;
  yawVelocity: number;
  /** Rotor angular velocity in rad/s */
  angularVelocity: number;
  /** Rotor angle in radians */
  rotorAngle: number;
  /** Secondary counter-rotating angle for 'double' style */
  backRotorAngle: number;
  /** Stem bend deflection in world X and Z */
  bendX: number;
  bendZ: number;
  bendVelX: number;
  bendVelZ: number;
  /** Spring pop-in scale animation when newly planted (0..1+) */
  popScale: number;
  popVel: number;
  /** Subtle per-pinwheel flutter phase */
  phase: number;
  /** Cooldown timer for melodic wind chimes */
  chimeCooldown: number;
}

export interface SampledWind {
  vx: number;
  vz: number;
  speed: number;
  angle: number;
  gustFactor: number;
}

/** Shortest signed angle difference in [-PI, PI] */
export function shortestAngleDiff(from: number, to: number): number {
  let diff = (to - from + Math.PI) % (Math.PI * 2);
  if (diff < 0) diff += Math.PI * 2;
  return diff - Math.PI;
}

export class WindSimulation {
  public gusts: LocalGust[] = [];

  public addGust(
    x: number,
    z: number,
    dirX: number,
    dirZ: number,
    strength = 11.5,
    radius = 5.4,
  ): void {
    const len = Math.hypot(dirX, dirZ) || 1;
    this.gusts.push({
      x,
      z,
      dirX: dirX / len,
      dirZ: dirZ / len,
      strength,
      radius,
      age: 0,
      maxAge: 1.85,
    });
    if (this.gusts.length > 16) {
      this.gusts.shift();
    }
  }

  public stepGusts(dt: number, globalWind: WindState): void {
    const gCos = Math.cos(globalWind.direction);
    const gSin = Math.sin(globalWind.direction);
    const travelSpeed = 3.2 + globalWind.speed * 0.45;

    for (let i = this.gusts.length - 1; i >= 0; i--) {
      const g = this.gusts[i];
      g.age += dt;
      // Gust travels downwind slightly and expands gently
      g.x += (g.dirX * 0.7 + gCos * 0.3) * travelSpeed * dt;
      g.z += (g.dirZ * 0.7 + gSin * 0.3) * travelSpeed * dt;
      g.radius += dt * 1.4;
      if (g.age >= g.maxAge) {
        this.gusts.splice(i, 1);
      }
    }
  }

  /** Sample local wind vector at (x, z, time), combining global flow, traveling waves, and user gusts */
  public sampleWindAt(
    x: number,
    z: number,
    time: number,
    globalWind: WindState,
    reduceMotion: boolean,
    out: SampledWind,
  ): SampledWind {
    const cosD = Math.cos(globalWind.direction);
    const sinD = Math.sin(globalWind.direction);

    // Coordinate along wind axis for coherent traveling breeze waves across the meadow
    const along = x * cosD + z * sinD;
    const across = -x * sinD + z * cosD;

    const motionScale = reduceMotion ? 0.35 : 1.0;
    const wave1 = Math.sin(along * 0.24 - time * (1.2 + globalWind.speed * 0.24) + across * 0.08);
    const wave2 = Math.cos(along * 0.13 - time * 0.75 - across * 0.17);
    const gustWave = (wave1 * 0.6 + wave2 * 0.4) * globalWind.gustiness * motionScale;

    // Slight natural lateral swirl
    const angleJitter =
      Math.sin(across * 0.2 - time * 0.9 + along * 0.09) *
      0.16 *
      globalWind.gustiness *
      motionScale;

    const localSpeed = Math.max(0, globalWind.speed * (1 + gustWave * 0.38));
    let vx = Math.cos(globalWind.direction + angleJitter) * localSpeed;
    let vz = Math.sin(globalWind.direction + angleJitter) * localSpeed;
    let gustFactor = Math.max(0, gustWave);

    // Add interactive user gusts
    for (let i = 0; i < this.gusts.length; i++) {
      const g = this.gusts[i];
      const dx = x - g.x;
      const dz = z - g.z;
      const dist2 = dx * dx + dz * dz;
      const r2 = g.radius * g.radius;
      if (dist2 < r2) {
        const lifeT = g.age / g.maxAge;
        const envelope = Math.sin(Math.min(1, lifeT) * Math.PI) * (1 - lifeT * 0.35);
        const spatial = Math.pow(1 - dist2 / r2, 1.5);
        const mag = g.strength * envelope * spatial;
        vx += g.dirX * mag;
        vz += g.dirZ * mag;
        gustFactor += spatial * envelope * 1.4;
      }
    }

    const speed = Math.hypot(vx, vz);
    const angle = speed > 0.05 ? Math.atan2(vz, vx) : globalWind.direction;

    out.vx = vx;
    out.vz = vz;
    out.speed = speed;
    out.angle = angle;
    out.gustFactor = gustFactor;
    return out;
  }

  /** Step a single pinwheel's simplified aerodynamics, yaw weathervaning, and elastic stem bending */
  public stepPinwheel(
    p: PinwheelPhysicsState,
    dt: number,
    time: number,
    globalWind: WindState,
    reduceMotion: boolean,
    windOut: SampledWind,
    onHighSpeedChime?: (p: PinwheelPhysicsState) => void,
  ): void {
    const safeDt = Math.min(Math.max(dt, 1 / 120), 0.05);
    const sizeSpec = PINWHEEL_SIZES[p.size];
    const styleInfo = getStyleInfo(p.style);
    const wind = this.sampleWindAt(p.x, p.z, time, globalWind, reduceMotion, windOut);

    // 1. Weathervane yaw alignment (pinwheel nose turns smoothly to face into the oncoming wind)
    // Oncoming wind vector comes FROM (wind.angle + PI), and rotor faces local +Z
    // We orient yawGroup so local +Z points against wind or along wind consistently
    const targetHeading = wind.angle;
    const yawErr = shortestAngleDiff(p.heading, targetHeading);
    const windAlignAuthority = Math.min(1.8, 0.25 + wind.speed * 0.14);
    const yawAccel =
      yawErr * sizeSpec.yawStiffness * windAlignAuthority - p.yawVelocity * 3.1;
    p.yawVelocity += yawAccel * safeDt;
    p.heading += p.yawVelocity * safeDt;

    // 2. Aerodynamic rotor torque & drag
    // Alignment factor: catches maximum wind when aligned with wind flow
    const alignment = Math.max(0.22, Math.cos(yawErr));
    const effectiveWind = wind.speed * alignment;
    const motionMult = reduceMotion ? 0.45 : 1.0;

    const inertia = sizeSpec.inertia * styleInfo.inertiaFactor;
    // Aerodynamic lift torque scales with wind speed and blade area
    const aeroTorque =
      effectiveWind *
      styleInfo.aeroEfficiency *
      (1.35 + sizeSpec.rotorRadius * 1.8) *
      motionMult;

    // Static threshold + viscous bearing friction + quadratic aerodynamic drag
    const staticDrag = 0.28;
    const drag =
      Math.sign(p.angularVelocity) * staticDrag +
      p.angularVelocity * 0.22 +
      p.angularVelocity * Math.abs(p.angularVelocity) * (0.048 * sizeSpec.rotorRadius * 2.8);

    const netTorque = aeroTorque - drag;
    p.angularVelocity += (netTorque / inertia) * safeDt;

    // Prevent slow reverse drift from static friction when wind is near zero
    if (effectiveWind < 0.25 && Math.abs(p.angularVelocity) < 0.18) {
      p.angularVelocity *= Math.max(0, 1 - safeDt * 4.5);
    }
    p.angularVelocity = Math.max(-28, Math.min(28, p.angularVelocity));

    p.rotorAngle += p.angularVelocity * safeDt;
    if (p.style === 'double') {
      p.backRotorAngle -= p.angularVelocity * 0.78 * safeDt;
    }

    // 3. Elastic wooden stem bending under wind load (2nd-order spring-damper)
    const bendScale = sizeSpec.bendFlexibility * 0.016 * (reduceMotion ? 0.35 : 1.0);
    const flutter = Math.sin(time * 3.8 + p.phase) * 0.012 * Math.min(1, wind.speed * 0.12);
    const targetBendX = Math.max(-0.26, Math.min(0.26, wind.vx * bendScale + flutter));
    const targetBendZ = Math.max(-0.26, Math.min(0.26, wind.vz * bendScale - flutter * 0.7));

    const stemStiffness = 28.0;
    const stemDamping = 5.4;
    p.bendVelX += ((targetBendX - p.bendX) * stemStiffness - p.bendVelX * stemDamping) * safeDt;
    p.bendVelZ += ((targetBendZ - p.bendZ) * stemStiffness - p.bendVelZ * stemDamping) * safeDt;
    p.bendX += p.bendVelX * safeDt;
    p.bendZ += p.bendVelZ * safeDt;

    // 4. Plant spring pop-in animation
    if (Math.abs(1 - p.popScale) > 0.001 || Math.abs(p.popVel) > 0.001) {
      p.popVel += ((1 - p.popScale) * 140 - p.popVel * 12.5) * safeDt;
      p.popScale += p.popVel * safeDt;
      if (p.popScale < 0.01) p.popScale = 0.01;
    } else {
      p.popScale = 1;
      p.popVel = 0;
    }

    // 5. Gentle chime trigger during strong wind gusts
    if (p.chimeCooldown > 0) {
      p.chimeCooldown -= safeDt;
    } else if (
      onHighSpeedChime &&
      wind.gustFactor > 0.85 &&
      Math.abs(p.angularVelocity) > 6.5
    ) {
      p.chimeCooldown = 3.2 + Math.random() * 4.5;
      onHighSpeedChime(p);
    }
  }

  /** Impart a joyful tactile spin & stem wobble when the user taps a pinwheel */
  public kickPinwheel(p: PinwheelPhysicsState, windDirection: number, impulse = 10.5): void {
    const sizeSpec = PINWHEEL_SIZES[p.size];
    p.angularVelocity = Math.min(26, p.angularVelocity + impulse / Math.sqrt(sizeSpec.inertia));
    p.bendVelX += Math.cos(windDirection) * 1.45;
    p.bendVelZ += Math.sin(windDirection) * 1.45;
  }
}
