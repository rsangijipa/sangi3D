/**
 * Approximate cantilever spring-damper physics for flexible bamboo stalks,
 * traveling wind gust wave propagation, and spatial-hash stalk-to-stalk collision solver.
 */

export interface BambooStalkState {
  id: number;
  x: number;
  y: number;
  z: number;
  height: number;
  radius: number;
  stiffness: number;
  damping: number;
  leanX: number; // natural rest curvature
  leanZ: number;
  bendX: number; // current tip horizontal displacement (meters)
  bendZ: number;
  velX: number;
  velZ: number;
  phase: number;
  lastCollisionTime: number;
}

export interface StalkCollisionEvent {
  x: number;
  y: number;
  z: number;
  intensity: number;
  pitchFactor: number;
}

export interface GustWave {
  originX: number;
  originZ: number;
  dirX: number;
  dirZ: number;
  speed: number;
  wavelength: number;
  strength: number;
  age: number;
  maxAge: number;
}

export interface BrushImpulse {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  radius: number;
  strength: number;
}

const FIXED_DT = 1 / 60;
const CELL_SIZE = 2.6;

export class BambooPhysics {
  public stalks: BambooStalkState[] = [];
  public gusts: GustWave[] = [];
  public windDirX = 0.84;
  public windDirZ = 0.54;
  public windStrength = 0.38;
  public reducedMotion = false;
  public currentWindEnergy = 0.25;

  private accumulator = 0;
  private simTime = 0;
  private grid = new Map<number, number[]>();
  private cellKeys: number[] = [];
  private collisionOut: StalkCollisionEvent[] = [];
  private pendingImpulses: BrushImpulse[] = [];

  public addStalk(
    x: number,
    y: number,
    z: number,
    height: number,
    radius: number,
    leanX: number,
    leanZ: number,
    phase: number
  ): number {
    const id = this.stalks.length;
    // Taller, thinner stalks are more flexible (lower stiffness)
    const stiffness = Math.max(2.6, 5.8 - (height - 9) * 0.24 + radius * 14);
    const damping = 0.85 + radius * 4.5;
    this.stalks.push({
      id,
      x,
      y,
      z,
      height,
      radius,
      stiffness,
      damping,
      leanX,
      leanZ,
      bendX: leanX,
      bendZ: leanZ,
      velX: 0,
      velZ: 0,
      phase,
      lastCollisionTime: -10,
    });
    return id;
  }

  public rebuildSpatialHash(): void {
    this.grid.clear();
    this.cellKeys.length = 0;
    for (let i = 0; i < this.stalks.length; i++) {
      const s = this.stalks[i];
      const cx = Math.floor(s.x / CELL_SIZE);
      const cz = Math.floor(s.z / CELL_SIZE);
      const key = ((cx + 512) << 12) | (cz + 512);
      let bucket = this.grid.get(key);
      if (!bucket) {
        bucket = [];
        this.grid.set(key, bucket);
        this.cellKeys.push(key);
      }
      bucket.push(i);
    }
  }

  /**
   * Launch a visible traveling wind gust wave across the bamboo grove.
   */
  public triggerGust(
    strength = 1.65,
    originX = -28,
    originZ = -18,
    dirX = this.windDirX,
    dirZ = this.windDirZ
  ): void {
    const len = Math.hypot(dirX, dirZ) || 1;
    this.gusts.push({
      originX,
      originZ,
      dirX: dirX / len,
      dirZ: dirZ / len,
      speed: 7.2 + strength * 2.1,
      wavelength: 10.5,
      strength,
      age: 0,
      maxAge: 9.5,
    });
    if (this.gusts.length > 5) {
      this.gusts.shift();
    }
  }

  /**
   * Queue a localized wind-brush or push impulse (from user pointer drag).
   */
  public applyBrushImpulse(
    x: number,
    z: number,
    dirX: number,
    dirZ: number,
    radius = 4.2,
    strength = 5.5
  ): void {
    this.pendingImpulses.push({ x, z, dirX, dirZ, radius, strength });
  }

  /**
   * Evaluate coherent wind vector at world (x, z) including traveling gust wave fronts.
   */
  public sampleWindAt(x: number, z: number, out: { x: number; z: number }): void {
    const motionScale = this.reducedMotion ? 0.25 : 1.0;
    const base = this.windStrength * motionScale;

    // Ambient sweeping forest breeze waves
    const wave1 = Math.sin(
      (x * this.windDirX + z * this.windDirZ) * 0.16 - this.simTime * (1.25 + base * 1.4)
    );
    const wave2 = Math.cos(
      (x * -this.windDirZ + z * this.windDirX) * 0.23 - this.simTime * 0.85
    );
    const ambientMag = base * (1.1 + 0.55 * wave1 + 0.25 * wave2);

    let wx = this.windDirX * ambientMag + -this.windDirZ * (wave2 * base * 0.35);
    let wz = this.windDirZ * ambientMag + this.windDirX * (wave2 * base * 0.35);

    // Traveling discrete gust fronts
    for (let g = 0; g < this.gusts.length; g++) {
      const gust = this.gusts[g];
      const proj = (x - gust.originX) * gust.dirX + (z - gust.originZ) * gust.dirZ;
      const frontPos = gust.age * gust.speed;
      const distToFront = proj - frontPos;
      const env =
        Math.exp(-Math.pow(distToFront / gust.wavelength, 2)) *
        Math.sin(Math.min(1, gust.age / gust.maxAge) * Math.PI);
      const amp = gust.strength * env * motionScale;
      wx += gust.dirX * amp;
      wz += gust.dirZ * amp;
    }

    out.x = wx;
    out.z = wz;
  }

  /**
   * Advance physics in fixed 1/60s substeps and return any stalk collision clack events.
   */
  public step(
    dt: number,
    playerX: number,
    playerZ: number,
    playerSpeed: number
  ): StalkCollisionEvent[] {
    this.collisionOut.length = 0;
    const safeDt = Math.min(Math.max(dt, 1 / 120), 0.05);
    this.accumulator += safeDt;

    // Slowly rotate wind direction organically
    const windAngle = 0.56 + Math.sin(this.simTime * 0.09) * 0.32;
    this.windDirX = Math.cos(windAngle);
    this.windDirZ = Math.sin(windAngle);

    // Periodically spawn natural forest gusts proportional to windStrength
    if (!this.reducedMotion && this.gusts.length < 2 && this.windStrength > 0.3) {
      const chance = (this.windStrength - 0.2) * safeDt * 0.32;
      if (Math.random() < chance) {
        this.triggerGust(
          0.9 + this.windStrength * 1.4,
          -this.windDirX * 30,
          -this.windDirZ * 30,
          this.windDirX,
          this.windDirZ
        );
      }
    }

    let substeps = 0;
    const windTmp = { x: 0, z: 0 };

    while (this.accumulator >= FIXED_DT && substeps < 3) {
      this.accumulator -= FIXED_DT;
      this.simTime += FIXED_DT;
      substeps++;

      // Advance active gusts
      for (let g = this.gusts.length - 1; g >= 0; g--) {
        this.gusts[g].age += FIXED_DT;
        if (this.gusts[g].age >= this.gusts[g].maxAge) {
          this.gusts.splice(g, 1);
        }
      }

      let energyAccum = 0;

      // 1. Integrate cantilever spring-damper forces per stalk
      for (let i = 0; i < this.stalks.length; i++) {
        const s = this.stalks[i];
        this.sampleWindAt(s.x, s.z, windTmp);

        // Local high-frequency flutter
        const flutter =
          Math.sin(this.simTime * 2.7 + s.phase) * 0.14 * this.windStrength;
        const flex = (s.height / 13.0) * (s.height / 13.0);

        let fx = (windTmp.x + flutter) * 2.25 * flex;
        let fz = (windTmp.z + flutter * 0.6) * 2.25 * flex;

        // Player body brushing past nearby stalks
        const pdx = s.x - playerX;
        const pdz = s.z - playerZ;
        const pDistSq = pdx * pdx + pdz * pdz;
        if (pDistSq < 2.25 && pDistSq > 0.0001) {
          const pDist = Math.sqrt(pDistSq);
          const push = (1.5 - pDist) * (4.5 + playerSpeed * 3.0);
          fx += (pdx / pDist) * push;
          fz += (pdz / pDist) * push;
        }

        // User brush-wind impulses
        for (let b = 0; b < this.pendingImpulses.length; b++) {
          const imp = this.pendingImpulses[b];
          const bdx = s.x - imp.x;
          const bdz = s.z - imp.z;
          const bDistSq = bdx * bdx + bdz * bdz;
          if (bDistSq < imp.radius * imp.radius) {
            const falloff = 1 - Math.sqrt(bDistSq) / imp.radius;
            fx += imp.dirX * imp.strength * falloff * 5.2;
            fz += imp.dirZ * imp.strength * falloff * 5.2;
          }
        }

        // Restoring spring toward natural rest lean + aerodynamic damping
        const ax = fx - s.stiffness * (s.bendX - s.leanX) - s.damping * s.velX;
        const az = fz - s.stiffness * (s.bendZ - s.leanZ) - s.damping * s.velZ;

        s.velX += ax * FIXED_DT;
        s.velZ += az * FIXED_DT;
        s.bendX += s.velX * FIXED_DT;
        s.bendZ += s.velZ * FIXED_DT;

        // Clamp max realistic flex (~2.4m tip bend)
        const bendMag = Math.hypot(s.bendX, s.bendZ);
        if (bendMag > 2.45) {
          const sc = 2.45 / bendMag;
          s.bendX *= sc;
          s.bendZ *= sc;
          s.velX *= 0.6;
          s.velZ *= 0.6;
        }

        energyAccum += Math.hypot(s.velX, s.velZ);
      }

      this.pendingImpulses.length = 0;

      // 2. Spatial-hash stalk-to-stalk collisions at upper mid-span (y ~ 0.68 * height)
      for (let k = 0; k < this.cellKeys.length; k++) {
        const key = this.cellKeys[k];
        const bucket = this.grid.get(key);
        if (!bucket) continue;

        const baseCx = (key >> 12) - 512;
        const baseCz = (key & 0xfff) - 512;

        // Check pairs inside bucket and against +X, +Z, +X+Z, -X+Z neighbor cells
        const neighborOffsets = [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
          [-1, 1],
        ];

        for (let n = 0; n < neighborOffsets.length; n++) {
          const nKey =
            ((baseCx + neighborOffsets[n][0] + 512) << 12) |
            (baseCz + neighborOffsets[n][1] + 512);
          const otherBucket = this.grid.get(nKey);
          if (!otherBucket) continue;
          const sameCell = n === 0;

          for (let i = 0; i < bucket.length; i++) {
            const idxA = bucket[i];
            const a = this.stalks[idxA];
            // Upper mid-span position where stalks knock together
            const ax = a.x + a.bendX * 0.56;
            const az = a.z + a.bendZ * 0.56;

            const startJ = sameCell ? i + 1 : 0;
            for (let j = startJ; j < otherBucket.length; j++) {
              const idxB = otherBucket[j];
              const b = this.stalks[idxB];
              const bx = b.x + b.bendX * 0.56;
              const bz = b.z + b.bendZ * 0.56;

              const dx = bx - ax;
              const dz = bz - az;
              const minSep = (a.radius + b.radius) * 5.2 + 0.14;
              const distSq = dx * dx + dz * dz;

              if (distSq < minSep * minSep && distSq > 0.00001) {
                const dist = Math.sqrt(distSq);
                const nx = dx / dist;
                const nz = dz / dist;
                const overlap = minSep - dist;

                // Relative velocity along contact normal
                const rvx = (b.velX - a.velX) * 0.56;
                const rvz = (b.velZ - a.velZ) * 0.56;
                const relVel = rvx * nx + rvz * nz;

                // Separate overlap gently
                const sep = overlap * 0.48;
                a.bendX -= nx * sep;
                a.bendZ -= nz * sep;
                b.bendX += nx * sep;
                b.bendZ += nz * sep;

                if (relVel < -0.14) {
                  // Elastic hollow bamboo knock impulse
                  const restitution = 0.62;
                  const imp = -(1 + restitution) * relVel * 0.55;
                  a.velX -= nx * imp;
                  a.velZ -= nz * imp;
                  b.velX += nx * imp;
                  b.velZ += nz * imp;

                  const impactSpeed = Math.abs(relVel);
                  if (
                    impactSpeed > 0.36 &&
                    this.simTime - a.lastCollisionTime > 0.38 &&
                    this.collisionOut.length < 4
                  ) {
                    a.lastCollisionTime = this.simTime;
                    b.lastCollisionTime = this.simTime;
                    this.collisionOut.push({
                      x: (ax + bx) * 0.5,
                      y: Math.min(a.height, b.height) * 0.55,
                      z: (az + bz) * 0.5,
                      intensity: Math.min(1, (impactSpeed - 0.25) / 2.2),
                      pitchFactor: 0.72 + (0.08 / Math.max(0.035, (a.radius + b.radius) * 0.5)) * 0.35,
                    });
                  }
                }
              }
            }
          }
        }
      }

      if (this.stalks.length > 0) {
        const avgVel = energyAccum / this.stalks.length;
        this.currentWindEnergy = this.currentWindEnergy * 0.92 + Math.min(1.5, avgVel * 0.55 + this.windStrength * 0.55) * 0.08;
      }
    }

    return this.collisionOut;
  }
}
