import { RECIPES } from '../data/recipes.js';
import { clamp } from '../core/util.js';

export const OBSERVATION_SECONDS = 6;

type Ingredients = Record<string, number | undefined>;

export function doughProfile(recipe: number, ingredients?: Ingredients) {
  const amounts: Ingredients = ingredients ?? RECIPES[recipe].items;
  const total = Object.values(amounts).reduce<number>((a, b) => a + (b ?? 0), 0) || 1;
  const binder = (amounts.Makko ?? 0) + (amounts['Goma arábica'] ?? 0);
  const base = (amounts['Carvão vegetal'] ?? 0) + (amounts['Madeira neutra'] ?? 0);
  const target = Math.round(clamp(54 + 23 * binder / total - 9 * base / total, 48, 66));
  return { low: target - 7, high: target + 7 };
}

export function assessDough(water: number, profile: ReturnType<typeof doughProfile>) {
  const distance = Math.max(profile.low - water, water - profile.high, 0);
  return {
    score: Math.round(clamp(100 - 2.8 * distance, 0, 100)),
    state: water < profile.low ? 'Seca · esfarela' : water > profile.high ? 'Úmida · perde a forma' : 'Coesa · pronta para modelar',
  };
}

export function burnProgress(burnAt: number | null | undefined, now: number) {
  return typeof burnAt === 'number' ? clamp((now - burnAt) / OBSERVATION_SECONDS, 0, 1) : 0;
}

interface InspectionInput {
  recipe: number;
  mode: string;
  shape: string;
  water: number;
  oil: boolean;
  scores: number[];
  amount?: Ingredients;
}

const STAGE_ADVICE: Array<[keyof ReturnType<typeof inspectBurn>, string, string]> = [
  ['dose', 'Dosagem', 'Pese cada ingrediente até a marca indicada na balança.'],
  ['grind', 'Trituração', 'Gire mais tempo no almofariz até o pó ficar fino.'],
  ['sieve', 'Peneiração', 'Agite a peneira até o pó passar por igual.'],
  ['mix', 'Mistura', 'Mexa em círculos até a massa ficar homogênea.'],
  ['hydration', 'Ponto da massa', 'Despeje água aos poucos até a faixa "Coesa".'],
  ['shape', 'Modelagem', 'Use o gesto da forma pedida e complete a barra.'],
  ['cure', 'Secagem', 'Espere a barra de secagem chegar a 100%.'],
];

export interface OrderCheck {
  client?: string;
  minQ?: number;
  wantedShape?: string;
  wantedRecipe?: string;
  shape?: string;
  recipe?: string;
}

/**
 * Plain-language reasons for a delivery result (S3D-05): what the order required that the
 * lot missed, then the two weakest production stages with a concrete tip for each.
 */
export function explainResult(inspection: ReturnType<typeof inspectBurn>, check: OrderCheck = {}) {
  const reasons: string[] = [];
  if (check.wantedRecipe && check.recipe && check.wantedRecipe !== check.recipe) {
    reasons.push(`Receita errada: o pedido era ${check.wantedRecipe}.`);
  }
  if (check.wantedShape && check.shape && check.wantedShape !== check.shape) {
    reasons.push(`Forma errada: o pedido era ${check.wantedShape.toLowerCase()}, saiu ${check.shape.toLowerCase()}.`);
  }
  if (check.minQ != null && inspection.quality < check.minQ) {
    reasons.push(`Qualidade ${inspection.quality}% abaixo do mínimo de ${check.minQ}%.`);
  }
  const weakest = STAGE_ADVICE
    .map(([key, label, tip]) => ({ label, tip, score: inspection[key] as number }))
    .filter((stage) => stage.score < 80)
    .sort((a, b) => a.score - b.score)
    .slice(0, 2);
  return { reasons, weakest };
}

/** Virtual quality rules. Percentages describe in-game performance. */
export function inspectBurn(lot: InspectionInput) {
  const [dose = 0, grind = 0, sieve = 0, mix = 0, shape = 0, cure = 0] = lot.scores;
  const profile = doughProfile(lot.recipe, lot.mode === 'free' ? lot.amount : undefined);
  const hydration = assessDough(lot.water, profile).score;
  const recipe = RECIPES[lot.recipe];
  const missingAroma = recipe.oil && !recipe.oil.includes('(opcional)') && lot.mode !== 'free' && !lot.oil;
  const ignition = Math.round(.6 * hydration + .25 * cure + .15 * grind);
  const regularity = Math.round(.35 * sieve + .35 * mix + .3 * shape);
  const continuity = Math.round((.6 * ignition + .4 * regularity));
  const integrity = Math.round(.6 * shape + .4 * hydration);
  const aroma = Math.round(clamp(.55 * dose + .35 * mix + (lot.oil ? 10 : missingAroma ? 0 : 5), 0, 100));
  const ash = Math.round(100 - (.65 * regularity + .35 * continuity));
  const combustion = .26 * ignition + .24 * regularity + .24 * continuity + .26 * aroma;
  const quality = Math.round(.18 * dose + .12 * grind + .12 * sieve + .18 * mix + .14 * shape + .08 * cure + .18 * combustion);
  return { dose, grind, sieve, mix, shape, cure, hydration, ignition, regularity, continuity, integrity, ash, aroma, quality };
}
