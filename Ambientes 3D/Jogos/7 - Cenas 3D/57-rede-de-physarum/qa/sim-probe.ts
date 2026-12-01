import { PhysarumNetwork } from '../src/sim/network';
import { DESKTOP, MOBILE } from '../src/core/quality';

const profile = process.argv.includes('--mobile') ? MOBILE : DESKTOP;
const network = new PhysarumNetwork(profile);
const step = 1 / profile.topologyHz;

const marks = new Set([5, 15, 30, 45, 60, 90, 120, 180, 240]);
let t = 0;
for (let i = 0; i < 240 / step; i++) {
  network.step(step);
  t += step;
  const rounded = Math.round(t);
  if (marks.has(rounded)) {
    const s = network.stats();
    let minX = 9;
    let maxX = -9;
    let minZ = 9;
    let maxZ = -9;
    for (const node of network.nodes) {
      if (!node.alive || node.food) continue;
      minX = Math.min(minX, node.x);
      maxX = Math.max(maxX, node.x);
      minZ = Math.min(minZ, node.z);
      maxZ = Math.max(maxZ, node.z);
    }
    let trunks = 0;
    let thin = 0;
    const fluxes: number[] = [];
    const radii: number[] = [];
    for (const edge of network.edges) {
      if (edge.radius > 0.016) trunks++;
      if (edge.radius < 0.008) thin++;
      fluxes.push(Math.abs(edge.flux));
      radii.push(edge.radius);
    }
    fluxes.sort((a, b) => a - b);
    radii.sort((a, b) => a - b);
    const q = (arr: number[], f: number) => (arr.length ? arr[Math.floor(arr.length * f)] : 0).toFixed(3);
    console.log(
      `t=${String(rounded).padStart(3)}s nós=${String(s.nodes).padStart(3)} vasos=${String(s.edges).padStart(3)} ` +
        `comp=${s.length.toFixed(2)} área=[${(maxX - minX).toFixed(2)}x${(maxZ - minZ).toFixed(2)}] ` +
        `raio p25/p50/p75=${q(radii, 0.25)}/${q(radii, 0.5)}/${q(radii, 0.75)} ` +
        `fluxo p25/p50/p75=${q(fluxes, 0.25)}/${q(fluxes, 0.5)}/${q(fluxes, 0.75)} ` +
        `troncos=${trunks} finos=${thin}`,
    );
    marks.delete(rounded);
  }
}

// reação: mover e remover uma fonte
const food = network.foods[0];
console.log(`\nmovendo a fonte ${food.id} de (${food.x.toFixed(2)}, ${food.z.toFixed(2)})`);
network.moveFood(food.id, food.x + 0.4, food.z - 0.25);
for (let i = 0; i < 40 / step; i++) network.step(step);
let s = network.stats();
console.log(`  após 40s: vasos=${s.edges} nós=${s.nodes} fluxo=${s.meanFlux.toFixed(3)} raio=${s.meanRadius.toFixed(4)}`);

console.log(`\nremovendo a fonte ${food.id}`);
network.removeFood(food.id);
for (let i = 0; i < 60 / step; i++) network.step(step);
s = network.stats();
console.log(`  após 60s: vasos=${s.edges} nós=${s.nodes} comida=${s.foods} fluxo=${s.meanFlux.toFixed(3)}`);

// medidas de legibilidade: quantos vasos "fortes" existem por fonte?
let strong = 0;
for (const edge of network.edges) if (edge.radius > 0.014) strong++;
console.log(`  vasos com raio > 0.014 (troncos): ${strong}`);
