/**
 * Física e aerodinâmica aproximada do voo orgânico de borboletas.
 * Integração semi-implícita independente de framerate, com sustentação, arrasto,
 * turbulência, correntes ascendentes, rajadas, separação e desvio de obstáculos.
 */

import { BED_COORDS } from '../data/species.js';

// Limites internos seguros da estufa (evita atravessar vidros, teto e solo)
export const CONSERVATORY_BOUNDS = {
  minX: -5.4,
  maxX: 5.4,
  minY: 0.38,
  maxY: 4.55,
  minZ: -5.6,
  maxZ: 5.2
};

// Colisores simplificados (canteiros elevados, fonte central, bancadas)
const OBSTACLES = [
  ...BED_COORDS.map((c) => ({ x: c.x, z: c.z, hx: 0.66, hz: 1.15, maxY: 0.78 })),
  { x: 0, z: -4.2, hx: 0.95, hz: 0.95, maxY: 0.85 }, // Fonte / espelho d'água norte
  { x: -4.6, z: -4.8, hx: 0.9, hz: 0.7, maxY: 1.35 }, // Laboratório de observação
  { x: 4.6, z: -4.8, hx: 0.9, hz: 0.7, maxY: 1.45 } // Viveiro de crisálidas
];

export function createFlightBody(x = 0, y = 1.6, z = 0, yaw = 0) {
  return {
    pos: { x, y, z },
    vel: { x: 0, y: 0, z: 0 },
    acc: { x: 0, y: 0, z: 0 },
    yaw,
    pitch: 0,
    roll: 0,
    flapPhase: Math.random() * Math.PI * 2,
    flapAmp: 0.9,
    flapFreq: 10,
    gliding: false,
    glideTimer: 0
  };
}

export function stepFlightPhysics(body, target, options, dt) {
  const stepDt = Math.min(0.05, Math.max(0.001, dt));
  const {
    maxSpeed = 1.4,
    flapHz = 10,
    glideRatio = 0.25,
    windStrength = 0.2,
    turbulence = 0.35,
    neighbors = [],
    selfId = 0,
    time = 0,
    precisionApproach = false
  } = options;

  const dx = target.x - body.pos.x;
  const dy = target.y - body.pos.y;
  const dz = target.z - body.pos.z;
  const dist = Math.hypot(dx, dy, dz) || 0.0001;

  // Desaceleração suave ao aproximar-se de flores/pontos de pouso
  const slowRadius = precisionApproach ? 0.55 : 0.9;
  const desiredSpeed = maxSpeed * Math.min(1, dist / slowRadius);
  const invD = 1 / dist;
  let steerX = dx * invD * desiredSpeed - body.vel.x;
  let steerY = dy * invD * desiredSpeed - body.vel.y;
  let steerZ = dz * invD * desiredSpeed - body.vel.z;

  // Separação suave entre indivíduos para evitar sobreposição
  for (let i = 0; i < neighbors.length; i++) {
    const nb = neighbors[i];
    if (nb.id === selfId || !nb.body) continue;
    const ox = body.pos.x - nb.body.pos.x;
    const oy = body.pos.y - nb.body.pos.y;
    const oz = body.pos.z - nb.body.pos.z;
    const d2 = ox * ox + oy * oy + oz * oz;
    if (d2 > 1e-5 && d2 < 0.38 * 0.38) {
      const d = Math.sqrt(d2);
      const push = (0.38 - d) / 0.38;
      steerX += (ox / d) * push * 2.4;
      steerY += (oy / d) * push * 1.4;
      steerZ += (oz / d) * push * 2.4;
    }
  }

  // Desvio de obstáculos (canteiros, fonte, bancadas)
  for (let i = 0; i < OBSTACLES.length; i++) {
    const ob = OBSTACLES[i];
    if (body.pos.y < ob.maxY + 0.12) {
      const ox = body.pos.x - ob.x;
      const oz = body.pos.z - ob.z;
      if (Math.abs(ox) < ob.hx + 0.25 && Math.abs(oz) < ob.hz + 0.25) {
        steerY += 2.6;
        steerX += (ox >= 0 ? 1 : -1) * 1.1;
        steerZ += (oz >= 0 ? 1 : -1) * 1.1;
      }
    }
  }

  // Corrente ascendente térmica próxima ao centro ensolarado + rajada localizada
  const thermal = Math.max(0, 1 - Math.hypot(body.pos.x, body.pos.z) / 4.2) * 0.16;
  const gustX = Math.sin(time * 0.9 + body.pos.z * 0.6) * windStrength * 0.55;
  const gustZ = Math.cos(time * 0.7 + body.pos.x * 0.5) * windStrength * 0.45;
  const jitterX = Math.sin(time * 4.3 + selfId * 1.7) * turbulence * 0.55;
  const jitterY = Math.cos(time * 5.1 + selfId * 2.3) * turbulence * 0.45;
  const jitterZ = Math.sin(time * 3.7 + selfId * 3.1) * turbulence * 0.55;

  // Alternância entre voo batido e planeio curto quando compatível com a espécie
  body.glideTimer -= stepDt;
  if (body.glideTimer <= 0 && !precisionApproach) {
    const canGlide = glideRatio > 0.08 && Math.hypot(body.vel.x, body.vel.z) > maxSpeed * 0.55 && dy < 0.15;
    if (canGlide && Math.sin(time * 1.9 + selfId) > 1 - glideRatio * 2) {
      body.gliding = true;
      body.glideTimer = 0.35 + glideRatio * 0.75;
    } else {
      body.gliding = false;
      body.glideTimer = 0.45 + Math.random() * 0.5;
    }
  } else if (precisionApproach) {
    body.gliding = false;
  }

  // Arrasto aerodinâmico e sustentação aproximada
  const speed = Math.hypot(body.vel.x, body.vel.y, body.vel.z);
  const dragCoeff = body.gliding ? 0.65 : 1.35;
  const dragX = -body.vel.x * dragCoeff * (0.4 + speed * 0.4);
  const dragY = -body.vel.y * dragCoeff * 1.1;
  const dragZ = -body.vel.z * dragCoeff * (0.4 + speed * 0.4);

  const steerGain = precisionApproach ? 5.6 : 3.2;
  body.acc.x = steerX * steerGain + dragX + gustX + jitterX;
  body.acc.y = steerY * steerGain + dragY + thermal + jitterY + (body.gliding ? -0.18 : 0.04);
  body.acc.z = steerZ * steerGain + dragZ + gustZ + jitterZ;

  // Integração semi-implícita de Euler
  body.vel.x += body.acc.x * stepDt;
  body.vel.y += body.acc.y * stepDt;
  body.vel.z += body.acc.z * stepDt;

  const newSpeed = Math.hypot(body.vel.x, body.vel.y, body.vel.z);
  const cap = maxSpeed * 1.35;
  if (newSpeed > cap) {
    const s = cap / newSpeed;
    body.vel.x *= s;
    body.vel.y *= s;
    body.vel.z *= s;
  }

  body.pos.x += body.vel.x * stepDt;
  body.pos.y += body.vel.y * stepDt;
  body.pos.z += body.vel.z * stepDt;

  // Contenção nos limites da estufa (reflexão suave sem atravessar vidro)
  const roofMaxY = CONSERVATORY_BOUNDS.maxY - Math.abs(body.pos.x) * 0.28;
  if (body.pos.x < CONSERVATORY_BOUNDS.minX) {
    body.pos.x = CONSERVATORY_BOUNDS.minX;
    body.vel.x = Math.abs(body.vel.x) * 0.5;
  } else if (body.pos.x > CONSERVATORY_BOUNDS.maxX) {
    body.pos.x = CONSERVATORY_BOUNDS.maxX;
    body.vel.x = -Math.abs(body.vel.x) * 0.5;
  }
  if (body.pos.z < CONSERVATORY_BOUNDS.minZ) {
    body.pos.z = CONSERVATORY_BOUNDS.minZ;
    body.vel.z = Math.abs(body.vel.z) * 0.5;
  } else if (body.pos.z > CONSERVATORY_BOUNDS.maxZ) {
    body.pos.z = CONSERVATORY_BOUNDS.maxZ;
    body.vel.z = -Math.abs(body.vel.z) * 0.5;
  }
  if (body.pos.y < CONSERVATORY_BOUNDS.minY) {
    body.pos.y = CONSERVATORY_BOUNDS.minY;
    body.vel.y = Math.abs(body.vel.y) * 0.4;
  } else if (body.pos.y > roofMaxY) {
    body.pos.y = roofMaxY;
    body.vel.y = -Math.abs(body.vel.y) * 0.4;
  }

  // Orientação corporal (yaw, pitch, banking roll)
  const horiz = Math.hypot(body.vel.x, body.vel.z);
  if (horiz > 0.04) {
    const targetYaw = Math.atan2(body.vel.x, body.vel.z);
    let diff = targetYaw - body.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    body.yaw += diff * Math.min(1, stepDt * 7.5);
    // Inclinação lateral em curvas
    body.roll += (Math.max(-0.55, Math.min(0.55, diff * 1.6)) - body.roll) * Math.min(1, stepDt * 6);
  }
  const targetPitch = Math.max(-0.45, Math.min(0.48, -body.vel.y * 0.42 + (precisionApproach ? -0.25 : 0.12)));
  body.pitch += (targetPitch - body.pitch) * Math.min(1, stepDt * 6);

  // Frequência variável de batimento + acoplamento vertical sutil
  const climbBoost = Math.max(0, body.vel.y) * 2.5;
  body.flapFreq = body.gliding ? flapHz * 0.15 : flapHz + climbBoost;
  if (body.gliding) {
    body.flapAmp += (0.14 - body.flapAmp) * Math.min(1, stepDt * 6);
  } else {
    body.flapAmp += (0.95 - body.flapAmp) * Math.min(1, stepDt * 8);
    body.flapPhase += body.flapFreq * Math.PI * 2 * stepDt;
  }
}
