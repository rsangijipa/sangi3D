import { mixHexColors, clamp } from '../core/Utils.js';

export const INGREDIENT_CATALOG = {
  egg: { id: 'egg', name: 'Ovo', unit: 'un', step: 1, defaultTemp: 20, physicalState: 'líquido', color: '#f4c44e' },
  yolk: { id: 'yolk', name: 'Gema', unit: 'un', step: 1, defaultTemp: 20, physicalState: 'líquido', color: '#e89d24' },
  white: { id: 'white', name: 'Clara', unit: 'un', step: 1, defaultTemp: 20, physicalState: 'líquido', color: '#f7f4ec' },
  milk: { id: 'milk', name: 'Leite', unit: 'ml', step: 50, defaultTemp: 18, physicalState: 'líquido', color: '#fcf8ef' },
  flour: { id: 'flour', name: 'Farinha peneirada', unit: 'g', step: 50, defaultTemp: 22, physicalState: 'pó', color: '#f6eedc' },
  sugar: { id: 'sugar', name: 'Açúcar', unit: 'g', step: 30, defaultTemp: 22, physicalState: 'pó', color: '#faf7f0' },
  butter: { id: 'butter', name: 'Manteiga', unit: 'g', step: 25, defaultTemp: 16, physicalState: 'sólido', color: '#f3dc8a' },
  yeast: { id: 'yeast', name: 'Fermento', unit: 'g', step: 5, defaultTemp: 22, physicalState: 'pó', color: '#f5f2ea' },
  chocolate: { id: 'chocolate', name: 'Chocolate', unit: 'g', step: 40, defaultTemp: 22, physicalState: 'sólido', color: '#4c2a23' },
  cream: { id: 'cream', name: 'Creme de leite', unit: 'ml', step: 50, defaultTemp: 6, physicalState: 'líquido', color: '#faf3e4' },
  strawberry: { id: 'strawberry', name: 'Morango picado', unit: 'g', step: 30, defaultTemp: 12, physicalState: 'picado', color: '#c43b4b' },
  pistachio: { id: 'pistachio', name: 'Pasta de pistache', unit: 'g', step: 20, defaultTemp: 22, physicalState: 'cremoso', color: '#9ab065' },
};

export function createPrepState() {
  return {
    bowl: [], // { id, name, amount, unit, temp, physicalState, color }
    scaleTarget: 'flour',
    scaleGrams: 0,
    chocolateMelted: 0, // 0..1
    chocolateTemp: 22,
    butterCubes: 0,
    flourSifted: false,
    choppedFruit: null,
    choppedPieces: 0,
    eggSeparated: { yolks: 0, whites: 0 },
  };
}

export function addIngredientToBowl(prep, key, overrides = {}) {
  const spec = INGREDIENT_CATALOG[key];
  if (!spec) return null;
  const amount = overrides.amount ?? spec.step;
  const temp = overrides.temp ?? spec.defaultTemp;
  const physicalState = overrides.physicalState ?? spec.physicalState;
  const existing = prep.bowl.find((item) => item.id === key && item.physicalState === physicalState);
  if (existing) {
    existing.temp = (existing.temp * existing.amount + temp * amount) / Math.max(1, existing.amount + amount);
    existing.amount += amount;
  } else {
    prep.bowl.push({
      id: key,
      name: spec.name,
      amount,
      unit: spec.unit,
      temp,
      physicalState,
      color: spec.color,
    });
  }
  return spec;
}

export function getBowlSummary(prep) {
  if (!prep.bowl.length) {
    return { totalMass: 0, color: '#f5ede0', avgTemp: 22, liquidity: 0.3, fillLevel: 0 };
  }
  let totalMass = 0;
  let weightedTemp = 0;
  let liquidMass = 0;
  let color = prep.bowl[0].color;

  for (let i = 0; i < prep.bowl.length; i++) {
    const item = prep.bowl[i];
    const mass = item.unit === 'un' ? item.amount * 55 : item.amount;
    totalMass += mass;
    weightedTemp += item.temp * mass;
    if (item.physicalState === 'líquido' || item.physicalState === 'derretido') liquidMass += mass;
    if (i > 0) color = mixHexColors(color, item.color, clamp(mass / Math.max(1, totalMass), 0.12, 0.65));
  }

  return {
    totalMass: Math.round(totalMass),
    color,
    avgTemp: Math.round(weightedTemp / Math.max(1, totalMass)),
    liquidity: clamp(liquidMass / Math.max(1, totalMass), 0.05, 0.95),
    fillLevel: clamp(totalMass / 650, 0.08, 0.92),
  };
}
