import { CONFIG, MASSES, FILLINGS } from '../core/Config.js';
import { clamp } from '../core/Utils.js';

export function createFoodPhysics() {
  const fallingBodies = new Map();

  function computeStackMetrics(cake) {
    if (!cake.layers.length) {
      return {
        totalMass: 0,
        centerOfMass: { x: 0, y: 0, z: 0 },
        tiltAngle: 0,
        stability: 1,
        compressedFillings: [],
      };
    }

    let totalMass = 0;
    let sumX = 0;
    let sumY = 0;
    let sumZ = 0;
    let y = 0;

    // Precompute mass above each filling to simulate soft compression
    const layerMasses = cake.layers.map((l) => {
      const mSpec = MASSES[l.m] || MASSES.Baunilha;
      return mSpec.density * (l.h / 0.35) * (l.scale ?? 1) ** 2;
    });

    const compressedFillings = [];
    for (let i = 0; i < cake.layers.length; i++) {
      const l = cake.layers[i];
      const mass = layerMasses[i];
      const ox = l.offsetX || 0;
      const oz = l.offsetZ || 0;

      sumX += ox * mass;
      sumY += (y + l.h * 0.5) * mass;
      sumZ += oz * mass;
      totalMass += mass;
      y += l.h;

      if (l.f) {
        let massAbove = 0;
        for (let j = i + 1; j < cake.layers.length; j++) massAbove += layerMasses[j];
        const fSpec = FILLINGS[l.f] || FILLINGS.Morango;
        const compression = clamp((massAbove * 0.065) / fSpec.viscosity, 0, 0.42);
        const effH = CONFIG.fillingHeight * (1 - compression);
        const bulge = 1 + compression * 0.14;
        compressedFillings.push({ index: i, height: effH, bulge, compression });
        y += effH;
      } else {
        compressedFillings.push({ index: i, height: 0, bulge: 1, compression: 0 });
      }
    }

    const comX = sumX / Math.max(0.01, totalMass);
    const comZ = sumZ / Math.max(0.01, totalMass);
    const comY = sumY / Math.max(0.01, totalMass);
    const radialOffset = Math.hypot(comX, comZ);
    const tiltAngle = Math.atan2(radialOffset, Math.max(0.25, comY));
    const stability = clamp(1 - radialOffset / (CONFIG.radius * 0.45), 0.1, 1);

    return {
      totalMass: +totalMass.toFixed(2),
      centerOfMass: { x: comX, y: comY, z: comZ },
      tiltAngle,
      stability,
      compressedFillings,
    };
  }

  function stepFixed(dt, floorHeight) {
    for (const [id, body] of fallingBodies) {
      body.vy -= CONFIG.particleGravity * dt;
      body.vy *= 1 - (body.damping ?? 0.02) * dt;
      body.y += body.vy * dt;
      if (body.y <= floorHeight) {
        body.y = floorHeight;
        if ((body.rebounds ?? 0) < (body.maxRebounds ?? 1) && body.vy < -4.5) {
          body.vy *= -(body.restitution ?? 0.22);
          body.rebounds = (body.rebounds ?? 0) + 1;
        } else {
          fallingBodies.delete(id);
        }
      }
    }
  }

  function addFalling(id, y, opts = {}) {
    fallingBodies.set(id, {
      y,
      vy: opts.vy ?? 0,
      restitution: opts.restitution ?? 0.22,
      damping: opts.damping ?? 0.02,
      rebounds: 0,
      maxRebounds: opts.maxRebounds ?? 1,
    });
  }

  return {
    fallingBodies,
    computeStackMetrics,
    stepFixed,
    addFalling,
  };
}
