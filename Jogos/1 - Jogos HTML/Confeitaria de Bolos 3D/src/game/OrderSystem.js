import { MASSES, FILLINGS, FROSTINGS, FINISHES, CAKE_SHAPES } from '../core/Config.js';
import { rng } from '../core/Utils.js';

const CLIENTS = [
  'Mme. Laurent',
  'M. Beaumont',
  'Mlle. Claire',
  'Chef Henri',
  'Sra. Moreau',
  'Atelier Lumière',
];

export function createOrderSystem() {
  let seed = 1042;
  let currentOrder = null;

  function generateOrder() {
    seed = (seed + 37) >>> 0;
    const rand = rng(seed);
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];

    currentOrder = {
      id: seed,
      client: pick(CLIENTS),
      shape: pick(['Redondo', 'Quadrado', 'Coração', 'Andares']),
      minLayers: 2 + Math.floor(rand() * 2),
      mass: pick(Object.keys(MASSES)),
      filling: pick(Object.keys(FILLINGS)),
      coat: pick(Object.keys(FROSTINGS)),
      finish: pick(FINISHES),
      minDecor: 6 + Math.floor(rand() * 8),
    };
    return currentOrder;
  }

  function evaluate(cake) {
    if (!currentOrder) generateOrder();
    let score = 0;
    const notes = [];

    if (cake.shape === currentOrder.shape) {
      score += 20;
    } else {
      notes.push(`Formato esperado: ${currentOrder.shape}`);
    }

    if (cake.layers.length >= currentOrder.minLayers) {
      score += 15;
    } else {
      notes.push(`Mínimo de ${currentOrder.minLayers} camadas`);
    }

    if (cake.layers.some((l) => l.m === currentOrder.mass)) {
      score += 20;
    } else {
      notes.push(`Incluir massa de ${currentOrder.mass}`);
    }

    if (cake.layers.some((l) => l.f === currentOrder.filling)) {
      score += 15;
    } else {
      notes.push(`Recheio pedido: ${currentOrder.filling}`);
    }

    if (cake.coat === currentOrder.coat) {
      score += 15;
    } else {
      notes.push(`Cobertura pedida: ${currentOrder.coat}`);
    }

    if (cake.finish === currentOrder.finish) {
      score += 5;
    }

    if (cake.decor.length + (cake.strokes?.length || 0) >= currentOrder.minDecor) {
      score += 10;
    } else {
      notes.push(`Adicionar pelo menos ${currentOrder.minDecor} decorações`);
    }

    return {
      score,
      notes,
      passed: score >= 70,
    };
  }

  return {
    get currentOrder() {
      return currentOrder;
    },
    generateOrder,
    evaluate,
  };
}
