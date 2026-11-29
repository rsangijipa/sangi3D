# Ateliê dos Aromas

Simulador de gerenciamento de tempo e produção artesanal de incensos (Three.js + TypeScript + Vite + Rapier), seguindo o GDD.

## Comandos

```powershell
npm install
npm run dev        # servidor de desenvolvimento
npm run typecheck  # tsc --noEmit
npm run build      # typecheck + build em dist/
npm run test       # testes de dados, balanceamento, lógica e estabilização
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

## Progresso, materiais e pausa

O salvamento tem validação e migração. Quando só uma das cópias (IndexedDB ou espelho local) estiver íntegra, ela será usada. Se nenhuma puder ser carregada, o jogo oferece exportação dos dados originais e a escolha de começar novamente. Os registros inválidos são preservados para recuperação; em Ajustes há exportação quando a sessão recuperou um registro.

O estoque usa **u.v. (unidade virtual)**. Na conversão de jogo versão 1, uma marca da ficha em `g` ou `col.` consome uma u.v. por ingrediente. Isso conserva as fórmulas, preços e capacidade dos saves antigos; não representa equivalência física entre gramas e colheres. As doses guardam quanto veio de estoque pago e quanto veio do Criativo. Retirar material gratuito nunca cria estoque pago. Lotes livres antigos sem proveniência continuam utilizáveis, com aviso antes da retirada de doses sem estorno pago.

O botão **Pausar**, ou a tecla **K**, congela pedidos, cultivo, cura e inspeção. A oficina também para em segundo plano e não avança offline. Recarregar mantém a pausa escolhida. A tecla **P** continua mostrando/ocultando o painel. Ao vencer um pedido, seus lotes ficam avulsos; a produção não é descartada por estar fora da bancada selecionada.

Áudio tem volume geral e controles de ambiente, ferramentas e interface/narração. ASMR mantém materiais e ambiente sem tons de confirmação. O diário da Escola registra o módulo das novas práticas sem retirar certificados anteriores. No desafio de umidade, a cura é 25% mais lenta e o varal 15%; a previsão da cura aparece no lote.

## Verificação no navegador

Com Chrome instalado e Playwright disponível no ambiente de desenvolvimento:

```powershell
node tools/verify-stabilization.mjs
node tools/profile-workshop.mjs
```

O primeiro comando usa contextos novos, testa fluxos reais e fixtures declaradas e grava evidências em `docs/estabilizacao/`. O segundo coleta por 120 segundos após cinco de aquecimento, no Chrome headless, métricas diagnósticas de renderização. Ambos derivam caminhos de `import.meta.url`. Não exigem adicionar Playwright às dependências de produção e não acessam o perfil pessoal do navegador.

Os resultados headless não certificam desempenho ou ergonomia em celulares físicos. Consulte `docs/estabilizacao/IMPLEMENTACAO.md` para escopo, resultados e pendências da rodada.
