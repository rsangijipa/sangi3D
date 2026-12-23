// Deterministic player: uses only the functions the screens call.
import { acceptLoan, openDay, payLoan, restartPhase } from '../../src/gameplay/tycoon/Day';
import { lotCost, refPrice } from '../../src/gameplay/tycoon/Economy';
import { serve } from '../../src/gameplay/tycoon/Market';
import { acceptOrder, available, deliver, refuseOrder } from '../../src/gameplay/tycoon/Orders';
import { enterFair, openBranch, registerBrand, setSignature } from '../../src/gameplay/tycoon/Brand';
import { advancePhase, gainMastery, isMastered, masteredCount } from '../../src/gameplay/tycoon/Progress';
import { addLot, setHeld, setPack, setPrice } from '../../src/gameplay/tycoon/Shelf';
import { assign, automatable, hire, setBuyer } from '../../src/gameplay/tycoon/Staff';
import { buyStation, nextUpgrade } from '../../src/gameplay/tycoon/Stations';
import { freshTycoon, phaseOf, productInfo, shelfKey, unlockedRecipes, type Shape, type StationId, type TycoonSave } from '../../src/gameplay/tycoon/State';
import { buySupply, missingItems } from '../../src/gameplay/tycoon/Supplies';
import { tycoonTick } from '../../src/gameplay/tycoon/tick';

export type Style = 'equilibrado' | 'precoAlto' | 'precoBaixo' | 'poucoAtendimento';
const PRICE: Record<Style, number> = { equilibrado: 1, precoAlto: 1.5, precoBaixo: 0.8, poucoAtendimento: 1 };
const LOTS = [2, 3, 3, 2, 1, 1];
const SHAPES: Shape[] = ['Vareta', 'Cone', 'Bolinha'];
const STATIONS: StationId[] = ['preparo', 'loja', 'cura', 'secagem', 'modelagem', 'estufa'];

export function play(style: Style, seed: number, maxDays = 200): { days: number[]; stuck: boolean; state: TycoonSave; loans: number; restarts: number } {
  const s = freshTycoon(), t = s.tycoon;
  t.seed = seed >>> 0;
  let own = seed >>> 0, turn = 0, loans = 0, restarts = 0;
  const rnd = () => (own = (Math.imul(own, 69069) + 12345) >>> 0) / 4294967296;
  const days: number[] = [], ignored = new Set<number>(), judged = new Set<number>();
  let dayInPhase = 0;

  const stock = (items: Record<string, number>, lots = 1) => {
    for (const name of Object.keys(items)) {
      const need = items[name] * lots - (s.stock[name] ?? 0);
      if (need > 0) buySupply(s, name, need);
    }
  };
  const makeLot = (first: boolean) => {
    const open = unlockedRecipes(s);
    const goal = phaseOf(s).goal.mastered;
    // The first lot of the day goes to the mastery goal while it is open.
    const contract = first && goal && masteredCount(s) < goal ? undefined : t.orders.find(o => o.accepted && available(s, o) < o.units);
    const learning = open.filter(r => !isMastered(s, r));
    const ref = contract?.ref ?? learning[0] ?? open[turn % open.length];
    const shape = contract?.shape ?? SHAPES[turn % SHAPES.length];
    turn++;
    const { items } = productInfo(s, ref);
    stock(items);
    if (missingItems(s, ref).length) return;
    for (const [name, qty] of Object.entries(items)) s.stock[name] -= qty;
    const quality = Math.max(30, Math.min(100, 82 + (rnd() + rnd() + rnd() - 1.5) * 14));
    addLot(s, { ref, shape, oil: false, quality, cost: lotCost(items) });
    gainMastery(s, ref, quality);
  };
  const manage = () => {
    if (t.loanOffer !== null) { acceptLoan(s); loans++; }
    if (t.restartOffer) { restartPhase(s); restarts++; }
    if (t.loan > 0 && s.money > 2 * t.loan) payLoan(s, t.loan);
    for (const role of ['jardineiro', 'artesao', 'artesao', 'vendedor', 'comprador'] as const) hire(s, role);
    if (t.staff.comprador) setBuyer(s, 40, 600);
    for (const id of STATIONS) {
      const next = nextUpgrade(s, id);
      if (next && s.money > next.cost * 1.3) buyStation(s, id);
    }
    const known = automatable(s).sort((a, b) => refPrice(s, { ref: b, shape: 'Vareta', oil: false }) - refPrice(s, { ref: a, shape: 'Vareta', oil: false }));
    if (t.phase >= 3 && !t.brand.length) {
      const p = registerBrand(s, { name: 'Noite Clara', amount: productInfo(s, 'r24').items, base: 23, quality: 85 });
      if (p) { t.mastery[p.id] = 4; setSignature(s, p.id); }
    }
    let lacking: string[] = [];
    if (t.phase === 6) {
      openBranch(s);
      // Before and during the fair: one lot of the signature and of nine recipes set aside.
      if (t.branches === 3 && t.signature) {
        const wanted = [t.signature, ...known.filter(r => r !== t.signature).slice(0, 9)];
        const has = (ref: string) => t.shelf.some(i => i.ref === ref && i.held && i.units >= 10);
        for (const i of t.shelf) if (wanted.includes(i.ref) && i.units >= 10 && !has(i.ref)) setHeld(s, shelfKey(i), true);
        lacking = wanted.filter(r => !has(r));
      }
      enterFair(s);
    }
    const contracts = t.orders.filter(o => o.accepted && available(s, o) < o.units && known.includes(o.ref));
    t.staff.artisans.forEach((a, i) => {
      const contract = lacking[i] ? undefined : contracts[i];
      const ref = lacking[i] ?? contract?.ref ?? known[(s.day + i) % Math.max(1, Math.min(known.length, 10))];
      if (!ref) return;
      // Switching throws the running lot away, so only do it early in the lot.
      if (!a.busy || a.progress < 0.35) assign(s, a.id, ref, contract?.shape ?? SHAPES[(s.day + i) % 3]);
      if (a.ref) stock(productInfo(s, a.ref).items, 9);
    });
    for (const item of t.shelf) {
      setPrice(s, shelfKey(item), Math.round(refPrice(s, item) * PRICE[style]));
      setPack(s, shelfKey(item), 'box');
    }
  };

  while (s.day <= maxDays) {
    dayInPhase++;
    const lots = LOTS[t.phase - 1];
    for (let second = 0; !t.report; second++) {
      if (second % Math.floor(300 / lots) === 0 && second / Math.floor(300 / lots) < lots) makeLot(second === 0);
      if (second % 30 === 0) manage();
      for (const v of [...t.visitors]) if (v.pick) {
        // One decision per customer, then about 15 s to notice and tap.
        if (!judged.has(v.id)) { judged.add(v.id); if (rnd() >= (style === 'poucoAtendimento' ? 0.45 : 0.9)) ignored.add(v.id); }
        if (!ignored.has(v.id) && v.left < 45) serve(s, v.id);
      }
      for (const o of [...t.orders]) {
        if (!o.accepted) {
          // Two manual lots, plus what the artisans can finish before the deadline.
          const reach = available(s, o) + 24 + (automatable(s).includes(o.ref) ? t.staff.artisans.length * 30 * (o.due - s.day) : 0);
          if (reach >= o.units) acceptOrder(s, o.id); else refuseOrder(s, o.id);
        } else deliver(s, o.id);
      }
      tycoonTick(s, 1);
    }
    if (advancePhase(s)) { days.push(dayInPhase); dayInPhase = 0; }
    if (t.won) { days.push(dayInPhase); return { days, stuck: false, state: s, loans, restarts }; }
    openDay(s);
  }
  return { days, stuck: true, state: s, loans, restarts };
}
