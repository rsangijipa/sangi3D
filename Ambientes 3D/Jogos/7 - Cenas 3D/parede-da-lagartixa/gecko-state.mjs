// gecko-state.mjs — modelo de simulação puro (sem DOM e sem Three.js).
// World: navmesh de superfícies com mudanças de normal, materiais, zonas e apoios.
// Gecko: locomoção aderente, passos, IK simplificada e estágios da missão.

export const FIXED_DT = 1 / 60;

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const dist = (a, b) => len(sub(a, b));

export const MATERIALS = {
  plaster: {
    id: 'plaster',
    name: 'Reboco seco',
    adhesion: 0.82,
    friction: 0.52,
    contactArea: 1,
    roughness: 0.32,
    tint: '#d8c4a5',
  },
  smooth: {
    id: 'smooth',
    name: 'Superfície lisa',
    adhesion: 0.26,
    friction: 0.16,
    contactArea: 0.5,
    roughness: 0.06,
    tint: '#b9c6c9',
  },
  rough: {
    id: 'rough',
    name: 'Reboco rugoso',
    adhesion: 0.64,
    friction: 0.86,
    contactArea: 1.18,
    roughness: 0.94,
    tint: '#b89a7c',
  },
};

export const MATERIAL_ORDER = ['plaster', 'smooth', 'rough'];

export const REGIONS = {
  parede: { id: 'parede', name: 'Parede de reboco quente', base: 'plaster' },
  tijolo: { id: 'tijolo', name: 'Tijolo exposto', base: 'rough' },
  canto: { id: 'canto', name: 'Canto da janela', base: 'plaster' },
  cunca: { id: 'cunca', name: 'Faixa lisa do topo', base: 'smooth' },
  teto: { id: 'teto', name: 'Teto', base: 'plaster' },
};

export const REGION_ORDER = ['parede', 'tijolo', 'canto', 'cunca', 'teto'];

// Limiar qualitativo de aderência mínima para traversar uma superfície.
export const MIN_ADHESION = 0.42;
// Altura da faixa lisa que separa a parede do teto.
export const CORNICE_Y = 3.2;
// Retângulo de tijolo aparente na parede principal (x0, y0, x1, y1).
export const BRICK_RECT = [-1.2, 0.7, 1.0, 2.7];
// Abertura da janela no canto (z0, y0, z1, y1).
export const WINDOW_RECT = [0.9, 1.1, 2.1, 2.4];

export const PATCHES = [
  {
    id: 'parede',
    region: 'parede',
    origin: [-4, 0, 0],
    uAxis: [1, 0, 0],
    vAxis: [0, 1, 0],
    width: 6.6,
    height: 4,
    step: 0.44,
    normal: [0, 0, 1],
    label: 'Parede',
  },
  {
    id: 'canto',
    region: 'canto',
    origin: [2.6, 0, 0],
    uAxis: [0, 0, 1],
    vAxis: [0, 1, 0],
    width: 2.6,
    height: 4,
    step: 0.44,
    normal: [-1, 0, 0],
    label: 'Canto',
  },
  {
    id: 'peitoril',
    region: 'canto',
    origin: [2.6, 1.1, 0.9],
    uAxis: [0, 0, 1],
    vAxis: [-1, 0, 0],
    width: 1.2,
    height: 0.5,
    step: 0.4,
    normal: [0, 1, 0],
    label: 'Peitoril',
  },
  {
    id: 'teto',
    region: 'teto',
    origin: [-4, 4, 0],
    uAxis: [1, 0, 0],
    vAxis: [0, 0, 1],
    width: 6.6,
    height: 2.6,
    step: 0.44,
    normal: [0, -1, 0],
    label: 'Teto',
  },
];

export const STAGES = [
  {
    id: 'parede-plana',
    name: 'Parede plana',
    brief: 'Atravesse o reboco quente até a marca de giz.',
    hint: 'Clique ou toque na parede para marcar o destino.',
    goal: { patch: 'parede', u: 2.2, v: 2.2 },
  },
  {
    id: 'canto-da-janela',
    name: 'Canto da janela',
    brief: 'Contorne o canto e alcance o peitoril da janela.',
    hint: 'O tijolo tem menos aderência: o canto de reboco é o caminho mais firme.',
    goal: { patch: 'peitoril', u: 0.6, v: 0.25 },
  },
  {
    id: 'percurso-no-teto',
    name: 'Percurso no teto',
    brief: 'Alcance o teto. A faixa lisa do topo não segura as patas.',
    hint: 'Retexe a faixa do topo ou posicione uma plataforma virtual.',
    goal: { patch: 'teto', u: 4.2, v: 1.4 },
  },
];

export const STAGE_FREE = 'livre';

const patchPoint = (patch, u, v) => [
  patch.origin[0] + patch.uAxis[0] * u + patch.vAxis[0] * v,
  patch.origin[1] + patch.uAxis[1] * u + patch.vAxis[1] * v,
  patch.origin[2] + patch.uAxis[2] * u + patch.vAxis[2] * v,
];

const insideRect = (x, y, rect) => x >= rect[0] && x <= rect[2] && y >= rect[1] && y <= rect[3];

const regionOf = (patch, u, v) => {
  if (patch.id === 'parede') {
    const p = patchPoint(patch, u, v);
    if (insideRect(p[0], p[1], BRICK_RECT)) return 'tijolo';
    if (p[1] > CORNICE_Y) return 'cunca';
    return 'parede';
  }
  if (patch.id === 'canto') {
    const p = patchPoint(patch, u, v);
    if (p[1] > CORNICE_Y) return 'cunca';
    return 'canto';
  }
  return patch.region;
};

const isCut = (patch, u, v) => {
  if (patch.id !== 'canto') return false;
  const p = patchPoint(patch, u, v);
  return (
    p[2] >= WINDOW_RECT[0] && p[2] <= WINDOW_RECT[2] &&
    p[1] >= WINDOW_RECT[1] && p[1] <= WINDOW_RECT[3]
  );
};

export class World {
  constructor() {
    this.patches = PATCHES.map((p) => ({ ...p }));
    this.materialOverrides = {};
    this.nodes = [];
    this.nodeById = new Map();
    this.grid = new Map();
    this.pads = [];
    this.zones = [];
    this.revision = 0;
    this.build();
  }

  materialFor(region) {
    return this.materialOverrides[region] ?? REGIONS[region]?.base ?? 'plaster';
  }

  setMaterial(region, materialId) {
    if (!REGIONS[region] || !MATERIALS[materialId]) return false;
    if (this.materialOverrides[region] === materialId) return false;
    this.materialOverrides[region] = materialId;
    this.revision++;
    return true;
  }

  build() {
    this.nodes = [];
    this.nodeById = new Map();
    this.grid = new Map();
    let counter = 0;
    for (const patch of this.patches) {
      const nu = Math.floor(patch.width / patch.step) + 1;
      const nv = Math.floor(patch.height / patch.step) + 1;
      for (let i = 0; i < nu; i++) {
        for (let j = 0; j < nv; j++) {
          const u = i * patch.step;
          const v = j * patch.step;
          if (isCut(patch, u, v)) continue;
          const p = patchPoint(patch, u, v);
          const node = {
            id: `n${counter++}`,
            patchId: patch.id,
            region: regionOf(patch, u, v),
            u,
            v,
            p,
            n: patch.normal,
            step: patch.step,
            padId: null,
            neighbors: [],
          };
          this.nodes.push(node);
          this.nodeById.set(node.id, node);
          this.indexNode(node);
        }
      }
    }
    this.linkNodes();
  }

  indexNode(node) {
    const key = this.cellKey(node.p);
    if (!this.grid.has(key)) this.grid.set(key, []);
    this.grid.get(key).push(node);
  }

  cellKey(p, size = 0.55) {
    return `${Math.floor(p[0] / size)}:${Math.floor(p[1] / size)}:${Math.floor(p[2] / size)}`;
  }

  linkNodes() {
    for (const node of this.nodes) node.neighbors = [];
    for (const node of this.nodes) {
      for (const other of this.nodes) {
        if (other === node) continue;
        const d = dist(node.p, other.p);
        if (d > 0.78) continue;
        if (node.patchId === other.patchId && d > node.step * 1.6) continue;
        node.neighbors.push(other.id);
      }
    }
  }

  nearestNode(point, maxDistance = 0.9, filter = null) {
    let best = null;
    let bestD = Infinity;
    const size = 0.55;
    const cx = Math.floor(point[0] / size);
    const cy = Math.floor(point[1] / size);
    const cz = Math.floor(point[2] / size);
    for (let ix = cx - 1; ix <= cx + 1; ix++) {
      for (let iy = cy - 1; iy <= cy + 1; iy++) {
        for (let iz = cz - 1; iz <= cz + 1; iz++) {
          const bucket = this.grid.get(`${ix}:${iy}:${iz}`);
          if (!bucket) continue;
          for (const node of bucket) {
            if (filter && !filter(node)) continue;
            const d = dist(node.p, point);
            if (d < bestD && d <= maxDistance) {
              bestD = d;
              best = node;
            }
          }
        }
      }
    }
    if (!best) {
      for (const node of this.nodes) {
        if (filter && !filter(node)) continue;
        const d = dist(node.p, point);
        if (d < bestD && d <= maxDistance) {
          bestD = d;
          best = node;
        }
      }
    }
    return best;
  }

  patchById(id) {
    return this.patches.find((p) => p.id === id) ?? null;
  }

  pointOnPatch(patchId, u, v) {
    const patch = this.patchById(patchId);
    if (!patch) return null;
    return patchPoint(patch, u, v);
  }

  isBlocked(node) {
    for (const zone of this.zones) {
      if (zone.patchId && zone.patchId !== node.patchId) continue;
      if (dist(node.p, zone.p) <= zone.radius) return true;
    }
    return false;
  }

  addPad(patchId, u, v) {
    const patch = this.patchById(patchId);
    if (!patch) return null;
    const p = patchPoint(patch, u, v);
    const pad = { id: `p${this.pads.length + 1}`, patchId, u, v, p, n: patch.normal, radius: 0.34 };
    this.pads.push(pad);
    this.revision++;
    return pad;
  }

  movePad(id, patchId, u, v) {
    const pad = this.pads.find((p) => p.id === id);
    if (!pad) return null;
    const patch = this.patchById(patchId);
    if (!patch) return null;
    pad.patchId = patchId;
    pad.u = u;
    pad.v = v;
    pad.p = patchPoint(patch, u, v);
    pad.n = patch.normal;
    this.revision++;
    return pad;
  }

  removePad(id) {
    const before = this.pads.length;
    this.pads = this.pads.filter((p) => p.id !== id);
    this.revision++;
    return this.pads.length !== before;
  }

  toggleZone(patchId, u, v) {
    const patch = this.patchById(patchId);
    if (!patch) return null;
    const p = patchPoint(patch, u, v);
    const existing = this.zones.find((z) => dist(z.p, p) < 0.3 && z.patchId === patchId);
    if (existing) {
      this.zones = this.zones.filter((z) => z !== existing);
      this.revision++;
      return null;
    }
    const zone = { id: `z${Date.now().toString(36)}`, patchId, u, v, p, n: patch.normal, radius: 0.62 };
    this.zones.push(zone);
    this.revision++;
    return zone;
  }

  nodeMaterial(node) {
    if (node.padId) return 'plaster';
    return this.materialFor(node.region);
  }

  adhesionAt(node) {
    return MATERIALS[this.nodeMaterial(node)].adhesion;
  }

  searchNodes() {
    const map = new Map();
    for (const node of this.nodes) map.set(node.id, node);
    for (const pad of this.pads) {
      const node = {
        id: `pad:${pad.id}`,
        padId: pad.id,
        patchId: pad.patchId,
        region: 'parede',
        u: pad.u,
        v: pad.v,
        p: pad.p,
        n: pad.n,
        neighbors: [],
      };
      map.set(node.id, node);
    }
    return map;
  }

  buildAdjacency(map) {
    const adjacency = new Map();
    for (const node of map.values()) adjacency.set(node.id, []);
    for (const node of map.values()) {
      for (const other of map.values()) {
        if (other === node) continue;
        const d = dist(node.p, other.p);
        const links =
          node.padId || other.padId
            ? d <= 0.95
            : node.neighbors.includes(other.id);
        if (links) adjacency.get(node.id).push(other.id);
      }
    }
    return adjacency;
  }

  // A* sobre o navmesh. Custos qualitativos: distância, perda de aderência e mudança de normal.
  findPath(fromId, toId) {
    const map = this.searchNodes();
    const adjacency = this.buildAdjacency(map);
    const start = map.get(fromId);
    const goal = map.get(toId);
    if (!start || !goal) return null;
    const open = [{ id: fromId, f: 0 }];
    const cameFrom = new Map();
    const gScore = new Map([[fromId, 0]]);
    const blocked = (node) => this.isBlocked(node);
    while (open.length) {
      open.sort((a, b) => a.f - b.f);
      const current = open.shift();
      if (current.id === toId) {
        const path = [toId];
        let cursor = toId;
        while (cameFrom.has(cursor)) {
          cursor = cameFrom.get(cursor);
          path.unshift(cursor);
        }
        return path;
      }
      const node = map.get(current.id);
      for (const neighborId of adjacency.get(current.id) ?? []) {
        const neighbor = map.get(neighborId);
        if (!neighbor || blocked(neighbor)) continue;
        const adhesion = this.adhesionAt(neighbor);
        if (adhesion < MIN_ADHESION) continue;
        const d = dist(node.p, neighbor.p);
        const tilt = 1 - Math.abs(dot(node.n, neighbor.n));
        const cost = d * (1 + 1.35 * (1 - adhesion) + 1.6 * tilt);
        const tentative = (gScore.get(current.id) ?? Infinity) + cost;
        if (tentative < (gScore.get(neighborId) ?? Infinity)) {
          cameFrom.set(neighborId, current.id);
          gScore.set(neighborId, tentative);
          open.push({ id: neighborId, f: tentative + dist(neighbor.p, goal.p) });
        }
      }
    }
    return null;
  }

  serialize() {
    return {
      materials: { ...this.materialOverrides },
      pads: this.pads.map((p) => ({ id: p.id, patchId: p.patchId, u: p.u, v: p.v })),
      zones: this.zones.map((z) => ({ id: z.id, patchId: z.patchId, u: z.u, v: z.v, radius: z.radius })),
    };
  }

  restore(data) {
    if (!data) return;
    this.materialOverrides = { ...(data.materials ?? {}) };
    this.pads = (data.pads ?? []).map((p, i) => {
      const patch = this.patchById(p.patchId);
      return {
        id: p.id ?? `p${i + 1}`,
        patchId: p.patchId,
        u: p.u,
        v: p.v,
        p: patch ? patchPoint(patch, p.u, p.v) : [0, 0, 0],
        n: patch?.normal ?? [0, 0, 1],
        radius: 0.34,
      };
    });
    this.zones = (data.zones ?? []).map((z, i) => {
      const patch = this.patchById(z.patchId);
      return {
        id: z.id ?? `z${i + 1}`,
        patchId: z.patchId,
        u: z.u,
        v: z.v,
        p: patch ? patchPoint(patch, z.u, z.v) : [0, 0, 0],
        n: patch?.normal ?? [0, 0, 1],
        radius: z.radius ?? 0.62,
      };
    });
    this.revision++;
  }
}

const FEET = [
  { id: 'frente-esq', hip: [-0.022, 0, 0.03], phase: 0, front: true },
  { id: 'frente-dir', hip: [0.022, 0, 0.03], phase: 0.5, front: true },
  { id: 'tras-esq', hip: [-0.024, 0, -0.032], phase: 0.5, front: false },
  { id: 'tras-dir', hip: [0.024, 0, -0.032], phase: 0, front: false },
];

export class GeckoState {
  constructor(world) {
    this.world = world;
    this.feet = FEET.map((f) => ({
      ...f,
      nodeId: null,
      target: [0, 0, 0],
      normal: [0, 0, 1],
      contact: true,
      quality: 1,
      area: 0,
      adhesionForce: 0,
      shearForce: 0,
      normalLoad: 0,
      lift: 0,
    }));
    this.path = [];
    this.pathIndex = 0;
    this.goalNodeId = null;
    this.goal = null;
    this.stage = STAGES[0].id;
    this.mode = 'missao';
    this.speed = 0;
    this.distance = 0;
    this.up = [0, 0, 1];
    this.forward = [1, 0, 0];
    this.right = [1, 0, 0];
    this.position = [0, 0, 0];
    this.body = [0, 0, 0];
    this.slipping = false;
    this.recovering = false;
    this.stableNodeId = null;
    this.trail = [];
    this.events = [];
    this.revision = 0;
    this.reset();
  }

  reset(stage = this.stage) {
    const start = this.world.nearestNode([-1.8, 0.88, 0.02]);
    const node = start ?? this.world.nodes[0];
    this.stage = stage;
    this.path = [node.id];
    this.pathIndex = 0;
    this.goalNodeId = null;
    this.goal = null;
    this.speed = 0;
    this.distance = 0;
    this.slipping = false;
    this.recovering = false;
    this.trail = [];
    this.events = [];
    this.stableNodeId = node.id;
    this.position = [...node.p];
    for (const foot of this.feet) {
      foot.nodeId = node.id;
      foot.target = add(node.p, mul(node.n, 0.004));
      foot.normal = node.n;
      foot.contact = true;
      foot.quality = 1;
      foot.lift = 0;
    }
    this.syncFrame(node);
    this.revision++;
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === STAGE_FREE) {
      this.goal = null;
      this.goalNodeId = null;
      this.path = [this.currentNode().id];
      this.pathIndex = 0;
    }
    this.revision++;
  }

  setStage(stageId) {
    const stage = STAGES.find((s) => s.id === stageId);
    if (!stage) return false;
    this.reset(stage.id);
    this.goal = stage.goal;
    this.goalNodeId = this.nodeFor(stage.goal)?.id ?? null;
    if (this.goalNodeId) this.repath();
    return true;
  }

  nodeFor(spec) {
    if (!spec) return null;
    const patch = this.world.patchById(spec.patch);
    if (!patch) return null;
    const p = patchPoint(patch, spec.u, spec.v);
    return this.world.nearestNode(p, 0.75);
  }

  currentNode() {
    return this.world.nodeById.get(this.path[this.pathIndex]) ?? this.world.nodes[0];
  }

  setGoal(point) {
    const node = this.world.nearestNode(point, 1.1);
    if (!node) return false;
    if (node.id === this.currentNode().id) {
      this.goal = null;
      this.goalNodeId = null;
      this.path = [node.id];
      this.pathIndex = 0;
      this.events.push({ type: 'chegada', detail: 'A lagartixa já está neste ponto.' });
      this.revision++;
      return true;
    }
    this.goal = point;
    this.goalNodeId = node.id;
    return this.repath();
  }

  repath() {
    const from = this.currentNode();
    if (!from || !this.goalNodeId) return false;
    const path = this.world.findPath(from.id, this.goalNodeId);
    if (!path || path.length < 2) {
      this.path = [from.id];
      this.pathIndex = 0;
      this.events.push({ type: 'sem-rota', detail: 'Não há rota aderente até o destino.' });
      this.revision++;
      return false;
    }
    this.path = path;
    this.pathIndex = 0;
    this.events.push({ type: 'rota', detail: `Rota com ${path.length - 1} passos.` });
    this.revision++;
    return true;
  }

  refreshAfterWorldChange() {
    if (this.goalNodeId) {
      const goalNode = this.world.nodeById.get(this.goalNodeId);
      const reachable = goalNode && !this.world.isBlocked(goalNode);
      if (!reachable) {
        this.goal = null;
        this.goalNodeId = null;
        this.path = [this.currentNode().id];
        this.pathIndex = 0;
        this.events.push({ type: 'rota-perdida', detail: 'O destino ficou inacessível.' });
      } else {
        this.repath();
      }
    }
    this.revision++;
  }

  nodeCost(node) {
    const adhesion = this.world.adhesionAt(node);
    return adhesion < MIN_ADHESION ? Infinity : adhesion;
  }

  step(dt = FIXED_DT) {
    const world = this.world;
    const node = this.currentNode();
    const adhesion = world.adhesionAt(node);
    const load = Math.max(0, -dot(node.n, [0, 1, 0]));
    const quality = clamp((adhesion - 0.12) * 1.25 - load * 0.22);

    if (adhesion < MIN_ADHESION || quality < 0.2) {
      if (!this.recovering) {
        this.recovering = true;
        this.slipping = true;
        this.events.push({ type: 'sem-aderencia', detail: 'Aderência insuficiente: recuando ao último ponto firme.' });
      }
      this.speed = lerp(this.speed, 0, 1 - Math.exp(-8 * dt));
      if (this.speed < 0.02 && this.stableNodeId && this.stableNodeId !== node.id) {
        const stable = world.nodeById.get(this.stableNodeId);
        if (stable) {
          this.path = [stable.id];
          this.pathIndex = 0;
          this.recovering = false;
        }
      }
    } else {
      if (this.recovering) {
        this.recovering = false;
        this.events.push({ type: 'estavel', detail: 'Aderência recuperada.' });
      }
      this.slipping = false;
    }

    const targetSpeed = this.recovering ? 0 : 0.34 * (0.45 + 0.55 * quality);
    this.speed = lerp(this.speed, targetSpeed, 1 - Math.exp(-6 * dt));

    if (!this.recovering && this.pathIndex < this.path.length - 1) {
      const next = world.nodeById.get(this.path[this.pathIndex + 1]);
      if (next) {
        const d = dist(this.position, next.p);
        const travel = Math.min(d, this.speed * dt);
        if (travel > 0) {
          this.position = add(this.position, mul(norm(sub(next.p, this.position)), travel));
          this.distance += travel;
        }
        if (d < 0.07) {
          this.pathIndex++;
          const arrived = world.nodeById.get(this.path[this.pathIndex]);
          this.stableNodeId = arrived.id;
          this.onArrive(arrived);
        }
      }
    }

    this.updateFeet(dt);
    this.syncFrame(node);
    this.updateTrail();
    this.revision++;
  }

  onArrive(node) {
    this.events.push({
      type: 'passo',
      detail: `${REGIONS[node.region]?.name ?? node.region} · aderência ${(this.world.adhesionAt(node) * 100).toFixed(0)}%.`,
    });
    if (this.goalNodeId && node.id === this.goalNodeId) {
      this.events.push({ type: 'chegada', detail: 'Destino alcançado.' });
      if (this.mode === 'missao') this.advanceStage();
    }
  }

  advanceStage() {
    const index = STAGES.findIndex((s) => s.id === this.stage);
    const next = STAGES[index + 1];
    if (next) {
      this.stage = next.id;
      this.goal = next.goal;
      this.goalNodeId = this.nodeFor(next.goal)?.id ?? null;
      if (this.goalNodeId) this.repath();
      this.events.push({ type: 'estagio', detail: `Novo estágio: ${next.name}.` });
    } else {
      this.mode = STAGE_FREE;
      this.goal = null;
      this.goalNodeId = null;
      this.events.push({ type: 'livre', detail: 'Modo livre liberado.' });
    }
  }

  updateFeet(dt) {
    const world = this.world;
    const path = this.path;
    const index = this.pathIndex;
    const lookAhead = this.forward;
    const body = this.body;
    for (const foot of this.feet) {
      const offset = foot.front ? 2 : -1;
      const targetIndex = clamp(index + offset, 0, path.length - 1);
      const targetNode = world.nodeById.get(path[targetIndex]) ?? this.currentNode();
      const local = foot.hip;
      const desired = add(
        body,
        add(add(mul(this.right, local[0]), mul(lookAhead, local[2])), mul(this.up, local[1]))
      );
      const anchor = world.nearestNode(desired, 0.7) ?? targetNode;
      const delta = sub(desired, anchor.p);
      const along = dot(delta, anchor.n);
      const projected = add(anchor.p, sub(delta, mul(anchor.n, along)));
      const spread = sub(projected, body);
      const bodyDelta = sub(body, anchor.p);
      const bodyOnPlane = add(
        anchor.p,
        sub(bodyDelta, mul(anchor.n, dot(bodyDelta, anchor.n)))
      );
      const tangent = sub(projected, bodyOnPlane);
      const limited = len(tangent) > 0.072
        ? add(bodyOnPlane, mul(tangent, 0.072 / len(tangent)))
        : projected;
      const phase = (this.distance / 0.11 + foot.phase) % 1;
      const swinging = phase < 0.34;
      const target = add(limited, mul(anchor.n, 0.004));
      foot.lift = swinging ? Math.sin((phase / 0.34) * Math.PI) * 0.012 : 0;
      foot.target = target;
      foot.normal = anchor.n;
      foot.nodeId = anchor.id;
      const material = MATERIALS[world.nodeMaterial(anchor)];
      const load = Math.max(0, -dot(anchor.n, [0, 1, 0]));
      const quality = clamp((material.adhesion - 0.12) * 1.25 - load * 0.22);
      foot.quality = quality;
      foot.contact = !swinging;
      foot.area = material.contactArea * clamp(quality) * (foot.contact ? 1 : 0.25);
      foot.adhesionForce = clamp(quality * material.adhesion);
      foot.shearForce = clamp(this.speed / 0.4) * material.friction;
      foot.normalLoad = load;
    }
  }

  syncFrame(node) {
    const normal = node.n;
    let forward = [this.forward[0], this.forward[1], this.forward[2]];
    if (this.pathIndex < this.path.length - 1) {
      const next = this.world.nodeById.get(this.path[this.pathIndex + 1]);
      if (next) forward = norm(sub(next.p, this.position));
    }
    const tangent = sub(forward, mul(normal, dot(forward, normal)));
    forward = len(tangent) > 1e-4 ? norm(tangent) : this.forward;
    const right = norm(cross(normal, forward));
    this.up = normal;
    this.forward = forward;
    this.right = right;
    this.body = add(this.position, mul(normal, 0.022));
  }

  updateTrail() {
    const last = this.trail[this.trail.length - 1];
    if (!last || dist(last.p, this.position) > 0.12) {
      const node = this.currentNode();
      this.trail.push({
        p: [...this.position],
        n: [...node.n],
        region: node.region,
        adhesion: this.world.adhesionAt(node),
        quality: clamp((this.world.adhesionAt(node) - 0.12) * 1.25),
        t: this.distance,
      });
      if (this.trail.length > 90) this.trail.shift();
    }
  }

  drainEvents() {
    const events = this.events;
    this.events = [];
    return events;
  }

  snapshot() {
    return {
      stage: this.stage,
      mode: this.mode,
      position: [...this.position],
      distance: this.distance,
      feet: this.feet.map((f) => ({
        id: f.id,
        target: [...f.target],
        normal: [...f.normal],
        contact: f.contact,
        quality: f.quality,
        area: f.area,
        adhesionForce: f.adhesionForce,
        shearForce: f.shearForce,
        normalLoad: f.normalLoad,
      })),
      trail: this.trail.slice(-24).map((t) => ({ ...t, p: [...t.p], n: [...t.n] })),
    };
  }
}
