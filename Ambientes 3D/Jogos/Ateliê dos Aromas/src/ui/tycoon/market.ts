// Mercado of the Império: powders by the pack. Packaging, stations and staff live in other tabs.
import { G as GState } from '../../core/state.js';
import { act } from '../../gameplay/tycoon/runtime';
import { toast } from '../../audio/feedback.js';
import { isBase, isBought } from '../../gameplay/tycoon/Economy';
import { productInfo, TYCOON, unlockedRecipes, type TycoonSave } from '../../gameplay/tycoon/State';
import { buySupply, supplyPrice } from '../../gameplay/tycoon/Supplies';
import { actions, button, el, entry, note, section } from '../widgets.js';
import { renderTrend } from './shop';
import { cents, coins } from './texts';

const G = GState as any;
const PACKS = [10, 50];

/** Ingredients the unlocked recipes and own products use, by family. */
export function supplies(s: TycoonSave): { title: string; hint: string; names: string[] }[] {
  const names = [...new Set([...unlockedRecipes(s), ...s.tycoon.brand.map(b => b.id)].flatMap(ref => Object.keys(productInfo(s, ref).items)))]
    .sort((a, b) => a.localeCompare(b));
  return [
    { title: 'Bases e aglutinantes', hint: 'Entram em quase toda receita.', names: names.filter(isBase) },
    { title: 'Ervas em pó', hint: 'Prontas para usar. Cultivar na Horta sai por um quarto do preço.', names: names.filter(n => !isBase(n) && !isBought(n)) },
    { title: 'Resinas e especiarias', hint: 'Não crescem na horta e deixam o produto mais valioso.', names: names.filter(isBought) },
  ].filter(group => group.names.length);
}

export function renderSupplies(): HTMLElement {
  const s = G.S as TycoonSave;
  const panel = section('Mercado botânico', `Insumos para as receitas liberadas. Caixa: ${coins(s.money)}.`) as HTMLElement;
  if (s.tycoon.phase >= 2) renderTrend(panel, s);
  for (const { title, hint, names } of supplies(s)) {
    panel.append(el('h3', title), el('p', hint, 'small'));
    for (const name of names) {
      const card = entry(panel, name, `${s.stock[name] ?? 0} em pó no estoque · ${cents(supplyPrice(name))} cada`) as HTMLElement;
      actions(card, ...PACKS.map(qty => {
        const buy = button(`${qty} · ${coins(Math.ceil(qty * supplyPrice(name)))}`, () => act(x => { if (!buySupply(x, name, qty)) toast('Moedas insuficientes'); }));
        buy.setAttribute('aria-label', `Comprar ${qty} de ${name} por ${Math.ceil(qty * supplyPrice(name))} moedas`);
        return buy;
      }));
    }
  }
  note(panel, `Bases e ervas podem ser compradas fiado, até ${coins(TYCOON.loan.dailyCredit)} por dia, para a produção não parar.`);
  return panel;
}
