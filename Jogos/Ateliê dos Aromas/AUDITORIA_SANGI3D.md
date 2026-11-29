# Ateliê dos Aromas — Auditoria Sangi3D

Data: 2026-11-28 · Branch: `feat/s3d-117-folha-contraluz-piloto` · Procedimento: `sangi3d-game-director` (baseline → backlog P0–P3 → critérios de aceite).
Complementa `AUDITORIA_2_0.md`. Itens ARO-xx citados lá não são repetidos, só reavaliados.

Inclui as alterações visuais ainda não commitadas desta sessão (piso, tapetes e props em `src/environments/workshop.js` e `src/rendering/MaterialLibrary.ts`).

## 1. Baseline medido

| Área | Evidência | Resultado |
| --- | --- | --- |
| Testes | `npx vitest run` | 131/131 passam (8 arquivos) |
| Tipos | `npx tsc --noEmit` | Sem erros |
| Build | `vite build` para pasta temporária | OK em 2,5 s. Total 3,3 MB |
| Bundle | Saída do build | `index` 223 KB (79 KB gz) · `three` 667 KB (172 KB gz) · `rapier` 2,06 MB (762 KB gz) |
| Catálogo | `Sistema/scripts/verify-catalog.mjs` | 0 erros, 0 avisos |
| Console | Navegador interno, 4 salas e 1 ciclo completo | Sem erros |
| Persistência | Recarregar no dia 3 | Dia, moedas, XP e reputação preservados |
| Ciclo jogável | Pedido aceito e levado pelas 7 etapas: balança, pilão, peneira, mistura, modelagem, cura de 45 s, inspeção de 6 s e entrega | Completo. Lote ruim reduziu reputação de 50 para 44 |
| Render (desktop 1280×800, Chromium, perfil padrão) | Contagem de `draw*` WebGL2 por quadro, média de 90 quadros | Bancada **1052** · Oficina **746** · Horta **1462** · Mercado **661** draw calls. 17–28 mil triângulos. Mediana 8–17 ms, p95 ≤ 25 ms |
| Render (emulação mobile 375×812, DPR 2) | Mesmo método | Bancada **791** draw calls. Sem medição em aparelho real |
| Toque | Medição de `getBoundingClientRect` | Todos os 19 botões visíveis com ≥ 44 px |
| Acessibilidade | Inspeção estática | `lang=pt-BR`, regiões `aria-live`, foco visível, movimento reduzido respeitado. Nenhum botão sem nome |

Método de draw calls: patch no protótipo de `WebGL2RenderingContext` no navegador. Inclui passes de sombra e bloom. A comparação vale entre salas na mesma máquina, não como valor absoluto de GPU.

## 2. Achados

### P0 — Bloqueadores
Nenhum encontrado. O ciclo principal completa, salva e recarrega.

### Situação de S3D-01 (2026-11-28)

Resolvido em desktop. Foram três mudanças:

1. `threeRenderer.js` (`buildRoomMeshes`) junta as peças estáticas de cada sala com `mergeGeometries`.
2. As peças opacas usam um material por tipo de superfície (`MaterialLibrary.tinted`), e a cor vai em atributo de vértice. Antes havia um material por cor: 65 só na bancada, cada um desenhado 3 vezes (câmera e dois mapas de sombra).
3. `DynamicMeshes.ts` escreve as peças que se mexem de um mesmo material em um buffer indexado compartilhado, com normais calculadas só na faixa em uso.

O vidro continua em meshes separados para manter a ordenação da transparência.

Mesmo método de medição, desktop 1280×800:

| Sala | Antes | Só estática por material | Final |
| --- | --- | --- | --- |
| Bancada | 1052 | 263 | **135** |
| Oficina | 746 | 181 | **82** |
| Horta | 1462 | 93 | **22** |
| Mercado | 661 | 191 | **82** |

O visual foi conferido em captura de tela, sem erros no console. Testes passam (133, incluindo 2 novos para o agrupamento dinâmico) e o typecheck também. Celular real não foi medido.

### Situação de S3D-02 e S3D-03 (2026-11-28)

Resolvidos em emulação (Chromium, 375×812 e 360×740). Celular físico não foi testado.

- **S3D-02:** até 760 px, a barra mostra as 5 abas de produção e um botão "Mais". Esse botão abre uma folha acima da barra com Escola, Receitas, Coleção, Almanaque, Ajustes, Som e ASMR. A folha fecha ao escolher, com Esc (o foco volta para "Mais") ou ao tocar fora. "Mais" fica destacado quando a página atual está dentro dela. Não há rolagem horizontal, e todos os botões da barra têm pelo menos 44 px.
- **S3D-03:** o painel abre com 30% da altura e uma alça "Ampliar painel ▴ / Reduzir painel ▾" leva a 62%. Na produção, a fila de pedidos some no celular; ela continua disponível na aba Pedidos. Na etapa da balança em 375×812, a cena ocupa **51%** da altura (antes, cerca de 1/3).
- O desktop em 1280×800 continua igual.

### Situação de S3D-05 (2026-11-28)

Resolvido. Ao concluir um lote, `finish()` (`production.js`) grava `S.lastResult` no save. As abas Pedidos e Bancada mostram um cartão logo abaixo do título até o jogador tocar em "Entendi". O cartão tem:

- aprovado ou reprovado, cliente, receita, qualidade e o mínimo exigido;
- variação de moedas e de reputação;
- **Por que não passou:** receita errada, forma errada ou qualidade abaixo do mínimo;
- **Onde perdeu qualidade / Para melhorar:** as duas etapas mais fracas abaixo de 80%, com uma dica prática para cada (`explainResult` em `StationQuality.ts`).

Verificado no navegador: um pedido aprovado (90%, +40 moedas, +7 de reputação) e um reprovado por forma errada (+8 moedas, −6 de reputação). O cartão continua depois que a notificação some e depois de recarregar a página. No teste do reprovado, a cura foi encurtada recuando `cureAt`. Há 2 testes unitários novos (135 no total).

### P1 — Jogabilidade e desempenho

| ID | Achado | Evidência | Critério de aceite |
| --- | --- | --- | --- |
| S3D-01 | **Draw calls excessivos.** Cada `box`, `lathe` e `leaf` de `geometry.js` vira um `THREE.Mesh` próprio em `buildStaticMesh` (`threeRenderer.js:19`). | 661–1462 por quadro. A Horta é a pior por causa das folhas de planta. Orçamento razoável para celular: ≤ 150–250. | Mesclar a geometria estática por sala e material (`BufferGeometryUtils.mergeGeometries`), com instancing para plantas. Meta: ≤ 200 draw calls por sala, medidas pelo mesmo método, sem mudança visual. |
| S3D-02 | **Navegação inferior oculta itens no celular.** | Em 375 px, `nav` tem 698 px de conteúdo em 239 px visíveis. Escola, Receitas, Coleção, Almanaque e Ajustes ficam fora da tela, sem indicação. | Os 13 destinos alcançáveis com indicação visível (agrupar em menu "Mais" ou mostrar sombra/seta de rolagem). Testar em 360 e 375 px. |
| S3D-03 | **A cena ocupa pouco espaço no celular.** | Em 375×812, a oficina 3D fica com cerca de 1/3 da altura e o painel de pedidos ocupa o resto. | Painel recolhível ou em gaveta, com a cena ≥ 50% da altura durante as etapas de produção. |
| S3D-04 | **Unidades misturadas** (ARO-10, ainda aberto). | `data/recipes.json`: 20 receitas em `g` e 20 em `col.`. | Conforme ARO-10. |
| S3D-05 | **Pouco retorno após um lote reprovado.** | Depois de "Apagar e concluir lote" com notas de 5–28%, a tela voltou ao balcão; 2 s depois não havia resumo visível. Uma notificação passageira não foi descartada. | Resumo persistente do resultado (nota, causa principal, efeito em moedas e reputação) até o jogador fechar. |

### P2 — Qualidade

| ID | Achado | Evidência | Critério de aceite |
| --- | --- | --- | --- |
| S3D-06 | **Rapier sempre carregado.** A auditoria 2.0 diz "física carregada sob demanda", mas a carga é só adiada. | `main.js:94`: `setTimeout(physics.init, 1200)`. O pedido do chunk aparece na tela de Pedidos. São 762 KB gz, 3× o resto do jogo. | Iniciar a física na primeira entrada em uma estação que a use, com estado de carregamento. Na abertura só há download do Rapier depois dessa ação. |
| S3D-07 | **GLB de personagens sem uso e sem rig.** | `src/character/vovo.glb` (2,4 MB, 36 mil triângulos) e `meninow.glb` (0,76 MB, 11,5 mil). Ambos glTF 2.0 válidos, gerados por trimesh, com 0 skins e 0 animações. Nenhum `GLTFLoader` em `src/`. | Decidir: integrar como NPC estático com LOD e menos de 10 mil triângulos, ou mover para `docs/` fora do pacote. Não chamar de rigado. |
| S3D-08 | **PNGs de referência no `src`.** | 10 PNG de 1,6–2,2 MB (cerca de 18,7 MB) em `src/character/`. Não entram no build porque nada os importa. | Mover para `docs/referencias/` ou equivalente, para o `src` não carregar 19 MB sem uso. |
| S3D-09 | **Contexto WebGL perdido não volta.** | `threeRenderer.js:259`: `webglcontextlost` descarta tudo e cai para Canvas, sem tratar `webglcontextrestored`. | Recriar o renderer depois da restauração, ou documentar o fallback permanente como decisão. |
| S3D-10 | **Relógio com a aba em segundo plano** (ARO-11, aberto). | `visibilitychange` só cancela entrada (`main.js:246`). Cura e pedidos usam timestamps. | Conforme ARO-11. |
| S3D-11 | **Assimetria de listeners.** | 15 `addEventListener` e 2 `removeEventListener` em `src/`. Aceitável numa página única que não desmonta; é risco se o jogo for embutido e desmontado pelo launcher. | Se houver desmontagem pelo launcher: função `unmount()` que remove listeners e descarta o renderer. Testar 10 montagens seguidas sem crescer a contagem de listeners. |

### P3 — Polimento

| ID | Achado | Critério de aceite |
| --- | --- | --- |
| S3D-12 | Personagens e clientes procedurais e pouco distintos vistos de cima (ARO-13). | Silhueta e paleta distintas por cliente, legíveis na câmera superior. |
| S3D-13 | Painel lateral cobre a borda direita da bancada na estação da balança em 1280×800. | O objeto da estação ativa fica inteiro fora da área do painel. |
| S3D-14 | Itens de parede (ervas, frascos) quase invisíveis na câmera superior. | Aceitar como detalhe ou trocar por elementos com leitura de cima. |

## 3. Matriz de responsáveis (skills Sangi3D)

| ID | Skill |
| --- | --- |
| S3D-01, S3D-06 | `sangi3d-mobile-optimizer` + `sangi3d-threejs-engineer` |
| S3D-02, S3D-03, S3D-05, S3D-13 | `sangi3d-ui-ux-designer` |
| S3D-04, S3D-10 | `sangi3d-game-design-architect` |
| S3D-07, S3D-08, S3D-12 | `sangi3d-asset-3d-generator` + `sangi3d-character-designer` |
| S3D-09, S3D-11 | `sangi3d-threejs-engineer` + `sangi3d-game-integration-architect` |
| S3D-14 | `sangi3d-environment-artist` |

Ordem sugerida: S3D-01 → S3D-02/03 → S3D-05 → S3D-06 → demais.

## 4. Não verificado

- Celular físico, Safari/iOS e GPU fraca: só houve emulação no Chromium.
- Leitor de tela.
- As 50 fases da campanha: só um pedido da Loja foi jogado até o fim. A campanha é coberta pelos testes de balanceamento (100 testes), não por partida real.
- Modos Escola, Criativo, Contemplativo e Laboratório.
- Áudio e modo ASMR.
- Offline/PWA: o build foi feito, mas o service worker não foi testado.
- Qualidade alta no lote: a etapa de modelagem foi automatizada com cliques repetidos e o lote saiu com notas baixas. Não foi feita uma rodada com boa execução manual.
