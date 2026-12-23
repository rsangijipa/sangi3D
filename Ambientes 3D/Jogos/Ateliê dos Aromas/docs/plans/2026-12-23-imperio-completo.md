# Império dos Aromas, jogo completo: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Modo Império com as seis fases jogáveis, evolução visível da loja e das estações, lançado em uma única publicação.

**Architecture:** O Império é um segundo perfil de save: o mesmo estado do jogo atual mais um objeto `tycoon`. As regras ficam em `src/gameplay/tycoon/` como funções sobre o estado, sem tela, som nem relógio próprio, e devolvem eventos. Um módulo de ligação (`runtime.ts`) transforma esses eventos em avisos, som e animação. A cena reaproveita as quatro salas lógicas, com construtores próprios por fase e nível.

**Tech Stack:** TypeScript 5.6, JavaScript existente, Vite 5, Vitest 2, Three.js 0.160 (inclui `GLTFLoader`).

**Spec:** `docs/specs/2026-12-23-imperio-completo-design.md`

## Global Constraints

- Comandos rodam na pasta do jogo, `Ambientes 3D/Jogos/Ateliê dos Aromas`, salvo indicação.
- Sem dependências novas. Sem `git init`: a pasta não tem repositório.
- **Ponto de controle**, ao fim de cada tarefa: `npm test` e `npm run typecheck` verdes, depois a cópia `docs/backups/tarefa-NN.zip` com `src`, `data`, `tests`, `tools`, `index.html`. Linha de base: 169 testes.
- Sem `G.S.tycoon`, nenhum comportamento, texto, cena ou chave de armazenamento muda.
- Módulos de `src/gameplay/tycoon/` não importam de `ui/`, `audio/` nem `rendering/`. Exceção: `runtime.ts`.
- Todo sorteio do Império usa `roll(state)`. `Math.random` é proibido nesses módulos.
- Interface em português do Brasil. Alvos de toque de 44 px ou mais. Nada depende de arraste ou hover.
- Rendimento: Cone 12, Vareta 10, Bolinha 16. Referência: 4, 6 e 3, vezes a raridade.
- Interesse: `(ref/preço)^1,6 × (0,5 + qualidade/100) × (0,5 + reputação/100) × tendência × embalagem`.
- Metas: F1 lucro 300 e 10 vendas; F2 1.500 e reputação 55; F3 5.000 e 8 receitas dominadas; F4 14.000 e reputação 75; F5 40.000 e 3 atacados; F6 vencer a Grande Feira.
- Compras de estação e filial saem do caixa, mas não reduzem o lucro da meta.
- Publicar na internet (`npx vercel --prod`) só com ordem explícita do autor.

## Review Focus

1. Jogador sem moedas, insumos e produtos, ou com caixa negativo e fase reiniciada: sempre consegue produzir de novo (tarefas 4 e 5).
2. Toque duplo em "Vender" ou "Entregar", ou cliente que sai no mesmo instante: a unidade é vendida uma vez (tarefa 4).
3. Save do Império corrompido, de versão futura ou com caixa negativo: os dois primeiros vão para a recuperação, o último abre normalmente, e o clássico fica intacto (tarefa 2).
4. Troca de perfil ou recarga no meio de um lote, com fila e encomendas abertas: cada perfil volta como estava (tarefas 2 e 7).
5. GLB ausente, corrompido ou lento, e perda do WebGL: a peça por código aparece e o jogo continua (tarefa 11).

## Arquivos

| Arquivo | Papel |
| --- | --- |
| `data/tycoon.json` | todos os números: fases, estações, equipe, preços, clientes |
| `src/core/profile.ts` | perfil ativo, chaves de armazenamento, entrada oculta |
| `src/gameplay/tycoon/Economy.ts` | contas puras |
| `…/State.ts` | tipos, estado inicial, sorteio, catálogo de produtos |
| `…/Shelf.ts`, `Market.ts`, `Orders.ts`, `Day.ts` | prateleira, clientes, encomendas, fechamento e dívida |
| `…/Progress.ts`, `Stations.ts`, `Staff.ts`, `Oils.ts`, `Brand.ts` | fases e maestria, níveis, equipe, óleos, marca, filiais e feira |
| `…/tick.ts`, `…/runtime.ts` | passo do relógio; ligação com som, avisos e tela |
| `src/environments/tycoon/{shell,bench,workshop,garden,market,heroes}.js` | salas do Império |
| `src/rendering/heroModels.ts`, `tools/check-glb.mjs` | carga e verificação dos GLB |
| `src/ui/tycoon/{shop,evolve,team,brand,report,hud,chart}.ts` | painéis |
| `src/assets/tycoon/` | GLB, retratos WebP e `manifest.json` |

A pasta `docs/plans/anexos/` guarda o protótipo da simulação e os números calibrados nele. O protótipo é referência de algoritmo, não código de produção. Ele conta uma encomenda cumprida por dia onde este plano oferece várias propostas, e trata a feira só como espera de três dias; por isso a tarefa 6 mede de novo com as regras reais.

---

### Task 1: Proteção do clássico

**Files:**
- Create: `tests/tycoon/{sceneHash.ts,classic-scene.test.ts}`, `docs/estabilizacao/base-imperio.md`

- [ ] **Step 1: Cópia de segurança**

```powershell
New-Item -ItemType Directory -Force docs/backups; Compress-Archive -Path src,data,tests,tools,index.html,package.json -DestinationPath docs/backups/antes-do-imperio.zip
```

- [ ] **Step 2: Linha de base.** Rodar `npm test`, `npm run typecheck` e `npm run build`. Registrar em `base-imperio.md` os resultados, o tamanho de `dist/` e capturas das quatro salas clássicas em 1366 × 768 e 390 × 844.

- [ ] **Step 3: Travar a cena clássica**

```ts
// sceneHash.ts
import { createHash } from 'node:crypto';
import { G } from '../../src/core/state.js';
import { jarSlots, roomMeshes } from '../../src/rendering/geometry.js';
import { build } from '../../src/environments/workshop.js';

export function sceneHash(state: any) {
  Object.assign(G as any, { S: state, seed: 2026, MAT: '' });
  for (const list of Object.values(roomMeshes) as any[]) list.length = 0;
  jarSlots.length = 0;
  build();
  return Object.fromEntries(Object.entries(roomMeshes).map(([room, parts]) =>
    [room, createHash('sha256').update(JSON.stringify(parts)).digest('hex')]));
}

// classic-scene.test.ts
import { expect, it } from 'vitest';
import { fresh } from '../../src/core/state.js';
import { sceneHash } from './sceneHash';
it('a cena clássica não muda', () => { expect(sceneHash(fresh())).toMatchSnapshot(); });
```

Run: `npx vitest run tests/tycoon/classic-scene.test.ts`. Expected: PASS, snapshot gravado. Ele nunca é atualizado neste plano.

- [ ] **Step 4: Ponto de controle**

---

### Task 2: Perfil, estado e save

**Files:**
- Create: `data/tycoon.json`, `src/core/profile.ts`, `src/gameplay/tycoon/State.ts`
- Modify: `src/persistence/SaveStore.ts`, `src/persistence/SaveSchema.ts`
- Test: `tests/tycoon/save.test.ts`

**Interfaces — Produces:**

```ts
// profile.ts
export type Profile = 'classico' | 'imperio';
export interface StorageKeys { slot: string; mirror: string; recovery: string; dbRecovery: string }
export function imperioAvailable(search: string, released?: boolean): boolean; // released || ?imperio=1
export function activeProfile(search?: string, released?: boolean): Profile;
export function setActiveProfile(p: Profile): boolean; // false se o armazenamento recusar
export function storageKeys(p: Profile): StorageKeys;

// State.ts
export type Shape = 'Cone' | 'Vareta' | 'Bolinha' | 'Frasco';
export type Pack = 'none' | 'kraft' | 'box';
export type StationId = 'estufa' | 'secagem' | 'preparo' | 'modelagem' | 'cura' | 'loja' | 'destilador';
export type StaffRole = 'jardineiro' | 'artesao' | 'vendedor' | 'comprador';
export type ProductRef = string; // 'r21' receita, 'm1' marca própria, 'oleo:Lavanda'
export interface ShelfItem { ref: ProductRef; shape: Shape; oil: boolean; units: number; quality: number; cost: number; price: number; pack: Pack }
export interface Visitor { id: number; client: string; pick: string | null; qty: number; price: number; left: number; patience: number; said: string }
export interface Order { id: number; client: string; kind: 'encomenda' | 'atacado'; ref: ProductRef; shape: Shape; units: number; minQ: number; due: number; pay: number; accepted: boolean }
export interface Artisan { id: number; ref: ProductRef | null; shape: Shape; progress: number; waiting: string }
export interface BrandProduct { id: string; name: string; amount: Record<string, number>; base: number }
export interface DayReport { day: number; sales: number; tips: number; orders: number; branches: number; cogs: number; rent: number; wages: number; profit: number; units: number; missed: number; rep: number; tip: string; top: { ref: ProductRef; shape: Shape; units: number; revenue: number }[] }
export interface Tycoon {
  version: 1; seed: number; seq: number; phase: 1 | 2 | 3 | 4 | 5 | 6; won: boolean;
  phaseProfit: number; phaseSales: number; phaseWholesale: number; phaseDelivered: number;
  lifetimeProfit: number; lifetimeSales: number;
  shelf: ShelfItem[]; visitors: Visitor[]; nextVisitor: number; orders: Order[];
  mastery: Record<ProductRef, number>; levels: Record<StationId, 0 | 1 | 2 | 3 | 4>;
  staff: { jardineiro: boolean; vendedor: boolean; comprador: { min: number; budget: number } | null; artisans: Artisan[] };
  oils: Record<string, number>; still: { herb: string; left: number } | null;
  brand: BrandProduct[]; signature: string | null; branches: number;
  fair: { state: 'closed' | 'running' | 'cooldown'; days: number; best: number };
  trend: { up: ProductRef[]; down: ProductRef[]; until: number };
  today: Omit<DayReport, 'day' | 'rent' | 'wages' | 'profit' | 'tip'>; report: DayReport | null; history: DayReport[]; // até 30
  negativeDays: number; creditUsed: number; rescued: boolean; loan: number; loanOffer: number | null; restartOffer: boolean;
  entry: { money: number; stock: Record<string, number>; shelf: ShelfItem[] };
  weekly: { target: number; profit: number; days: number; done: number } | null;
}
export type TycoonSave = { tycoon: Tycoon; money: number; rep: number; day: number; clock: number; stock: Record<string, number>; [k: string]: any };
export const TYCOON: typeof import('../../../data/tycoon.json');
export function freshTycoon(): TycoonSave;
export function roll(s: TycoonSave): number;         // [0,1), avança tycoon.seed
export function phaseOf(s: TycoonSave): (typeof TYCOON.phases)[number];
export function unlockedRecipes(s: TycoonSave): ProductRef[];
export function productInfo(s: TycoonSave, ref: ProductRef): { name: string; items: Record<string, number>; oilHerb: string | null; recipe: number };
export const shelfKey: (i: { ref: ProductRef; shape: Shape; oil: boolean }) => string;
```

Níveis em `levels` vão de 1 a 4; `destilador` começa em 0 (não comprado) e vai até 2. `freshTycoon()` é `fresh()` com `plots: []`, `rack: []`, `equip` zerado e o objeto inicial. `ensureGreenhouse()` completa as vagas no boot.

| Perfil | slot | mirror | recovery | dbRecovery |
| --- | --- | --- | --- | --- |
| classico | `slot-1` | `atelie-aromas-v1` | `atelie-aromas-recovery-v1` | `recovery-v1` |
| imperio | `imperio-1` | `atelie-imperio-v1` | `atelie-imperio-recovery-v1` | `imperio-recovery-v1` |

Perfil ativo em `localStorage['atelie-perfil']`. Valor desconhecido, erro de leitura ou Império indisponível significam `classico`.

- [ ] **Step 1: Criar `data/tycoon.json`**

```json
{
  "version": 1, "released": false,
  "yield": { "Cone": 12, "Vareta": 10, "Bolinha": 16, "Frasco": 3 },
  "refPrice": { "Cone": 4, "Vareta": 6, "Bolinha": 3, "Frasco": 10 },
  "rarityStep": 0.25, "rarityMax": 3, "priceExponent": 1.6, "buyBase": 0.7,
  "unitCost": { "base": 0.5, "bought": 1.5, "grown": 0.5, "herbPowder": 2 },
  "packaging": {
    "none": { "label": "Sem embalagem", "demand": 1, "price": 1, "cost": 0 },
    "kraft": { "label": "Papel kraft", "demand": 1, "price": 1.15, "cost": 0.5 },
    "box": { "label": "Caixa com carimbo", "demand": 1, "price": 1.3, "cost": 1 }
  },
  "visitor": { "patience": 60, "tipShare": 0.1, "tipWindow": 0.5, "freeMisses": 1, "maxMissPenalty": 2, "wantRecipe": 0.5, "wantMatch": 1.4, "wantMiss": 0.7 },
  "orders": { "latePenalty": 4, "days": [2, 4], "minQ": [60, 80], "fromShelf": 0.7 },
  "loan": { "afterDays": 3, "coverDays": 2, "dailyCredit": 30, "rescue": { "Carvão vegetal": 4, "Madeira neutra": 4, "Goma arábica": 4, "Makko": 4, "Lavanda": 2, "Hortelã": 2 } },
  "mastery": { "good": 75, "great": 90, "automation": 3 },
  "trend": { "days": 5, "count": 2, "up": 1.5, "down": 0.7 },
  "competitors": { "fromPhase": 4, "swing": 0.2 },
  "stations": {
    "estufa": { "name": "Estufa", "capacity": [4, 8, 12, 16], "drying": [1, 1, 0.5, 0], "gardener": [1, 1.25, 1.5, 2], "levels": ["Vasos na janela", "Estufa de madeira e vidro", "Bancadas com gotejamento", "Estufa climatizada"] },
    "secagem": { "name": "Secagem de ervas", "capacity": [4, 8, 12, 20], "speed": [1, 1.4, 2, 3], "levels": ["Varal", "Bandejas ventiladas", "Armário de secagem", "Câmara de vidro"] },
    "preparo": { "name": "Preparo", "work": [1, 2, 4, 10], "artisanLots": [3, 5, 6, 9], "levels": ["Pilão e tigela", "Moinho manual", "Moinho elétrico", "Misturador automático"] },
    "modelagem": { "name": "Modelagem", "work": [1, 2, 4, 10], "levels": ["À mão", "Moldes", "Prensa", "Extrusora"] },
    "cura": { "name": "Cura", "capacity": [2, 6, 12, 24], "levels": ["Bandeja", "Prateleiras", "Armário de cura", "Sala climatizada"] },
    "loja": { "name": "Loja", "prestige": [1, 1.15, 1.4, 1.8], "levels": ["Mesa", "Balcão e prateleira", "Vitrine iluminada", "Showroom"] }
  },
  "stationCost": [0, 250, 1200, 4000], "stationPhase": [1, 3, 4, 5],
  "still": { "name": "Destilador", "cost": [600, 4000], "phase": [3, 5], "herbs": 6, "seconds": [90, 45], "yield": 3,
    "recipeOil": { "r01": "Lavanda", "r02": "Eucalipto", "r04": "Casca de laranja", "r05": "Rosa", "r06": "Louro", "r07": "Hortelã", "r08": "Casca de laranja", "r11": "Hortelã", "r12": "Gengibre", "r13": "Baunilha", "r14": "Casca de laranja", "r15": "Camomila", "r16": "Cravo", "r17": "Capim-limão", "r18": "Sândalo", "r19": "Manjericão", "r20": "Baunilha" } },
  "staff": {
    "jardineiro": { "name": "Jardineira", "phase": 2, "hire": 60, "wage": 8 },
    "artesao": { "name": "Artesão", "phase": 3, "hire": 200, "wage": 36, "max": [0, 0, 1, 2, 3, 3], "maxQuality": 89 },
    "vendedor": { "name": "Vendedor", "phase": 4, "hire": 400, "wage": 40, "seconds": 4 },
    "comprador": { "name": "Comprador", "phase": 5, "hire": 800, "wage": 64 }
  },
  "branch": { "cost": 28000, "profitPerDay": 1000, "units": 10, "max": 3 },
  "fair": { "days": 3, "cooldown": 5, "win": 75, "variety": 10, "varietyUnits": 10, "deliveries": 5, "weights": [0.4, 0.3, 0.3] },
  "phases": [
    { "id": 1, "name": "Cozinha de casa", "rent": 2, "arrival": 26, "queue": 3, "offers": 0, "units": [0, 0], "orderPay": 1, "wholesale": 0, "recipes": ["r21", "r25", "r26"], "goal": { "profit": 300, "sales": 10 } },
    { "id": 2, "name": "Banca de feira", "rent": 6, "arrival": 16, "queue": 3, "offers": 2, "units": [10, 16], "orderPay": 1.5, "wholesale": 0, "recipes": ["r21", "r23", "r24", "r25", "r26", "r27"], "goal": { "profit": 1500, "rep": 55 } },
    { "id": 3, "name": "Ateliê", "rent": 30, "arrival": 14, "queue": 4, "offers": 5, "units": [10, 18], "orderPay": 1.3, "wholesale": 0, "recipes": ["r01", "r09", "r15", "r17", "r21", "r22", "r23", "r24", "r25", "r26", "r27", "r28"], "goal": { "profit": 5000, "mastered": 8 } },
    { "id": 4, "name": "Loja própria", "rent": 90, "arrival": 9, "queue": 5, "offers": 5, "units": [12, 24], "orderPay": 1.3, "wholesale": 0, "recipes": "all", "goal": { "profit": 14000, "rep": 75 } },
    { "id": 5, "name": "Manufatura", "rent": 250, "arrival": 5.5, "queue": 5, "offers": 2, "units": [12, 24], "orderPay": 1.3, "wholesale": 2, "wholesaleUnits": [60, 140], "recipes": "all", "goal": { "profit": 40000, "wholesale": 3 } },
    { "id": 6, "name": "Marca dos Aromas", "rent": 400, "arrival": 6, "queue": 5, "offers": 2, "units": [12, 24], "orderPay": 1.3, "wholesale": 2, "wholesaleUnits": [80, 200], "recipes": "all", "goal": { "fair": true } }
  ],
  "clients": ["Dona Cida", "Seu Benedito", "Marina", "Júlio", "Rafael", "Lia", "Dona Zefa", "Helena"]
}
```

- [ ] **Step 2: Escrever os testes que falham**

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fresh } from '../../src/core/state.js';
import { activeProfile, storageKeys } from '../../src/core/profile';
import { freshTycoon, roll, unlockedRecipes } from '../../src/gameplay/tycoon/State';
import { validateSave } from '../../src/persistence/SaveSchema';
import { SaveStore } from '../../src/persistence/SaveStore';

afterEach(() => vi.unstubAllGlobals());
const stub = (entries: [string, string][]) => {
  const m = new Map(entries);
  vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) });
  return m;
};
describe('perfil', () => {
  it('fica oculto até o lançamento', () => {
    stub([['atelie-perfil', 'imperio']]);
    expect(activeProfile('', false)).toBe('classico');
    expect(activeProfile('?imperio=1', false)).toBe('imperio');
    expect(activeProfile('', true)).toBe('imperio');
  });
  it('armazenamento bloqueado abre o clássico', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
    expect(activeProfile('', true)).toBe('classico');
  });
});
describe('save', () => {
  it('estado inicial e sorteio reproduzível', () => {
    const a = freshTycoon(), b = structuredClone(a);
    expect(a.tycoon).toMatchObject({ phase: 1, shelf: [], visitors: [], loan: 0 });
    expect(unlockedRecipes(a)).toEqual(['r21', 'r25', 'r26']);
    expect([roll(a), roll(a)]).toEqual([roll(b), roll(b)]);
  });
  it('aceita caixa negativo só no Império', () => {
    expect(validateSave({ ...freshTycoon(), money: -40 }).state).not.toBeNull();
    expect(validateSave({ ...fresh(), money: -40 }).state).toBeNull();
  });
  it.each([
    ['versão futura', (t: any) => { t.version = 2; }], ['fase 7', (t: any) => { t.phase = 7; }],
    ['unidades negativas', (t: any) => { t.shelf = [{ ref: 'r21', shape: 'Cone', oil: false, units: -1, quality: 80, cost: 1, price: 4, pack: 'none' }]; }],
    ['receita inexistente', (t: any) => { t.shelf = [{ ref: 'r99', shape: 'Cone', oil: false, units: 1, quality: 80, cost: 1, price: 4, pack: 'none' }]; }],
    ['lucro NaN', (t: any) => { t.phaseProfit = NaN; }], ['nível 5', (t: any) => { t.levels.loja = 5; }],
  ])('rejeita %s', (_n, corrupt) => {
    const s = freshTycoon(); corrupt(s.tycoon);
    expect(validateSave(s).state).toBeNull();
  });
  it('perfil com defeito não toca no outro', async () => {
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

Run: `npx vitest run tests/tycoon/save.test.ts`. Expected: FAIL, módulos ausentes.

- [ ] **Step 3: Implementar `profile.ts` e `State.ts`**. `roll` usa o gerador do anexo: `seed = (seed × 1664525 + 1013904223) >>> 0`, dividido por 2³².

- [ ] **Step 4: `SaveStore`** recebe `constructor(keys = storageKeys('classico'))` e troca as quatro constantes por `this.keys`. Banco e object store continuam os mesmos. Exportar `saveStore = new SaveStore(storageKeys(activeProfile()))`.

- [ ] **Step 5: `SaveSchema`**: função `tycoonValid(value)` que confere cada campo da interface `Tycoon`, com mensagem `Negócio do Império inválido.` Os limites vêm direto de `data/tycoon.json`: importar `State.ts` aqui criaria um ciclo com `core/state.js`. Com `tycoon` presente, `money` aceita de −1e12 a 1e12. Referências precisam existir: `rNN` nas receitas, `mN` em `brand`, `oleo:X` em `recipeOil`.

- [ ] **Step 6: Rodar o teste (PASS) e o ponto de controle**

---

### Task 3: Contas da economia

**Files:**
- Create: `src/gameplay/tycoon/Economy.ts`
- Test: `tests/tycoon/economy.test.ts`

**Interfaces — Produces:**

```ts
export function stars(q: number): 1 | 2 | 3 | 4 | 5;                    // cortes 40, 60, 75, 90
export function rarity(items: Record<string, number>, oil: boolean): number;
export function lotCost(items: Record<string, number>): number;         // óleo somado por quem chama
export function refPrice(s: TycoonSave, p: { ref: ProductRef; shape: Shape; oil: boolean }): number; // com prestígio, inteiro ≥ 1
export function clampPrice(price: number, ref: number): number;          // 1 a 3×ref; não finito vira ref
export function interest(a: { price: number; ref: number; quality: number; rep: number; trend?: number; pack?: number }): number;
export function buyChance(interest: number, match: 'any' | 'hit' | 'miss'): number; // teto 0,95
export function masteryLevel(points: number): 0 | 1 | 2 | 3 | 4 | 5;    // 0 → 0; senão min(5, 1 + floor(points/2))
export function dayCosts(s: TycoonSave): { rent: number; wages: number };
```

- [ ] **Step 1: Escrever o teste que falha**

```ts
import { expect, it } from 'vitest';
import { buyChance, clampPrice, interest, lotCost, masteryLevel, refPrice, stars } from '../../src/gameplay/tycoon/Economy';
import { freshTycoon, productInfo } from '../../src/gameplay/tycoon/State';

const s = freshTycoon();
const ref = (r: string, shape: any = 'Cone', oil = false) => refPrice(s, { ref: r, shape, oil });
it('preço de referência', () => {
  expect([ref('r26'), ref('r21'), ref('r24'), ref('r24', 'Vareta'), ref('r21', 'Cone', true)]).toEqual([4, 5, 6, 9, 6]);
  const shop = freshTycoon(); shop.tycoon.levels.loja = 4;
  expect(refPrice(shop, { ref: 'r24', shape: 'Vareta', oil: false })).toBe(16);
});
it('interesse segue a fórmula', () => {
  const base = { price: 4, ref: 4, quality: 80, rep: 50 };
  expect(interest(base)).toBeCloseTo(1.3, 6);
  expect(interest({ ...base, price: 8 })).toBeCloseTo(1.3 * 0.5 ** 1.6, 6);
  expect(buyChance(99, 'any')).toBe(0.95);
});
it('limites', () => {
  expect([clampPrice(0, 4), clampPrice(99, 4), clampPrice(NaN, 4), clampPrice(4.6, 4)]).toEqual([1, 12, 4, 5]);
  expect([95, 90, 75, 60, 40, 39].map(stars)).toEqual([5, 5, 4, 3, 2, 1]);
  expect([0, 1, 2, 3, 4, 8, 99].map(masteryLevel)).toEqual([0, 1, 2, 2, 3, 5, 5]);
});
it('custo do lote', () => {
  expect([lotCost(productInfo(s, 'r26').items), lotCost(productInfo(s, 'r21').items)]).toEqual([3, 4]);
});
```

- [ ] **Step 2: Rodar e ver falhar. Implementar. Rodar (PASS). Ponto de controle**

---

### Task 4: Prateleira, clientes, encomendas e fechamento

**Files:**
- Create: `src/gameplay/tycoon/{Shelf,Market,Orders,Day,tick}.ts`
- Test: `tests/tycoon/business.test.ts`

**Interfaces — Produces:**

```ts
export type TycoonEvent =
  | { type: 'visitor'; id: number; client: string } | { type: 'sold'; id: number; units: number; revenue: number; tip: number }
  | { type: 'left'; id: number; reason: 'patience' | 'nothing' } | { type: 'offer'; id: number } | { type: 'delivered'; id: number; pay: number }
  | { type: 'late'; id: number } | { type: 'day'; report: DayReport } | { type: 'loan' } | { type: 'restart' }
  | { type: 'produced'; ref: ProductRef; units: number } | { type: 'oil'; herb: string } | { type: 'fair'; score: number; won: boolean };
// Shelf
addLot(s, { ref, shape, oil, quality, cost }): ShelfItem;  setPrice(s, key, price): boolean;  setPack(s, key, pack): boolean;  forecast(s, item): number;
// Market
visitorTick(s, dt): TycoonEvent[];  serve(s, visitorId): TycoonEvent | null;  trendOf(s, ref): number;  newDayMarket(s): void;
// Orders
offerOrders(s): TycoonEvent[];  acceptOrder(s, id): boolean;  refuseOrder(s, id): void;  available(s, order): number;  deliver(s, id): TycoonEvent | null;  dueToday(s): Order[];
// Day
closeDay(s): TycoonEvent[];  openDay(s): TycoonEvent[];  acceptLoan(s): void;  payLoan(s, amount): number;  restartPhase(s): void;  rescue(s): boolean;  spendEssential(s, cost): boolean;
// tick
tycoonTick(s, dt): TycoonEvent[];
```

Regras que os nomes não dizem:

- **Prateleira:** itens iguais juntam unidades com média ponderada de qualidade e custo unitário (`cost / rendimento`). Item esgotado continua na lista e lembra preço e embalagem. Preço e embalagem são fixos na fase 1. O preço de venda é `price × embalagem.price`, arredondado.
- **Chegada:** intervalo `arrival / (0,5 + rep/100)`, variando de 0,6 a 1,4 vezes, com no máximo `queue` pessoas. A escolha acontece na chegada e segue o anexo: metade procura uma receita específica; entre os itens com estoque, vence o maior interesse vezes um sorteio de 0,7 a 1,3 (`wantMatch` se é a procurada). Depois sorteia `buyChance`. Sem compra, `pick` é nulo, `said` explica (`Queria X`, `Achei caro` ou `Prateleira vazia`) e a pessoa sai em 4 s.
- **Preço combinado:** vale o preço do momento da chegada. Se o item acabou antes do atendimento, `serve` devolve `left/nothing`, sem punição. Se restam menos unidades que o pedido, vende as que há.
- **Gorjeta:** 10% arredondado quando resta mais de metade da paciência.
- **Perdidos:** o primeiro do dia não conta. Depois, −1 cada, no máximo −2 por dia.
- **Encomendas:** `offers` propostas por dia, em horários sorteados; sem resposta, somem no fechamento. O produto vem da prateleira em 70% dos casos. `pay = unidades × ref × orderPay`. A entrega usa itens de mesma receita e formato com qualidade ≥ `minQ`, dos mais baratos para os melhores, e soma +1 de reputação (até +4 por dia).
- **Fechamento:** com relatório aberto, `closeDay` devolve `[]` e o relógio não anda. A fila sai sem punição. Atraso: −4 por encomenda vencida, uma vez. Reputação por estrelas médias vendidas: ≥ 4 dá +2, ≤ 2 dá −2; preço médio acima de 1,3× a referência dá −1, acima de 2× dá −2.
- **Lucro do dia:** vendas + gorjetas + encomendas + filiais − custo do que saiu − aluguel − salários.
- **Dívida:** três fechamentos seguidos com caixa negativo criam `loanOffer = −caixa + 2 × custos diários`. Com empréstimo ativo, criam `restartOffer`. `restartPhase` restaura `entry`, zera contadores, fila, encomendas e empréstimo, e mantém receitas, maestria, níveis e equipe.
- **Resgate:** sem moedas para a receita mais barata, sem unidades, sem lote e sem insumos, entrega o kit de `loan.rescue`, uma vez por dia.
- **`spendEssential`:** com caixa insuficiente, permite até 30 moedas por dia em bases e ervas em pó.

- [ ] **Step 1: Escrever os testes que falham**

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import { freshTycoon, shelfKey } from '../../src/gameplay/tycoon/State';
import { addLot, setPrice } from '../../src/gameplay/tycoon/Shelf';
import { serve, visitorTick } from '../../src/gameplay/tycoon/Market';
import { deliver } from '../../src/gameplay/tycoon/Orders';
import { acceptLoan, closeDay, openDay, rescue, restartPhase } from '../../src/gameplay/tycoon/Day';
import { tycoonTick } from '../../src/gameplay/tycoon/tick';

let s: any;
const lot = (quality = 80) => addLot(s, { ref: 'r26', shape: 'Cone', oil: false, quality, cost: 3 });
const guest = (over = {}) => {
  s.tycoon.visitors = [{ id: 1, client: 'Lia', pick: shelfKey(s.tycoon.shelf[0]), qty: 3, price: 4, left: 50, patience: 60, said: '', ...over }];
};
beforeEach(() => { s = freshTycoon(); });

describe('balcão', () => {
  it('vende uma vez, com gorjeta', () => {
    lot(); guest();
    expect(serve(s, 1)).toMatchObject({ type: 'sold', units: 3, revenue: 12, tip: 1 });
    expect(serve(s, 1)).toBeNull();
    expect([s.money, s.tycoon.shelf[0].units]).toEqual([113, 9]);
  });
  it('vende só o que resta e nunca fica negativo', () => {
    lot(); s.tycoon.shelf[0].units = 2; guest({ left: 10 });
    expect(serve(s, 1)).toMatchObject({ units: 2, revenue: 8, tip: 0 });
    guest();
    expect(serve(s, 1)).toMatchObject({ type: 'left', reason: 'nothing' });
    expect(s.tycoon.shelf[0].units).toBe(0);
  });
  it('mantém o preço da chegada', () => {
    lot(); s.tycoon.phase = 2; guest({ left: 10 });
    expect(setPrice(s, shelfKey(s.tycoon.shelf[0]), 12)).toBe(true);
    expect(serve(s, 1)).toMatchObject({ revenue: 12 });
  });
  it('preço é fixo na fase 1', () => { lot(); expect(setPrice(s, shelfKey(s.tycoon.shelf[0]), 9)).toBe(false); });
  it('perdidos custam no máximo 2 de reputação', () => {
    lot();
    for (let id = 1; id <= 6; id++) { guest({ id, left: 0.5 }); s.tycoon.nextVisitor = 999; visitorTick(s, 1); }
    closeDay(s);
    expect(s.rep).toBe(48);
  });
});
describe('encomendas', () => {
  const order = (over = {}) => { s.tycoon.orders = [{ id: 9, client: 'Helena', kind: 'encomenda', ref: 'r26', shape: 'Cone', units: 10, minQ: 70, due: 1, pay: 60, accepted: true, ...over }]; };
  it('entrega uma vez e respeita a qualidade', () => {
    lot(60); order(); expect(deliver(s, 9)).toBeNull();
    s.tycoon.shelf[0].quality = 80;
    expect(deliver(s, 9)).toMatchObject({ type: 'delivered', pay: 60 });
    expect(deliver(s, 9)).toBeNull();
    expect(s.tycoon.shelf[0].units).toBe(2);
  });
  it('atraso pune uma vez; proposta não aceita não pune', () => {
    order(); closeDay(s); openDay(s); expect(s.rep).toBe(46);
    closeDay(s); expect(s.rep).toBe(46);
    s = freshTycoon(); order({ accepted: false }); closeDay(s); expect(s.rep).toBe(50);
  });
});
describe('fechamento e dívida', () => {
  it('cobra uma vez com o relatório aberto', () => {
    expect(closeDay(s)).toHaveLength(1);
    expect(closeDay(s)).toEqual([]);
    expect(tycoonTick(s, 1000)).toEqual([]);
    expect([s.money, s.day, s.tycoon.phaseProfit]).toEqual([98, 2, -2]);
  });
  const badDays = () => { for (let i = 0; i < 3; i++) { closeDay(s); openDay(s); } };
  it('empréstimo, depois reinício, preservando o que foi aprendido', () => {
    s.money = -50; badDays();
    expect(s.tycoon.loanOffer).toBe(60);
    acceptLoan(s); expect([s.money, s.tycoon.loan]).toEqual([4, 60]);
    s.tycoon.mastery.r26 = 4; s.tycoon.levels.loja = 2;
    s.money = -50; badDays();
    expect(s.tycoon.restartOffer).toBe(true);
    restartPhase(s);
    expect([s.money, s.tycoon.loan, s.tycoon.phaseProfit]).toEqual([100, 0, 0]);
    expect([s.tycoon.mastery.r26, s.tycoon.levels.loja]).toEqual([4, 2]);
  });
  it('resgate só para quem não consegue produzir, uma vez por dia', () => {
    s.money = 0; expect(rescue(s)).toBe(false);
    for (const k of Object.keys(s.stock)) s.stock[k] = 0;
    expect(rescue(s)).toBe(true);
    expect(s.stock['Lavanda']).toBe(2);
    for (const k of Object.keys(s.stock)) s.stock[k] = 0;
    expect(rescue(s)).toBe(false);
  });
});
it('recarregar no meio do dia continua igual', () => {
  lot(); for (let i = 0; i < 60; i++) tycoonTick(s, 1);
  const copy = JSON.parse(JSON.stringify(s));
  for (let i = 0; i < 60; i++) { tycoonTick(s, 1); tycoonTick(copy, 1); }
  expect(copy).toEqual(s);
});
```

- [ ] **Step 2: Rodar `npx vitest run tests/tycoon/business.test.ts` e ver falhar**
- [ ] **Step 3: Implementar os cinco módulos.** Ordem de `tycoonTick`: relatório aberto devolve `[]`; clientes; encomendas; relógio; `closeDay` ao chegar em 300 s. A tarefa 5 acrescenta equipe e destilador antes do relógio.
- [ ] **Step 4: Rodar (PASS) e ponto de controle**

---

### Task 5: Fases, estações, equipe, óleos e marca

**Files:**
- Create: `src/gameplay/tycoon/{Progress,Stations,Staff,Oils,Brand}.ts`
- Modify: `src/gameplay/tycoon/{tick,Day,Market}.ts`
- Test: `tests/tycoon/growth.test.ts`

**Interfaces — Produces:**

```ts
// Progress
gainMastery(s, ref, quality): void;  masteredCount(s): number;
goals(s): { label: string; current: number; target: number }[];  goalsMet(s): boolean;  advancePhase(s): boolean;
// Stations
stationValue(s, id: StationId, field: 'capacity' | 'speed' | 'work' | 'prestige' | 'artisanLots' | 'drying' | 'gardener'): number;
nextUpgrade(s, id): { cost: number; phase: number; from: string; to: string } | null;
buyStation(s, id): 'ok' | 'max' | 'phase' | 'money';
// Staff
hire(s, role): 'ok' | 'max' | 'phase' | 'money';  dismiss(s, role, artisanId?): void;
assign(s, artisanId, ref, shape): boolean;  staffTick(s, dt): TycoonEvent[];  setBuyer(s, min, budget): void;
// Oils
startStill(s, herb): boolean;  stillTick(s, dt): TycoonEvent[];  useOil(s, herb): boolean;  bottleForSale(s, herb): boolean;
// Brand
registerBrand(s, { name, amount, base, quality }): BrandProduct | null;  setSignature(s, id): boolean;
openBranch(s): 'ok' | 'max' | 'phase' | 'money';  enterFair(s): boolean;  fairScore(s): number;
```

Regras:
- **Avançar** zera `phaseProfit`, `phaseSales`, `phaseWholesale` e `phaseDelivered`, grava `entry` e nunca é automático. Vencer a feira define `won` e cria `weekly`, com meta de 1,1 vez o melhor lucro de sete dias.
- **Artesão** exige maestria 3. O lote começa em `staffTick`, não em `assign`: consome insumos do estoque ao começar e deposita na prateleira a cada `300 / artisanLots` segundos. Qualidade: `min(89, 65 + 5 × maestria)`. Sem insumo, para e mostra em `waiting` o que falta. Não ganha maestria.
- **Vendedor** atende quem espera há mais tempo a cada 4 s, sem gorjeta.
- **Comprador** repõe, na abertura do dia, bases, resinas em pó e ervas em pó até `min`, começando pelo que os artesãos usam, sem passar do teto nem do caixa.
- **Destilador** consome 6 unidades de `dried[herb]`. O frasco para venda entra como `{ ref: 'oleo:X', shape: 'Frasco' }`, com qualidade 85 e custo `(6 × custo unitário) / 3`.
- **Marca** exige fase 3 e qualidade 75 ou mais. Nome de 1 a 24 caracteres. No máximo 12 produtos.
- **Filial** retira 10 unidades do item com mais estoque por dia. Sem 10 unidades, não rende naquele dia.
- **Feira** exige 3 filiais e produto assinatura com unidades. Dura três fechamentos. Nota: 40% qualidade da assinatura, 30% variedade (receitas distintas com 10 ou mais unidades, até 10), 30% entregas na fase (até 5). Vence com 75; perder abre espera de 5 dias.
- **Concorrentes**, da fase 4 em diante: um fator por receita, sorteado por dia de 0,8 a 1, multiplica a tendência.

- [ ] **Step 1: Escrever os testes que falham**

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import { freshTycoon } from '../../src/gameplay/tycoon/State';
import { addLot } from '../../src/gameplay/tycoon/Shelf';
import { closeDay, openDay } from '../../src/gameplay/tycoon/Day';
import { advancePhase, gainMastery, goalsMet } from '../../src/gameplay/tycoon/Progress';
import { buyStation, stationValue } from '../../src/gameplay/tycoon/Stations';
import { assign, hire, staffTick } from '../../src/gameplay/tycoon/Staff';
import { startStill, stillTick, useOil } from '../../src/gameplay/tycoon/Oils';
import { enterFair, fairScore, openBranch, registerBrand, setSignature } from '../../src/gameplay/tycoon/Brand';

let s: any;
beforeEach(() => { s = freshTycoon(); });
it('avança só com a meta e guarda os totais', () => {
  Object.assign(s.tycoon, { phaseProfit: 300, phaseSales: 9, lifetimeProfit: 300 });
  expect(advancePhase(s)).toBe(false);
  s.tycoon.phaseSales = 10; s.money = 250;
  expect([goalsMet(s), advancePhase(s)]).toEqual([true, true]);
  expect(s.tycoon).toMatchObject({ phase: 2, phaseProfit: 0, phaseSales: 0, lifetimeProfit: 300, entry: { money: 250 } });
});
it('nível 2 só na fase 3, por 250', () => {
  s.money = 249; expect(buyStation(s, 'estufa')).toBe('phase');
  s.tycoon.phase = 3; expect(buyStation(s, 'estufa')).toBe('money');
  s.money = 250; expect(buyStation(s, 'estufa')).toBe('ok');
  expect([s.money, stationValue(s, 'estufa', 'capacity'), s.tycoon.phaseProfit]).toEqual([0, 8, 0]);
  s.money = 9999; expect(buyStation(s, 'estufa')).toBe('phase');
});
describe('artesão', () => {
  beforeEach(() => { s.tycoon.phase = 3; s.money = 1000; hire(s, 'artesao'); });
  const id = () => s.tycoon.staff.artisans[0].id;
  it('exige maestria 3 e não passa de 4 estrelas', () => {
    expect(assign(s, id(), 'r26', 'Cone')).toBe(false);
    for (let i = 0; i < 20; i++) gainMastery(s, 'r26', 95);
    expect(assign(s, id(), 'r26', 'Cone')).toBe(true);
    staffTick(s, 100);
    expect(s.tycoon.shelf[0]).toMatchObject({ units: 12, quality: 89 });
  });
  it('sem insumo para e não cria produto', () => {
    s.tycoon.mastery.r26 = 4; assign(s, id(), 'r26', 'Cone'); s.stock['Lavanda'] = 0;
    staffTick(s, 1000);
    expect(s.tycoon.shelf).toEqual([]);
    expect(s.tycoon.staff.artisans[0].waiting).toContain('Lavanda');
  });
  it('só um na fase 3', () => { expect(hire(s, 'artesao')).toBe('max'); });
});
it('óleo: 6 ervas viram 3 frascos', () => {
  s.tycoon.phase = 3; s.money = 600; s.dried['Lavanda'] = 6;
  expect(startStill(s, 'Lavanda')).toBe(false);
  expect(buyStation(s, 'destilador')).toBe('ok');
  expect(startStill(s, 'Lavanda')).toBe(true);
  stillTick(s, 90);
  expect([s.dried['Lavanda'], s.tycoon.oils['Lavanda'], useOil(s, 'Lavanda'), useOil(s, 'Rosa')]).toEqual([0, 3, true, false]);
});
describe('Grande Feira', () => {
  const ready = () => {
    s.tycoon.phase = 6; s.money = 28000 * 3;
    for (let i = 0; i < 3; i++) expect(openBranch(s)).toBe('ok');
    const b = registerBrand(s, { name: 'Noite Clara', amount: { Lavanda: 2, 'Madeira neutra': 2, Makko: 2 }, base: 25, quality: 90 })!;
    setSignature(s, b.id);
    for (const ref of [b.id, 'r21', 'r22', 'r23', 'r24', 'r25', 'r26', 'r27', 'r28', 'r29']) for (let k = 0; k < 20; k++) addLot(s, { ref, shape: 'Bolinha', oil: false, quality: 90, cost: 3 });
  };
  it('sem filiais não inscreve', () => { s.tycoon.phase = 6; expect(enterFair(s)).toBe(false); });
  it('vence, ou perde e pode tentar depois', () => {
    ready(); expect(enterFair(s)).toBe(true);
    s.tycoon.phaseDelivered = 5; expect(fairScore(s)).toBeCloseTo(96, 0);
    for (let i = 0; i < 3; i++) { closeDay(s); openDay(s); }
    expect(s.tycoon.won).toBe(true);
    s = freshTycoon(); ready(); s.tycoon.phaseDelivered = 0; s.tycoon.shelf.length = 1; enterFair(s);
    for (let i = 0; i < 3; i++) { closeDay(s); openDay(s); }
    expect([s.tycoon.won, enterFair(s)]).toEqual([false, false]);
    for (let i = 0; i < 5; i++) { closeDay(s); openDay(s); }
    expect(enterFair(s)).toBe(true);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar. Implementar. Rodar (PASS). Ponto de controle**

---

### Task 6: Simulação das seis fases

Nenhuma tela começa antes de esta tarefa passar.

**Files:**
- Create: `tests/tycoon/bot.ts`, `tests/tycoon/pace.test.ts`

**Interfaces — Produces:** `play(style: 'equilibrado' | 'precoAlto' | 'precoBaixo' | 'poucoAtendimento', seed: number, maxDays?: number): { days: number[]; stuck: boolean; state: TycoonSave }`.

O robô joga por `tycoonTick(s, 1)` e pelas mesmas funções da interface:
- lotes manuais por dia: 2, 3, 3, 2, 1 e 1 nas fases 1 a 6, igualmente espaçados, qualidade 82 ± 7, comprando insumos pelos preços de `unitCost`. Prioriza receita ainda não dominada;
- preço 1, 1,5, 0,8 e 1 vez a referência; atende 90% dos clientes, e 45% em `poucoAtendimento`; usa caixa com carimbo da fase 2 em diante;
- aceita encomenda que consegue cumprir com a prateleira mais dois lotes;
- compra estações na ordem preparo, loja, cura, secagem, modelagem, estufa, quando o caixa passa de 1,3 vez o custo; contrata assim que libera; abre filiais e entra na feira quando pode.

- [ ] **Step 1: Escrever o teste**

```ts
import { describe, expect, it } from 'vitest';
import { play } from './bot';

const RUNS = Number(process.env.SIM_RUNS ?? 20);
const TARGET = [[3, 5], [6, 8], [8, 10], [10, 13], [12, 15], [12, 15]];
const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)];
const runs = (style: any) => Array.from({ length: RUNS }, (_, i) => play(style, (i + 1) * 7919, 200));

describe('ritmo', () => {
  it('equilibrado fica nas faixas da spec', () => {
    const all = runs('equilibrado');
    expect(all.some(r => r.stuck)).toBe(false);
    TARGET.forEach(([lo, hi], i) => {
      const m = median(all.map(r => r.days[i]));
      expect(m, `fase ${i + 1}`).toBeGreaterThanOrEqual(lo); expect(m, `fase ${i + 1}`).toBeLessThanOrEqual(hi);
    });
  }, 120_000);
  it.each(['precoAlto', 'precoBaixo', 'poucoAtendimento'])('%s termina sem travar', style => {
    const all = runs(style);
    expect(all.some(r => r.stuck)).toBe(false);
    expect(median(all.map(r => r.days.reduce((a, b) => a + b, 0)))).toBeLessThanOrEqual(90);
  }, 120_000);
  it('nada fica negativo ou não finito', () => {
    const { state } = play('equilibrado', 1);
    expect(state.tycoon.shelf.every((i: any) => Number.isInteger(i.units) && i.units >= 0)).toBe(true);
    expect(Number.isFinite(state.money)).toBe(true);
  });
});
```

- [ ] **Step 2: Rodar.** Se uma faixa falhar, ajustar só `data/tycoon.json`, nesta ordem: `arrival`, `offers`, `orderPay`, `artisanLots`, `branch.cost`. Não mexer nas faixas nem nas metas. Registrar os valores finais na seção 5 da spec.
- [ ] **Step 3: Rodar com `SIM_RUNS=100`** e guardar a saída em `docs/estabilizacao/simulacao-imperio.md`.
- [ ] **Step 4: Ponto de controle**

---

### Task 7: Ligar ao jogo

**Files:**
- Create: `src/gameplay/tycoon/runtime.ts`
- Modify: `src/main.js`, `src/core/EventBus.ts`, `src/gameplay/{production.js,orders.js,Modes.ts,Greenhouse.ts,Assistant.ts}`, `src/data/catalog.js`, `src/environments/locations.js`
- Test: `tests/tycoon/integration.test.ts`

**Interfaces — Produces:**
- `runtime.ts`: `dispatch(events: TycoonEvent[]): void` (aviso, som, `bus.emit('imperio', event)`, `render`); `imperioTick(dt: number): void`; `act(fn: (s: TycoonSave) => unknown): void`, que executa, grava e renderiza; `switchProfile(p: Profile): Promise<void>`.
- `EventBus`: `'imperio': TycoonEvent`.
- `catalog.js`: `tycoonTabGroups` = Negócio `Loja, Oficina, Horta, Mercado, Evoluir`; Gestão `Equipe, Receitas, Ajustes`.

Pontos de ligação, todos condicionados a `G.S.tycoon`:

| Onde | Mudança |
| --- | --- |
| `Modes.customersEnabled`, `clockRuns` | falsos |
| `orders.tick` | chama `imperioTick(dt)` e retorna |
| `production.newBatch` | recusa receita não liberada: `Receita ainda não liberada nesta fase.` |
| `production.work` | soma `stationValue` de `preparo` (etapas 1 a 3) ou `modelagem` (etapa 4) |
| `production.finish` | sem moedas; `addLot` com custo calculado antes de zerar o lote, `gainMastery`, aba `Loja` se não há outro lote; em modo livre com qualidade ≥ 75, guarda a mistura para `registerBrand` |
| botão "Adicionar aroma" | consome `useOil`; sem frasco, desativado com `Falta óleo de X` |
| `Greenhouse` | capacidade, velocidade e cura vêm de `stationValue`; a perda de umidade é multiplicada por `drying`, então o nível 4 não seca; `plotPos(i)` para `i ≥ 8` é `[-0.6 + (i % 4) * 0.47, i < 12 ? 2.05 : 2.55]` |
| `Assistant` | `hired` verdadeiro com `staff.jardineiro`; duração das tarefas dividida por `gardener` |
| `main.js` | sem save ou sem `tycoon`: `freshTycoon()`; menu, atalhos, aba inicial e `hashchange` usam as abas do Império |

- [ ] **Step 1: Escrever os testes que falham**

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { G, fresh, now } from '../../src/core/state.js';
import { freshTycoon } from '../../src/gameplay/tycoon/State';
import { ensureBatchState } from '../../src/gameplay/Batches';
import { ensureGreenhouse, greenhouseTick, plotPos } from '../../src/gameplay/Greenhouse';
import { finish, newBatch, work } from '../../src/gameplay/production.js';
import { tick } from '../../src/gameplay/orders.js';
import { RECIPES } from '../../src/data/recipes.js';
import { tabGroups } from '../../src/data/catalog.js';

vi.mock('../../src/ui/render.js', () => ({ render: vi.fn() }));
vi.mock('../../src/audio/feedback.js', () => ({ toast: vi.fn(), tone: vi.fn() }));
const g = G as any, idx = (id: string) => RECIPES.findIndex((r: any) => r.id === id);
const boot = (s: any) => { g.S = s; g.tab = 'Bancada'; g.sound = false; ensureBatchState(); ensureGreenhouse(); };
const done = (r: number) => Object.assign(g.S, { recipe: r, step: 6, amount: { ...RECIPES[r].items }, shape: 'Cone', water: 55, work: 10, scores: [100, 100, 100, 100, 100, 100], burn: true, burnAt: now() - 600 });
beforeEach(() => { vi.stubGlobal('document', { body: { classList: { remove: vi.fn() } } }); boot(freshTycoon()); });

describe('Império ligado ao jogo', () => {
  it('lote vira unidades e maestria, sem moedas', () => {
    done(idx('r26')); finish();
    expect(g.S.money).toBe(100);
    expect(g.S.tycoon.shelf[0]).toMatchObject({ ref: 'r26', units: 12, cost: 0.25 });
    expect(g.S.tycoon.mastery.r26).toBeGreaterThan(0);
    expect(g.tab).toBe('Loja');
  });
  it('recusa receita bloqueada', () => { newBatch(idx('r01')); expect(g.S.recipe).toBe(0); newBatch(idx('r26')); expect(g.S.recipe).toBe(idx('r26')); });
  it('relógio do Império não cria pedidos clássicos', () => { tick(1); expect([g.S.orders.length, g.S.clock]).toEqual([0, 1]); });
  it('estação reduz toques', () => { g.S.step = 1; g.S.tycoon.levels.preparo = 3; work(); expect(g.S.work).toBe(4); });
  it('estufa climatizada não seca', () => {
    g.S.tycoon.levels.estufa = 4; ensureGreenhouse();
    g.S.plots[0] = { h: 'Lavanda', p: 0.1, m: 0.7 }; greenhouseTick(60);
    expect(g.S.plots[0].m).toBeCloseTo(0.7, 6);
  });
  it('16 canteiros sem sobreposição', () => {
    g.S.tycoon.levels.estufa = 4; ensureGreenhouse();
    expect(g.S.plots).toHaveLength(16);
    expect(new Set(g.S.plots.map((_: any, i: number) => plotPos(i).join())).size).toBe(16);
  });
});
it('clássico continua pagando lote avulso', () => {
  boot(fresh()); done(idx('r26')); finish();
  expect(g.S.money).toBeGreaterThan(100);
  expect(tabGroups[0].tabs).toEqual(['Campanha', 'Pedidos', 'Oficina', 'Horta', 'Mercado']);
});
```

- [ ] **Step 2: Rodar e ver falhar. Implementar. Rodar (PASS).**
- [ ] **Step 3: `switchProfile`**: grava o estado, espera `flush()`, chama `setActiveProfile`, limpa o hash e recarrega preservando `?imperio=1`. Se falhar, aviso `Não foi possível trocar de modo neste navegador.` Na aba Campanha clássica entra o cartão `Império dos Aromas`, só quando `imperioAvailable`. Em Ajustes do Império entra `Voltar ao Ateliê clássico`.
- [ ] **Step 4: Ponto de controle**

---

### Task 8: Câmera e salas das seis fases

**Files:**
- Create: `src/environments/tycoon/{shell,bench,workshop,garden,market,heroes}.js`
- Modify: `src/environments/{locations,workshop}.js`, `src/rendering/{geometry,animated,threeRenderer}.js`, `src/rendering/MaterialLibrary.ts`, `src/animations/Customers.ts`
- Test: `tests/tycoon/scene.test.ts`

**Interfaces — Produces:**
- `locations.js`: `locationFor(tab, step, tycoon = false)`; com `true`, as vistas gerais usam giro −0,785, inclinação 0,6 e `width` 10,2, `height` 7,9; as vistas de etapa não mudam. `Loja` e `Evoluir` mostram `market`; `Equipe` mostra `workshop`.
- `workshop.js`: exporta os quatro construtores e auxiliares; `build()` chama `buildTycoon(G.S)` quando há `tycoon`; `rebuild(rooms?: string[]): void`.
- `shell.js`: `shell(style: 1 | 2 | 3 | 4, opts)`: piso e duas paredes, ao fundo e em `x = +3,9`.
- `geometry.js`: marca opcional `G.HERO`, gravada em `part.h`.
- `Customers.ts`: `customerQueue(): { id: number; client: string; mood: number }[]`, com visitantes no Império e pedidos no clássico.

| Sala | Muda com | Conteúdo por passo |
| --- | --- | --- |
| `bench` | fase | cozinha; barraca com lona; ateliê; fundos da loja; galpão; laboratório da marca |
| `workshop` | `secagem`, `cura`, `preparo`, `modelagem` | varal, bandejas com ventilador, armário, câmara de vidro; equipamento de cada estação |
| `garden` | `estufa` | janela com vasos; madeira e vidro; alumínio com bancadas; estufa com luz de cultivo |
| `market` | fase e `loja` | porta de casa; barraca de feira; balcão; loja de rua; recepção do galpão; estande da marca |

Estilos: 1 madeira gasta e barro; 2 madeira tratada e cerâmica; 3 pedra clara, latão e vidro; 4 nogueira, vidro e aço escovado, mantendo sálvia e latão. Cores novas entram nos conjuntos de `MaterialLibrary`.

Não mover: bancada, `dryingShelves`, balcão em `(-1,3; 2,62)`, pontos de `STATIONS` e canteiros. Física, ferramentas e avatar usam essas posições. Secagem desenha até 12 bandejas e a cura até 12 lotes, mesmo com capacidade maior.

- [ ] **Step 1: Escrever os testes que falham**

```ts
import { describe, expect, it } from 'vitest';
import { sceneHash } from './sceneHash';
import { roomMeshes } from '../../src/rendering/geometry.js';
import { classify } from '../../src/rendering/MaterialLibrary';
import { cameraProjection, locationFor, worldToScreen } from '../../src/environments/locations.js';
import { freshTycoon } from '../../src/gameplay/tycoon/State';

const at = (patch: (t: any) => void) => { const s = freshTycoon(); patch(s.tycoon); return sceneHash(s) as any; };
describe('salas', () => {
  it.each([['estufa', 'garden'], ['secagem', 'workshop'], ['cura', 'workshop'], ['preparo', 'workshop'], ['modelagem', 'workshop'], ['loja', 'market']])('%s muda a sala %s nos quatro níveis', (id, room) => {
    expect(new Set([1, 2, 3, 4].map(n => at(t => { t.levels[id] = n; })[room])).size).toBe(4);
  });
  it('bancada e loja mudam nas seis fases', () => {
    for (const room of ['bench', 'market']) expect(new Set([1, 2, 3, 4, 5, 6].map(p => at(t => { t.phase = p; })[room])).size).toBe(6);
  });
  it('toda cor tem material e o total cabe no orçamento', () => {
    at(t => { t.phase = 6; for (const k of Object.keys(t.levels)) t.levels[k] = k === 'destilador' ? 2 : 4; });
    for (const parts of Object.values(roomMeshes) as any[]) {
      expect(parts.filter((p: any) => classify(p.c, p.k) === 'plain').map((p: any) => p.c)).toEqual([]);
      expect(parts.reduce((n: number, p: any) => n + p.f.reduce((m: number, f: any) => m + f.length - 2, 0), 0)).toBeLessThan(45_000);
    }
  });
});
it.each(['Loja', 'Oficina', 'Horta'])('a sala inteira cabe na vista de %s', tab => {
  const framing = locationFor(tab, 0, true).framing;
  for (const [W, H] of [[1366, 768], [390, 400]]) {
    const cam = cameraProjection({ W, H, camera: framing, yaw: framing.yaw, zoom: 1 });
    for (const x of [-3.9, 3.9]) for (const z of [-2.97, 2.97]) for (const y of [0, z < 0 || x > 0 ? 2.35 : 0]) {
      const [sx, sy] = worldToScreen([x, y, z], cam);
      expect(sx).toBeGreaterThanOrEqual(0); expect(sx).toBeLessThanOrEqual(W);
      expect(sy).toBeGreaterThanOrEqual(0); expect(sy).toBeLessThanOrEqual(H);
    }
  }
});
```

Se um tom clássico usado nas salas já for `plain`, listá-lo como exceção no teste, com o motivo.

- [ ] **Step 2: Câmera e segunda parede.** Rodar os testes de vista (PASS) e conferir em captura contra `docs/referencias/cena-atual-camera-45.jpg`.
- [ ] **Step 3: Construir as salas**, uma por vez. Depois de cada uma, captura em 1366 × 768 e 390 × 844, e correção dos até três problemas mais visíveis.
- [ ] **Step 4: Troca em tempo real.** `G.three.rebuildRooms(names)` descarta geometrias, limpa e remonta os grupos. `rebuild` anima a opacidade por 600 ms, exceto com movimento reduzido. Chamado por `buyStation` com `ok`, `advancePhase` e `restartPhase`.
- [ ] **Step 5: Verificar vazamento.** No navegador, chamar `rebuild()` 30 vezes. `renderer.info.memory.geometries` volta ao valor inicial. Expor `renderer.info` em `window.__atelie` só em desenvolvimento.
- [ ] **Step 6: Rodar todos os testes, com o snapshot clássico intacto, e ponto de controle**

---

### Task 9: Telas das fases 1 e 2

**Files:**
- Create: `src/ui/tycoon/{shop,report,hud,chart}.ts`, `src/assets/tycoon/retratos/*.webp`
- Modify: `src/ui/{render.js,hud.ts,WorkshopPanels.ts}`, `src/styles/main.css`, `index.html`
- Test: `tests/tycoon/ui.test.ts`

**Interfaces — Produces:** `renderShop(): HTMLElement`; `renderReport(r: DayReport): HTMLElement`; `renderImperioHud(bar: HTMLElement): void`; `portrait(client: string): HTMLElement`; `barChart(points: { label: string; value: number }[], title: string): HTMLElement`; `advice(s: TycoonSave, r: DayReport): string`.

- [ ] **Step 1: Retratos.** Recorte quadrado de rosto e ombros, 256 × 256, WebP de até 40 KB. Os PNG originais não entram no build.

| Nome | Arquivo de origem em `src/character/` |
| --- | --- |
| Dona Cida | Senhora Africana com Trajes Artesanais Azuis |
| Seu Benedito | Ancião Rural com Chapéu de Palha |
| Marina | Mulher Boho em Vestido Verde Sálvia |
| Júlio | Estudante Estiloso com Mochila e Livros |
| Rafael | Retrato 3D de homem com bolsa tiracolo |
| Lia | Garota Aventureira de Cabelos Ruivos |
| Dona Zefa | Vovó Serena em Tons de Lilás |
| Helena | Mulher elegante com bolsa botânica |
| Jardineira (equipe) | Jardineira de Estufa Aconchegante |
| Artesão (equipe) | Artesão Aconchegante em Avental Bordado |

Sem arquivo, `portrait` mostra a inicial do nome em um círculo.

- [ ] **Step 2: Conselho, com teste que falha primeiro**

```ts
import { expect, it } from 'vitest';
import { advice } from '../../src/ui/tycoon/report';
import { freshTycoon } from '../../src/gameplay/tycoon/State';
const report = (over = {}) => ({ day: 1, sales: 40, tips: 0, orders: 0, branches: 0, cogs: 3, rent: 2, wages: 0, profit: 35, units: 10, missed: 0, rep: 2, tip: '', top: [], ...over });
it('prioriza o problema mais útil', () => {
  const s = freshTycoon();
  expect(advice(s, report({ missed: 4 }))).toBe('4 clientes foram embora sem atendimento. Toque nas fichas para vender de qualquer aba.');
  expect(advice(s, report({ units: 0, sales: 0 }))).toBe('Nada foi vendido. Produza um lote antes de abrir.');
  s.money = -5; expect(advice(s, report())).toBe('O caixa está negativo. Venda o que tem antes de comprar mais.');
});
```

- [ ] **Step 3: Fichas acima do menu (`renderImperioHud`).** Uma por cliente, com retrato, `3× Cone · Lavanda com Hortelã`, valor e barra de paciência. O toque chama `serve`. O botão fica desativado depois do primeiro toque. `aria-label`: `Vender 3 cones de Lavanda com Hortelã para Lia, 12 moedas`. Encomendas aceitas aparecem depois, com unidades prontas e prazo.

- [ ] **Step 4: Painel Loja.** De cima para baixo: fase, dia e metas com medidor; botão de avançar quando a meta fecha; fila; encomendas com unidades, qualidade, prazo e valor antes de aceitar; prateleira; `Fechar o dia`, com confirmação se `dueToday` não estiver vazio. Cada item mostra estrelas, estoque, custo e `vende ~N/dia`; da fase 2 em diante, `−` e `+` com `aria-label` próprio e a embalagem. Bloqueios dizem quando liberam.

- [ ] **Step 5: Relatório.** Substitui o painel Loja até `Abrir o próximo dia`. Mostra vendas, custos, salários, lucro, reputação, conselho e gráfico dos últimos 7 dias em SVG com tabela equivalente. Ofertas de empréstimo e reinício aparecem aqui, com texto claro do que se perde e do que fica.

- [ ] **Step 6: Mercado e cabeçalho.** Mercado do Império: bases e ervas em pó (`spendEssential`), resinas, pacotes de 10 e de 50 pelo mesmo preço unitário. Sem embalagens, suportes, equipamentos e assistente clássicos. Cabeçalho: dia, fase, caixa, reputação e a meta mais distante.

- [ ] **Step 7: Estilo.** Regras sob `body.imperio`. Seguir as seis imagens de referência: títulos com serifa, cartões verde-escuros, dourado só para ação e meta. No celular, cena em cima e cartões embaixo; cinco abas fixas e o grupo Gestão em "Mais".

- [ ] **Step 8: Jogar as fases 1 e 2 no navegador, do início ao fim**, em 1366 × 768 e 390 × 844, com `?imperio=1`. Conferir toque, teclado, foco após renderizar, recarga no meio de um lote e ida e volta ao clássico. Anotar quantos lotes manuais cabem em um dia. Se forem menos que 2 na fase 1 ou 3 na fase 2, corrigir o robô da tarefa 6 e recalibrar.

- [ ] **Step 9: Ponto de controle.** Avisar o autor de que as fases 1 e 2 estão jogáveis e o endereço, sem esperar resposta.

---

### Task 10: Telas das fases 3 a 6

**Files:**
- Create: `src/ui/tycoon/{evolve,team,brand}.ts`
- Modify: `src/ui/{render.js,WorkshopPanels.ts,recipeBook.ts}`, `src/ui/tycoon/shop.ts`
- Test: `tests/tycoon/ui.test.ts`

**Interfaces — Produces:** `renderEvolve(): HTMLElement`; `renderTeam(): HTMLElement`; `renderBrand(parent: HTMLElement): void`; `effectText(id: StationId, level: number): string`.

- [ ] **Step 1: Teste que falha**: `effectText('estufa', 2)` é `8 canteiros`; `('secagem', 3)` é `12 vagas · 2× mais rápida`; `('preparo', 2)` é `metade dos toques · artesão faz 5 lotes por dia`; `('cura', 4)` é `24 lotes`; `('loja', 3)` é `clientes aceitam pagar 40% mais`.
- [ ] **Step 2: Evoluir.** Cartão por estação com nível atual, próximo, efeito, custo e fase. Depois da compra, a câmera mostra a sala alterada por 1,5 s. O destilador aparece da fase 3 em diante; as filiais, na fase 6.
- [ ] **Step 3: Equipe.** Contratar e dispensar com salário visível antes; para cada artesão, receita dominada, formato e o que falta; mínimo e teto do comprador.
- [ ] **Step 4: Oficina e Receitas.** Destilador com erva, tempo e frascos, e os botões `Usar nas receitas` e `Pôr à venda`. Receitas mostram maestria, pontos que faltam e a fase que libera.
- [ ] **Step 5: Marca.** Pesquisa em modo livre na bancada, registro com nome, escolha da assinatura. Na fase 6, os pedidos `atacado` aparecem com o rótulo `Exportação`, e a tela mostra requisitos da feira com o que falta, nota parcial e resultado. Vencer mostra a tela final e abre as metas semanais.
- [ ] **Step 6: Percorrer as fases 3 a 6 no navegador** com estados preparados por `window.__atelie`: artesão sem insumo, vendedor, comprador, atacado, filial, feira perdida e vencida, empréstimo e reinício. Repetir em 390 × 844.
- [ ] **Step 7: Ponto de controle**

---

### Task 11: Modelos GLB

**Files:**
- Create: `tools/check-glb.mjs`, `src/rendering/heroModels.ts`, `src/assets/tycoon/manifest.json`
- Modify: `src/rendering/threeRenderer.js`, `src/environments/tycoon/heroes.js`
- Test: `tests/tycoon/glb.test.ts`

**Interfaces — Produces:**
- `check-glb.mjs`: `inspectGlb(buffer: Uint8Array): { triangles: number; materials: number; maxTexture: number; bytes: number; size: [number, number, number]; issues: string[] }`. Na linha de comando, valida a pasta e sai com código 1 se houver problema.
- `heroModels.ts`: `HEROES: Record<string, { room: string; position: [number, number, number]; rotation: number; size: [number, number, number] }>`; `loadHero(id: string): Promise<THREE.Object3D | null>`, que devolve `null` em qualquer falha.

Limites: 8.000 triângulos, 1 material, textura de 1.024 px, 600 KB. Medidas da seção 10 da spec, com tolerância de 15% após ajuste de escala uniforme. O manifesto exige `ferramenta`, `data`, `prompt`, `licenca` e `usoComercial: true`.

- [ ] **Step 1: Testes que falham**, com GLB mínimo montado em memória: um triângulo passa; 8.001 triângulos, dois materiais, cabeçalho inválido e arquivo cortado geram `issues` sem exceção; manifesto sem licença reprova; `loadHero('nao-existe')` devolve `null`.
- [ ] **Step 2: Implementar.** Arquivos entram por `import.meta.glob('../assets/tycoon/*.glb', { query: '?url', import: 'default', eager: true })`, então a falta deles não quebra o build. A peça por código, marcada com `part.h`, só some quando o GLB carrega. O carregamento começa na fase que usa a peça. O Canvas ignora GLB.
- [ ] **Step 3: Integrar cada GLB recebido do autor.** Rodar `node tools/check-glb.mjs`, ver captura na sala e registrar no manifesto. Reprovado: tentar simplificar antes de pedir outro. **A publicação depende dos seis; as outras tarefas não.**
- [ ] **Step 4: Simular falhas no navegador:** arquivo cortado, rede bloqueada e `WEBGL_lose_context`. O jogo continua com a peça por código.
- [ ] **Step 5: Ponto de controle**

---

### Task 12: Som, efeitos e acessibilidade

**Files:**
- Create: `src/gameplay/tycoon/feedback.ts`
- Modify: `src/audio/Sound.ts`, `src/gameplay/tycoon/runtime.ts`, `src/styles/main.css`
- Test: `tests/tycoon/feedback.test.ts`

**Interfaces — Produces:** `cueFor(event: TycoonEvent): { sound: 'bell' | 'coins' | 'paper' | 'fail' | 'build' | 'fanfare' | null; toast: string | null; burst: 'gold' | 'leaf' | null }`.

- [ ] **Step 1: Teste que falha**: `visitor` toca `bell`; `sold` toca `coins` e solta `gold`; `delivered`, `paper`; `left` por paciência e `late`, `fail`; `day` não solta partículas; `fair` vencida, `fanfare`. Três `sold` no mesmo passo geram um só som.
- [ ] **Step 2: Implementar** com o Web Audio atual, respeitando volume, mudo, pausa e ASMR (sem sons de recompensa). Partículas usam `spawn`, respeitam o limite do perfil gráfico e somem com movimento reduzido. Balões na cena: no máximo dois, um para o cliente que espera há mais tempo e um para tarefa pronta.
- [ ] **Step 3: Conferir** contraste AA, texto grande, alto contraste, 320 px, paisagem no celular, ordem de foco e nomes lidos por leitor de tela nas telas novas.
- [ ] **Step 4: Ponto de controle**

---

### Task 13: Revisão final e lançamento

**Files:**
- Modify: `data/tycoon.json`, `README.md`, `CHANGELOG.md`
- Create: `docs/estabilizacao/lancamento-imperio.md`

- [ ] **Step 1: Bateria.** `npm test`, `npm run typecheck`, `SIM_RUNS=100` e o snapshot clássico intacto.
- [ ] **Step 2: Matriz no navegador:** Econômico, Médio e Alto; WebGL e Canvas; 1366 × 768, 390 × 844 e 320 px; toque e teclado; offline após a primeira visita. Registrar passos, capturas e erros.
- [ ] **Step 3: Desempenho.** Mesmo cenário e perfil de `docs/estabilizacao/performance-candidato-headless.json`. p95 até 46 ms, 110 chamadas e 80 mil triângulos na sala mais cheia da fase 6. Acima disso, reduzir peças por código antes de reduzir GLB. Se a ferramenta não rodar por falta do Playwright, medir pelo navegador do aplicativo e anotar a diferença.
- [ ] **Step 4: Peso.** `dist/` cresce no máximo 4 MB sobre a linha de base.
- [ ] **Step 5: Bloqueio de lançamento.** Só seguir com os seis GLB aprovados por `check-glb.mjs`. Mudar `released` para `true`, atualizar `README.md` e `CHANGELOG.md`, rodar `npm run release`.
- [ ] **Step 6: Catálogo**, na raiz `sangi3D`:

```powershell
node Launcher/scripts/generate-catalog.mjs; node Launcher/scripts/verify-catalog.mjs; node Launcher/scripts/smoke-test.mjs
```

Expected: zero erros. Abrir `/play/ateli-dos-aromas` e repetir compra, fechamento, recarga e troca de perfil.

- [ ] **Step 7: Registrar como NÃO VALIDADO** o que ninguém testou: celular físico, leitor de tela real e som ouvido por uma pessoa.
- [ ] **Step 8: Parar.** Mostrar o resultado ao autor. O deploy só acontece com ordem explícita.
