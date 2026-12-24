# SDD ledger — plan: docs/plans/2026-12-23-imperio-completo.md
Ruling: sem git na pasta e o plano proíbe `git init` — pontos de controle em zip em docs/backups no lugar de commits; scripts task-start/task-done não se aplicam — custo se errado: histórico menos fino, revisor lê arquivos em vez de diff
Ruling: pontos de controle em tar.gz e sem src/character (19 MB que não mudam, já no zip inicial) — mais rápido — custo se errado: restaurar esses PNG do zip inicial
Task 1: Ruling: servidor de desenvolvimento do jogo incluído em sangi3D/.claude/launch.json (só acréscimo) — o painel de navegador só lê esse arquivo — custo se errado: remover uma linha
Task 01: complete (checkpoint docs/backups/tarefa-01.tar.gz, npx vitest run → exit 0 — Tests 170 passed (170))
Task 2: Ruling: campos a mais em Tycoon (offerTimes, rivals, draft, vendorWait; Artisan.busy/cost; Today com médias) — o plano descreve os comportamentos mas não onde guardá-los — custo se errado: renomear campos antes do lançamento
Task 4: Ruling: unidades prometidas a encomendas aceitas ficam reservadas — sem isso o vendedor venderia no balcão o estoque do atacado — custo se errado: menos vendas de balcão com encomendas abertas
Task 4: Ruling: reinício garante no mínimo 100 moedas ou 3 dias de custos — a spec exige que o jogador sempre consiga retomar e o caixa de entrada pode ser zero — custo se errado: reinício um pouco mais generoso
Task 4: Ruling: Supplies.ts e Trend.ts e events.ts extras — evita ciclo entre Day, Staff e Market — custo nenhum
Task 5: Ruling: artesão para com 300 unidades do mesmo produto; troca de receita devolve insumos; preço igual à referência acompanha a melhoria da loja — evita estoque infinito e perda silenciosa — custo se errado: ajustar um número
Task 6: Ruling: opção 'Guardar' por item da prateleira — a feira avalia estoque, e na fase 6 o vendedor e as filiais esvaziavam tudo, tornando a vitória quase impossível — custo se errado: um botão a mais
Task 06: complete (checkpoint docs/backups/tarefa-06.tar.gz, npx vitest run → exit 0 — Tests 219 passed (219))
Task 06: complete (checkpoint docs/backups/tarefa-06.tar.gz, npx vitest run → exit 0 — Tests 219 passed (219))
Task 07: complete (checkpoint docs/backups/tarefa-07.tar.gz, npx vitest run → exit 0 — Tests 234 passed (234))
Task 08: complete (checkpoint docs/backups/tarefa-08.tar.gz, npx vitest run → exit 0 — Tests 249 passed (249))
Task 6: Ruling: phaseSales conta transações, não unidades — a meta "10 vendas" da spec fala de vendas — custo se errado: fase 1 fica mais longa ou curta
Task 6: Ruling: custo do lote usa valor de erva cultivada (0,5) mesmo quando o pó foi comprado a 2 — o estoque não guarda origem — custo se errado: lucro mostrado um pouco otimista para quem compra pó
Task 6: Ruling: dados ajustados pela simulação (chegada F3 12 s, F5 6,5 s; filial 26.000) — ritmo de 50 a 65 dias — custo se errado: mudar três números
Task 7: Ruling: novo Império começa com receita já liberada; lote guarda `product`; mistura livre gera rascunho e pesquisa abre na fase 3 — a spec não define — custo se errado: pequeno
Task 7: Ruling: estufa e assistente pausam com relatório aberto — "com relatório aberto, não avança" — custo se errado: nenhum relevante
Task 7: Ruling: testes de ritmo separados por estilo — rodam em paralelo — custo nenhum
Task 8: Ruling: casca da oficina segue a fase e os equipamentos seguem os níveis; vitrine GLB segue a loja nível 3 — melhoria e fase precisam ser visíveis separadamente — custo se errado: trocar a condição
Task 8: Ruling: etiquetas de superfície, props.js, rooms.js, fundo verde único e corte de faces no Canvas — manter o clássico intacto e o Canvas legível — custo nenhum no clássico
Task 8: Ruling: `act()` reconstrói as salas alteradas num ponto só — custo nenhum
Task 8: save recusado no navegador era dado artificial do teste (canteiros sem o campo da erva), não defeito do schema
