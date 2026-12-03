# Integração — subagentes de cenas 3D

Implementação autorizada pelo usuário, organizada em três grupos com pastas exclusivas. Alterações anteriores preservadas. Nenhum commit ou publicação.

## Entregas

| Responsável | Cenas | Resultado |
| --- | --- | --- |
| cenas_natureza | 26 Euphorbia, 27 Igarapé, 31 Crepúsculo | Luz de contorno/rebote acompanha clima e horário; areia menos brilhante; painéis com rolagem, foco e safe area |
| cenas_botanicas | 28 Cosmos, 29 Cosmo laranja, 30 Rosa | Materiais menos plásticos, variações de pétalas, projeção retrato, correção de cancelamento e transição de pinça |
| cenas_contemplativas | 32 String Art, 34 Lago, 37 Aquarela | Relevo de madeira, pano sob paleta, água com variação de reflexão procedural e smoothstep corrigido; cancelamento e blur |

Relatórios específicos: [natureza](lote-subagentes-natureza/README.md), [botânicas](lote-subagentes-botanicas/RELATORIO.md), [contemplativas](lote-subagentes-contemplativas/RELATORIO.md). As respectivas pastas contêm capturas e JSON de QA.

## Revisão de integração

- Scripts inline das nove cenas analisados com vm.Script: sintaxe válida.
- git diff --check nas nove pastas e kit: sem problemas de whitespace.
- Teste independente do kit: modificadores, edição, falha de PNG e pausa do host passaram. Teste persistente: Cenas 3D/Jogos/7 - Cenas 3D/_kit/test/browser.mjs.
- Catálogo regenerado: 169 entradas, 164 prontas, zero erros e zero avisos.
- Smoke test: 164/164 rotas válidas e duas APIs HTTP 200.
- QA dos subagentes: nove cenas em desktop 1440×900 e retrato 390×844, sem pageerror ou overflow horizontal. Contemplativas também passaram por ações de controles e resize para paisagem; shader do lago verificado em console sem erro reportado.

## Limites e continuidade

O loopback dos testes de GPU apresentou timeout. Os testes de cena usaram interceptação Playwright de URLs para servir arquivos reais do workspace. O smoke HTTP de integração passou separadamente, mas não comprova sozinho renderização e interação via launcher. Mobile foi emulado; sem medição de FPS sustentado ou aparelho físico. Pinça real não foi automatizada. Comparações de cenas animadas não são determinísticas. Pedras escuras no primeiro plano de Crepúsculo continuam como pendência visual.

Este lote implementa nove cenas e testes da camada comum. O inventário das 68 cenas permanece aberto para revisão integral; nenhuma declaração de conclusão de todo o acervo é feita aqui.
