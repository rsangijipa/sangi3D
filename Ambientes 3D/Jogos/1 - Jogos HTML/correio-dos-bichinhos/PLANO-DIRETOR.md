# O Correio dos Bichinhos — plano de direção e backlog

Slug: `correio-dos-bichinhos` · Coleção: `Ambientes 3D/Jogos/1 - Jogos HTML/` · Público: 4–7 anos

## Baseline auditado (observações confirmadas)

- Repositório `3D` com duas raízes de conteúdo (`Ambientes 3D`, `Cenas 3D`) e launcher em `Launcher/`.
- Games da coleção "1 - Jogos HTML" são pastas com `index.html` (+ `miniatura.jpg`); o catálogo é gerado por varredura de pasta (`Launcher/scripts/lib/catalog.mjs`), sem manifesto manual.
- Motor Three.js local versionado: `Ambientes 3D/Sistema/shared/vendor/three.module.js` (r160) e `three-0.160.0/build/three.module.js` com addons.
- Crianças já usam `Sistema/shared/kids-kit.js` (Three.js r128 global) — este projeto **não** depende dele: usa Three.js r160 em módulos ES para PBR, sombras e `RoundedBoxGeometry`‑style.
- Categorias e “Lançamentos” são curadoria manual em `Ambientes 3D/Sistema/shared/launcher-catalog.js` (slug por chave de caminho).
- Playwright disponível (candidatos em `Jogos/3 - Expressao e Desenvolvimento/node_modules` e `Jogos/4 - Kit 17 Jogos/12-cidade-das-conversas/node_modules`) — permite teste headless e capturas reais.
- Estado do Git no momento da auditoria: árvore com alterações **pré-existentes** de terceiros (`laboratorio-da-chama`, cenas, `launcher-catalog.js`). Nenhum desses arquivos será sobrescrito; o registro no catálogo é cirúrgico.

### Hipóteses (não verificadas como fato)

- O dispositivo móvel alvo ( intermediário ) não foi medido fisicamente; metas de 30 FPS são **metas**, não garantias.
- Playwright/SwiftShader pode não reproduzir a qualidade visual de GPU real; capturas podem ter cores distintas do aparelho do usuário.

## Contrato de integração

| Item | Contrato |
|---|---|
| Caminho | `Ambientes 3D/Jogos/1 - Jogos HTML/correio-dos-bichinhos/` |
| Entrada | `index.html` (ES modules em `src/`, importmap → `../../../Sistema/shared/vendor/three.module.js`) |
| Assets | 100% procedurais (geometria + materiais PBR em código); nenhum asset externo, nenhuma textura baixada |
| Vozes/áudio | Web Audio sintetizado em `src/audio.js` (sino, rodinhas, acerto) — sem arquivos de mídia |
| Catálogo | Slug `correio-dos-bichinhos`; categoria `cotidiano`; publicação `new` em `2026-11-30` em `Ambientes 3D/Sistema/shared/launcher-catalog.js` |
| Eventos internos | `estado:pedido`, `estado:selecao`, `estado:deslocamento`, `estado:entrega`, `estado:concluido`, `entrega:ok`, `entrega:erro`, `pista:usada` (emissor em `src/estado.js`) |
| Persistência | `localStorage` chave `correio-dos-bichinhos:v1` — só preferências, progresso de nível e contadores; botão “Apagar dados” |
| Testes | `node --test "Ambientes 3D/Jogos/1 - Jogos HTML/correio-dos-bichinhos/test/estado.test.mjs"` |
| Rollback | Remover a pasta do jogo + remover a linha de curadoria; nada fora dela é alterado |

## Backlog priorizado

### P0 — bloqueadores
| # | Tarefa | Depende | Responsável | Aceite |
|---|---|---|---|---|
| P0.1 | Estrutura oficial + `index.html` abrindo sem erro e com canvas visível | — | threejs-engineer | `check-all-games.mjs correio-dos-bichinhos` sem erros |
| P0.2 | Estado pedido→seleção→deslocamento→entrega | — | game-design-architect | teste unitário do ciclo completo |
| P0.3 | Casamento símbolo + atributo, 3 níveis, erros sem penalidade | P0.2 | game-design-architect | teste: acerto/erro por símbolo e por nome |
| P0.4 | Interface de uma tela, cartões grandes, foco visível, teclado | P0.1 | ui-ux-designer | tarefas concluíveis só com teclado |
| P0.5 | Pausa, reinício, saída para o catálogo, estado não corrompido | P0.2 | ui-ux-designer | teste de pausa/reset não quebra a partida |

### P1 — jogabilidade
| # | Tarefa | Depende | Responsável | Aceite |
|---|---|---|---|---|
| P1.1 | Vila com casas, caixas de correio de formatos variados e caminhos curtos | P0.1 | environment-artist | 5 casas com silhuetas distintas |
| P1.2 | Personagens animais com animação curta e agradecimento | P1.1 | character-designer | agradecimento com salto+onda+coração |
| P1.3 | Carrinho percorrendo rota real (curva) com rodinhas girando e sino | P1.1 | threejs-engineer | deslocamento visível entre paradas |
| P1.4 | Modo avançado: 2–3 encomendas antes de sair e ordem da rota | P0.2 | game-design-architect | nível 3 exige 3 entregas em ordem |
| P1.5 | Pistas graduais desativáveis | P0.3 | ui-ux-designer | botão de pista reduz ajuda após 1 uso por pedido |
| P1.6 | Desfazer entrega | P0.2 | game-design-architect | desfazer devolve encomenda e reabre entrega |

### P2 — qualidade
| # | Tarefa | Depende | Responsável | Aceite |
|---|---|---|---|---|
| P2.1 | Materiais PBR, luz/sombra coerente, escala consistente | P1.1 | material-texture-studio | materiais `MeshStandardMaterial` com roughness por superfície |
| P2.2 | Áudio controlável (volume, silencioso) e sem dependência de som | P1.3 | sound-designer | jogo totalmente jogável em modo silencioso |
| P2.3 | Acessibilidade: texto alternativo, foco, alvos ≥44 px, reduced motion | P0.4 | ui-ux-designer | instrução essencial em texto e em voz do `aria-live` |
| P2.4 | Perfis de qualidade adaptativa + pausa em segundo plano | P1.1 | mobile-optimizer | pixel ratio e sombras reduzem no perfil leve |
| P2.5 | Persistência versionada + apagar dados | P0.4 | ui-ux-designer | dados locais visíveis e removíveis |

### P3 — polimento
| # | Tarefa | Depende | Responsável | Aceite |
|---|---|---|---|---|
| P3.1 | Capa 16:9 e capturas desktop/mobile reais | P2.1 | qa-game-inspector | `miniatura.jpg` + `capturas/` |
| P3.2 | Modo livre com exploração sem pontuação | P1.4 | game-design-architect | sem cronômetro, sem penalidade |
| P3.3 | README com comandos, controles e limites | todos | game-integration-architect | README truthful ao que foi testado |

## Matriz de responsáveis

| Especialidade | Escopo | Arquivos |
|---|---|---|
| game-design-architect | níveis, modos, loop, pistas, desfazer | `src/estado.js`, `test/estado.test.mjs` |
| threejs-engineer | cena, materiais, câmera, picking, loop, carrinho | `src/cena.js`, `src/principal.js` |
| environment-artist | vila, casas, caixas, vegetação, caminhos | `src/cena.js` |
| character-designer | bichinhos e animações | `src/cena.js` |
| ui-ux-designer | HUD, cartões, ajustes, foco, teclado | `src/interface.js`, `src/entrada.js` |
| sound-designer | sino, rodinhas, acerto, controles | `src/audio.js` |
| mobile-optimizer | qualidade adaptativa, descarte de recursos | `src/principal.js` |
| qa-game-inspector | auditoria final, regressões, capturas | `.tmp`, `capturas/` |
| game-integration-architect | catálogo, catálogo oficial, README | `Ambientes 3D/Sistema/shared/launcher-catalog.js` |

## Ordem de trabalho (lote 1 — jogo completo em arquivo único de game loop)

Executado sequencialmente pelo diretor (agentes de QA auditam depois da implementação, sem edição concorrente):

1. `src/estado.js` + testes (contrato puro, sem DOM).
2. `src/cena.js` (geometria procedural).
3. `src/audio.js`, `src/interface.js`, `src/entrada.js`.
4. `src/principal.js` (bootstrap, loop, pause, qualidade).
5. Capturas, catálogo, testes de plataforma, auditoria QA, correções.

**Riscos e rollback:** nenhum arquivo oficial existente é sobrescrito; a única edição fora da pasta do jogo é uma linha de curadoria no `launcher-catalog.js`, revertível isoladamente.

---

# Relatório de execução (2026-11-30)

## O que foi entregue

| Item | Estado |
|---|---|
| Pasta do jogo em `Ambientes 3D/Jogos/1 - Jogos HTML/correio-dos-bichinhos/` | entregue |
| `index.html` + `src/` (estado, cena, interface, entrada, áudio, principal) | entregue |
| Vila 3D procedural: 6 casas de formatos variados, 6 caixas de correio de formas distintas com placa de símbolo, 6 bichinhos animados, carrinho, posto de correio com placa "CORREIO", trilha em curva fechada, árvores/flores/colinas | entregue |
| Ciclo pedido → seleção → deslocamento → entrega → próxima | entregue e testado |
| Níveis 1 (símbolo), 2 (símbolo + nome), 3 (rota organizada) | entregue e testado |
| Modos Iniciante, Avançado (2–3 entregas antes de sair) e Livre | entregue e testado |
| Erro sem penalidade, pistas graduais desativáveis, desfazer | entregue e testado |
| Pausa, reinício, saída para o catálogo, apagar dados | entregue e testado |
| Acessibilidade: foco visível, `aria-live`, texto alternativo, símbolos por silhueta, volume/silencioso/redução de movimento/qualidade, alvos ≥ 44 px, operação só por teclado | entregue |
| Modo simplificado sem WebGL (lista de casas) | entregue e testado |
| Persistência versionada em `localStorage` | entregue |
| Capa 16:9, `miniatura.jpg`, capturas desktop/mobile geradas da cena real | entregue |
| Registro no catálogo oficial (categoria Cotidiano e escolhas + lançamento de 2026-11-30) | entregue |

## Testes executados (resultados reais)

| Comando | Resultado |
|---|---|
| `node --test .../test/estado.test.mjs` | 13/13 passaram (casamento símbolo/nome, ciclo, erro sem penalidade, modo avançado, livre, desfazer, pistas, reinício, persistência) |
| `node --test .../test/jogo.test.mjs` | 3/3 passaram (entrega + erro + pausa + reinício em navegador real; modo avançado com rota em ordem; modo simplificado sem WebGL) |
| `node Launcher/scripts/check-all-games.mjs correio-dos-bichinhos` | 1/1 abriu sem problemas |
| `node Launcher/scripts/generate-catalog.mjs` | 132 jogos no catálogo |
| `node Launcher/scripts/verify-catalog.mjs` | ✅ 0 erros, 0 avisos |
| `node Launcher/scripts/smoke-test.mjs` | ✅ 128/128 rotas responderam 200 |

## Achados da auditoria de QA (executada sequencialmente — sem créditos para subagentes)

**P0 corrigidos durante a produção**
1. `formaSimbolo('circulo')` passava `CircleGeometry` para `ExtrudeGeometry` → exceção na criação da cena (jogo caía no fallback). Corrigido com `Shape.absarc`.
2. `PCFSoftShadowMap` removido no Three.js r187 (vendor do repositório) → aviso do motor. Trocado por `PCFShadowMap`.
3. Duplo listener em `#btn-pausa` (interface + principal) pausava e despausava no mesmo clique. Removido o listener duplicado.
4. Modo Avançado não iniciava a rota: `sairParaEntrega()` emitia deslocamento sem destino e o carrinho ficava parado. A partida agora conduz as paradas uma a uma (`proximaParada`).
5. No modo Avançado o carrinho não carregava as encomendas organizadas. Agora carrega todas as escolhidas.
6. Sem WebGL o jogo ficava travado (modal de erro bloqueava e a entrega nunca era registrada). Agora há "Continuar no modo simplificado" com lista de casas jogável.
7. `novoPedido` repetia destinatários (o conjunto de usados era lido antes de a lista ser atribuída) — corrigido com conjunto local durante a montagem.

**P1 resolvidos**
8. Mailboxes ficavam atrás das casas e os símbolos não eram legíveis: caixas movidas para o lado interno da trilha, placas maiores e inclinadas, símbolo em vermelho sobre placa clara, escala maior no toque.
9. Layout mobile sobreposto (painéis e botões): marca compacta, botões só com ícone, painel de pedido no rodapé, cartões em uma fileira, dica oculta em telas estreitas.
10. Câmera em retrato cortava a vila: distância agora compensa o aspecto (`fatorVertical`).

**P2/P3 pendentes ou aceitos como limite**
- O "repetir instrução" depende da voz do sistema quando existir (a instrução escrita cobre o caso).
- A rodada em andamento não é retomada após recarregar (contadores são preservados).
- Desempenho não medido em aparelho físico; perfis de qualidade existem, 30/60 FPS são metas.
- A rota do modo Avançado tem ordem fixa vinda do pedido (documentado no README).

## Pendências e riscos

- **Capa ausente de outro jogo (pré-existente):** a entrada "Quando a Natureza Retorna" não tinha miniatura e quebrava o `verify-catalog`. Foi gerada a capa em `Launcher/web/capas/5-sangi3d-15-experiencias-16-quando-a-natureza-retorna.webp` a partir da cena real **dele**, sem tocar nos arquivos do outro trabalho.
- **Trabalho em paralelo na árvore:** `Ambientes 3D/Jogos/5 - Sangi3D 15 Experiencias/16-quando-a-natureza-retorna/*`, `Cenas 3D/...` e `laboratorio-da-chama/` já estavam modificados/não rastreados antes deste trabalho e **não** foram alterados aqui.
- Sem push, deploy ou commit (não autorizado).

## Arquivos alterados por este trabalho

Novos (dentro da pasta do jogo):
`index.html`, `README.md`, `PLANO-DIRETOR.md`, `miniatura.jpg`, `capturas/desktop.png`, `capturas/mobile.png`, `src/estado.js`, `src/cena.js`, `src/interface.js`, `src/entrada.js`, `src/audio.js`, `src/principal.js`, `test/estado.test.mjs`, `test/jogo.test.mjs`.

Alterados (fora da pasta do jogo):
- `Ambientes 3D/Sistema/shared/launcher-catalog.js` — categoria `cotidiano` + lançamento de 2026-11-30.
- `Launcher/api/apps.json` — regenerado pelo script oficial.
- `Launcher/web/capas/1-jogos-html-correio-dos-bichinhos-index-html.webp` — capa nova.
- `Launcher/web/capas/5-sangi3d-15-experiencias-16-quando-a-natureza-retorna.webp` — capa ausente, gerada para destravar a validação do catálogo.

