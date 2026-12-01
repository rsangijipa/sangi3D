import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FIXED_DT,
  GeckoState,
  MATERIALS,
  MIN_ADHESION,
  STAGES,
  World,
  dot,
  dist,
} from '../gecko-state.mjs';

const makeWorld = () => new World();
const makeGecko = (world) => new GeckoState(world);

test('T01 — o navmesh cobre parede, canto, peitoril e teto', () => {
  const world = makeWorld();
  assert.ok(world.nodes.length > 200, `nós: ${world.nodes.length}`);
  for (const patchId of ['parede', 'canto', 'peitoril', 'teto']) {
    assert.ok(world.nodes.some((node) => node.patchId === patchId), `falta ${patchId}`);
  }
  const ceiling = world.nodes.filter((node) => node.patchId === 'teto');
  assert.ok(ceiling.every((node) => node.n[1] === -1), 'teto deve apontar para baixo');
  const wall = world.nodes.filter((node) => node.patchId === 'parede');
  assert.ok(wall.every((node) => node.n[2] === 1), 'parede deve apontar para a sala');
});

test('T02 — a faixa lisa do topo bloqueia a subida ao teto', () => {
  const world = makeWorld();
  const gecko = makeGecko(world);
  const goal = STAGES[2].goal;
  const goalNode = gecko.nodeFor(goal);
  assert.ok(goalNode, 'meta do teto deve existir no navmesh');
  const start = gecko.currentNode();
  assert.equal(world.findPath(start.id, goalNode.id), null, 'sem aderência não há rota até o teto');
  assert.ok(MATERIALS.smooth.adhesion < MIN_ADHESION);
});

test('T03 — retexurar a faixa do topo libera o percurso até o teto', () => {
  const world = makeWorld();
  const gecko = makeGecko(world);
  world.setMaterial('cunca', 'rough');
  const goalNode = gecko.nodeFor(STAGES[2].goal);
  const path = world.findPath(gecko.currentNode().id, goalNode.id);
  assert.ok(Array.isArray(path) && path.length > 4, 'a rota até o teto deve existir');
  assert.ok(path.some((id) => world.nodeById.get(id)?.region === 'cunca'));
});

test('T04 — uma plataforma virtual cria uma travessia que não existia', () => {
  const world = makeWorld();
  const gecko = makeGecko(world);
  const goalNode = gecko.nodeFor(STAGES[2].goal);
  assert.equal(world.findPath(gecko.currentNode().id, goalNode.id), null);
  const pad = world.addPad('parede', 5.9, 3.52);
  assert.ok(pad);
  const path = world.findPath(gecko.currentNode().id, goalNode.id);
  assert.ok(Array.isArray(path) && path.length > 4, 'a plataforma deve abrir a rota');
  assert.ok(path.includes(`pad:${pad.id}`), 'a rota deve passar pela plataforma');
});

test('T05 — reposicionar a plataforma muda a rota escolhida', () => {
  const world = makeWorld();
  const gecko = makeGecko(world);
  const goalNode = gecko.nodeFor(STAGES[2].goal);
  const pad = world.addPad('parede', 5.9, 3.52);
  const first = world.findPath(gecko.currentNode().id, goalNode.id);
  world.movePad(pad.id, 'parede', 3.0, 3.52);
  const second = world.findPath(gecko.currentNode().id, goalNode.id);
  assert.ok(Array.isArray(first) && Array.isArray(second));
  assert.notEqual(first.join('>'), second.join('>'), 'a rota deve mudar com o apoio reposicionado');
});

test('T06 — zonas inadequadas são evitadas e podem bloquear a rota', () => {
  const world = makeWorld();
  const gecko = makeGecko(world);
  const goal = STAGES[1].goal;
  const goalNode = gecko.nodeFor(goal);
  const base = world.findPath(gecko.currentNode().id, goalNode.id);
  assert.ok(Array.isArray(base) && base.length > 6, 'a rota ao canto deve ser longa');
  const middle = base[Math.floor(base.length / 2)];
  const node = world.nodeById.get(middle);
  world.toggleZone(node.patchId, node.u, node.v);
  const avoided = world.findPath(gecko.currentNode().id, goalNode.id);
  assert.ok(Array.isArray(avoided), 'deve existir rota alternativa');
  assert.ok(!avoided.includes(middle), 'a zona deve ficar fora da rota');
  const blockedIds = new Set(world.nodes.filter((node) => world.isBlocked(node)).map((node) => node.id));
  assert.ok(avoided.every((id) => !blockedIds.has(id)), 'a rota não pode cruzar a zona');
});

test('T07 — os pés permanecem alinhados à normal da superfície', () => {
  const world = makeWorld();
  const gecko = makeGecko(world);
  for (let i = 0; i < 120; i++) gecko.step(FIXED_DT);
  for (const foot of gecko.feet) {
    const node = world.nodeById.get(foot.nodeId);
    assert.ok(node, 'cada pata precisa de uma âncora no navmesh');
    assert.ok(Math.abs(dot(foot.normal, node.n) - 1) < 1e-6, 'a pata deve seguir a normal do nó');
    const height = dot([foot.target[0] - node.p[0], foot.target[1] - node.p[1], foot.target[2] - node.p[2]], node.n);
    assert.ok(Math.abs(height - 0.004) < 0.002, `a pata deve tocar a superfície (desvio ${height.toFixed(4)} m)`);
    assert.ok(dist(foot.target, gecko.body) < 0.09, 'a pata deve permanecer junto do corpo');
  }
});

test('T08 — superfície sem aderência provoca recuo em vez de queda', () => {
  const world = makeWorld();
  const gecko = makeGecko(world);
  world.setMaterial('parede', 'smooth');
  gecko.setGoal([-3.4, 1.2, 0]);
  let slipped = false;
  for (let i = 0; i < 240; i++) {
    gecko.step(FIXED_DT);
    for (const event of gecko.drainEvents()) if (event.type === 'sem-aderencia') slipped = true;
  }
  assert.ok(slipped, 'deve avisar a falta de aderência');
  assert.ok(gecko.speed < 0.05, 'o animal deve parar, não cair');
  assert.ok(Number.isFinite(gecko.position[0]) && Number.isFinite(gecko.position[1]));
});

test('T09 — a missão avança de estágio ao alcançar o destino', () => {
  const world = makeWorld();
  const gecko = makeGecko(world);
  gecko.setStage(STAGES[0].id);
  assert.equal(gecko.stage, STAGES[0].id);
  const goalNode = gecko.nodeFor(STAGES[0].goal);
  gecko.path = [gecko.currentNode().id, goalNode.id];
  gecko.pathIndex = 0;
  gecko.position = [...gecko.currentNode().p];
  gecko.goalNodeId = goalNode.id;
  for (let i = 0; i < 900; i++) gecko.step(FIXED_DT);
  assert.equal(gecko.stage, STAGES[1].id, 'deve avançar para o canto da janela');
});

test('T10 — reiniciar restaura a posição inicial e limpa a trilha', () => {
  const world = makeWorld();
  const gecko = makeGecko(world);
  const initial = [...gecko.position];
  for (let i = 0; i < 300; i++) gecko.step(FIXED_DT);
  assert.ok(gecko.trail.length > 0);
  gecko.reset();
  assert.deepEqual(gecko.position, initial);
  assert.equal(gecko.trail.length, 0);
  assert.equal(gecko.speed, 0);
});

test('T11 — estado persistido pode ser restaurado', () => {
  const world = makeWorld();
  const gecko = makeGecko(world);
  world.setMaterial('tijolo', 'smooth');
  world.addPad('parede', 2, 2);
  world.toggleZone('teto', 1, 1);
  const saved = world.serialize();
  const restored = makeWorld();
  restored.restore(saved);
  assert.equal(restored.materialFor('tijolo'), 'smooth');
  assert.equal(restored.pads.length, 1);
  assert.equal(restored.zones.length, 1);
  assert.deepEqual(restored.pads[0].p, world.pads[0].p);
});
