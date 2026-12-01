import type { QualityProfile } from '../core/quality';

/** Dimensões da placa (unidades de cena). */
export const PLATE = {
  halfX: 1.2,
  halfZ: 0.8,
  thickness: 0.085,
  /** Recuo útil onde a rede pode crescer (evita as bordas chanfradas). */
  innerX: 1.06,
  innerZ: 0.66,
};

export interface GNode {
  id: number;
  x: number;
  z: number;
  /** Potencial de nutriente local (0..1). */
  p: number;
  /** Raio do blob de junção. */
  radius: number;
  food: boolean;
  alive: boolean;
  age: number;
}

export type EdgeState = 'growing' | 'mature' | 'dying' | 'orphan';

export interface GEdge {
  id: number;
  /** Nó de origem (sempre existe). */
  a: number;
  /** Nó de destino quando maduro; -1 enquanto cresce ou após órfão. */
  b: number;
  /** Início e fim atuais do vaso (o fim acompanha a comida quando ela se move). */
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  /** Direção inicial e curvatura lateral do traçado. */
  dirX: number;
  dirZ: number;
  arc: number;
  length: number;
  /** Distância já percorrida pela ponta. */
  progress: number;
  state: EdgeState;
  /** Fluxo assinado de a para b. */
  flux: number;
  radius: number;
  vigor: number;
  age: number;
  /** Tempo acumulado abaixo do limiar de fluxo. */
  stale: number;
  /** Direção do fluxo suavizada para o shader (-1..1). */
  flowDir: number;
  /** Alvo de crescimento quando o vaso ainda está em formação. */
  targetFood: number;
  growNoise: number;
}

export interface FoodState {
  id: number;
  nodeId: number;
  x: number;
  z: number;
  amount: number;
  /** Tempo de dissolução ao ser removida. */
  dying: number;
  seed: number;
}

export interface NetworkStats {
  foods: number;
  nodes: number;
  edges: number;
  length: number;
  meanFlux: number;
  meanRadius: number;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const TAU = Math.PI * 2;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Modelo computacional inspirado no transporte de Physarum: um grafo esparso
 * de vasos com fluxo, espessura inercial e crescimento estocástico com atraso.
 *
 * NÃO é uma simulação celular e NÃO resolve menor caminho. Os vasos crescem por
 * sondagem local, com desvio angular; muitos ramos erram o alvo e morrem no
 * vazio; troncos já-engordados se mantêm por inércia mesmo quando existir rota
 * melhor. Remover ou mover a comida nunca produz um desenho "correto": a rede
 * apenas reage, e a reação é parcial.
 */
export class PhysarumNetwork {
  nodes: GNode[] = [];
  edges: GEdge[] = [];
  foods: FoodState[] = [];
  time = 0;

  private nextId = 1;
  private rand: () => number;

  private static readonly GROW_SPEED = 0.22;
  private static readonly SPROUT_RATE = 1.6;
  private static readonly TRANSPORT_GAIN = 0.6;
  private static readonly LEAK = 1.4;
  private static readonly UPTAKE = 0.12;
  private static readonly GROW_COST = 0.05;
  private static readonly RESPIRATION = 0.022;
  private static readonly PRUNE_FLUX = 0.025;
  private static readonly R_MIN = 0.0035;
  private static readonly R_MAX = 0.03;
  /** Oferta limitada de cada fonte: o excedente é disputado entre os condutos. */
  private static readonly FOOD_OUTPUT = 0.62;
  /** Alcance da influência química de uma fonte sobre a ponta em crescimento. */
  private static readonly SENSE_RANGE = 1.7;

  constructor(private profile: QualityProfile) {
    this.rand = mulberry32(profile.seed);
    this.seedNetwork();
  }

  // ------------------------------------------------------------------ estado

  private seedNetwork(): void {
    // Três fontes de alimento e um protoplasma inicial modesto: a composição
    // abre com poucos ramos, como uma placa recém-inoculada.
    this.addFood(-0.62, -0.22);
    this.addFood(0.5, 0.31);
    this.addFood(0.02, -0.44);

    const seedNode = this.createNode(-0.16, 0.04, false);
    seedNode.p = 0.5;
    seedNode.radius = 0.016;

    // três ponteiros iniciais, cada um aimed a uma das fontes
    for (const food of this.foods) {
      const dx = food.x - seedNode.x;
      const dz = food.z - seedNode.z;
      const d = Math.hypot(dx, dz) || 1;
      const spread = (this.rand() - 0.5) * 0.7;
      const ca = Math.cos(spread);
      const sa = Math.sin(spread);
      this.sprout(
        seedNode.id,
        (dx / d) * ca - (dz / d) * sa,
        (dx / d) * sa + (dz / d) * ca,
        Math.min(d * 0.55, 0.34),
        food.id,
      );
    }
  }

  private createNode(x: number, z: number, food: boolean): GNode {
    const node: GNode = {
      id: this.nextId++,
      x,
      z,
      p: food ? 1 : 0.05,
      radius: food ? 0.02 : 0.008,
      food,
      alive: true,
      age: 0,
    };
    this.nodes.push(node);
    return node;
  }

  private nodeById(id: number): GNode | undefined {
    for (const node of this.nodes) if (node.id === id) return node;
    return undefined;
  }

  // ------------------------------------------------------------------ alimento

  addFood(x: number, z: number): FoodState {
    const node = this.createNode(clamp(x, -PLATE.innerX, PLATE.innerX), clamp(z, -PLATE.innerZ, PLATE.innerZ), true);
    const food: FoodState = { id: node.id, nodeId: node.id, x: node.x, z: node.z, amount: 1, dying: 0, seed: this.rand() };
    this.foods.push(food);
    // A chegada da comida provoca uma reação local: a rede se estende em direção a ela.
    const nearest = this.nearestNode(node.x, node.z, 0.75);
    if (nearest) {
      this.sprout(nearest.id, node.x - nearest.x, node.z - nearest.z, 0.22, food.id);
    }
    return food;
  }

  moveFood(foodId: number, x: number, z: number): void {
    const food = this.foods.find((f) => f.id === foodId);
    if (!food || food.dying > 0) return;
    const node = this.nodeById(food.nodeId);
    if (!node) return;
    const nx = clamp(x, -PLATE.innerX, PLATE.innerX);
    const nz = clamp(z, -PLATE.innerZ, PLATE.innerZ);
    const dx = nx - node.x;
    const dz = nz - node.z;
    const dist = Math.hypot(dx, dz);
    node.x = nx;
    node.z = nz;
    food.x = nx;
    food.z = nz;

    let reconnected = false;
    for (const edge of this.edges) {
      if (edge.state === 'dying' || edge.state === 'orphan') continue;
      if (edge.targetFood === food.id) {
        edge.length = Math.max(0.08, dist);
        const inv = 1 / (dist || 1);
        edge.dirX = dx * inv;
        edge.dirZ = dz * inv;
        edge.arc *= 0.5;
        continue;
      }
      if (edge.b === food.id) {
        // vaso maduro ligado à comida: ele estica, perde fluxo e pode romper
        edge.endX = nx;
        edge.endZ = nz;
        const stretch = Math.abs(dist - edge.length) / Math.max(0.05, edge.length);
        edge.length = Math.max(0.08, dist);
        edge.flux *= 0.45;
        if (stretch > 0.7) {
          edge.state = 'dying';
          edge.b = -1;
          reconnected = true;
        }
      }
    }

    // A rede tenta refazer o caminho: uma nova ponteira nasce em direção à nova
    // posição da comida. Nem sempre consegue — o desvio aleatório pode falhar.
    if (reconnected || dist > 0.05) {
      const origin = this.nearestNode(nx, nz, 0.9);
      if (origin) {
        const spread = (this.rand() - 0.5) * 0.9;
        const ca = Math.cos(spread);
        const sa = Math.sin(spread);
        const dxn = nx - origin.x;
        const dzn = nz - origin.z;
        const d = Math.hypot(dxn, dzn) || 1;
        this.sprout(
          origin.id,
          (dxn / d) * ca - (dzn / d) * sa,
          (dxn / d) * sa + (dzn / d) * ca,
          Math.min(d * 0.5, 0.3),
          food.id,
        );
      }
    }
  }

  removeFood(foodId: number): void {
    const index = this.foods.findIndex((f) => f.id === foodId);
    if (index < 0) return;
    const food = this.foods[index];
    food.dying = 0.0001;
    for (const edge of this.edges) {
      if (edge.b === food.id || edge.targetFood === food.id) {
        edge.state = 'orphan';
        edge.b = -1;
        edge.targetFood = -1;
        edge.flux *= 0.35;
      }
    }
    const node = this.nodeById(food.nodeId);
    if (node) node.alive = false;
  }

  // ------------------------------------------------------------------ crescimento

  private sprout(fromId: number, dirX: number, dirZ: number, length: number, targetFood: number): GEdge | null {
    if (this.edges.length >= this.profile.maxEdges) return null;
    const from = this.nodeById(fromId);
    if (!from) return null;
    const len = Math.hypot(dirX, dirZ) || 1;
    const edge: GEdge = {
      id: this.nextId++,
      a: fromId,
      b: -1,
      startX: from.x,
      startZ: from.z,
      endX: from.x + (dirX / len) * 0.012,
      endZ: from.z + (dirZ / len) * 0.012,
      dirX: dirX / len,
      dirZ: dirZ / len,
      arc: (this.rand() - 0.5) * 0.45,
      length: Math.max(0.08, length),
      progress: 0,
      state: 'growing',
      flux: 0,
      radius: PhysarumNetwork.R_MIN * 0.75,
      vigor: 0.6 + this.rand() * 0.9,
      age: 0,
      stale: 0,
      flowDir: 1,
      targetFood,
      growNoise: this.rand() * TAU,
    };
    this.edges.push(edge);
    return edge;
  }

  private nearestNode(x: number, z: number, maxDist: number): GNode | null {
    let best: GNode | null = null;
    let bestD = maxDist * maxDist;
    for (const node of this.nodes) {
      if (!node.alive || node.food) continue;
      const dx = node.x - x;
      const dz = node.z - z;
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = node;
      }
    }
    return best;
  }

  private nearestFood(x: number, z: number): FoodState | null {
    let best: FoodState | null = null;
    let bestD = Infinity;
    for (const food of this.foods) {
      if (food.dying > 0) continue;
      const d = Math.hypot(food.x - x, food.z - z);
      if (d < bestD) {
        bestD = d;
        best = food;
      }
    }
    return best;
  }

  private foodById(id: number): FoodState | undefined {
    return this.foods.find((f) => f.id === id && f.dying <= 0);
  }

  // ------------------------------------------------------------------ passo

  step(dt: number): void {
    this.time += dt;
    const nodes = this.nodes;
    const edges = this.edges;

    // --- 1. fluxo nos vasos -------------------------------------------------
    for (const edge of edges) {
      const from = this.nodeById(edge.a);
      if (!from || !from.alive) {
        edge.state = 'dying';
        continue;
      }
      // o traçado acompanha os nós: mover a comida estica o vaso de imediato
      edge.startX = from.x;
      edge.startZ = from.z;
      if (edge.b >= 0) {
        const to = this.nodeById(edge.b);
        if (to) {
          edge.endX = to.x;
          edge.endZ = to.z;
        }
      }
      const to = edge.b >= 0 ? this.nodeById(edge.b) : undefined;
      // enquanto a ponta cresce não há transporte: o nutriente entra pelo
      // contato, não pela veia
      const drive = to ? from.p - to.p : 0;
      const conductivity = clamp((edge.radius / 0.013) ** 3, 0.03, 3);
      edge.flux += dt * (drive * PhysarumNetwork.TRANSPORT_GAIN * conductivity);
      edge.flux -= dt * PhysarumNetwork.LEAK * Math.abs(edge.flux) * 0.6;
      edge.flux = clamp(edge.flux, -1, 1);
      const sign = edge.flux >= 0 ? 1 : -1;
      edge.flowDir += (sign - edge.flowDir) * clamp(dt * 2.4, 0, 1);
      edge.age += dt;

      const magnitude = Math.abs(edge.flux);
      if (edge.state === 'mature' || edge.state === 'growing') {
        if (magnitude < PhysarumNetwork.PRUNE_FLUX) edge.stale += dt;
        else edge.stale = Math.max(0, edge.stale - dt * 1.6);
      }
    }

    // --- 2. potencial dos nós ---------------------------------------------
    // Cada fonte tem oferta limitada: o excedente é disputado entre os
    // condutos, e é essa disputa que engrossa uns veios e deixa outros finos.
    for (const foodNode of nodes) {
      if (!foodNode.food || !foodNode.alive) continue;
      let total = 0;
      const feeders: GEdge[] = [];
      for (const edge of edges) {
        if (edge.b !== foodNode.id) continue;
        const out = Math.max(0, -edge.flux);
        if (out > 0) {
          total += out;
          feeders.push(edge);
        }
      }
      if (total > PhysarumNetwork.FOOD_OUTPUT && total > 0) {
        const scale = PhysarumNetwork.FOOD_OUTPUT / total;
        for (const edge of feeders) edge.flux *= scale;
      }
    }

    const inflow = new Map<number, number>();
    for (const edge of edges) {
      if (edge.state === 'dying' || edge.state === 'orphan') continue;
      const from = this.nodeById(edge.a);
      if (!from) continue;
      const to = edge.b >= 0 ? this.nodeById(edge.b) : undefined;
      if (to) {
        // balanço de massa: o que entra num nó sai do vizinho
        inflow.set(to.id, (inflow.get(to.id) ?? 0) + edge.flux);
        inflow.set(from.id, (inflow.get(from.id) ?? 0) - edge.flux);
      } else if (edge.targetFood >= 0) {
        // a ponta em formação puxa nutriente da comida que persegue: quanto mais
        // perto, mais a junção de origem é alimentada
        const food = this.foodById(edge.targetFood);
        if (food) {
          const d = Math.hypot(food.x - edge.endX, food.z - edge.endZ);
          const desire = clamp(1 - d / PhysarumNetwork.SENSE_RANGE, 0.18, 1);
          inflow.set(from.id, (inflow.get(from.id) ?? 0) + desire * 0.45);
        }
      }
    }
    for (const node of nodes) {
      if (!node.alive || node.food) continue;
      const net = inflow.get(node.id) ?? 0;
      node.p = clamp(node.p + dt * (PhysarumNetwork.UPTAKE * net - PhysarumNetwork.RESPIRATION), 0, 1);
      node.age += dt;
      const degree = this.degreeOf(node.id);
      const target = 0.008 + 0.03 * node.p * clamp(degree / 3, 0.35, 1.6);
      node.radius += (target - node.radius) * clamp(dt * 1.6, 0, 1);
    }

    // --- 3. crescimento das pontas ----------------------------------------
    for (const edge of edges) {
      if (edge.state !== 'growing') continue;
      const from = this.nodeById(edge.a);
      if (!from) {
        edge.state = 'dying';
        continue;
      }
      const wander = 0.84 + 0.16 * Math.sin(this.time * 0.7 + edge.growNoise);
      let speed: number;
      let targetFood = edge.targetFood;
      if (targetFood >= 0) {
        const food = this.foodById(targetFood);
        if (!food) {
          edge.state = 'orphan';
          edge.targetFood = -1;
          continue;
        }
        const d = Math.hypot(food.x - edge.endX, food.z - edge.endZ);
        const desire = clamp(1 - d / PhysarumNetwork.SENSE_RANGE, 0.2, 1);
        // a chemotaxia guia a ponta mesmo em territory pobre
        speed = PhysarumNetwork.GROW_SPEED * edge.vigor * desire * wander * (0.55 + 0.45 * Math.min(1, from.p * 2.2));
      } else {
        // exploração espontânea: depende da energia local e morre no vazio
        speed = PhysarumNetwork.GROW_SPEED * edge.vigor * wander * 0.7 * clamp((from.p - 0.12) / 0.4, 0, 1);
      }
      if (speed <= 0.0001) {
        edge.stale += dt;
        if (edge.stale > 8) edge.state = 'dying';
        continue;
      }
      edge.stale = 0;
      edge.progress = Math.min(edge.length, edge.progress + speed * dt);
      const u = edge.progress / edge.length;
      const pt = bezierPoint(edge, u);
      edge.endX = pt.x;
      edge.endZ = pt.z;
      from.p = clamp(from.p - dt * PhysarumNetwork.GROW_COST, 0, 1);

      // encaixe em nós existentes (loops) ou chegada ao fim planejado
      const near = this.nearestNode(pt.x, pt.z, 0.03);
      if (near && near.id !== edge.a && edge.progress > 0.02) {
        edge.b = near.id;
        edge.state = 'mature';
        edge.length = Math.max(0.05, Math.hypot(near.x - edge.startX, near.z - edge.startZ));
        edge.endX = near.x;
        edge.endZ = near.z;
        continue;
      }
      if (edge.progress >= edge.length - 1e-4) {
        const food = targetFood >= 0 ? this.foodById(targetFood) : undefined;
        if (food && Math.hypot(food.x - pt.x, food.z - pt.z) < 0.05) {
          edge.b = food.nodeId;
          edge.state = 'mature';
          edge.endX = food.x;
          edge.endZ = food.z;
          continue;
        }
        if (this.nodes.length < this.profile.maxNodes) {
          const node = this.createNode(pt.x, pt.z, false);
          node.p = Math.max(from.p * 0.7, 0.12);
          edge.b = node.id;
          edge.state = 'mature';
          edge.endX = node.x;
          edge.endZ = node.z;
          // a ponta continua: uma nova ponteira nasce na junção recém-criada
          if (food) {
            const dx = food.x - node.x;
            const dz = food.z - node.z;
            const d = Math.hypot(dx, dz) || 1;
            const spread = (this.rand() - 0.5) * 0.55;
            const ca = Math.cos(spread);
            const sa = Math.sin(spread);
            this.sprout(
              node.id,
              (dx / d) * ca - (dz / d) * sa,
              (dx / d) * sa + (dz / d) * ca,
              Math.min(d * 0.6, 0.34),
              food.id,
            );
          }
        } else {
          edge.state = 'dying';
        }
      }
    }

    // --- 4. espessura, reconhecimento e abandono --------------------------
    for (const edge of edges) {
      const magnitude = Math.abs(edge.flux);
      let target = PhysarumNetwork.R_MIN;
      if (edge.state === 'mature') {
        target = clamp(0.0035 + Math.pow(magnitude, 1.5) * 0.05, PhysarumNetwork.R_MIN, PhysarumNetwork.R_MAX);
      } else if (edge.state === 'growing') {
        target = clamp(0.004 + magnitude * 0.01, PhysarumNetwork.R_MIN * 0.8, 0.009);
      } else if (edge.state === 'orphan') {
        target = 0;
      }
      // engrossar é lento; enfraquecer é mais lento ainda (o vaso resiste)
      const rate = target > edge.radius ? 0.26 : 0.22;
      edge.radius += (target - edge.radius) * clamp(dt * rate, 0, 1);

      if (edge.state === 'mature' && edge.stale > 3.5 && edge.radius < PhysarumNetwork.R_MIN * 1.4) {
        edge.state = 'dying';
      }
      if (edge.state === 'dying') {
        edge.radius -= dt * 0.022;
        if (edge.radius <= 0.0005) edge.radius = 0;
      }
    }

    // --- 5. ramificação ----------------------------------------------------
    if (this.edges.length < this.profile.maxEdges && this.nodes.length < this.profile.maxNodes) {
      for (const node of nodes) {
        if (!node.alive || node.food) continue;
        if (node.p < 0.12) continue;
        if (this.degreeOf(node.id) > 4) continue;
        // o crescimento desacelera conforme a rede cobre a placa
        const damping = (12 / (12 + this.nodes.length)) ** 1.2;
        const chance = PhysarumNetwork.SPROUT_RATE * (node.p - 0.12) * edgeFactor(node, this.edges) * damping;
        if (this.rand() < chance * dt) {
          const food = this.nearestFood(node.x, node.z);
          const candidates: { dirX: number; dirZ: number; length: number }[] = [];
          let targetFood = -1;
          if (food && this.rand() < 0.74) {
            targetFood = food.id;
            const dx = food.x - node.x;
            const dz = food.z - node.z;
            const d = Math.hypot(dx, dz) || 1;
            // a chemotaxia é aproximada: três candidatos, todos com desvio
            for (let i = 0; i < 3; i++) {
              const angle = Math.atan2(dz, dx) + (this.rand() - 0.5) * 1.6;
              candidates.push({
                dirX: Math.cos(angle),
                dirZ: Math.sin(angle),
                length: Math.min(d * 1.1, 0.44),
              });
            }
          } else {
            // exploração espontânea: muitos destes ramos morrem no vazio
            for (let i = 0; i < 4; i++) {
              const angle = this.rand() * TAU;
              candidates.push({
                dirX: Math.cos(angle),
                dirZ: Math.sin(angle),
                length: 0.14 + this.rand() * 0.22,
              });
            }
          }
          // escolhe a direção menos congestionada: a rede se espalha em vez de
          // se emaranhar no mesmo ponto
          let chosen = candidates[0];
          let bestCrowd = Infinity;
          for (const candidate of candidates) {
            const px = node.x + candidate.dirX * 0.16;
            const pz = node.z + candidate.dirZ * 0.16;
            const crowd = this.crowding(px, pz, 0.13);
            if (crowd < bestCrowd) {
              bestCrowd = crowd;
              chosen = candidate;
            }
          }
          this.sprout(node.id, chosen.dirX, chosen.dirZ, chosen.length, targetFood);
        }
      }
    }

    // --- 6. limpeza --------------------------------------------------------
    for (let i = this.edges.length - 1; i >= 0; i--) {
      const edge = this.edges[i];
      if (edge.radius <= 0.0004 && edge.state !== 'growing') this.edges.splice(i, 1);
    }
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const node = this.nodes[i];
      if (node.food) continue;
      if (this.degreeOf(node.id) === 0 && node.age > 3) {
        node.alive = false;
        this.nodes.splice(i, 1);
      }
    }
    for (let i = this.foods.length - 1; i >= 0; i--) {
      const food = this.foods[i];
      if (food.dying <= 0) continue;
      food.dying += 0.016;
      if (food.dying > 1) this.foods.splice(i, 1);
    }
  }

  private degreeOf(nodeId: number): number {
    let degree = 0;
    for (const edge of this.edges) {
      if (edge.a === nodeId || edge.b === nodeId) degree++;
    }
    return degree;
  }

  /** Quantos nós occupancy a vizinhança — evita que a rede se emaranhe. */
  private crowding(x: number, z: number, radius: number): number {
    let count = 0;
    const r2 = radius * radius;
    for (const node of this.nodes) {
      if (!node.alive) continue;
      const dx = node.x - x;
      const dz = node.z - z;
      if (dx * dx + dz * dz < r2) count++;
    }
    return count;
  }

  // ------------------------------------------------------------------ leitura

  stats(): NetworkStats {
    let length = 0;
    let flux = 0;
    let radius = 0;
    let count = 0;
    for (const edge of this.edges) {
      length += edge.length;
      flux += Math.abs(edge.flux);
      radius += edge.radius;
      count++;
    }
    return {
      foods: this.foods.filter((f) => f.dying <= 0).length,
      nodes: this.nodes.filter((n) => n.alive && !n.food).length,
      edges: count,
      length,
      meanFlux: count ? flux / count : 0,
      meanRadius: count ? radius / count : 0,
    };
  }

  /** Nó mais ativo — usado para enquadrar a vista macro. */
  hottestNode(): GNode | null {
    let best: GNode | null = null;
    let bestScore = -1;
    for (const node of this.nodes) {
      if (!node.alive) continue;
      let score = node.p + node.radius * 8;
      for (const edge of this.edges) {
        if (edge.a === node.id || edge.b === node.id) score += Math.abs(edge.flux) * 0.6;
      }
      if (score > bestScore) {
        bestScore = score;
        best = node;
      }
    }
    return best;
  }
}

function edgeFactor(node: GNode, edges: GEdge[]): number {
  let factor = 1;
  for (const edge of edges) {
    if (edge.a === node.id) factor -= 0.13;
  }
  return clamp(factor, 0.12, 1);
}

function bezierPoint(edge: GEdge, u: number): { x: number; z: number } {
  const mx = (edge.startX + edge.endX) * 0.5;
  const mz = (edge.startZ + edge.endZ) * 0.5;
  const px = -edge.dirZ;
  const pz = edge.dirX;
  const ctrlX = mx + px * edge.arc * edge.length;
  const ctrlZ = mz + pz * edge.arc * edge.length;
  const inv = 1 - u;
  const x = inv * inv * edge.startX + 2 * inv * u * ctrlX + u * u * edge.endX;
  const z = inv * inv * edge.startZ + 2 * inv * u * ctrlZ + u * u * edge.endZ;
  return { x, z };
}
