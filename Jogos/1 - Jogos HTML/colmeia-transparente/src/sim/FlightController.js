/**
 * FlightController.js — Inertial 3D bee flight & comb locomotion physics.
 * Implements acceleration, drag, banking roll on turns, hovering, wind drift,
 * turbulence, spatial-hash neighbor separation, obstacle avoidance, and
 * smooth takeoff/landing transitions.
 */
import { SIM_CONFIG } from '../core/Config.js';

const OBSTACLES = [
  // Hive wooden box (bees must route around it to reach the entry at z=+0.66)
  { x: -1.8, y: 1.35, z: 0.0, rx: 1.35, ry: 1.15, rz: 0.62 },
  // Observation lab table
  { x: -4.8, y: 0.55, z: 1.8, rx: 1.1, ry: 0.6, rz: 0.7 },
];

export class FlightController {
  stepAgent(agent, targetPos, mode, state, spatialHash, dt, rng) {
    const p = agent.pos;
    const v = agent.vel;

    if (mode === 'comb') {
      // Walking on vertical comb inside the hive (no flight banking)
      const dx = targetPos[0] - p[0];
      const dy = targetPos[1] - p[1];
      const dz = targetPos[2] - p[2];
      const dist = Math.hypot(dx, dy, dz);
      const speed = agent.role === 'queen' ? 0.22 : 0.36;
      if (dist > 0.015) {
        const k = Math.min(1, (speed * dt) / dist);
        p[0] += dx * k;
        p[1] += dy * k;
        p[2] += dz * k;
        agent.yaw = Math.atan2(dx, dz);
      } else if (agent.phase === 'waggle_dance') {
        // Figure-8 waggle vibration on comb
        const w = state.time * 18 + agent.id;
        p[0] += Math.sin(w) * 0.004;
        p[1] += Math.cos(w * 0.5) * 0.003;
        agent.yaw = (agent.danceAngle || 0) + Math.sin(w) * 0.28;
      }
      v[0] = v[1] = v[2] = 0;
      agent.roll *= 0.85;
      agent.pitch *= 0.85;
      return dist;
    }

    // Flight mode
    const dx = targetPos[0] - p[0];
    const dy = targetPos[1] - p[1];
    const dz = targetPos[2] - p[2];
    const dist = Math.hypot(dx, dy, dz);

    const maxSpeed = mode === 'hover' ? 0.55 : (agent.role === 'scout' ? 2.35 : 1.95);
    const accel = mode === 'hover' ? 3.2 : 5.6;

    // Desired velocity with smooth arrival deceleration
    const slowRadius = 0.65;
    const desiredSpeed = dist < slowRadius ? maxSpeed * (dist / slowRadius) : maxSpeed;
    let desX = dist > 1e-4 ? (dx / dist) * desiredSpeed : 0;
    let desY = dist > 1e-4 ? (dy / dist) * desiredSpeed : 0;
    let desZ = dist > 1e-4 ? (dz / dist) * desiredSpeed : 0;

    // Cruise altitude arc when flying between hive and garden
    if (mode === 'cruise' && dist > 0.9) {
      const minCruiseY = 0.95 + (agent.id % 5) * 0.12;
      if (p[1] < minCruiseY) desY += (minCruiseY - p[1]) * 1.4;
    }

    // Hovering organic oscillation
    const hPhase = state.time * 3.1 + agent.id * 1.7;
    desX += Math.sin(hPhase * 1.1) * 0.07;
    desY += Math.sin(hPhase * 1.9) * 0.09;
    desZ += Math.cos(hPhase * 0.9) * 0.07;

    // Wind & turbulence (stronger outdoors)
    const isInside = p[0] < -0.55 && p[2] < 0.55 && p[1] > 0.45 && p[1] < 2.35;
    if (!isInside) {
      const windX = Math.cos(state.windAngle) * state.windSpeed * 0.14;
      const windZ = Math.sin(state.windAngle) * state.windSpeed * 0.14;
      const turb = (rng() - 0.5) * state.windSpeed * 0.08;
      desX += windX + turb;
      desZ += windZ + turb;
    }

    // Separation via SpatialHash
    let sepX = 0, sepY = 0, sepZ = 0;
    const neighbors = spatialHash.query(p[0], p[1], p[2], 0.42);
    for (let i = 0; i < neighbors.length; i++) {
      const other = neighbors[i];
      if (other.id === agent.id) continue;
      const ox = p[0] - other.pos[0];
      const oy = p[1] - other.pos[1];
      const oz = p[2] - other.pos[2];
      const d2 = ox * ox + oy * oy + oz * oz;
      if (d2 > 1e-5 && d2 < 0.18) {
        const inv = (0.42 - Math.sqrt(d2)) / Math.sqrt(d2);
        sepX += ox * inv * 1.8;
        sepY += oy * inv * 1.4;
        sepZ += oz * inv * 1.8;
      }
    }

    // Obstacle repulsion (hive walls & workbench, except near entry slot)
    const distToEntry = Math.hypot(p[0] - SIM_CONFIG.hiveEntry[0], p[1] - SIM_CONFIG.hiveEntry[1], p[2] - SIM_CONFIG.hiveEntry[2]);
    if (!isInside && distToEntry > 0.45) {
      for (const ob of OBSTACLES) {
        const ox = (p[0] - ob.x) / ob.rx;
        const oy = (p[1] - ob.y) / ob.ry;
        const oz = (p[2] - ob.z) / ob.rz;
        const m2 = ox * ox + oy * oy + oz * oz;
        if (m2 < 1.15 && m2 > 1e-4) {
          const push = (1.15 - m2) * 3.5;
          sepX += (ox / Math.sqrt(m2)) * push;
          sepY += Math.max(0.2, oy / Math.sqrt(m2)) * push;
          sepZ += (oz / Math.sqrt(m2)) * push;
        }
      }
    }

    // Integrate velocity with inertia & damping
    v[0] += ((desX + sepX) - v[0]) * Math.min(1, accel * dt);
    v[1] += ((desY + sepY) - v[1]) * Math.min(1, accel * dt);
    v[2] += ((desZ + sepZ) - v[2]) * Math.min(1, accel * dt);

    p[0] += v[0] * dt;
    p[1] = Math.max(0.14, p[1] + v[1] * dt);
    p[2] += v[2] * dt;

    // Smooth orientation + banking roll on turns
    const hSpeed = Math.hypot(v[0], v[2]);
    if (hSpeed > 0.08) {
      const targetYaw = Math.atan2(v[0], v[2]);
      let dyaw = targetYaw - agent.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      agent.yaw += dyaw * Math.min(1, 9 * dt);
      const targetRoll = Math.max(-0.55, Math.min(0.55, -dyaw * 0.9));
      agent.roll += (targetRoll - agent.roll) * Math.min(1, 8 * dt);
    } else {
      agent.roll *= 0.9;
    }
    const targetPitch = Math.max(-0.4, Math.min(0.4, -v[1] * 0.35 + hSpeed * 0.1));
    agent.pitch += (targetPitch - agent.pitch) * Math.min(1, 8 * dt);

    return dist;
  }
}
