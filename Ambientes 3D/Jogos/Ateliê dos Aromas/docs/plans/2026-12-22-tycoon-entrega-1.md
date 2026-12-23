# Império dos Aromas, entrega 1: plano de implementação

> **Substituído em 23/12/2026** por `docs/specs/2026-12-23-imperio-completo-design.md`. Mantido só como histórico.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Modo "Império" jogável com as fases 1 e 2: produzir lotes com várias unidades, vender da prateleira, fechar o dia e ver estufa, secagem e loja evoluírem do nível 1 ao 2.

**Architecture:** O Império é um segundo perfil de save, com o mesmo formato de estado do jogo mais um objeto `tycoon`. Trocar de modo grava o perfil atual e recarrega a página, então produção, horta e mercado são reaproveitados sem trocar campos de estado. A economia é feita de funções puras em `src/gameplay/tycoon/`, e a cena é reconstruída quando uma estação sobe de nível.

**Tech Stack:** TypeScript 5.6, JavaScript existente, Vite 5, Vitest 2, Three.js 0.160.

**Spec:** `docs/specs/2026-12-22-tycoon-design.md`

## Global Constraints

- Todos os comandos rodam na pasta do jogo, `Ambientes 3D/Jogos/Ateliê dos Aromas`.
- A pasta não é um repositório git. Não rodar `git init`. O ponto de controle de cada tarefa é `npm test` e `npm run typecheck` verdes. Linha de base: 169 testes aprovados.
- Sem dependências novas.
- O perfil clássico não muda: chaves de armazenamento, comportamento e cena.
- Textos de interface em português do Brasil. Controles de preço com botões, sem arraste.
- Rendimento por lote: Cone 12, Vareta 10, Bolinha 16.
- Preço de referência por unidade: Cone 4, Vareta 6, Bolinha 3, vezes a raridade (1,0 a 3,0).
- Demanda: `base × (ref/preço)^1,6 × (0,5 + qualidade/100) × (0,5 + reputação/100) × tendência`. Tendência vale 1 nesta entrega.
- Metas: fase 1, lucro acumulado 300 e 10 vendas; fase 2, lucro acumulado 1.500 e reputação 55.
- Melhoria para o nível 2: 100 moedas.

## Decisões deste plano

- A spec libera o nível 2 só na fase 3, mas esta entrega termina na fase 2. Aqui o nível 2 de estufa, secagem e loja libera na **fase 2**.
- As vendas são calculadas no fechamento do dia (botão ou 300 s de relógio). Não há clientes comprando ao longo do dia.
- Na fase 1 o preço é fixo no valor de referência e não há embalagem. Os dois liberam na fase 2.
- A embalagem do Império é uma opção por produto, com custo por unidade vendida. Não usa o estoque de embalagens do jogo clássico.
- Empréstimo, evento de passagem de fase, equipe e tendências ficam para entregas posteriores.

## Review Focus

1. Jogador sem moedas, sem insumos e sem produtos: precisa conseguir voltar a produzir (tarefa 3).
2. Save do Império corrompido: abre a recuperação e o save clássico fica intacto (tarefa 2).
3. Troca de modo no meio de um lote: cada perfil mantém o seu lote (tarefas 2 e 5).
4. Fechar o dia duas vezes seguidas, ou o relógio virar com o relatório aberto: aluguel cobrado uma vez só (tarefa 3).
5. Preço nos extremos ou não numérico: fica entre 1 e 3 vezes a referência, sem demanda negativa ou `NaN` (tarefa 1).

## Arquivos

| Arquivo | Papel |
| --- | --- |
| `data/tycoon.json` (novo) | números da economia, fases e melhorias |
| `src/gameplay/tycoon/Economy.ts` (novo) | funções puras de preço, demanda e custo |
| `src/gameplay/tycoon/State.ts` (novo) | estado do Império, fase e receitas liberadas |
| `src/gameplay/tycoon/Shelf.ts` (novo) | prateleira, preço, embalagem |
| `src/gameplay/tycoon/Day.ts` (novo) | fechamento, metas, fase, resgate |
| `src/gameplay/tycoon/Upgrades.ts` (novo) | níveis de estufa, secagem e loja |
| `src/core/profile.ts` (novo) | perfil ativo e chaves de armazenamento |
| `src/ui/tycoonPanels.ts` (novo) | painéis Loja e Evoluir |
| `src/environments/tycoon.js` (novo) | salas por nível |
| `SaveStore.ts`, `SaveSchema.ts`, `production.js`, `orders.js`, `Modes.ts`, `main.js`, `render.js`, `catalog.js`, `locations.js`, `WorkshopPanels.ts`, `workshop.js`, `threeRenderer.js` | ligações |

---

### Task 1: Dados e economia

**Files:**
- Create: `data/tycoon.json`, `src/gameplay/tycoon/Economy.ts`
- Test: `tests/tycoon-economy.test.ts`

**Interfaces:**
- Produces: `type Shape = 'Cone'|'Vareta'|'Bolinha'`; `type Pack = 'none'|'kraft'|'box'`; `TYCOON` (o JSON tipado); `stars(q: number): number`; `rarity(recipe: number): number`; `refPrice(recipe: number, shape: Shape): number`; `clampPrice(price: number, ref: number): number`; `demand(a: {base:number; price:number; ref:number; quality:number; rep:number; trend?:number; shop?:number; pack?:number}): number`; `ingredientCost(amount: Record<string, number>): number`.

- [ ] **Step 1: Guardar uma cópia do jogo antes de qualquer mudança**

```powershell
New-Item -ItemType Directory -Force docs/backups; Compress-Archive -Path src,data,tests,index.html -DestinationPath docs/backups/antes-do-tycoon.zip
```

- [ ] **Step 2: Criar `data/tycoon.json`**

```json
{
  "version": 1,
  "yield": { "Cone": 12, "Vareta": 10, "Bolinha": 16 },
  "refPrice": { "Cone": 4, "Vareta": 6, "Bolinha": 3 },
  "rarityStep": 0.25,
  "rarityMax": 3,
  "unitCost": { "base": 0.5, "bought": 1.5, "grown": 0.5 },
  "priceExponent": 1.6,
  "packaging": {
    "none": { "label": "Sem embalagem", "demand": 1, "cost": 0 },
    "kraft": { "label": "Papel kraft", "demand": 1.15, "cost": 0.5 },
    "box": { "label": "Caixa com carimbo", "demand": 1.35, "cost": 1 }
  },
  "phases": [
    { "id": 1, "name": "Cozinha de casa", "demand": 8, "rent": 2, "priceControl": false, "recipes": ["r21", "r25", "r26"], "goal": { "profit": 300, "sold": 10 } },
    { "id": 2, "name": "Banca de feira", "demand": 18, "rent": 6, "priceControl": true, "recipes": ["r21", "r23", "r24", "r25", "r26", "r27"], "goal": { "profit": 1500, "rep": 55 } }
  ],
  "upgrades": {
    "greenhouse": { "name": "Estufa", "cost": 100, "minPhase": 2, "levels": ["Vasos na janela · 4 canteiros", "Estufa de madeira e vidro · 8 canteiros"] },
    "drying": { "name": "Secagem de ervas", "cost": 100, "minPhase": 2, "levels": ["Varal · 4 vagas", "Bandejas ventiladas · 8 vagas"] },
    "shop": { "name": "Loja", "cost": 100, "minPhase": 2, "demand": 1.25, "levels": ["Mesa na porta", "Balcão e prateleira · +25% de demanda"] }
  }
}
```

- [ ] **Step 3: Escrever o teste que falha**

```ts
import { describe, expect, it } from 'vitest';
import { clampPrice, demand, ingredientCost, refPrice, stars } from '../src/gameplay/tycoon/Economy';
import { RECIPES } from '../src/data/recipes.js';

export const idx = (id: string) => RECIPES.findIndex((r: any) => r.id === id);

describe('economia', () => {
  it('preço de referência sobe com ingredientes comprados', () => {
    expect(refPrice(idx('r26'), 'Cone')).toBe(4);
    expect(refPrice(idx('r21'), 'Cone')).toBe(5);
    expect(refPrice(idx('r24'), 'Cone')).toBe(6);
    expect(refPrice(idx('r26'), 'Vareta')).toBe(6);
  });
  it('demanda segue a fórmula da spec', () => {
    const base = { base: 8, price: 4, ref: 4, quality: 80, rep: 50 };
    expect(demand(base)).toBeCloseTo(10.4, 5);
    expect(demand({ ...base, price: 8 })).toBeCloseTo(10.4 * 0.5 ** 1.6, 5);
  });
  it('preço fica nos limites', () => {
    expect(clampPrice(0, 4)).toBe(1);
    expect(clampPrice(99, 4)).toBe(12);
    expect(clampPrice(NaN, 4)).toBe(4);
    expect(clampPrice(4.6, 4)).toBe(5);
  });
  it('custo do lote soma os insumos', () => {
    expect(ingredientCost(RECIPES[idx('r26')].items)).toBe(3);
    expect(ingredientCost(RECIPES[idx('r21')].items)).toBe(4);
  });
  it('estrelas pela qualidade', () => {
    expect([95, 90, 75, 60, 40, 39].map(stars)).toEqual([5, 5, 4, 3, 2, 1]);
  });
});
```

- [ ] **Step 4: Rodar e ver falhar**

Run: `npx vitest run tests/tycoon-economy.test.ts`
Expected: FAIL, módulo `Economy` não encontrado.

- [ ] **Step 5: Implementar `Economy.ts`**

Raridade: `min(rarityMax, 1 + rarityStep × n)`, onde `n` é o número de ingredientes da receita em `ingredients.json#notPlantable`. `refPrice` e `clampPrice` arredondam para inteiro. Custo unitário: `base` para `ingredients.bases`, `bought` para `notPlantable`, `grown` para o resto. `demand` devolve valor não arredondado; `trend`, `shop` e `pack` valem 1 quando omitidos.

- [ ] **Step 6: Rodar `npx vitest run tests/tycoon-economy.test.ts` (PASS), depois `npm test` e `npm run typecheck`**

---

### Task 2: Perfil, estado e persistência

**Files:**
- Create: `src/core/profile.ts`, `src/gameplay/tycoon/State.ts`
- Modify: `src/persistence/SaveStore.ts`, `src/persistence/SaveSchema.ts`
- Test: `tests/tycoon-save.test.ts`

**Interfaces:**
- Consumes: `Shape`, `Pack`, `TYCOON` (Task 1); `fresh()` de `core/state.js`.
- Produces:
  - `profile.ts`: `type Profile = 'classico'|'imperio'`; `activeProfile(): Profile`; `setActiveProfile(p: Profile): boolean`; `interface StorageKeys { slot; legacyKey; recoveryKey; dbRecoveryKey }`; `storageKeys(p: Profile): StorageKeys`.
  - `SaveStore`: `constructor(keys: StorageKeys = storageKeys('classico'))`; `saveStore = new SaveStore(storageKeys(activeProfile()))`.
  - `State.ts`: `interface Product { recipe:number; shape:Shape; units:number; quality:number; cost:number; price:number; pack:Pack }`; `interface DayReport { day:number; lines:{recipe:number; shape:Shape; sold:number; revenue:number}[]; revenue:number; cogs:number; rent:number; profit:number; rep:number }`; `interface Tycoon { version:1; phase:1|2; shelf:Product[]; profit:number; sold:number; shop:0|1; report:DayReport|null }`; `freshTycoon()` (estado completo); `phaseOf(state)` (entrada de `TYCOON.phases`); `unlockedRecipes(state): number[]`.

Chaves:

| Perfil | slot | legacyKey | recoveryKey | dbRecoveryKey |
| --- | --- | --- | --- | --- |
| classico | `slot-1` | `atelie-aromas-v1` | `atelie-aromas-recovery-v1` | `recovery-v1` |
| imperio | `imperio-1` | `atelie-imperio-v1` | `atelie-imperio-recovery-v1` | `imperio-recovery-v1` |

A chave do perfil ativo é `atelie-perfil`. Qualquer valor diferente de `imperio`, ou erro de leitura, significa `classico`.

- [ ] **Step 1: Escrever os testes que falham**

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fresh } from '../src/core/state.js';
import { activeProfile, storageKeys } from '../src/core/profile';
import { freshTycoon, unlockedRecipes } from '../src/gameplay/tycoon/State';
import { validateSave } from '../src/persistence/SaveSchema';
import { SaveStore } from '../src/persistence/SaveStore';

afterEach(() => vi.unstubAllGlobals());
const stub = (entries: [string, string][]) => {
  const m = new Map(entries);
  vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) });
  return m;
};

describe('perfil do Império', () => {
  it('sem chave ou com armazenamento bloqueado usa o clássico', () => {
    stub([]); expect(activeProfile()).toBe('classico');
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
    expect(activeProfile()).toBe('classico');
  });
  it('começa na fase 1 com três receitas', () => {
    const s = freshTycoon();
    expect(s.tycoon).toMatchObject({ phase: 1, shelf: [], profit: 0, sold: 0, shop: 0, report: null });
    expect(unlockedRecipes(s)).toHaveLength(3);
  });
  it('valida o estado novo e rejeita prateleira inválida', () => {
    expect(validateSave(freshTycoon()).state).not.toBeNull();
    const bad = freshTycoon();
    bad.tycoon.shelf = [{ recipe: 999 } as any];
    expect(validateSave(bad).state).toBeNull();
  });
  it('grava só no próprio perfil', async () => {
    const classic = JSON.stringify(fresh());
    const m = stub([['atelie-aromas-v1', classic], ['atelie-imperio-v1', JSON.stringify(freshTycoon())]]);
    const store = new SaveStore(storageKeys('imperio'));
    await store.read(); store.write({ ...freshTycoon(), money: 7 }); await store.flush();
    expect(JSON.parse(m.get('atelie-imperio-v1')!).money).toBe(7);
    expect(m.get('atelie-aromas-v1')).toBe(classic);
  });
  it('save do Império corrompido vai para recuperação própria', async () => {
    const m = stub([['atelie-imperio-v1', '{quebrado'], ['atelie-aromas-v1', 'intacto']]);
    const store = new SaveStore(storageKeys('imperio'));
    expect(await store.read()).toBeNull();
    expect(store.recovery).toHaveLength(1);
    expect(m.has('atelie-imperio-recovery-v1')).toBe(true);
    expect(m.has('atelie-aromas-recovery-v1')).toBe(false);
    expect(m.get('atelie-aromas-v1')).toBe('intacto');
  });
});
```

- [ ] **Step 2: Rodar `npx vitest run tests/tycoon-save.test.ts` e ver falhar**

- [ ] **Step 3: Implementar `profile.ts` e `State.ts`**

`freshTycoon()` é `fresh()` com `plots: []`, `rack: []` e o `tycoon` inicial; `ensureGreenhouse()` completa os canteiros e as bandejas no boot.

- [ ] **Step 4: Parametrizar `SaveStore`**

Trocar as constantes `SLOT`, `LEGACY_KEY` e as duas chaves de recuperação por `this.keys`. O nome do banco e o object store continuam os mesmos.

- [ ] **Step 5: Validar `tycoon` em `inspectSave`**

Campo opcional. `version` 1; `phase` 1 ou 2; cada produto com receita e formato válidos, `units` inteiro ≥ 0, `quality` 0 a 100, `cost` ≥ 0, `price` inteiro ≥ 1, `pack` entre os três; `profit` pode ser negativo; `sold` inteiro ≥ 0; `shop` 0 ou 1; `report` nulo ou com todos os campos de `DayReport` numéricos e `lines` válidas. Mensagem: `Negócio do Império inválido.`

- [ ] **Step 6: Rodar o teste (PASS), `npm test`, `npm run typecheck`**

---

### Task 3: Prateleira, fechamento do dia, fases e melhorias

**Files:**
- Create: `src/gameplay/tycoon/Shelf.ts`, `Day.ts`, `Upgrades.ts`
- Test: `tests/tycoon-day.test.ts`

**Interfaces:**
- Consumes: Task 1 e Task 2.
- Produces:
  - `Shelf.ts`: `addLot(state, lot: {recipe:number; shape:Shape; quality:number; cost:number}): number` (unidades adicionadas); `setPrice(state, recipe, shape, price): boolean`; `setPack(state, recipe, shape, pack): boolean`; `forecast(state, product: Product): number`.
  - `Day.ts`: `closeDay(state): DayReport | null`; `dismissReport(state): void`; `goalStatus(state): { done: boolean; items: {label:string; current:number; target:number}[] }`; `advancePhase(state): boolean`; `rescue(state): boolean`; `tycoonTick(state, dt: number): boolean` (true quando fechou o dia).
  - `Upgrades.ts`: `type StationId = 'greenhouse'|'drying'|'shop'`; `stationLevel(id): 0|1`; `upgradeStation(id): 'ok'|'phase'|'money'|'max'` (opera em `G.S`).

Regras:
- `addLot` junta por receita e formato, com média ponderada de qualidade e custo unitário (`cost / rendimento`). Produto novo: `price = refPrice`, `pack = 'none'`.
- `setPrice` e `setPack` devolvem `false` sem `priceControl`; o preço passa por `clampPrice`.
- `forecast` = `min(units, round(demand))`, com a base da fase, o multiplicador da loja no nível 2 e o da embalagem.
- `closeDay` devolve `null` se já há relatório. Para cada produto vende `forecast`. `cogs` = vendidas × (custo + embalagem). `money = max(0, money + receita − round(embalagem total) − aluguel)`. `profit` = receita − cogs − aluguel. Reputação: média de estrelas ponderada pelas vendas ≥ 4 dá +2, ≤ 2 dá −2; algum produto vendido acima de 2× a referência dá −1; limite 0 a 100. `day + 1`, `clock = 0`. Produto esgotado continua na lista, para lembrar o preço.
- `rescue`: se `money < 10`, nenhuma unidade na prateleira, nenhum lote em andamento e nenhuma receita liberada tem estoque completo, soma 20 moedas. `closeDay` chama `rescue` no fim.
- `tycoonTick`: com relatório aberto o relógio não anda; ao chegar em `DAY` chama `closeDay`.
- `upgradeStation`: ordem das verificações é `max`, `phase`, `money`. `greenhouse` sobe `equip.greenhouse`, `drying` sobe `equip.herbDrying`, ambos seguidos de `ensureGreenhouse()`; `shop` sobe `tycoon.shop`.

- [ ] **Step 1: Escrever os testes que falham**

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { G } from '../src/core/state.js';
import { freshTycoon, unlockedRecipes } from '../src/gameplay/tycoon/State';
import { addLot, setPrice } from '../src/gameplay/tycoon/Shelf';
import { advancePhase, closeDay, dismissReport, goalStatus, rescue, tycoonTick } from '../src/gameplay/tycoon/Day';
import { stationLevel, upgradeStation } from '../src/gameplay/tycoon/Upgrades';
import { ingredientCost } from '../src/gameplay/tycoon/Economy';
import { ensureGreenhouse } from '../src/gameplay/Greenhouse';
import { RECIPES } from '../src/data/recipes.js';

vi.mock('../src/ui/render.js', () => ({ render: vi.fn() }));
vi.mock('../src/audio/feedback.js', () => ({ toast: vi.fn(), tone: vi.fn() }));
const game = G as any;
const idx = (id: string) => RECIPES.findIndex((r: any) => r.id === id);
beforeEach(() => { game.S = freshTycoon(); ensureGreenhouse(); });

describe('fechamento do dia', () => {
  it('vende, cobra aluguel e atualiza reputação', () => {
    expect(addLot(game.S, { recipe: idx('r26'), shape: 'Cone', quality: 80, cost: 3 })).toBe(12);
    const r = closeDay(game.S)!;
    expect(r).toMatchObject({ revenue: 40, cogs: 2.5, rent: 2, profit: 35.5 });
    expect(game.S.money).toBe(138);
    expect(game.S.tycoon.shelf[0].units).toBe(2);
    expect(game.S.rep).toBe(52);
    expect(game.S.day).toBe(2);
  });
  it('não cobra duas vezes com o relatório aberto', () => {
    closeDay(game.S);
    expect(closeDay(game.S)).toBeNull();
    expect(tycoonTick(game.S, 10_000)).toBe(false);
    expect(game.S.money).toBe(98);
    dismissReport(game.S);
    expect(tycoonTick(game.S, 10_000)).toBe(true);
  });
  it('preço fixo na fase 1', () => {
    addLot(game.S, { recipe: idx('r26'), shape: 'Cone', quality: 80, cost: 3 });
    expect(setPrice(game.S, idx('r26'), 'Cone', 9)).toBe(false);
  });
  it('resgata quem ficou sem nada', () => {
    game.S.money = 0;
    expect(rescue(game.S)).toBe(false);
    for (const k of Object.keys(game.S.stock)) game.S.stock[k] = 0;
    expect(rescue(game.S)).toBe(true);
    expect(game.S.money).toBe(20);
  });
});

describe('melhorias', () => {
  it('nível 2 só na fase 2 e custa 100', () => {
    expect(upgradeStation('greenhouse')).toBe('phase');
    game.S.tycoon.phase = 2; game.S.money = 99;
    expect(upgradeStation('greenhouse')).toBe('money');
    game.S.money = 100;
    expect(upgradeStation('greenhouse')).toBe('ok');
    expect([stationLevel('greenhouse'), game.S.money, game.S.plots.length]).toEqual([1, 0, 8]);
    expect(upgradeStation('greenhouse')).toBe('max');
  });
});

describe('ritmo', () => {
  const play = (lotsPerDay: number) => {
    let next = 0;
    for (let day = 1; day <= 40; day++) {
      const list = unlockedRecipes(game.S);
      for (let i = 0; i < lotsPerDay; i++) {
        const recipe = list[next++ % list.length];
        addLot(game.S, { recipe, shape: 'Cone', quality: 80, cost: ingredientCost(RECIPES[recipe].items) });
      }
      closeDay(game.S); dismissReport(game.S);
      if (goalStatus(game.S).done) return day;
    }
    return Infinity;
  };
  it('fase 1 em 3 a 5 dias, fase 2 em 6 a 10, sem mexer no preço', () => {
    const first = play(2);
    expect(first).toBeGreaterThanOrEqual(3); expect(first).toBeLessThanOrEqual(5);
    expect(advancePhase(game.S)).toBe(true);
    const second = play(3);
    expect(second).toBeGreaterThanOrEqual(6); expect(second).toBeLessThanOrEqual(10);
    expect(advancePhase(game.S)).toBe(false);
  });
});
```

- [ ] **Step 2: Rodar `npx vitest run tests/tycoon-day.test.ts` e ver falhar**

- [ ] **Step 3: Implementar os três módulos**

- [ ] **Step 4: Rodar o teste (PASS)**

Se só o teste de ritmo falhar, ajustar `phases[].demand` em `data/tycoon.json` e registrar o novo valor na spec. Não afrouxar as faixas.

- [ ] **Step 5: `npm test`, `npm run typecheck`**

---

### Task 4: Ligar à produção, ao relógio e aos pedidos

**Files:**
- Modify: `src/gameplay/production.js` (`newBatch`, `finish`), `src/gameplay/orders.js` (`tick`), `src/gameplay/Modes.ts` (`customersEnabled`, `clockRuns`)
- Test: `tests/tycoon-production.test.ts`

**Interfaces:**
- Consumes: `addLot`, `tycoonTick`, `unlockedRecipes`, `ingredientCost`, `stars`.
- Produces: `finish()` no Império deposita na prateleira, não paga moedas e deixa `G.tab = 'Loja'` quando não há outro lote.

- [ ] **Step 1: Escrever os testes que falham**

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { G, now } from '../src/core/state.js';
import { freshTycoon } from '../src/gameplay/tycoon/State';
import { ensureBatchState } from '../src/gameplay/Batches';
import { ensureGreenhouse } from '../src/gameplay/Greenhouse';
import { finish, newBatch } from '../src/gameplay/production.js';
import { customersEnabled, clockRuns } from '../src/gameplay/Modes';
import { tick } from '../src/gameplay/orders.js';
import { RECIPES } from '../src/data/recipes.js';

vi.mock('../src/ui/render.js', () => ({ render: vi.fn() }));
vi.mock('../src/audio/feedback.js', () => ({ toast: vi.fn(), tone: vi.fn() }));
const game = G as any;
const idx = (id: string) => RECIPES.findIndex((r: any) => r.id === id);
beforeEach(() => {
  vi.stubGlobal('document', { body: { classList: { remove: vi.fn() } } });
  game.S = freshTycoon(); game.tab = 'Bancada'; game.sound = false; ensureBatchState(); ensureGreenhouse();
});

describe('produção no Império', () => {
  it('lote concluído vira unidades, sem moedas', () => {
    const r = idx('r26');
    Object.assign(game.S, { recipe: r, step: 6, amount: { ...RECIPES[r].items }, shape: 'Cone', water: 55, work: 10, scores: [100, 100, 100, 100, 100, 100], burn: true, burnAt: now() - 600 });
    finish();
    expect(game.S.money).toBe(100);
    expect(game.S.tycoon.shelf[0]).toMatchObject({ recipe: r, units: 12, cost: 0.25 });
    expect(game.tab).toBe('Loja');
  });
  it('bloqueia receita não liberada', () => {
    newBatch(idx('r01'));
    expect(game.S.recipe).toBe(0);
    expect(game.tab).toBe('Bancada');
    newBatch(idx('r26'));
    expect(game.S.recipe).toBe(idx('r26'));
  });
  it('sem clientes nem aluguel da loja clássica', () => {
    expect([customersEnabled(), clockRuns()]).toEqual([false, false]);
    tick(1);
    expect(game.S.orders).toEqual([]);
    expect(game.S.clock).toBe(1);
  });
});
```

`fresh()` começa com `recipe: 0` (r01), por isso o primeiro `newBatch` não pode mudar nada.

- [ ] **Step 2: Rodar `npx vitest run tests/tycoon-production.test.ts` e ver falhar**

- [ ] **Step 3: Implementar**

- `newBatch`: no Império, receita fora de `unlockedRecipes` mostra `Receita ainda não liberada nesta fase.` e retorna.
- `finish`: capturar `ingredientCost(S.amount)` antes de zerar o lote; incluir `S.tycoon` na condição que zera o pagamento de lote avulso; chamar `addLot`; `delivery.message` = `+N un. na prateleira · ` seguido das estrelas (`★`); toast `Lote concluído! Q% · +N un. na prateleira`; sem próximo lote, `G.tab = 'Loja'`.
- `tick`: primeira linha, com `G.S.tycoon`, chama `tycoonTick(G.S, dt)`, faz `render()` quando devolver `true` e retorna.
- `customersEnabled` e `clockRuns`: falsos com `G.S.tycoon`.

- [ ] **Step 4: Rodar o teste (PASS), `npm test`, `npm run typecheck`**

---

### Task 5: Interface e troca de modo

**Files:**
- Create: `src/ui/tycoonPanels.ts`
- Modify: `src/main.js`, `src/ui/render.js`, `src/data/catalog.js`, `src/environments/locations.js` (`locationFor`), `src/ui/WorkshopPanels.ts` (`renderMarket`)
- Test: `tests/tycoon-nav.test.ts`

**Interfaces:**
- Consumes: Tasks 2, 3 e 4.
- Produces: `tycoonTabGroups` em `catalog.js`; `renderShop(rerender: () => void, newBatch: (i: number) => void): HTMLElement`; `renderEvolve(rerender: () => void): HTMLElement`; `switchProfile(p: Profile): Promise<void>` em `tycoonPanels.ts`.

Abas: grupo "Negócio": `Loja, Oficina, Horta, Mercado, Evoluir`; "Acervo": `Receitas, Coleção`; "Preferências": `Ajustes`.

- [ ] **Step 1: Escrever o teste que falha**

```ts
import { describe, expect, it } from 'vitest';
import { tabGroups, tycoonTabGroups } from '../src/data/catalog.js';
import { locationFor } from '../src/environments/locations.js';

describe('navegação', () => {
  it('Império tem abas próprias e o clássico não muda', () => {
    expect(tycoonTabGroups.flatMap((g: any) => g.tabs)).toEqual(['Loja', 'Oficina', 'Horta', 'Mercado', 'Evoluir', 'Receitas', 'Coleção', 'Ajustes']);
    expect(tabGroups[0].tabs).toEqual(['Campanha', 'Pedidos', 'Oficina', 'Horta', 'Mercado']);
  });
  it('a aba Loja mostra a sala da loja', () => {
    expect(locationFor('Loja', 0).room).toBe('market');
  });
});
```

- [ ] **Step 2: Rodar, ver falhar, implementar `tycoonTabGroups` e o mapeamento, rodar de novo (PASS)**

- [ ] **Step 3: Boot em `main.js`**

- Perfil `imperio` sem save, ou com save sem `tycoon`: `G.S = freshTycoon()`.
- Menu e atalhos numéricos usam `tycoonTabGroups` quando há `G.S.tycoon`.
- Aba inicial: `Loja` no lugar de `Pedidos`, inclusive no `hashchange`.
- A renderização por segundo inclui `Loja`.

- [ ] **Step 4: Painel Loja (`renderShop`)**

Usar `section`, `entry`, `line`, `meter`, `button` de `widgets.js`. De cima para baixo:
1. Título `Fase N · Nome`; subtítulo `Dia D · reputação R/100 · aluguel de X ◈ por dia`.
2. Metas de `goalStatus`, com medidor. Com a meta cumprida na fase 1, botão `Avançar para a Banca de feira`; na fase 2, texto `Fase concluída. As próximas fases chegam nas próximas atualizações.`
3. Com relatório: receita, custos, aluguel, lucro, produto mais vendido e botão `Abrir o próximo dia`. Nada dos itens 4 e 5 aparece.
4. Um cartão por produto, com `strong` único `Receita · Formato`: estrelas, unidades, `vende ~N/dia` ou `Esgotado`, preço. Na fase 2, botões `−` e `+` com `aria-label` `Baixar preço de Receita · Formato` e `Aumentar preço de Receita · Formato`, e os três botões de embalagem com `aria-pressed`.
5. Lista `Produzir` com as receitas liberadas e o botão `Abrir a loja e fechar o dia`.

- [ ] **Step 5: Painel Evoluir (`renderEvolve`) e troca de modo**

Um cartão por estação: `Agora: <nível>` e `Depois: <nível>`, botão `Melhorar · 100 ◈`, `Libera na fase 2` ou `Nível máximo`. No fim, botão `Voltar ao Ateliê clássico`.

`switchProfile`: `saveStore.write(G.S)`, `await saveStore.flush()`, `setActiveProfile(p)`, limpa o hash e recarrega. Se `setActiveProfile` devolver `false`, toast `Não foi possível trocar de modo neste navegador.`

Na aba Campanha clássica, acrescentar à lista de modos a entrada `Império dos Aromas` (`Monte o negócio: produza, venda e evolua a oficina. Progresso separado.`) com botão `Abrir`.

- [ ] **Step 6: Ajustes em `render.js` e `renderMarket`**

- `render()`: ramos `Loja` e `Evoluir`; cartão de resultado também em `Loja`; sem a linha `Moedas` no Império.
- `renderMarket`: no Império, sem embalagens, equipamentos e assistente.

- [ ] **Step 7: `npm test`, `npm run typecheck`**

- [ ] **Step 8: Verificar no navegador**

Servidor de desenvolvimento (`npm run dev`, via `preview_start`). Roteiro: Campanha → Império dos Aromas → Abrir; produzir um lote `Lavanda com Hortelã` até o fim; conferir 12 unidades na Loja; fechar o dia; abrir o próximo dia; recarregar e conferir o mesmo estado; voltar ao clássico e conferir moedas e lote anteriores; repetir a Loja em 390×844. Sem erros novos no console.

---

### Task 6: Cena que evolui

**Files:**
- Create: `src/environments/tycoon.js`
- Modify: `src/environments/workshop.js`, `src/rendering/threeRenderer.js`, `src/ui/tycoonPanels.ts`
- Test: `tests/tycoon-scene.test.ts`

**Interfaces:**
- Consumes: `stationLevel`, `upgradeStation`.
- Produces: `workshop.js` exporta `build()`, `rebuild(): void` e as funções de sala reutilizadas; `tycoon.js` exporta `buildTycoon(state): void`; o objeto de `G.three` ganha `rebuildRooms(): void`.

Salas do Império:

| Sala | Nível 1 | Nível 2 |
| --- | --- | --- |
| Loja (`market`) | parede com porta, mesa com toalha e poucos potes | `marketRoom` atual |
| Estufa (`garden`) | cozinha: parede com janela, sacos de terra e regador | `gardenRoom` atual |
| Secagem (`workshop`) | `workshopRoom` com varal de prendedores | `workshopRoom` com ventilador e frentes de bandeja |
| Bancada (`bench`) | `benchRoom`, parede `#b9a58a` na fase 1 | parede `sage` na fase 2 |

Não mover a bancada nem as prateleiras de secagem: ferramentas e física usam essas coordenadas. Os canteiros continuam vindo de `drawGarden`.

- [ ] **Step 1: Travar a cena clássica antes de mexer**

```ts
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { G, fresh } from '../src/core/state.js';
import { jarSlots, roomMeshes } from '../src/rendering/geometry.js';
import { build } from '../src/environments/workshop.js';

const game = G as any;
export const render = (state: any) => {
  game.S = state; game.seed = 2026; game.MAT = '';
  for (const list of Object.values(roomMeshes) as any[]) list.length = 0;
  jarSlots.length = 0;
  build();
  return Object.fromEntries(Object.entries(roomMeshes).map(([k, v]: any) => [k, createHash('sha256').update(JSON.stringify(v)).digest('hex')]));
};
describe('cena clássica', () => {
  it('não muda', () => { expect(render(fresh())).toMatchSnapshot(); });
});
```

Run: `npx vitest run tests/tycoon-scene.test.ts`
Expected: PASS, snapshot gravado.

- [ ] **Step 2: Acrescentar os testes do Império, que falham**

```ts
// no topo do arquivo: import { freshTycoon } from '../src/gameplay/tycoon/State';
describe('cena do Império', () => {
  const at = (patch: (s: any) => void) => { const s: any = freshTycoon(); s.equip = { greenhouse: 0, herbDrying: 0 }; patch(s); return render(s); };
  it.each([
    ['garden', (s: any) => { s.equip.greenhouse = 1; }],
    ['workshop', (s: any) => { s.equip.herbDrying = 1; }],
    ['market', (s: any) => { s.tycoon.shop = 1; }],
    ['bench', (s: any) => { s.tycoon.phase = 2; }],
  ])('a sala %s muda com o nível', (room, patch) => {
    expect(at(patch)[room as string]).not.toBe(at(() => {})[room as string]);
  });
});
```

- [ ] **Step 3: Implementar `tycoon.js` e o desvio em `build()`**

`build()` chama `buildTycoon(G.S)` quando há `G.S.tycoon`; o caminho clássico fica como está.

- [ ] **Step 4: Rodar o teste (PASS, snapshot clássico intacto)**

- [ ] **Step 5: `rebuild()` e `rebuildRooms()`**

`rebuild()`: esvazia `roomMeshes` e `jarSlots`, `G.seed = 2026`, `G.MAT = ''`, `build()`, `G.three?.rebuildRooms()`. Depois anima a opacidade dos canvas de `#world` por 600 ms, exceto com movimento reduzido. `rebuildRooms()`: descarta as geometrias de cada grupo, limpa e monta de novo com `buildRoomMeshes`. O painel Evoluir chama `rebuild()` quando `upgradeStation` devolver `ok`; `advancePhase` no painel Loja também.

- [ ] **Step 6: `npm test`, `npm run typecheck`**

- [ ] **Step 7: Verificar no navegador**

Com `window.__atelie.G.S.money = 500` e `window.__atelie.G.S.tycoon.phase = 2` no console de desenvolvimento, melhorar as três estações e comparar capturas antes e depois de cada sala. Conferir com o renderizador 3D e com o Canvas de reserva (`WEBGL_lose_context`). Depois conferir que o clássico está igual.

---

### Task 7: Fechamento

**Files:**
- Modify: `README.md`, `CHANGELOG.md`

- [ ] **Step 1: Documentar o modo** no `README.md` (como abrir, perfil separado, `data/tycoon.json`) e no `CHANGELOG.md`.

- [ ] **Step 2: `npm run release`**

Expected: todos os testes aprovados e build em `dist/`. O launcher serve `dist/`, então o modo passa a aparecer em `/play/ateli-dos-aromas` depois deste passo.

- [ ] **Step 3: Abrir pelo launcher** e repetir o roteiro da tarefa 5, incluindo recarregar a página.
