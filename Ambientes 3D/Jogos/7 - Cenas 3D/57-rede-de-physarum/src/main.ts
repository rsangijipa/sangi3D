import * as THREE from 'three';
import './style.css';
import { detectQuality } from './core/quality';
import { Stage } from './core/stage';
import { createRadialTexture } from './core/textures';
import { buildPlate } from './world/plate';
import { FoodField } from './world/food';
import { PhysarumNetwork, PLATE } from './sim/network';
import { buildNetworkMesh } from './render/networkMesh';
import { NetworkMap } from './render/networkMap';
import { Hud } from './ui/hud';

const app = document.getElementById('app')!;
const profile = detectQuality();

const stage = new Stage(app, profile);
const plate = buildPlate(profile);
stage.scene.add(plate.group);

const foodField = new FoodField(profile, createRadialTexture());
stage.scene.add(foodField.group);

const network = new PhysarumNetwork(profile);
const networkMesh = buildNetworkMesh(profile);
stage.scene.add(networkMesh.group);

const map = new NetworkMap(profile.name === 'desktop' ? 268 : 176, profile.name === 'desktop' ? 182 : 122);

let flowVisible = false;
let macroOn = false;
let selectedFood: number | null = null;

const hud = new Hud(
  app,
  {
    onToggleFlow: () => {
      flowVisible = !flowVisible;
    },
    onToggleMacro: () => setMacro(!macroOn),
    onToggleMap: () => hud.setMapVisible(!hud.isMapVisible),
    onAddFood: () => addFood(),
    onRemoveSelected: () => {
      if (selectedFood !== null) {
        network.removeFood(selectedFood);
        selectedFood = null;
      }
    },
  },
  map,
);
hud.setQualityLabel(
  profile.name === 'desktop'
    ? 'perfil desktop · topologia 20 Hz'
    : `perfil mobile · topologia ${profile.topologyHz} Hz · ${profile.maxNodes} nós ativos`,
);

// ------------------------------------------------------------------ câmera

const PLATE_VIEW = {
  position: new THREE.Vector3(0.08, 1.02, 1.22),
  target: new THREE.Vector3(0, 0.02, 0),
};

function macroFraming(): { position: THREE.Vector3; target: THREE.Vector3 } {
  const node = network.hottestNode();
  const target = node ? new THREE.Vector3(node.x, 0.012, node.z) : new THREE.Vector3(0, 0.01, 0);
  const offset = new THREE.Vector3(0.17, 0.135, 0.215);
  return { position: target.clone().add(offset), target };
}

function setMacro(on: boolean): void {
  macroOn = on;
  if (on) {
    const framing = macroFraming();
    stage.moveCamera(framing.position, framing.target, 1.15);
  } else {
    stage.moveCamera(PLATE_VIEW.position, PLATE_VIEW.target, 1.15);
  }
}

// ------------------------------------------------------------------ interação

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.012);
const hitPoint = new THREE.Vector3();

interface DragState {
  foodId: number;
  offsetX: number;
  offsetZ: number;
  moved: boolean;
}
let drag: DragState | null = null;

function updatePointer(event: PointerEvent): void {
  const rect = stage.renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

function planeHit(): THREE.Vector3 | null {
  raycaster.setFromCamera(pointer, stage.camera);
  return raycaster.ray.intersectPlane(dragPlane, hitPoint) ? hitPoint : null;
}

stage.renderer.domElement.addEventListener('pointerdown', (event) => {
  updatePointer(event);
  raycaster.setFromCamera(pointer, stage.camera);
  const hits = raycaster.intersectObjects(foodField.pickables, false);
  if (hits.length === 0) {
    selectedFood = null;
    return;
  }
  const foodId = hits[0].object.userData.foodId as number;
  const point = planeHit();
  if (!point) return;
  const food = network.foods.find((f) => f.id === foodId);
  if (!food) return;
  selectedFood = foodId;
  drag = { foodId, offsetX: food.x - point.x, offsetZ: food.z - point.z, moved: false };
  stage.controls.enabled = false;
  stage.renderer.domElement.setPointerCapture(event.pointerId);
  stage.renderer.domElement.style.cursor = 'grabbing';
});

stage.renderer.domElement.addEventListener('pointermove', (event) => {
  updatePointer(event);
  if (!drag) {
    raycaster.setFromCamera(pointer, stage.camera);
    const hovering = raycaster.intersectObjects(foodField.pickables, false).length > 0;
    stage.renderer.domElement.style.cursor = hovering ? 'grab' : 'default';
    return;
  }
  const point = planeHit();
  if (!point) return;
  const x = point.x + drag.offsetX;
  const z = point.z + drag.offsetZ;
  drag.moved = true;
  foodField.setOverride(drag.foodId, x, z);
});

function endDrag(event: PointerEvent): void {
  if (!drag) return;
  const state = drag;
  drag = null;
  stage.controls.enabled = true;
  stage.renderer.domElement.style.cursor = 'default';
  try {
    stage.renderer.domElement.releasePointerCapture(event.pointerId);
  } catch {
    /* o ponteiro pode já ter sido liberado */
  }
  const position = foodField.positionOf(state.foodId);
  foodField.setOverride(state.foodId, 0, 0);
  foodField.clearOverrides();
  if (!position) return;
  const outside = Math.abs(position.x) > PLATE.halfX + 0.02 || Math.abs(position.z) > PLATE.halfZ + 0.02;
  if (outside) {
    network.removeFood(state.foodId);
    selectedFood = null;
  } else if (state.moved) {
    network.moveFood(state.foodId, position.x, position.z);
  }
}

stage.renderer.domElement.addEventListener('pointerup', endDrag);
stage.renderer.domElement.addEventListener('pointercancel', endDrag);

window.addEventListener('keydown', (event) => {
  if (event.key === ' ') {
    flowVisible = !flowVisible;
    event.preventDefault();
  } else if (event.key.toLowerCase() === 'm') {
    hud.setMapVisible(!hud.isMapVisible);
  } else if (event.key.toLowerCase() === 'c') {
    setMacro(!macroOn);
  } else if (event.key.toLowerCase() === 'f') {
    addFood();
  } else if ((event.key === 'Delete' || event.key === 'Backspace') && selectedFood !== null) {
    network.removeFood(selectedFood);
    selectedFood = null;
  }
});

function addFood(): void {
  const angle = network.time * 1.7;
  const radius = 0.28 + ((network.foods.length * 0.17) % 0.35);
  const x = Math.cos(angle) * radius;
  const z = Math.sin(angle) * radius * 0.75;
  const tooClose = network.foods.some((f) => Math.hypot(f.x - x, f.z - z) < 0.16);
  if (tooClose) return;
  network.addFood(x, z);
}

// ------------------------------------------------------------------ laço

let last = performance.now();
let elapsed = 0;
let simAccumulator = 0;
let geometryAccumulator = 0;
let mapAccumulator = 0;
let hudAccumulator = 0;
const stepInterval = 1 / profile.topologyHz;
const geometryInterval = 1 / profile.geometryHz;

function frame(now: number): void {
  const dt = Math.min(0.06, (now - last) / 1000);
  last = now;
  elapsed += dt;

  simAccumulator += dt;
  let steps = 0;
  while (simAccumulator >= stepInterval && steps < 8) {
    network.step(stepInterval);
    simAccumulator -= stepInterval;
    steps++;
  }

  geometryAccumulator += dt;
  if (geometryAccumulator >= geometryInterval) {
    geometryAccumulator = 0;
    networkMesh.rebuild(network);
  }

  foodField.sync(network, elapsed, selectedFood ?? -1);
  plate.update(elapsed);
  const pulse = 0.5 + 0.5 * Math.sin((elapsed * Math.PI * 2) / 5.5);
  networkMesh.update(elapsed, flowVisible, pulse);

  mapAccumulator += dt;
  if (mapAccumulator >= 0.2) {
    mapAccumulator = 0;
    map.draw(network, elapsed, flowVisible, {
      x: stage.camera.position.x,
      z: stage.camera.position.z,
      angle: Math.atan2(stage.controls.target.x - stage.camera.position.x, stage.controls.target.z - stage.camera.position.z),
    });
  }

  hudAccumulator += dt;
  if (hudAccumulator >= 0.2) {
    hudAccumulator = 0;
    const stats = network.stats();
    hud.update({
      foods: stats.foods,
      elapsed: network.time,
      nodes: stats.nodes,
      edges: stats.edges,
      flowOn: flowVisible,
      macroOn,
      mapOn: hud.isMapVisible,
      hasSelection: selectedFood !== null,
      quality: profile.name,
    });
  }

  stage.update(dt);
  stage.render();
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => stage.resize());
requestAnimationFrame(frame);

// ------------------------------------------------------------------ diagnóstico

declare global {
  interface Window {
    __physarum?: Record<string, unknown>;
  }
}

window.__physarum = {
  ready: true,
  profile: profile.name,
  stats: () => network.stats(),
  foodIds: () => network.foods.map((f) => ({ id: f.id, x: f.x, z: f.z })),
  /** Avança a cultura sem esperar tempo real (usado pelas capturas de QA). */
  advance: (seconds: number) => {
    const steps = Math.min(4000, Math.round(seconds / stepInterval));
    for (let i = 0; i < steps; i++) network.step(stepInterval);
    elapsed += seconds;
    networkMesh.rebuild(network);
    foodField.sync(network, elapsed, selectedFood ?? -1);
    return network.stats();
  },
  setFlow: (on: boolean) => {
    flowVisible = on;
  },
  setMacro: (on: boolean) => setMacro(on),
  moveFood: (id: number, x: number, z: number) => network.moveFood(id, x, z),
  removeFood: (id: number) => network.removeFood(id),
  renderer: () => stage.renderer.info,
  camera: () => stage.camera,
};
