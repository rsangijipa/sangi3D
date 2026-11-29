# Ateliê dos Aromas

Simulador de gerenciamento de tempo e produção artesanal de incensos (Three.js + TypeScript + Vite + Rapier), seguindo o GDD.

## Comandos

```powershell
npm install
npm run dev        # servidor de desenvolvimento
npm run typecheck  # tsc --noEmit
npm run build      # typecheck + build em dist/
npm run test       # 113 testes (dados, balanceamento, lógica)
npm run release    # testes + build de produção
npm run levels     # regenera as fases 11-50 (tools/generate-levels.mjs)
```

## Estrutura (GDD §12.1)

| Pasta | Conteúdo |
| --- | --- |
| `data/` | `recipes.json`, `lessons.json`, `customers.json`, `ingredients.json`, `levels.json` (capítulos e fases 1–5), `equipment.json` |
| `src/core/` | `EventBus.ts` (eventos tipados), `GameClock.ts` (passo fixo, independente de FPS), `state.js` (estado `G`), `util.js` |
| `src/physics/` | `PhysicsWorld.ts` (Rapier: móveis, corpos dinâmicos e cinemáticos), `GranularSystem.ts` (grãos, pós, gotas, cinzas), `Navigation.ts` (colisão e A* do avatar) |
| `src/gameplay/` | Pedidos e dias, produção em 7 etapas, horta/varal/pilão |
| `src/environments/` | Cenário da oficina |
| `src/rendering/` | Geometria procedural, objetos animados, renderizador Three.js e Canvas 2D de reserva |
| `src/animations/` | Avatar |
| `src/education/` | Aulas da Escola |
| `src/persistence/` | `SaveStore.ts` (IndexedDB com espelho em localStorage) |
| `src/ui/`, `src/audio/`, `src/styles/` | Interface, sons, CSS |
| `legacy/` | Versão original em arquivo único |

Código novo é escrito em TypeScript; os módulos `.js` vindos da versão anterior são migrados aos poucos (`allowJs`).

Em desenvolvimento, `window.__atelie` expõe `G`, `clock`, `physics`, `granular` e `av` para depuração.

## Publicação

Veja [CHANGELOG.md](CHANGELOG.md). O build é uma PWA: depois da primeira visita funciona offline. Em produção, `window.__atelie` não existe.
