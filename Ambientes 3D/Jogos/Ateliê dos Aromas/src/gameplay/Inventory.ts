import { names } from '../data/catalog.js';

export const INVENTORY_VERSION = 1;
export const STOCK_UNIT = 'u.v.';
export type FormulaUnit = 'g' | 'col.';
// Version 1 preserves EVERY legacy recipe/price/capacity. A mark on either kind
// of recipe consumes one virtual unit. These are game equivalents, NOT densities.
export const CONVERSIONS: Record<string, Record<FormulaUnit, number>> = Object.fromEntries(
  names.map((name: string) => [name, { g: 1, 'col.': 1 }]),
);
export function stockQuantity(name: string, quantity: number, unit: string): number {
  const factor = CONVERSIONS[name]?.[unit as FormulaUnit];
  if (!factor || !Number.isFinite(quantity) || quantity < 0) throw new Error('Medida de ingrediente inválida.');
  return quantity * factor;
}
export interface Reservation { paid: number; free: number }
export function ensureReservations(lot: any, creative = false): void {
  if (lot.reservations) return;
  lot.legacyFreeReservation = lot.mode === 'free' && Object.values(lot.amount ?? {}).some(Boolean);
  lot.reservations = Object.fromEntries(Object.entries(lot.amount ?? {}).map(([name, amount]) => [name,
    // A legacy free blend has ambiguous provenance. Never mint paid stock from it.
    creative || lot.mode === 'free' ? { paid: 0, free: amount } : { paid: amount, free: 0 },
  ]));
}
export function adjustReservation(state: any, name: string, delta: number, unit: string, creative: boolean): boolean {
  if (!Number.isFinite(delta) || !CONVERSIONS[name] || delta === 0) return false;
  const previous = state.amount[name] ?? 0;
  if (previous + delta < 0) return false;
  ensureReservations(state, creative);
  const reservation: Reservation = state.reservations[name] ??= { paid: 0, free: 0 };
  if (delta > 0) {
    const cost = stockQuantity(name, delta, unit);
    if (!creative && (state.stock[name] ?? 0) < cost) return false;
    if (creative) reservation.free += delta;
    else { state.stock[name] = (state.stock[name] ?? 0) - cost; reservation.paid += delta; }
  } else {
    // Remove free material first, regardless of the CURRENT global mode.
    const free = Math.min(-delta, reservation.free);
    const paid = -delta - free;
    if (paid > reservation.paid + 1e-8) return false;
    reservation.free -= free;
    reservation.paid = Math.max(0, reservation.paid - paid);
    state.stock[name] = (state.stock[name] ?? 0) + stockQuantity(name, paid, unit);
  }
  state.amount[name] = previous + delta;
  if (!Object.values(state.amount).some(Boolean)) state.legacyFreeReservation = false;
  state.inventoryVersion = INVENTORY_VERSION;
  return true;
}
