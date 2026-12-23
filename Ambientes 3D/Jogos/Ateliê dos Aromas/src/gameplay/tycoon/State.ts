// Império state: the classic workshop state plus `tycoon`. No screen, sound or clock access here.
import data from '../../../data/tycoon.json';
import { fresh } from '../../core/state.js';
import { RECIPES } from '../../data/recipes.js';

export type Shape = 'Cone' | 'Vareta' | 'Bolinha' | 'Frasco';
export type Pack = 'none' | 'kraft' | 'box';
export type StationId = 'estufa' | 'secagem' | 'preparo' | 'modelagem' | 'cura' | 'loja' | 'destilador';
export type StaffRole = 'jardineiro' | 'artesao' | 'vendedor' | 'comprador';
/** 'r21' for a recipe, 'm1' for an own brand product, 'oleo:Lavanda' for a vial. */
export type ProductRef = string;

export interface ShelfItem { ref: ProductRef; shape: Shape; oil: boolean; units: number; quality: number; cost: number; price: number; pack: Pack; /** Kept off the counter: only orders and the fair use it. */ held?: boolean }
export interface Visitor { id: number; client: string; pick: string | null; qty: number; price: number; left: number; patience: number; said: string }
export interface Order { id: number; client: string; kind: 'encomenda' | 'atacado'; ref: ProductRef; shape: Shape; units: number; minQ: number; due: number; pay: number; accepted: boolean }
export interface Artisan { id: number; ref: ProductRef | null; shape: Shape; progress: number; busy: boolean; cost: number; waiting: string }
export interface BrandProduct { id: string; name: string; amount: Record<string, number>; base: number }
export interface TopSeller { ref: ProductRef; shape: Shape; units: number; revenue: number }
export interface DayReport { day: number; sales: number; tips: number; orders: number; branches: number; cogs: number; rent: number; wages: number; profit: number; units: number; missed: number; rep: number; tip: string; top: TopSeller[] }
/** Running totals of the open day; stars and price ratio are weighted by units. */
export interface Today { sales: number; tips: number; orders: number; branches: number; cogs: number; units: number; missed: number; delivered: number; starSum: number; ratioSum: number; ratioUnits: number; top: TopSeller[] }

export interface Tycoon {
  version: 1; seed: number; seq: number; phase: 1 | 2 | 3 | 4 | 5 | 6; won: boolean;
  phaseProfit: number; phaseSales: number; phaseWholesale: number; phaseDelivered: number;
  lifetimeProfit: number; lifetimeSales: number;
  shelf: ShelfItem[]; visitors: Visitor[]; nextVisitor: number; orders: Order[]; offerTimes: { at: number; kind: Order['kind'] }[];
  mastery: Record<ProductRef, number>; levels: Record<StationId, number>;
  staff: { jardineiro: boolean; vendedor: boolean; vendorWait: number; comprador: { min: number; budget: number } | null; artisans: Artisan[] };
  oils: Record<string, number>; still: { herb: string; left: number } | null;
  brand: BrandProduct[]; signature: string | null; branches: number;
  /** Last research batch good enough to become an own brand product. */
  draft: { amount: Record<string, number>; base: number; quality: number } | null;
  fair: { state: 'closed' | 'running' | 'cooldown'; days: number; best: number };
  trend: { up: ProductRef[]; down: ProductRef[]; until: number }; rivals: Record<ProductRef, number>;
  today: Today; report: DayReport | null; history: DayReport[];
  negativeDays: number; creditUsed: number; rescued: boolean; loan: number; loanOffer: number | null; restartOffer: boolean;
  entry: { money: number; stock: Record<string, number>; shelf: ShelfItem[] };
  weekly: { target: number; profit: number; days: number; done: number } | null;
}
export type TycoonSave = {
  tycoon: Tycoon; money: number; rep: number; day: number; clock: number;
  stock: Record<string, number>; dried: Record<string, number>; raw: Record<string, number>; [k: string]: any;
};

export interface Phase {
  id: number; name: string; rent: number; arrival: number; queue: number; offers: number; units: number[]; orderPay: number;
  wholesale: number; wholesaleUnits?: number[]; recipes: string[] | 'all';
  goal: { profit?: number; sales?: number; rep?: number; mastered?: number; wholesale?: number; fair?: boolean };
}
export const TYCOON = data;
export const PHASES = data.phases as Phase[];

export const emptyToday = (): Today => ({ sales: 0, tips: 0, orders: 0, branches: 0, cogs: 0, units: 0, missed: 0, delivered: 0, starSum: 0, ratioSum: 0, ratioUnits: 0, top: [] });

export function freshTycoon(): TycoonSave {
  const base: any = fresh();
  const tycoon: Tycoon = {
    version: 1, seed: Date.now() >>> 0, seq: 1, phase: 1, won: false,
    phaseProfit: 0, phaseSales: 0, phaseWholesale: 0, phaseDelivered: 0, lifetimeProfit: 0, lifetimeSales: 0,
    shelf: [], visitors: [], nextVisitor: 8, orders: [], offerTimes: [],
    mastery: {}, levels: { estufa: 1, secagem: 1, preparo: 1, modelagem: 1, cura: 1, loja: 1, destilador: 0 },
    staff: { jardineiro: false, vendedor: false, vendorWait: 0, comprador: null, artisans: [] },
    oils: {}, still: null, brand: [], signature: null, branches: 0, draft: null,
    fair: { state: 'closed', days: 0, best: 0 },
    trend: { up: [], down: [], until: 0 }, rivals: {},
    today: emptyToday(), report: null, history: [],
    negativeDays: 0, creditUsed: 0, rescued: false, loan: 0, loanOffer: null, restartOffer: false,
    entry: { money: base.money, stock: { ...base.stock }, shelf: [] },
    weekly: null,
  };
  // The greenhouse fills the empty plot and tray lists up to the station capacity on boot.
  return { ...base, recipe: RECIPES.findIndex(r => r.id === PHASES[0].recipes[0]), plots: [], rack: [], equip: {}, tycoon };
}

/** Deterministic roll in [0,1); the seed is saved, so a reload never changes the customers. */
export function roll(s: TycoonSave): number {
  s.tycoon.seed = (Math.imul(s.tycoon.seed, 1664525) + 1013904223) >>> 0;
  return s.tycoon.seed / 4294967296;
}
export const pickOne = <T>(s: TycoonSave, list: T[]): T => list[Math.floor(roll(s) * list.length)];
export const between = (s: TycoonSave, [lo, hi]: number[]) => lo + Math.floor(roll(s) * (hi - lo + 1));

export const phaseOf = (s: TycoonSave): Phase => PHASES[s.tycoon.phase - 1];

export function unlockedRecipes(s: TycoonSave): ProductRef[] {
  const list = phaseOf(s).recipes;
  return list === 'all' ? RECIPES.map(r => r.id) : [...list];
}

const OIL = 'oleo:';
export const isOil = (ref: ProductRef) => ref.startsWith(OIL);
export const oilRef = (herb: string): ProductRef => OIL + herb;
export const oilOf = (ref: ProductRef) => ref.slice(OIL.length);

export function productInfo(s: TycoonSave, ref: ProductRef): { name: string; items: Record<string, number>; oilHerb: string | null; recipe: number } {
  if (isOil(ref)) return { name: `Óleo de ${oilOf(ref)}`, items: {}, oilHerb: oilOf(ref), recipe: -1 };
  const own = s.tycoon.brand.find(b => b.id === ref);
  if (own) return { name: own.name, items: own.amount, oilHerb: null, recipe: own.base };
  const recipe = RECIPES.findIndex(r => r.id === ref);
  if (recipe < 0) throw new Error(`Produto desconhecido: ${ref}`);
  return { name: RECIPES[recipe].name, items: RECIPES[recipe].items as unknown as Record<string, number>, oilHerb: (data.still.recipeOil as Record<string, string>)[ref] ?? null, recipe };
}

export const shelfKey = (i: { ref: ProductRef; shape: Shape; oil: boolean }) => `${i.ref}|${i.shape}|${i.oil ? 1 : 0}`;
export const findItem = (s: TycoonSave, key: string | null): ShelfItem | undefined => s.tycoon.shelf.find(i => shelfKey(i) === key);
