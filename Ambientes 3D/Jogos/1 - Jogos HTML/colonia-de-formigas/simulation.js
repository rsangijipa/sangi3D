(function (root) {
  'use strict';

  /**
   * Reference Species: Atta sexdens (Saúva-limão / Brazilian Leafcutter Ant)
   * Castes: 'queen', 'major' (soldier), 'media' (forager), 'minor' (nurse/gardener), 'excavator'
   * States: 'explore', 'harvest', 'return', 'tend', 'excavate', 'patrol', 'shelter'
   */
  const nodes = [
    { x: 0.0,  y:  0.18, z: 0.14, n: 'Olheiro Principal', type: 'entrance' },
    { x: -2.9, y:  0.48, z: 0.22, n: 'Folhas Oeste',      type: 'food' },
    { x:  3.1, y:  0.48, z: 0.18, n: 'Folhas Leste',      type: 'food' },
    { x: -1.55,y: -1.05, z: 0.10, n: 'Galeria Oeste',     type: 'gallery' },
    { x:  1.65,y: -1.00, z: 0.10, n: 'Galeria Leste',     type: 'gallery' },
    { x:  0.0, y: -2.45, z: 0.06, n: 'Câmara Real & Berçário', type: 'nursery' },
    { x: -3.15,y: -2.55, z: 0.08, n: 'Jardim de Fungos',  type: 'fungus' },
    { x:  3.15,y: -2.50, z: 0.08, n: 'Armazenamento',     type: 'storage' },
    { x: -1.85,y: -4.05, z: 0.05, n: 'Área de Descarte',  type: 'refuse' },
    { x:  1.55,y: -4.00, z: 0.05, n: 'Câmara Profunda',   type: 'gallery' },
    { x:  3.95,y: -4.15, z: 0.05, n: 'Nova Galeria',      type: 'excavation' },
    { x: -3.85,y: -3.95, z: 0.05, n: 'Câmara de Reserva', type: 'excavation' }
  ];

  const edges = [
    [0, 1], [0, 2], [0, 3], [0, 4],
    [3, 5], [4, 5], [3, 6], [4, 7],
    [5, 8], [5, 9], [6, 8], [7, 9],
    [8, 9], [9, 10], [7, 10], [8, 11], [6, 11]
  ].map(([a, b], i) => ({
    a, b, i,
    len: Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y)
  }));

  const defaults = {
    count: 130,
    evap: 0.085,
    diff: 0.055,
    explore: 0.24,
    food: 140
  };

  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function point(e, t) {
    const a = nodes[e.a];
    const b = nodes[e.b];
    const arch = 0.11 * Math.sin(t * Math.PI);
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t + arch,
      z: (a.z + (b.z - a.z) * t) + 0.07 * Math.sin(t * Math.PI)
    };
  }

  class Colony {
    constructor(seed = 126, params = {}) {
      this.seed = seed;
      this.p = { ...defaults, ...params };
      this.reset();
    }

    reset() {
      this.rand = rng(this.seed);
      this.time = 0;
      this.delivered = 0;
      this.visits = 0;
      this.raining = false;
      this.rainIntensity = 0;
      this.food = new Array(nodes.length).fill(0);
      this.food[1] = this.p.food;
      this.food[2] = Math.round(this.p.food * 0.75);
      this.broodCount = 68;
      this.fungusHealth = 0.85;

      this.edges = edges.map((e) => ({
        ...e,
        p: 0.04,       // food/trail pheromone
        alarm: 0.0,    // alarm/excavation pheromone
        blocked: false,
        open: e.i < 13,
        traffic: 0
      }));

      // Create biologically structured castes
      this.ants = [];
      for (let i = 0; i < this.p.count; i++) {
        let caste = 'media';
        let startNode = 5;
        let state = 'explore';
        if (i === 0) {
          caste = 'queen';
          startNode = 5;
          state = 'tend';
        } else if (i < 12) {
          caste = 'major'; // soldiers patrolling entrances & lower galleries
          startNode = i % 2 === 0 ? 0 : 4;
          state = 'patrol';
        } else if (i < 38) {
          caste = 'minor'; // nurses & fungus gardeners
          startNode = i % 2 === 0 ? 5 : 6;
          state = 'tend';
        } else if (i < 54) {
          caste = 'excavator';
          startNode = 9;
          state = 'excavate';
        }

        this.ants.push({
          id: i,
          caste,
          state,
          node: startNode,
          edge: -1,
          from: startNode,
          t: 0,
          carry: 'none', // 'none', 'leaf', 'soil', 'brood'
          speed: caste === 'queen' ? 0.08 : caste === 'major' ? 0.44 : (0.50 + this.rand() * 0.36),
          last: -1,
          wait: this.rand() * 2.5,
          phase: this.rand() * Math.PI * 2,
          angle: this.rand() * Math.PI * 2,
          localOffX: (this.rand() - 0.5) * 0.25,
          localOffY: (this.rand() - 0.5) * 0.12
        });
      }

      this.history = [];
      this.nextSample = 1;
      this.dig = 0;
      this.dig2 = 0;
      this.lastDelivery = 0;
    }

    setFood(n, v) {
      if (n !== 1 && n !== 2) return false;
      this.food[n] = Math.max(0, Math.min(999, Math.round(v)));
      return true;
    }

    setRaining(on) {
      this.raining = !!on;
    }

    toggle(i) {
      const e = this.edges[i];
      if (!e || !e.open) return false;
      e.blocked = !e.blocked;
      if (e.blocked) e.alarm = Math.min(3, e.alarm + 1.4);
      return true;
    }

    choose(a) {
      if (a.caste === 'queen') return;

      const opts = this.edges.filter((e) => e.open && !e.blocked && (e.a === a.node || e.b === a.node));
      if (!opts.length) return;
      const dest = (e) => (e.a === a.node ? e.b : e.a);

      const weights = opts.map((e) => {
        const n = dest(e);
        const g = nodes[n];
        let w = 0.12 + this.p.explore + Math.pow(e.p + 0.01, 1.35) * 3.4;

        // Rain drives surface ants underground
        if (this.raining && (n === 1 || n === 2) && a.carry === 'none') {
          w *= 0.08;
        }

        if (a.carry === 'leaf') {
          // Return leaf fragments to fungus garden (6) or nursery (5)
          const target = nodes[6];
          const d = Math.hypot(g.x - target.x, g.y - target.y);
          w *= 1 / Math.pow(0.35 + d, 2.1);
        } else if (a.carry === 'soil') {
          // Excavators haul soil pellets up to entrance mound (0)
          const d = Math.hypot(g.x - nodes[0].x, g.y - nodes[0].y);
          w *= 1 / Math.pow(0.35 + d, 2.0);
        } else if (a.caste === 'minor') {
          // Stay mostly in nursery (5), fungus (6), storage (7)
          if (n === 5 || n === 6 || n === 7) w *= 4.5;
          if (n === 1 || n === 2) w *= 0.05;
        } else if (a.caste === 'excavator') {
          if (n === 9 || n === 8 || n === 10 || n === 11) w *= 3.8;
        } else if (a.caste === 'major') {
          // Soldiers patrol entrances and upper galleries
          if (n === 0 || n === 3 || n === 4) w *= 2.8;
        } else {
          // Media foragers seek surface food
          if (this.food[n] > 0 && !this.raining) w *= 6.0;
          if (n === 0 && (this.food[1] + this.food[2] > 0) && !this.raining) w *= 2.2;
        }

        if (e.i === a.last && opts.length > 1) w *= 0.14;
        return Math.max(0.001, w);
      });

      let sum = weights.reduce((s, v) => s + v, 0);
      let x = this.rand() * sum;
      let k = 0;
      while (k < weights.length - 1 && (x -= weights[k]) > 0) k++;
      const e = opts[k];
      a.edge = e.i;
      a.from = a.node;
      a.t = 0;
      e.traffic++;
    }

    step(dt = 0.05) {
      this.time += dt;
      this.rainIntensity += ((this.raining ? 1 : 0) - this.rainIntensity) * Math.min(1, dt * 2.5);

      // Pheromone evaporation & diffusion
      const oldP = this.edges.map((e) => e.p);
      const oldA = this.edges.map((e) => e.alarm);
      for (const e of this.edges) {
        if (!e.open) continue;
        const neighbors = this.edges.filter(
          (f) => f.open && !f.blocked && f.i !== e.i && (f.a === e.a || f.b === e.a || f.a === e.b || f.b === e.b)
        );
        const avgP = neighbors.length ? neighbors.reduce((s, f) => s + oldP[f.i], 0) / neighbors.length : oldP[e.i];
        const avgA = neighbors.length ? neighbors.reduce((s, f) => s + oldA[f.i], 0) / neighbors.length : oldA[e.i];
        const evapRate = this.raining ? this.p.evap * 1.45 : this.p.evap;
        e.p = Math.max(0, oldP[e.i] * Math.exp(-evapRate * dt) + (e.blocked ? 0 : this.p.diff * (avgP - oldP[e.i]) * dt));
        e.alarm = Math.max(0, oldA[e.i] * Math.exp(-evapRate * 1.8 * dt) + this.p.diff * (avgA - oldA[e.i]) * dt);
      }

      // Autonomous ant agents
      for (const a of this.ants) {
        if (a.caste === 'queen') {
          a.phase += dt * 1.2;
          a.localOffX = Math.sin(a.phase * 0.4) * 0.14;
          a.localOffY = Math.cos(a.phase * 0.3) * 0.04;
          continue;
        }

        if (a.wait > 0) {
          a.wait -= dt;
          continue;
        }
        if (a.edge < 0) {
          this.choose(a);
          continue;
        }

        const e = this.edges[a.edge];
        if (e.blocked) {
          a.node = a.from;
          a.edge = -1;
          a.last = e.i;
          e.alarm = Math.min(3, e.alarm + 0.15 * dt);
          a.state = 'patrol';
          continue;
        }

        a.t += (a.speed * dt) / e.len;
        if (a.carry === 'leaf') {
          e.p = Math.min(5, e.p + 0.11 * dt);
        }

        if (a.t >= 1) {
          a.node = e.a === a.from ? e.b : e.a;
          a.last = e.i;
          a.edge = -1;
          a.t = 0;

          // Surface harvest
          if (a.carry === 'none' && this.food[a.node] > 0 && a.caste !== 'minor') {
            this.food[a.node]--;
            a.carry = 'leaf';
            a.state = 'return';
            a.wait = 0.25;
            this.visits++;
          }
          // Deliver leaf to fungus garden or nursery
          else if (a.carry === 'leaf' && (a.node === 6 || a.node === 5)) {
            a.carry = 'none';
            a.state = 'explore';
            this.delivered++;
            this.lastDelivery = this.time;
            this.fungusHealth = Math.min(1, this.fungusHealth + 0.004);
          }
          // Excavators pick up soil deep underground & drop at entrance mound
          else if (a.caste === 'excavator' && a.carry === 'none' && (a.node === 9 || a.node === 8)) {
            a.carry = 'soil';
            a.state = 'excavate';
            a.wait = 0.35;
          } else if (a.carry === 'soil' && a.node === 0) {
            a.carry = 'none';
            a.state = 'excavate';
          } else if (a.caste === 'minor' && a.node === 5) {
            a.state = 'tend';
            a.wait = 0.6 + this.rand() * 0.8;
          } else if (this.raining && a.node === 5) {
            a.state = 'shelter';
          } else {
            a.state = a.caste === 'major' ? 'patrol' : 'explore';
          }
        }
      }

      // Gradual tunnel excavation expansion
      if (this.delivered >= 8 && !this.edges[13].open) {
        this.dig = Math.min(1, this.dig + dt / 14);
        if (this.dig >= 1) {
          this.edges[13].open = true;
          this.edges[14].open = true;
        }
      }
      if (this.delivered >= 22 && !this.edges[15].open) {
        this.dig2 = Math.min(1, this.dig2 + dt / 16);
        if (this.dig2 >= 1) {
          this.edges[15].open = true;
          this.edges[16].open = true;
        }
      }

      if (this.time >= this.nextSample) {
        this.history.push({
          t: this.time,
          d: this.delivered,
          p: this.edges.reduce((s, e) => s + e.p, 0)
        });
        this.nextSample += 1;
      }
    }

    position(a) {
      if (a.edge < 0) {
        const n = nodes[a.node];
        return { x: n.x + a.localOffX, y: n.y + a.localOffY, z: n.z };
      }
      const e = this.edges[a.edge];
      return point(e, a.from === e.a ? Math.min(1, a.t) : 1 - Math.min(1, a.t));
    }

    snapshot() {
      return {
        schemaVersion: 2,
        experienceId: 'sangi-126',
        species: 'Atta sexdens',
        seed: this.seed,
        params: { ...this.p },
        food: [...this.food],
        blocked: this.edges.filter((e) => e.blocked).map((e) => e.i),
        time: this.time,
        delivered: this.delivered
      };
    }
  }

  const api = { Colony, nodes, edges, point, defaults, rng };
  if (typeof module !== 'undefined') module.exports = api;
  else root.AntSim = api;
})(globalThis);
