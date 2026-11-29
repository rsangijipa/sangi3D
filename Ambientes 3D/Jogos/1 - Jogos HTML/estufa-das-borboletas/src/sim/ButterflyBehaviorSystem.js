/**
 * Sistema de inteligência comportamental autônoma das borboletas.
 * Máquina de estados finitos (FSM) + memória espacial simplificada + sequência de pouso em 10 etapas.
 */

import { BUTTERFLY_SPECIES, BED_COORDS, PLANT_SPECIES } from '../data/species.js';
import { createFlightBody, stepFlightPhysics, CONSERVATORY_BOUNDS } from './FlightPhysics.js';
import { getHostSlots } from './EcosystemSimulation.js';

export const BEHAVIOR_STATES = {
  rest: 'Repousando',
  takeoff: 'Decolando',
  explore: 'Explorando',
  seek_nectar: 'Buscando néctar',
  approach_flower: 'Aproximando da flor',
  land: 'Pousando',
  feed: 'Alimentando-se',
  bask: 'Aquecendo-se ao sol',
  seek_shelter: 'Procurando abrigo',
  seek_host: 'Buscando hospedeira',
  oviposit: 'Postura de ovos',
  interact: 'Interagindo',
  roost: 'Em repouso noturno'
};

export class ButterflyBehaviorSystem {
  constructor() {
    this.agents = new Map(); // id -> runtime runtimeState
    this.occupiedAnchors = new Map(); // anchorKey -> agentId
  }

  syncWithState(simState) {
    const activeIds = new Set();
    for (const a of simState.agents) {
      if (a.stage !== 3) continue;
      activeIds.add(a.id);
      if (!this.agents.has(a.id)) {
        const c = BED_COORDS[a.home] || BED_COORDS[0];
        const rx = c.x + Math.sin(a.phase) * 0.45;
        const rz = c.z + Math.cos(a.phase) * 0.55;
        const body = createFlightBody(rx, 1.35 + (a.id % 3) * 0.25, rz, a.phase);
        this.agents.set(a.id, {
          id: a.id,
          species: a.species,
          state: 'explore',
          stateTime: 0,
          stateDuration: 2.5 + (a.id % 4),
          body,
          target: { x: rx, y: 1.75, z: rz },
          anchor: null,
          proboscisExt: 0,
          legExt: 0,
          emergenceTimer: a.age < 0.05 ? 8.0 : 0, // Expansão gradual das asas recém-emergidas
          memory: [], // Últimos canteiros visitados com sucesso
          partnerId: null
        });
      }
    }
    for (const [id, rt] of this.agents) {
      if (!activeIds.has(id)) {
        this.releaseAnchor(rt);
        this.agents.delete(id);
      }
    }
  }

  releaseAnchor(rt) {
    if (rt.anchor && this.occupiedAnchors.get(rt.anchor.key) === rt.id) {
      this.occupiedAnchors.delete(rt.anchor.key);
    }
    rt.anchor = null;
  }

  setState(rt, nextState, duration = 3.0) {
    if (rt.state !== nextState) {
      rt.state = nextState;
      rt.stateTime = 0;
      rt.stateDuration = duration;
    }
  }

  pickExploreTarget(rt, time) {
    const seed = rt.id * 17.3 + Math.floor(time * 0.5) * 3.1;
    const x = Math.sin(seed * 1.3) * (CONSERVATORY_BOUNDS.maxX - 0.9);
    const z = Math.cos(seed * 0.9) * (CONSERVATORY_BOUNDS.maxZ - 0.9);
    const y = 1.25 + ((Math.sin(seed * 2.1) + 1) * 0.5) * 1.9;
    rt.target = { x, y, z };
  }

  findFlowerOrFeeder(rt, simState, flowerAnchors) {
    const sp = BUTTERFLY_SPECIES[rt.species] || BUTTERFLY_SPECIES.monarch;
    const candidates = [];

    for (const anchor of flowerAnchors) {
      if (this.occupiedAnchors.has(anchor.key)) continue;
      if (anchor.kind === 'fruit') {
        if (sp.usesFruitFeeder) candidates.push({ anchor, score: 1.35 });
        continue;
      }
      const plant = simState.plants[anchor.bedIndex];
      if (!plant || plant.nectar < 3 || plant.age < 2.2) continue;
      const prefBoost = sp.nectarPrefs.includes(plant.type) ? 1.5 : 0.7;
      const dist = Math.hypot(anchor.x - rt.body.pos.x, anchor.z - rt.body.pos.z);
      const memPenalty = rt.memory.includes(anchor.bedIndex) ? 0.65 : 1.0;
      candidates.push({ anchor, score: (prefBoost * memPenalty * (plant.nectar / 80)) / (1 + dist * 0.25) });
    }

    if (!candidates.length) return null;
    candidates.sort((a, b) => b.score - a.score);
    const top = candidates[Math.min(candidates.length - 1, rt.id % Math.min(3, candidates.length))];
    return top.anchor;
  }

  update(simState, flowerAnchors, dt, time) {
    this.syncWithState(simState);
    const neighborList = Array.from(this.agents.values());
    const env = simState.env;
    const isNight = env.luminosity < 0.14;
    const isRaining = env.weather === 'tropical_rain' || env.weather === 'light_rain';

    for (const agentData of simState.agents) {
      if (agentData.stage !== 3) continue;
      const rt = this.agents.get(agentData.id);
      if (!rt) continue;
      const sp = BUTTERFLY_SPECIES[rt.species] || BUTTERFLY_SPECIES.monarch;
      rt.stateTime += dt;

      // Recém-emergida: repouso inicial e expansão gradual das asas
      if (rt.emergenceTimer > 0) {
        rt.emergenceTimer = Math.max(0, rt.emergenceTimer - dt);
        this.setState(rt, 'rest', 8);
        rt.body.flapAmp = 0.08;
        rt.body.flapPhase = 0.3;
        continue;
      }

      // Necessidade noturna / chuva / crepuscular
      const activeAtLowLight = sp.rhythm === 'crepuscular' || sp.rhythm === 'shade';
      if (isNight || (isRaining && Math.random() < 0.02)) {
        if (rt.state !== 'roost' && rt.state !== 'seek_shelter') {
          this.releaseAnchor(rt);
          const shelterIdx = simState.habitats.findIndex((h) => h === 'shade');
          const c = BED_COORDS[shelterIdx >= 0 ? shelterIdx : agentData.home];
          rt.target = { x: c.x, y: 1.15, z: c.z };
          this.setState(rt, isNight ? 'roost' : 'seek_shelter', 6);
        }
      }

      // Transições da FSM
      switch (rt.state) {
        case 'roost':
        case 'seek_shelter': {
          const d = Math.hypot(rt.target.x - rt.body.pos.x, rt.target.y - rt.body.pos.y, rt.target.z - rt.body.pos.z);
          if (d > 0.25) {
            stepFlightPhysics(rt.body, rt.target, {
              maxSpeed: sp.flightSpeed * 0.8,
              flapHz: sp.flapHz,
              glideRatio: sp.glideRatio,
              windStrength: env.wind,
              neighbors: neighborList,
              selfId: rt.id,
              time
            }, dt);
          } else {
            rt.body.vel.x = rt.body.vel.y = rt.body.vel.z = 0;
            rt.body.flapAmp = 0.05;
            if (!isNight && !isRaining && rt.stateTime > 3.5) {
              this.setState(rt, 'takeoff', 0.9);
              rt.target = { x: rt.body.pos.x, y: rt.body.pos.y + 0.65, z: rt.body.pos.z };
            }
          }
          break;
        }

        case 'rest':
        case 'bask': {
          rt.body.vel.x = rt.body.vel.y = rt.body.vel.z = 0;
          rt.body.flapAmp = rt.state === 'bask' ? 0.12 : 0.05;
          rt.body.flapPhase = rt.state === 'bask' ? 0.55 + Math.sin(time * 1.4) * 0.15 : 0.12;
          if (rt.stateTime >= rt.stateDuration) {
            this.setState(rt, 'takeoff', 0.8);
            rt.target = { x: rt.body.pos.x + (Math.random() - 0.5) * 0.4, y: rt.body.pos.y + 0.55, z: rt.body.pos.z + (Math.random() - 0.5) * 0.4 };
          }
          break;
        }

        case 'takeoff': {
          stepFlightPhysics(rt.body, rt.target, {
            maxSpeed: sp.flightSpeed * 1.05,
            flapHz: sp.flapHz * 1.15,
            glideRatio: 0,
            windStrength: env.wind,
            neighbors: neighborList,
            selfId: rt.id,
            time
          }, dt);
          if (rt.stateTime >= rt.stateDuration) {
            this.pickExploreTarget(rt, time);
            this.setState(rt, 'explore', 3.5 + (rt.id % 3));
          }
          break;
        }

        case 'explore': {
          const d = Math.hypot(rt.target.x - rt.body.pos.x, rt.target.y - rt.body.pos.y, rt.target.z - rt.body.pos.z);
          if (d < 0.45) this.pickExploreTarget(rt, time + rt.stateTime);
          stepFlightPhysics(rt.body, rt.target, {
            maxSpeed: sp.flightSpeed * (activeAtLowLight && env.luminosity < 0.5 ? 1.1 : 1.0),
            flapHz: sp.flapHz,
            glideRatio: sp.glideRatio,
            windStrength: env.wind,
            neighbors: neighborList,
            selfId: rt.id,
            time
          }, dt);
          agentData.energy = Math.max(0.15, (agentData.energy ?? 0.8) - dt * 0.012);

          if (rt.stateTime >= rt.stateDuration) {
            if (agentData.energy < 0.72 || Math.random() < 0.52) {
              const anchor = this.findFlowerOrFeeder(rt, simState, flowerAnchors);
              if (anchor) {
                rt.anchor = anchor;
                this.occupiedAnchors.set(anchor.key, rt.id);
                rt.target = { x: anchor.x, y: anchor.y + 0.16, z: anchor.z };
                this.setState(rt, 'seek_nectar', 8.0);
                break;
              }
            }
            // Se energia alta e há hospedeira, pode buscar planta para postura ilustrativa
            const hosts = getHostSlots(simState, rt.species);
            if (hosts.length && agentData.energy > 0.65 && Math.random() < 0.25) {
              const bed = hosts[rt.id % hosts.length];
              const c = BED_COORDS[bed];
              rt.target = { x: c.x + (Math.random() - 0.5) * 0.4, y: 1.25, z: c.z + (Math.random() - 0.5) * 0.5 };
              this.setState(rt, 'seek_host', 5.0);
              break;
            }
            // Interação com vizinho próximo
            const mate = neighborList.find(
              (n) => n.id !== rt.id && n.state === 'explore' && Math.hypot(n.body.pos.x - rt.body.pos.x, n.body.pos.z - rt.body.pos.z) < 1.3
            );
            if (mate && Math.random() < 0.22) {
              rt.partnerId = mate.id;
              this.setState(rt, 'interact', 2.4);
              break;
            }
            if (env.luminosity > 0.6 && sp.sunAffinity > 0.6 && Math.random() < 0.25) {
              this.setState(rt, 'bask', 3.2);
            } else {
              this.pickExploreTarget(rt, time + 5);
              rt.stateTime = 0;
            }
          }
          break;
        }

        case 'seek_nectar': {
          if (!rt.anchor) {
            this.setState(rt, 'explore', 3.0);
            break;
          }
          const d = Math.hypot(rt.target.x - rt.body.pos.x, rt.target.y - rt.body.pos.y, rt.target.z - rt.body.pos.z);
          stepFlightPhysics(rt.body, rt.target, {
            maxSpeed: sp.flightSpeed * 0.95,
            flapHz: sp.flapHz,
            glideRatio: sp.glideRatio * 0.5,
            windStrength: env.wind,
            neighbors: neighborList,
            selfId: rt.id,
            time
          }, dt);
          if (d < 0.48) {
            rt.target = { x: rt.anchor.x, y: rt.anchor.y + 0.035, z: rt.anchor.z };
            this.setState(rt, 'approach_flower', 3.0);
          } else if (rt.stateTime > rt.stateDuration) {
            this.releaseAnchor(rt);
            this.setState(rt, 'explore', 3.0);
          }
          break;
        }

        case 'approach_flower': {
          // Etapas 2–5: Aproximação, redução de velocidade, ajuste corporal e extensão das pernas
          rt.legExt = Math.min(1, rt.legExt + dt * 2.5);
          stepFlightPhysics(rt.body, rt.target, {
            maxSpeed: sp.flightSpeed * 0.45,
            flapHz: sp.flapHz * 1.15,
            glideRatio: 0,
            windStrength: env.wind * 0.3,
            turbulence: 0.1,
            neighbors: [],
            selfId: rt.id,
            time,
            precisionApproach: true
          }, dt);
          const d = Math.hypot(rt.target.x - rt.body.pos.x, rt.target.y - rt.body.pos.y, rt.target.z - rt.body.pos.z);
          if (d < 0.09 || rt.stateTime > 2.2) {
            this.setState(rt, 'land', 0.45);
          }
          break;
        }

        case 'land': {
          // Etapas 6–7: Contato com a flor e estabilização suave
          rt.body.pos.x += (rt.target.x - rt.body.pos.x) * Math.min(1, dt * 10);
          rt.body.pos.y += (rt.target.y - rt.body.pos.y) * Math.min(1, dt * 10);
          rt.body.pos.z += (rt.target.z - rt.body.pos.z) * Math.min(1, dt * 10);
          rt.body.vel.x = rt.body.vel.y = rt.body.vel.z = 0;
          rt.body.pitch *= 0.85;
          rt.body.roll *= 0.85;
          rt.body.flapAmp = 0.15;
          if (rt.anchor) rt.anchor.bendImpulse = 0.035;
          if (rt.stateTime >= rt.stateDuration) {
            this.setState(rt, 'feed', 3.2 + Math.random() * 2.5);
          }
          break;
        }

        case 'feed': {
          // Etapas 8–9: Extensão da espiritromba e alimentação com consumo de néctar
          rt.proboscisExt = Math.min(1, rt.proboscisExt + dt * 2.8);
          rt.body.flapAmp = 0.1;
          rt.body.flapPhase = 0.3 + Math.sin(time * 2.2) * 0.2;
          if (rt.anchor && rt.anchor.kind === 'flower') {
            const plant = simState.plants[rt.anchor.bedIndex];
            if (plant) {
              plant.nectar = Math.max(0, plant.nectar - dt * 4.5);
              agentData.energy = Math.min(1.0, (agentData.energy ?? 0.5) + dt * 0.12);
              if (rt.memory.length > 4) rt.memory.shift();
              if (!rt.memory.includes(rt.anchor.bedIndex)) rt.memory.push(rt.anchor.bedIndex);
            }
          } else {
            agentData.energy = Math.min(1.0, (agentData.energy ?? 0.5) + dt * 0.16);
          }
          if (rt.stateTime >= rt.stateDuration) {
            // Etapa 10: Recolher espiritromba e decolar
            rt.proboscisExt = 0;
            rt.legExt = 0;
            this.releaseAnchor(rt);
            rt.target = { x: rt.body.pos.x, y: rt.body.pos.y + 0.55, z: rt.body.pos.z };
            this.setState(rt, 'takeoff', 0.75);
          }
          break;
        }

        case 'seek_host': {
          const d = Math.hypot(rt.target.x - rt.body.pos.x, rt.target.y - rt.body.pos.y, rt.target.z - rt.body.pos.z);
          stepFlightPhysics(rt.body, rt.target, {
            maxSpeed: sp.flightSpeed * 0.85,
            flapHz: sp.flapHz,
            glideRatio: 0.1,
            windStrength: env.wind,
            neighbors: neighborList,
            selfId: rt.id,
            time
          }, dt);
          if (d < 0.2 || rt.stateTime > rt.stateDuration) {
            this.setState(rt, 'oviposit', 1.4);
          }
          break;
        }

        case 'oviposit': {
          rt.body.vel.x = rt.body.vel.y = rt.body.vel.z = 0;
          rt.body.flapAmp = 0.25;
          if (rt.stateTime >= rt.stateDuration) {
            rt.target = { x: rt.body.pos.x, y: rt.body.pos.y + 0.5, z: rt.body.pos.z };
            this.setState(rt, 'takeoff', 0.7);
          }
          break;
        }

        case 'interact': {
          const mate = this.agents.get(rt.partnerId);
          if (mate) {
            const ang = time * 3.5 + rt.id;
            rt.target = {
              x: mate.body.pos.x + Math.cos(ang) * 0.35,
              y: Math.min(3.5, mate.body.pos.y + 0.15 + Math.sin(ang * 2) * 0.15),
              z: mate.body.pos.z + Math.sin(ang) * 0.35
            };
            stepFlightPhysics(rt.body, rt.target, {
              maxSpeed: sp.flightSpeed * 1.2,
              flapHz: sp.flapHz * 1.15,
              glideRatio: 0,
              windStrength: env.wind,
              neighbors: neighborList,
              selfId: rt.id,
              time
            }, dt);
          }
          if (!mate || rt.stateTime >= rt.stateDuration) {
            rt.partnerId = null;
            this.pickExploreTarget(rt, time);
            this.setState(rt, 'explore', 3.5);
          }
          break;
        }
      }
    }
  }
}
