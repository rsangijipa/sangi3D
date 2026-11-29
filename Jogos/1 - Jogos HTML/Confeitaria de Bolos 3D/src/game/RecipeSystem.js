import { CONFIG } from '../core/Config.js';

export const RECIPES = [
  {
    name: 'Fraise de Printemps',
    shape: 'Redondo',
    mass: ['Baunilha', 'Baunilha', 'Baunilha'],
    filling: 'Morango',
    coat: 'Marfim',
    finish: 'Espatulado',
    tip: 'Roseta',
    color: '#b9566c',
    count: 11,
    size: 0.13,
  },
  {
    name: 'Chocolat Intense',
    shape: 'Redondo',
    mass: ['Chocolate', 'Red velvet', 'Chocolate', 'Chocolate'],
    filling: 'Ganache',
    coat: 'Chocolate',
    finish: 'Liso',
    tip: 'Pérola de açúcar',
    color: '#e5b67f',
    count: 16,
    size: 0.092,
  },
  {
    name: 'Jardin Pistache',
    shape: 'Redondo',
    mass: ['Pistache', 'Baunilha'],
    filling: 'Framboesa',
    coat: 'Pistache',
    finish: 'Ondulado',
    tip: 'Estrela aberta',
    color: '#fff0d7',
    count: 8,
    size: 0.145,
  },
  {
    name: 'Coeur de Framboise',
    shape: 'Coração',
    mass: ['Red velvet', 'Red velvet'],
    filling: 'Baunilha',
    coat: 'Rosa',
    finish: 'Liso',
    tip: 'Framboesa',
    color: '#a82248',
    count: 10,
    size: 0.11,
  },
  {
    name: 'Grand Mariage',
    shape: 'Andares',
    mass: ['Baunilha', 'Limão', 'Baunilha'],
    filling: 'Limão',
    coat: 'Marfim',
    finish: 'Liso',
    tip: 'Flor comestível',
    color: '#d97b93',
    count: 12,
    size: 0.14,
  },
];

export function emptyCake() {
  return {
    schemaVersion: 2,
    name: 'Meu bolo',
    shape: 'Redondo',
    layers: [],
    coat: null,
    decor: [],
    strokes: [],
    finish: 'Liso',
    cutAngle: 0,
    seed: 5621,
    nextID: 1,
  };
}

export function cakeHeight(cake) {
  return cake.layers.reduce(
    (total, layer) => total + layer.h + (layer.f ? CONFIG.fillingHeight : 0),
    0,
  );
}

export function cakeSurfaceHeight(cake) {
  return cakeHeight(cake) + (cake.coat ? CONFIG.coatHeight : 0);
}

export function ringPositions(count, radius = 0.79) {
  return Array.from({ length: count }, (_, index) => {
    const a = (2 * Math.PI * index) / count;
    return { x: radius * Math.cos(a), z: radius * Math.sin(a), u: 1, side: false, rotY: -a };
  });
}

export function presetCake(index) {
  const recipe = RECIPES[index] || RECIPES[0];
  const cake = emptyCake();
  cake.name = recipe.name;
  cake.shape = recipe.shape || 'Redondo';
  cake.coat = recipe.coat;
  cake.finish = recipe.finish;
  cake.seed = 5621 + index;

  cake.layers = recipe.mass.map((m, i) => ({
    id: cake.nextID++,
    m,
    h: 0.35,
    f: i < recipe.mass.length - 1 ? recipe.filling : null,
    scale: cake.shape === 'Andares' ? Math.max(0.55, 1 - i * 0.22) : 1,
    dome: 0,
    offsetX: 0,
    offsetZ: 0,
    browning: 0.45,
  }));

  const nozzle = { kind: recipe.tip, color: recipe.color, size: recipe.size };
  ringPositions(recipe.count, cake.shape === 'Andares' ? 0.48 : 0.79).forEach((pt) => {
    cake.decor.push({ id: cake.nextID++, ...pt, ...nozzle });
  });
  return cake;
}
