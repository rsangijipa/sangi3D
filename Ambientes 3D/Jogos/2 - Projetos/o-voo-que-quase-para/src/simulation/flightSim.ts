import type { ScenarioId } from '../persistence/storage';

export type BirdState = 'repouso' | 'busca' | 'aproximacao' | 'pairar' | 'alimentacao';
export type FlowerSpeciesId = 'rubiflora' | 'aurelia' | 'cianea';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface FeederNode {
  id: 'A' | 'B' | 'C';
  species: FlowerSpeciesId;
  speciesName: string;
  position: Vec3; // Base pot / stem anchor on veranda
  corollaOffset: Vec3; // Relative offset to flower mouth
  hoverOffset: Vec3; // Relative offset where bird hovers facing mouth
  nectar: number; // 0..1
  nectarRichness: number; // Energy gain multiplier
  visitCount: number;
}

export interface ObstacleZone {
  id: string;
  label: string;
  position: Vec3; // Center of obstacle volume
  radius: number;
  halfHeight: number;
  active: boolean;
}

export interface RouteMetrics {
  id: number;
  seed: number;
  scenario: ScenarioId;
  completed: boolean;
  totalDistanceM: number;
  relativeEnergySpent: number; // Illustrative relative energy units (u.e.)
  flightTimeS: number;
  hoverTimeS: number;
  feedTimeS: number;
  detourCount: number;
  visitedOrder: Array<'A' | 'B' | 'C'>;
  points: Vec3[];
}

export interface BirdTelemetry {
  state: BirdState;
  stateLabel: string;
  position: Vec3;
  velocity: Vec3;
  headingYaw: number;
  bodyPitch: number;
  bodyBank: number;
  wingFreqHz: number;
  wingPhase: number;
  tailSpread: number;
  feetExtended: number; // 0 tucked in flight, 1 gripping perch
  energy: number; // 0..100 relative reserve
  targetFeederId: 'A' | 'B' | 'C' | null;
  activeSpline: Vec3[];
  simTime: number;
  sipPulse: number; // >0 briefly when bird sips nectar
  routeJustCompleted: boolean;
  routeJustRedirected: boolean;
}

export interface SimEvent {
  type: 'state-change' | 'sip' | 'route-complete' | 'route-redirected' | 'perch-land';
  state?: BirdState;
  feederId?: 'A' | 'B' | 'C';
  position?: Vec3;
}

export const FIXED_DT = 1 / 120;

export const PERCH_POSITION: Vec3 = { x: -0.58, y: 0.36, z: -0.14 };

export const VERANDA_BOUNDS = {
  minX: -0.62,
  maxX: 0.68,
  minY: 0.08,
  maxY: 0.62,
  minZ: -0.32,
  maxZ: 0.34,
};

export const BIRD_STATE_LABELS: Record<BirdState, string> = {
  repouso: 'Repouso no poleiro',
  busca: 'Busca e seleção de rota',
  aproximacao: 'Aproximação em spline',
  pairar: 'Voo pairado (estabilização)',
  alimentacao: 'Alimentação na corola',
};

// Deterministic Mulberry32 PRNG
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function vAdd(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function vSub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function vScale(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

function vDist(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function vLerp(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

/**
 * Evaluates a Catmull-Rom spline through control points at parameter u in [0, 1].
 */
function sampleCatmullRom(pts: Vec3[], u: number): Vec3 {
  if (pts.length === 0) return { x: 0, y: 0, z: 0 };
  if (pts.length === 1) return { ...pts[0] };
  const clamped = clamp(u, 0, 1);
  const segCount = pts.length - 1;
  const scaled = clamped * segCount;
  const idx = Math.min(segCount - 1, Math.floor(scaled));
  const t = scaled - idx;

  const p0 = pts[Math.max(0, idx - 1)];
  const p1 = pts[idx];
  const p2 = pts[Math.min(pts.length - 1, idx + 1)];
  const p3 = pts[Math.min(pts.length - 1, idx + 2)];

  const t2 = t * t;
  const t3 = t2 * t;

  const evalAxis = (c0: number, c1: number, c2: number, c3: number) =>
    0.5 *
    (2 * c1 +
      (-c0 + c2) * t +
      (2 * c0 - 5 * c1 + 4 * c2 - c3) * t2 +
      (-c0 + 3 * c1 - 3 * c2 + c3) * t3);

  return {
    x: evalAxis(p0.x, p1.x, p2.x, p3.x),
    y: evalAxis(p0.y, p1.y, p2.y, p3.y),
    z: evalAxis(p0.z, p1.z, p2.z, p3.z),
  };
}

export function getFeederCorollaWorld(f: FeederNode): Vec3 {
  return vAdd(f.position, f.corollaOffset);
}

export function getFeederHoverWorld(f: FeederNode): Vec3 {
  return vAdd(f.position, f.hoverOffset);
}

export function createScenarioFeeders(scenario: ScenarioId): FeederNode[] {
  if (scenario === 'obstaculos') {
    return [
      {
        id: 'A',
        species: 'rubiflora',
        speciesName: 'Rubiflora tubulosa',
        position: { x: -0.18, y: 0.08, z: 0.16 },
        corollaOffset: { x: 0.01, y: 0.31, z: -0.02 },
        hoverOffset: { x: -0.09, y: 0.32, z: 0.06 },
        nectar: 1.0,
        nectarRichness: 1.12,
        visitCount: 0,
      },
      {
        id: 'B',
        species: 'aurelia',
        speciesName: 'Aurelia campanula',
        position: { x: 0.52, y: 0.12, z: -0.18 },
        corollaOffset: { x: -0.02, y: 0.34, z: 0.02 },
        hoverOffset: { x: -0.12, y: 0.35, z: 0.07 },
        nectar: 1.0,
        nectarRichness: 1.0,
        visitCount: 0,
      },
      {
        id: 'C',
        species: 'cianea',
        speciesName: 'Cianea nectarina',
        position: { x: 0.32, y: 0.08, z: 0.24 },
        corollaOffset: { x: -0.02, y: 0.29, z: -0.03 },
        hoverOffset: { x: -0.12, y: 0.3, z: -0.02 },
        nectar: 1.0,
        nectarRichness: 1.2,
        visitCount: 0,
      },
    ];
  }

  // 'primeira-rota' and 'livre' start with an inviting macro composition
  return [
    {
      id: 'A',
      species: 'rubiflora',
      speciesName: 'Rubiflora tubulosa',
      position: { x: -0.06, y: 0.08, z: 0.06 },
      corollaOffset: { x: 0.0, y: 0.31, z: -0.02 },
      hoverOffset: { x: -0.11, y: 0.32, z: 0.05 },
      nectar: 1.0,
      nectarRichness: 1.12,
      visitCount: 0,
    },
    {
      id: 'B',
      species: 'aurelia',
      speciesName: 'Aurelia campanula',
      position: { x: 0.36, y: 0.08, z: -0.12 },
      corollaOffset: { x: -0.02, y: 0.34, z: 0.02 },
      hoverOffset: { x: -0.12, y: 0.35, z: 0.06 },
      nectar: 1.0,
      nectarRichness: 1.0,
      visitCount: 0,
    },
    {
      id: 'C',
      species: 'cianea',
      speciesName: 'Cianea nectarina',
      position: { x: 0.26, y: 0.08, z: 0.2 },
      corollaOffset: { x: -0.02, y: 0.29, z: -0.03 },
      hoverOffset: { x: -0.12, y: 0.3, z: -0.01 },
      nectar: 1.0,
      nectarRichness: 1.2,
      visitCount: 0,
    },
  ];
}

export function createScenarioObstacles(scenario: ScenarioId): ObstacleZone[] {
  const active = scenario === 'obstaculos';
  return [
    {
      id: 'chime',
      label: 'Sino de bambu suspenso',
      position: { x: 0.14, y: 0.42, z: -0.02 },
      radius: 0.14,
      halfHeight: 0.28,
      active,
    },
    {
      id: 'fern',
      label: 'Vaso suspenso de samambaia',
      position: { x: -0.26, y: 0.48, z: -0.16 },
      radius: 0.15,
      halfHeight: 0.22,
      active,
    },
  ];
}

/**
 * Pure deterministic hummingbird flight simulation.
 *
 * INVARIANT: Slow motion (timeScale = 0.25) scales only the rate at which fixed steps are consumed.
 * Every fixed step uses identical FIXED_DT, identical spline geometry, and identical energy accounting,
 * ensuring 1x and 0.25x produce identical trajectories and energy metrics.
 */
export class HummingbirdSimulation {
  seed: number;
  scenario: ScenarioId;
  feeders: FeederNode[];
  obstacles: ObstacleZone[];
  paused = false;
  timeScale: 1 | 0.25 = 1;

  private rng: () => number;
  private accumulator = 0;
  private simTime = 0;

  private state: BirdState = 'repouso';
  private stateTimer = 0;
  private position: Vec3 = { ...PERCH_POSITION };
  private velocity: Vec3 = { x: 0, y: 0, z: 0 };
  private headingYaw = 0.45;
  private bodyPitch = 0.12;
  private bodyBank = 0;
  private wingPhase = 0;
  private wingFreqHz = 0;
  private tailSpread = 0.12;
  private feetExtended = 1.0;
  private energy = 86;
  private targetFeederId: 'A' | 'B' | 'C' | null = null;
  private returningToPerch = false;

  private splineControlPoints: Vec3[] = [];
  private splineLength = 0.01;
  private splineProgress = 0;
  private splineDetours = 0;
  private visitedInTour: Set<'A' | 'B' | 'C'> = new Set();

  private routeCounter = 1;
  private currentRoute: RouteMetrics;
  private previousRoute: RouteMetrics | null = null;
  private sampleTimer = 0;
  private sipPulse = 0;
  private routeJustCompleted = false;
  private routeJustRedirected = false;

  private feederUndoStack: Array<Array<{ id: 'A' | 'B' | 'C'; position: Vec3 }>> = [];
  private pendingEvents: SimEvent[] = [];

  constructor(scenario: ScenarioId = 'primeira-rota', seed = 4207) {
    this.scenario = scenario;
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.feeders = createScenarioFeeders(scenario);
    this.obstacles = createScenarioObstacles(scenario);
    this.currentRoute = this.createEmptyRoute();
    this.reset(scenario, seed);
  }

  private createEmptyRoute(): RouteMetrics {
    return {
      id: this.routeCounter++,
      seed: this.seed,
      scenario: this.scenario,
      completed: false,
      totalDistanceM: 0,
      relativeEnergySpent: 0,
      flightTimeS: 0,
      hoverTimeS: 0,
      feedTimeS: 0,
      detourCount: 0,
      visitedOrder: [],
      points: [{ ...PERCH_POSITION }],
    };
  }

  reset(scenario: ScenarioId = this.scenario, seed: number = this.seed, keepPreviousRoute = false): void {
    this.scenario = scenario;
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.feeders = createScenarioFeeders(scenario);
    this.obstacles = createScenarioObstacles(scenario);
    this.feederUndoStack = [];

    this.accumulator = 0;
    this.simTime = 0;
    this.state = 'busca'; // Begin immediately in active observation after brief perch takeoff
    this.stateTimer = 0;
    this.position = { ...PERCH_POSITION };
    this.velocity = { x: 0, y: 0, z: 0 };
    this.headingYaw = 0.45;
    this.bodyPitch = 0.14;
    this.bodyBank = 0;
    this.wingPhase = 0;
    this.wingFreqHz = 52;
    this.tailSpread = 0.25;
    this.feetExtended = 0.85;
    this.energy = 88;
    this.targetFeederId = null;
    this.returningToPerch = false;
    this.splineControlPoints = [];
    this.splineLength = 0.01;
    this.splineProgress = 0;
    this.visitedInTour.clear();
    this.sampleTimer = 0;
    this.sipPulse = 0;
    this.routeJustCompleted = false;
    this.routeJustRedirected = false;
    this.pendingEvents = [];

    if (!keepPreviousRoute) {
      this.previousRoute = null;
      this.routeCounter = 1;
    }
    this.currentRoute = this.createEmptyRoute();
  }

  setObstaclesEnabled(enabled: boolean): void {
    for (const obs of this.obstacles) {
      obs.active = enabled;
    }
    // Re-evaluate active spline immediately if flying
    if (this.state === 'aproximacao') {
      this.replanCurrentLeg();
    }
  }

  canUndoFeederMove(): boolean {
    return this.feederUndoStack.length > 0;
  }

  snapshotFeedersForUndo(): void {
    const snap = this.feeders.map((f) => ({ id: f.id, position: { ...f.position } }));
    this.feederUndoStack.push(snap);
    if (this.feederUndoStack.length > 20) {
      this.feederUndoStack.shift();
    }
  }

  undoFeederMove(): boolean {
    const snap = this.feederUndoStack.pop();
    if (!snap) return false;
    for (const item of snap) {
      const f = this.feeders.find((node) => node.id === item.id);
      if (f) {
        f.position = { ...item.position };
      }
    }
    this.onLayoutMutated();
    return true;
  }

  /**
   * Moves a feeder to a new clamped veranda position and immediately adapts the bird's route.
   */
  moveFeeder(id: 'A' | 'B' | 'C', pos: Vec3, recordUndo = false): void {
    const feeder = this.feeders.find((f) => f.id === id);
    if (!feeder) return;
    if (recordUndo) {
      this.snapshotFeedersForUndo();
    }
    feeder.position = {
      x: clamp(pos.x, VERANDA_BOUNDS.minX + 0.14, VERANDA_BOUNDS.maxX),
      y: clamp(pos.y, VERANDA_BOUNDS.minY, VERANDA_BOUNDS.maxY - 0.25),
      z: clamp(pos.z, VERANDA_BOUNDS.minZ, VERANDA_BOUNDS.maxZ),
    };
    this.onLayoutMutated(id);
  }

  private onLayoutMutated(movedId?: 'A' | 'B' | 'C'): void {
    if (
      this.state === 'aproximacao' ||
      (movedId && this.targetFeederId === movedId && (this.state === 'pairar' || this.state === 'alimentacao'))
    ) {
      this.replanCurrentLeg();
      this.routeJustRedirected = true;
      this.pendingEvents.push({ type: 'route-redirected', feederId: movedId });
    }
  }

  private replanCurrentLeg(): void {
    if (this.returningToPerch) {
      this.buildSplineTo(PERCH_POSITION);
      this.state = 'aproximacao';
      this.stateTimer = 0;
      return;
    }
    const target = this.feeders.find((f) => f.id === this.targetFeederId);
    if (target) {
      this.buildSplineTo(getFeederHoverWorld(target));
      this.state = 'aproximacao';
      this.stateTimer = 0;
    }
  }

  /**
   * Advances simulation using real elapsed wall-clock dt scaled by timeScale (1x or 0.25x).
   * Always integrates in exact FIXED_DT increments so trajectories and energy are invariant to timeScale.
   */
  advanceRealTime(realDt: number): SimEvent[] {
    this.pendingEvents = [];
    this.routeJustCompleted = false;
    this.routeJustRedirected = false;

    if (this.paused) return this.pendingEvents;

    const clampedRealDt = Math.min(Math.max(realDt, 0), 0.1);
    const simDelta = clampedRealDt * this.timeScale;
    this.accumulator += simDelta;

    let steps = 0;
    const maxSteps = 24;
    while (this.accumulator >= FIXED_DT && steps < maxSteps) {
      this.stepFixed(FIXED_DT);
      this.accumulator -= FIXED_DT;
      steps++;
    }

    return this.pendingEvents;
  }

  /**
   * Deterministic fixed-step entry point (also used directly in unit tests).
   */
  stepFixed(dt: number): void {
    this.simTime += dt;
    if (this.sipPulse > 0) {
      this.sipPulse = Math.max(0, this.sipPulse - dt * 2.6);
    }

    // Gentle nectar replenishment in flowers over time
    for (const f of this.feeders) {
      if (f.nectar < 1.0 && (this.state !== 'alimentacao' || this.targetFeederId !== f.id)) {
        f.nectar = Math.min(1.0, f.nectar + dt * 0.032);
      }
    }

    const prevPos = { ...this.position };

    switch (this.state) {
      case 'repouso':
        this.updateRepouso(dt);
        break;
      case 'busca':
        this.updateBusca(dt);
        break;
      case 'aproximacao':
        this.updateAproximacao(dt);
        break;
      case 'pairar':
        this.updatePairar(dt);
        break;
      case 'alimentacao':
        this.updateAlimentacao(dt);
        break;
    }

    // Distance & route trail recording (only during active tour off the perch)
    const stepDist = vDist(prevPos, this.position);
    if (this.state !== 'repouso') {
      this.currentRoute.totalDistanceM += stepDist;
      this.sampleTimer += dt;
      if (this.sampleTimer >= 0.045) {
        this.sampleTimer = 0;
        const pts = this.currentRoute.points;
        const last = pts[pts.length - 1];
        if (!last || vDist(last, this.position) > 0.015) {
          pts.push({ ...this.position });
          if (pts.length > 260) {
            pts.shift();
          }
        }
      }
    }

    // Wingbeat phase integration
    this.wingPhase = (this.wingPhase + dt * this.wingFreqHz * Math.PI * 2) % (Math.PI * 200);
  }

  private transitionTo(next: BirdState): void {
    this.state = next;
    this.stateTimer = 0;
    this.pendingEvents.push({
      type: 'state-change',
      state: next,
      feederId: this.targetFeederId ?? undefined,
    });
  }

  private updateRepouso(dt: number): void {
    this.stateTimer += dt;
    this.position = vLerp(this.position, PERCH_POSITION, Math.min(1, dt * 8));
    this.velocity = { x: 0, y: 0, z: 0 };
    this.wingFreqHz = Math.max(0, this.wingFreqHz - dt * 160);
    this.feetExtended = Math.min(1, this.feetExtended + dt * 4);
    this.tailSpread = Math.max(0.06, this.tailSpread - dt * 1.4);
    this.bodyPitch = this.bodyPitch + (0.14 - this.bodyPitch) * Math.min(1, dt * 5);
    this.bodyBank = this.bodyBank * Math.max(0, 1 - dt * 7);

    // Subtle alert head/body scan toward feeders
    const scanYaw = 0.55 + Math.sin(this.simTime * 1.35) * 0.24;
    this.headingYaw = lerpAngle(this.headingYaw, scanYaw, Math.min(1, dt * 3));

    // Recover relative energy while perched
    this.energy = Math.min(100, this.energy + dt * 14.5);

    if (this.stateTimer >= 2.1 && this.energy >= 82) {
      this.visitedInTour.clear();
      this.currentRoute = this.createEmptyRoute();
      this.transitionTo('busca');
    }
  }

  private updateBusca(dt: number): void {
    this.stateTimer += dt;
    this.wingFreqHz = 54;
    this.feetExtended = Math.max(0, this.feetExtended - dt * 5);
    this.tailSpread = Math.min(0.65, this.tailSpread + dt * 2.2);

    // Lift cleanly off perch during search scan
    const scanSpot: Vec3 = {
      x: this.position.x,
      y: Math.max(this.position.y, PERCH_POSITION.y + 0.08),
      z: this.position.z,
    };
    this.position = vLerp(this.position, scanSpot, Math.min(1, dt * 4.5));
    this.spendEnergy(dt * 4.2);
    this.currentRoute.hoverTimeS += dt;

    if (this.stateTimer >= 0.42) {
      const nextFeeder = this.selectNextFeeder();
      if (nextFeeder && this.energy > 28) {
        this.targetFeederId = nextFeeder.id;
        this.returningToPerch = false;
        this.buildSplineTo(getFeederHoverWorld(nextFeeder));
        this.transitionTo('aproximacao');
      } else {
        this.targetFeederId = null;
        this.returningToPerch = true;
        this.buildSplineTo(PERCH_POSITION);
        this.transitionTo('aproximacao');
      }
    }
  }

  private selectNextFeeder(): FeederNode | null {
    const candidates = this.feeders.filter((f) => !this.visitedInTour.has(f.id) && f.nectar > 0.2);
    if (candidates.length === 0) return null;

    // Score by nectar richness vs distance & obstacle detour penalty + small seeded stochasticity
    let best: FeederNode | null = null;
    let bestScore = -Infinity;

    for (const f of candidates) {
      const hoverPos = getFeederHoverWorld(f);
      const dist = vDist(this.position, hoverPos);
      const detourPenalty = this.countObstaclesBetween(this.position, hoverPos) * 0.26;
      const noise = (this.rng() - 0.5) * 0.12;
      const score = f.nectar * f.nectarRichness * 1.15 - dist * 0.85 - detourPenalty + noise;
      if (score > bestScore) {
        bestScore = score;
        best = f;
      }
    }
    return best;
  }

  private countObstaclesBetween(a: Vec3, b: Vec3): number {
    let count = 0;
    for (const obs of this.obstacles) {
      if (!obs.active) continue;
      if (this.segmentHitsObstacle(a, b, obs)) count++;
    }
    return count;
  }

  private segmentHitsObstacle(a: Vec3, b: Vec3, obs: ObstacleZone): boolean {
    const ab = vSub(b, a);
    const abLenSq = ab.x * ab.x + ab.y * ab.y + ab.z * ab.z;
    if (abLenSq < 1e-6) return false;
    const ao = vSub(obs.position, a);
    const t = clamp((ao.x * ab.x + ao.y * ab.y + ao.z * ab.z) / abLenSq, 0.08, 0.92);
    const closest = vAdd(a, vScale(ab, t));
    const dx = closest.x - obs.position.x;
    const dz = closest.z - obs.position.z;
    const dy = Math.abs(closest.y - obs.position.y);
    const clearRadius = obs.radius + 0.09;
    return dx * dx + dz * dz < clearRadius * clearRadius && dy < obs.halfHeight + 0.07;
  }

  private buildSplineTo(destination: Vec3): void {
    const start = { ...this.position };
    const mid = vLerp(start, destination, 0.5);
    // Natural graceful arc slightly elevated above the direct chord
    const dist = vDist(start, destination);
    mid.y = clamp(mid.y + 0.07 + dist * 0.09, VERANDA_BOUNDS.minY + 0.14, VERANDA_BOUNDS.maxY);

    let detours = 0;
    const waypoints: Vec3[] = [start];

    // Check active obstacles and push detour control point smoothly around them
    const activeObs = this.obstacles.filter((o) => o.active);
    let detourPoint: Vec3 | null = null;

    for (const obs of activeObs) {
      if (this.segmentHitsObstacle(start, destination, obs)) {
        detours++;
        const ab = vSub(destination, start);
        // Perpendicular horizontal vector to curve cleanly around the obstacle
        let perpX = -ab.z;
        let perpZ = ab.x;
        const pLen = Math.hypot(perpX, perpZ) || 1;
        perpX /= pLen;
        perpZ /= pLen;

        // Pick the side closer to the veranda open front (+z) so it remains visually legible
        const opt1 = {
          x: obs.position.x + perpX * (obs.radius + 0.16),
          y: clamp(mid.y + 0.04, 0.22, 0.62),
          z: obs.position.z + perpZ * (obs.radius + 0.16),
        };
        const opt2 = {
          x: obs.position.x - perpX * (obs.radius + 0.16),
          y: clamp(mid.y + 0.04, 0.22, 0.62),
          z: obs.position.z - perpZ * (obs.radius + 0.16),
        };

        const chosen = opt1.z >= opt2.z ? opt1 : opt2;
        chosen.x = clamp(chosen.x, VERANDA_BOUNDS.minX, VERANDA_BOUNDS.maxX);
        chosen.z = clamp(chosen.z, VERANDA_BOUNDS.minZ, VERANDA_BOUNDS.maxZ + 0.06);
        detourPoint = chosen;
      }
    }

    if (detourPoint) {
      const q1 = vLerp(start, detourPoint, 0.55);
      q1.y += 0.03;
      const q2 = vLerp(detourPoint, destination, 0.45);
      q2.y += 0.02;
      waypoints.push(q1, detourPoint, q2);
    } else {
      waypoints.push(mid);
    }
    waypoints.push({ ...destination });

    this.splineControlPoints = waypoints;
    this.splineProgress = 0;
    this.splineDetours = detours;
    this.currentRoute.detourCount += detours;

    // Approximate polyline arc length
    let len = 0;
    let prev = sampleCatmullRom(waypoints, 0);
    for (let i = 1; i <= 24; i++) {
      const p = sampleCatmullRom(waypoints, i / 24);
      len += vDist(prev, p);
      prev = p;
    }
    this.splineLength = Math.max(0.08, len);
  }

  private updateAproximacao(dt: number): void {
    this.stateTimer += dt;
    this.feetExtended = this.returningToPerch
      ? clamp((this.splineProgress - 0.72) / 0.28, 0, 1)
      : Math.max(0, this.feetExtended - dt * 5);

    // Smooth ease-in-out cruise velocity along spline (m/s)
    const speedProfile =
      0.38 + 0.46 * Math.sin(clamp(this.splineProgress, 0, 1) * Math.PI);
    const du = (speedProfile * dt) / this.splineLength;
    this.splineProgress = Math.min(1, this.splineProgress + du);

    const nextPos = sampleCatmullRom(this.splineControlPoints, this.splineProgress);
    const vel = vScale(vSub(nextPos, this.position), 1 / Math.max(dt, 1e-4));
    this.velocity = vel;
    this.position = nextPos;

    // Wingbeat & aerodynamic posture
    const horizSpeed = Math.hypot(vel.x, vel.z);
    this.wingFreqHz = 56 + Math.min(14, horizSpeed * 18);
    if (horizSpeed > 0.04) {
      const desiredYaw = Math.atan2(vel.x, vel.z);
      const prevYaw = this.headingYaw;
      this.headingYaw = lerpAngle(this.headingYaw, desiredYaw, Math.min(1, dt * 10));
      let turnRate = desiredYaw - prevYaw;
      if (turnRate > Math.PI) turnRate -= Math.PI * 2;
      if (turnRate < -Math.PI) turnRate += Math.PI * 2;
      this.bodyBank = this.bodyBank + (clamp(-turnRate * 1.1, -0.45, 0.45) - this.bodyBank) * Math.min(1, dt * 8);
    }

    // Horizontal streamlined pitch in cruise, tilting upright while braking near arrival
    const brakeFactor = clamp((this.splineProgress - 0.72) / 0.28, 0, 1);
    const targetPitch = -0.34 * (1 - brakeFactor) + 0.36 * brakeFactor;
    this.bodyPitch = this.bodyPitch + (targetPitch - this.bodyPitch) * Math.min(1, dt * 7);
    this.tailSpread = 0.22 + brakeFactor * 0.65;

    // Flight energy burn (detours add noticeable extra distance & maneuvering cost)
    const energyRate = 6.2 + horizSpeed * 4.5 + (this.splineDetours > 0 ? 1.4 : 0);
    this.spendEnergy(dt * energyRate);
    this.currentRoute.flightTimeS += dt;

    if (this.splineProgress >= 1) {
      if (this.returningToPerch) {
        this.finalizeCompletedRoute();
        this.returningToPerch = false;
        this.pendingEvents.push({ type: 'perch-land', position: { ...PERCH_POSITION } });
        this.transitionTo('repouso');
      } else {
        this.transitionTo('pairar');
      }
    }
  }

  private updatePairar(dt: number): void {
    this.stateTimer += dt;
    const feeder = this.feeders.find((f) => f.id === this.targetFeederId);
    if (!feeder) {
      this.transitionTo('busca');
      return;
    }

    const hoverTarget = getFeederHoverWorld(feeder);
    const corollaTarget = getFeederCorollaWorld(feeder);

    // Subtle figure-8 biological stabilization micro-hover
    const bobY = Math.sin(this.simTime * 5.2) * 0.006;
    const bobX = Math.cos(this.simTime * 3.4) * 0.004;
    const stabilized: Vec3 = {
      x: hoverTarget.x + bobX,
      y: hoverTarget.y + bobY,
      z: hoverTarget.z,
    };

    const nextPos = vLerp(this.position, stabilized, Math.min(1, dt * 9));
    this.velocity = vScale(vSub(nextPos, this.position), 1 / Math.max(dt, 1e-4));
    this.position = nextPos;

    // Face flower corolla directly, upright hovering posture, fanned stabilizing tail
    const toFlower = vSub(corollaTarget, this.position);
    const desiredYaw = Math.atan2(toFlower.x, toFlower.z);
    this.headingYaw = lerpAngle(this.headingYaw, desiredYaw, Math.min(1, dt * 12));
    this.bodyPitch = this.bodyPitch + (0.42 - this.bodyPitch) * Math.min(1, dt * 8);
    this.bodyBank = this.bodyBank * Math.max(0, 1 - dt * 10);
    this.tailSpread = this.tailSpread + (0.86 - this.tailSpread) * Math.min(1, dt * 8);
    this.wingFreqHz = 64; // High hovering wingbeat frequency
    this.feetExtended = 0;

    // Hovering is metabolically demanding (illustratively higher per second than cruise)
    this.spendEnergy(dt * 8.4);
    this.currentRoute.hoverTimeS += dt;

    if (this.stateTimer >= 0.85) {
      this.transitionTo('alimentacao');
    }
  }

  private updateAlimentacao(dt: number): void {
    this.stateTimer += dt;
    const feeder = this.feeders.find((f) => f.id === this.targetFeederId);
    if (!feeder) {
      this.transitionTo('busca');
      return;
    }

    const hoverPos = getFeederHoverWorld(feeder);
    const corollaPos = getFeederCorollaWorld(feeder);

    // Move smoothly forward so fine beak tip enters the flower tube, then back out slightly
    const feedDuration = 1.65;
    const phase = clamp(this.stateTimer / feedDuration, 0, 1);
    const insertCurve = Math.sin(phase * Math.PI); // 0 -> 1 -> 0
    const sipPoint = vLerp(hoverPos, corollaPos, 0.42 * insertCurve);
    sipPoint.y += Math.sin(this.simTime * 7.5) * 0.0025;

    const nextPos = vLerp(this.position, sipPoint, Math.min(1, dt * 11));
    this.velocity = vScale(vSub(nextPos, this.position), 1 / Math.max(dt, 1e-4));
    this.position = nextPos;

    const toFlower = vSub(corollaPos, this.position);
    const desiredYaw = Math.atan2(toFlower.x, toFlower.z);
    this.headingYaw = lerpAngle(this.headingYaw, desiredYaw, Math.min(1, dt * 12));
    this.bodyPitch = this.bodyPitch + (0.28 - this.bodyPitch) * Math.min(1, dt * 8);
    this.bodyBank = this.bodyBank * Math.max(0, 1 - dt * 10);
    this.tailSpread = 0.78;
    this.wingFreqHz = 62;

    // Spend hovering energy while sipping nectar
    this.spendEnergy(dt * 7.6);
    this.currentRoute.feedTimeS += dt;

    // Sip nectar and trigger pollen puff mid-feed
    const prevNectar = feeder.nectar;
    feeder.nectar = Math.max(0.08, feeder.nectar - dt * 0.34);
    const sipped = Math.max(0, prevNectar - feeder.nectar);
    this.energy = Math.min(100, this.energy + sipped * 18 * feeder.nectarRichness);

    if (this.stateTimer >= 0.45 && this.stateTimer - dt < 0.45) {
      this.sipPulse = 1.0;
      this.pendingEvents.push({
        type: 'sip',
        feederId: feeder.id,
        position: corollaPos,
      });
    }

    if (this.stateTimer >= feedDuration) {
      feeder.visitCount++;
      this.visitedInTour.add(feeder.id);
      this.currentRoute.visitedOrder.push(feeder.id);
      this.transitionTo('busca');
    }
  }

  private spendEnergy(amount: number): void {
    this.energy = Math.max(8, this.energy - amount);
    this.currentRoute.relativeEnergySpent += amount;
  }

  private finalizeCompletedRoute(): void {
    this.currentRoute.completed = true;
    this.currentRoute.points.push({ ...PERCH_POSITION });
    this.previousRoute = {
      ...this.currentRoute,
      visitedOrder: [...this.currentRoute.visitedOrder],
      points: this.currentRoute.points.map((p) => ({ ...p })),
    };
    this.routeJustCompleted = true;
    this.pendingEvents.push({ type: 'route-complete' });
  }

  getTelemetry(): BirdTelemetry {
    return {
      state: this.state,
      stateLabel: BIRD_STATE_LABELS[this.state],
      position: { ...this.position },
      velocity: { ...this.velocity },
      headingYaw: this.headingYaw,
      bodyPitch: this.bodyPitch,
      bodyBank: this.bodyBank,
      wingFreqHz: this.wingFreqHz,
      wingPhase: this.wingPhase,
      tailSpread: this.tailSpread,
      feetExtended: this.feetExtended,
      energy: this.energy,
      targetFeederId: this.targetFeederId,
      activeSpline: this.splineControlPoints.map((p) => ({ ...p })),
      simTime: this.simTime,
      sipPulse: this.sipPulse,
      routeJustCompleted: this.routeJustCompleted,
      routeJustRedirected: this.routeJustRedirected,
    };
  }

  getRouteComparison(): { current: RouteMetrics; previous: RouteMetrics | null } {
    return {
      current: {
        ...this.currentRoute,
        visitedOrder: [...this.currentRoute.visitedOrder],
        points: this.currentRoute.points,
      },
      previous: this.previousRoute,
    };
  }
}
