# Plano — Cidade das Conversas: passe "miniatura realista" com cidade completa e 8 personagens

## Escopo decidido
- **Alvo:** upgrade do jogo existente `Ambientes 3D/Jogos/4 - Kit 17 Jogos/12-cidade-das-conversas` (não é jogo novo).
- **Estilo:** miniatura realista de colecionador (não stop-motion atual, não realismo 1:1) — personagens esculpidos, materiais PBR críveis, luz de estudo.
- **Alcance de cena:** diorama único com os **5 locais** (padaria, escola, biblioteca, praça, ponto de ônibus) dispostos numa rua de pedra; câmera transita para o local do cenário ativo.
- **Cast:** 8 personagens procedurais — jogador + 7 NPCs (Helena, Lucas, Marina, Carlos, Sofia, Antônio, Dona Rosa), mapeados por `npcName`/cenário em `src/game/content.ts`.
- **Técnica:** 100% escultura procedural Three.js (sem GLB externo, sem serviço de geração, sem CDN). Microdetalhe por texturas de canvas geradas em runtime com seed estável.
- **Fora de escopo:** mecânicas novas, mudanças na árvore de diálogos (`game/`), mudanças de UI/UX, accessibility regressions. Lógica, testes unitários e protocolo iframe permanecem intactos.

## Critérios visuais verificáveis (rubrica alvo ≥ 24/30)
1. **Silhueta:** personagens com cabeça esculpida (queixo/nariz/orelhas), ombros, mãos sugeridas e pés articulados; nenhum cilindro/esfera cru visível como torso, braço ou cabeça a partir da câmera de diálogo.
2. **Materiais:** madeira com veios (normal/roughness), tecidos com trama, pele com roughness 0.5–0.65 e variação sutil; zero aparência plástica em superfícies grandes; metalness só em latão.
3. **Composição:** local ativo em foco (luz + enquadramento), demais locais legíveis ao fundo; primeiro plano / médio / fundo distintos em cada vista.
4. **Iluminação:** sombra de contato sob personagens e móveis; bias sem acne; transição de câmera 300–600 ms (corte seco com `prefers-reduced-motion`).
5. **Integridade:** nada flutuando, sem z-fighting, sem specular plástico; console sem erros; draw calls ≤ ~180 desktop (medir `renderer.info`).

## Tarefas (ordem de execução)
1. **`src/scene/materials.ts`** — refazer biblioteca de materiais: gerar texturas de canvas com seed estável (veios de madeira, trama de linho/feltro, paralelepípedo, telha, pele com microvariação); `colorSpace` correto (baseColor sRGB, maps lineares); roughness variada por superfície.
2. **`src/scene/characters.ts`** — novo builder `buildFigure(config)` (tronco ombreado, quadril, pescoço, cabeça esculpida via `LatheGeometry`+deformação, mãos em mitten, calça/blusa/apron por config) usado pelos 8 personagens com paletas/cabelos distintos (curls do jogador, coque da Helena, chapéu do Antônio etc.). Gestos procedurais: `idle` (respiração), `talk` (cabeça/mãos), `wave` (saudação ao iniciar cenário). Remover os rigs atuais de cilindros.
3. **`src/scene/environment.ts`** — reorganizar o diorama: rua em arco suave com 5 zonas (padaria hero no foco atual; escola com pátio; biblioteca; praça com balanço; ponto de ônibus com abrigo), colinas ao fundo, props por zona (vitrine, balcão, estante, balanço, placa de horários). Instanciar repetições (postes, árvores, pedras). Padaria mantém toldo verde/creme e placa "Padaria".
4. **`src/scene/index.ts`** — API nova: `setActiveLocation(id)`, `setActiveNPC(npcId)`, `setSpeaking(bool)`; presets de câmera por local (desktop e mobile recalculados, não recortados); transição suave (respeitando `reducedMotion` via estado); `speechAnchor3D` passa a seguir o NPC ativo; dispose completo (geometrias/materiais/texturas/listeners). Câmera travada durante escolhas (contrato do PROMPT).
5. **`src/main.ts`** — ligar `handleSelectLocation`/`handleSelectScenario` → `scene.setActiveLocation` + `setActiveNPC`; trigger de `wave` no início de cenário. Nenhuma mudança em `game/`, `ui/`, `audio/`, `storage/`.
6. **Performance** — geometrias compartilhadas entre figuras; DPR cap existente; zonas distantes simplificadas; medir draw calls/triângulos no console de dev e documentar no README.
7. **`tests/browser.mjs`** — corrigir bug conhecido (linha ~144: modal `#modal-summary` intercepta clique em `#btn-continue` — remover o clique extra ou fechar o modal); estender para capturar cada local ativo (5 capturas desktop + 1 mobile).
8. **Validação e integração**
   - `npm test` (8/8), `npm run build` (tsc + vite, 0 erros).
   - `node Sistema/scripts/verify-catalog.mjs` (0 erros) e `node Sistema/scripts/smoke-test.mjs` (pela política do AGENTS.md).
   - Capturar vista hero 1280×720 + detalhe (rosto da Helena/balcão) + mobile 390×844 antes (estado atual) e depois, mesma câmera.
   - Comparação visual com modelo com visão contra `mockup.png` e a rubrica; **máx. 2 rodadas de correção** (até 3 defeitos/rodada). Se visão indisponível, declarar "revisão visual não realizada" e status NÃO VALIDADO.
   - Atualizar `assets/credits.md` (texturas procedurais, proveniência) e README (orçamento medido).

## Riscos
- **Teto do realismo procedural:** personagens 100% em código têm limite; mitigar com escultura cuidadosa + normal maps, não prometer fotorealismo.
- **Orçamento de draw calls com 5 zonas:** mitigar com geometrias compartilhadas, instancing e zonas distantes simplificadas.
- **Quebra de acessibilidade/integração:** não tocar em UI, teclado, protocolo iframe, IndexedDB; E2E existente como regressão.

## Status de saída esperado
Build e testes verdes + capturas antes/depois analisadas + rubrica ≥ 24/30 com evidência, ou relatório explícito de falhas após 2 rodadas.
