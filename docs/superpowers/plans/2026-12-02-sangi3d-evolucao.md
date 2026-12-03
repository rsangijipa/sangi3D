# Plano de execução — evolução Sangi3D

> Execução por lotes independentes, com subagentes em arquivos distintos e revisão de integração antes do aceite.

**Objetivo:** evoluir os 162 itens do inventário e as dez frentes compartilhadas, preservando suas identidades e a integração existente.

**Base:** `C:/Users/aless/Downloads/Sangi3D_Plano_Geral_162_Recursos.md`, inventário complementar `2026-12-02-sangi3d-inventario.md`, branch `feat/evolucao-visual-etapa1-terrario`. O plano original é um diagnóstico inicial, sujeito a correção pelo código real; por exemplo, Lamelas é uma cena de fungo, não arquitetura urbana.

**Tecnologia:** experiências HTML/JS, Three.js e variantes próprias, projetos com Vite/TypeScript, launcher Node.js, WebGL/WebGPU conforme cada experiência. Não trocar versões ou importações automaticamente.

## Proteções e definições

- Preservar todas as alterações pré-existentes, inclusive exclusões e arquivos não rastreados; não restaurar os dois itens removidos pelo usuário nem modificar legado arquivado sem pedido específico.
- Escopo integral: 68 cenas, 47 ambientes avulsos, 15 projetos, 10 adultos/marcas, 6 expressão, 6 kit, 6 experiências, 3 TCC e 1 legado. Os números descrevem o inventário, não provas de funcionamento ou de que todos os itens estão ativos.
- Ordem: cenas → ambientes avulsos → projetos → demais categorias; correções compartilhadas bloqueadoras podem ser feitas antes ou em paralelo. Itens removidos e legado recebem diagnóstico e registro, sem restauração automática.
- Sem mudanças concorrentes no mesmo arquivo. Responsável de integração revê diffs e resultados dos agentes. Não gerar o catálogo sobre alterações locais sem inspecionar o efeito; não publicar ou fazer commit automático.
- Prioridade: P0 inicialização/segurança/dados; P1 interação, navegação e estabilidade; P2 qualidade visual, conteúdo e acessibilidade; P3 polimento. Avaliar ganhos versus custo antes de adicionar assets ou simulação.

## Baseline confirmado em 02/12/2026

- `node Launcher/scripts/verify-catalog.mjs`: 160 entradas, nenhuma ausência e nenhum aviso; o resumo do próprio script apresenta 155 prontos, 5 conceitos e 1 arquivado (categorias podem se sobrepor).
- `node Launcher/scripts/smoke-test.mjs`: 155/155 rotas prontas e as duas APIs responderam. HTTP não comprova WebGL, conteúdo visual, interação nem usabilidade.
- Existem alterações locais extensas em toda a árvore; preservar como baseline. Os módulos shared de ambientes e cenas incluem cópias e divergências: não sincronizar indiscriminadamente.
- A triagem encontrou pelo menos 20 descrições de ambientes com recomendações genéricas de arquitetura urbana; verificar o assunto real e justificar cada adaptação antes de implementar.
- Jardim de Areia foi corrigido na fonte do scanner e em sua entrada do catálogo; a geração integral em arquivo temporário divergiu em seis outras entradas, portanto essas diferenças ainda precisam de conciliação antes de regenerar o catálogo completo.
- Ferramentas de teste visual e GPU devem ser verificadas no ambiente de cada lote. Não declarar aceite visual ou mobile com base em inspeção estática.

## Contrato de cada lote

1. Identificar os IDs no inventário, seu `index.html` ou arquivo real de entrada, arquivos-fonte e eventual bundle gerado, versão do motor, rota no catálogo e alterações locais (`git status --short` e `git diff -- <caminho>`).
2. Registrar baseline e objetivo por item: execução e console, vistas e seleção, ações principais, interface, orientação e tamanho de tela, performance observada. Distinguir falha reproduzida de hipótese. Se o texto do plano não corresponder à cena, adaptar ao conteúdo real e registrar a decisão.
3. Selecionar correções P0/P1 e melhorias P2 específicas ao item. Preservar gestos, câmera, física, áudio e integração que já funcionam. Não substituir conteúdo 2D por 3D sem benefício.
4. Implementar em arquivos delimitados, mantendo builds e fontes coerentes. Para bugs de estado e integrações, criar teste que reproduza o problema antes da correção; para arte, capturar antes/depois quando houver renderização disponível.
5. Validar rota HTTP, inicialização sem erros críticos, cada ação alterada, controles de teclado e toque pertinentes, retorno ao launcher e ciclo pause/resume/dispose se suportados. Testar desktop 1280×720 e retrato 360×780 e 390×844; incluir paisagem curta quando houver painéis responsivos. Medidas são alvos de teste, não promessa de compatibilidade já demonstrada.
6. Registrar evidências com comandos e resultado real, capturas, ambiente, falhas residuais e restrições. Marcar entrada do inventário somente quando sua avaliação, mudanças aplicáveis e critérios de aceite estiverem concluídos. Itens já bons precisam de evidência, não de alteração artificial.

## Sequência e responsáveis

### Fase 0 — integração e infraestrutura

- [ ] Responsável de integração: inventariar estado dos dez sistemas e proprietários de arquivos; consultar `Launcher/api/apps.json`, `Launcher/server.mjs`, `Launcher/web/`, `Launcher/scripts/` e `Ambientes 3D/Sistema/shared/` e `Cenas 3D/Sistema/shared/`.
- [ ] QA: estabelecer executável de navegador compatível, acesso local, suporte WebGL/WebGPU e coleta de console; documentar indisponibilidade sem substituir teste visual por suposição.
- [x] Engenharia compartilhada: corrigir pausas por visibilidade sem sobrescrever pausa comandada pelo host; cobrir pause → hidden → visible, resume enquanto oculto, reset e descarte. As duas cópias do lifecycle foram atualizadas e os testes passaram em DOM simulado; falta validação no navegador integrado.
- [ ] Catálogo: testar busca, filtros combinados, favoritos, recentes e retorno ao contexto; identificar fonte canônica antes de editar scanner ou JSON. Verificar idempotência da geração somente em cópia isolada.
- [ ] Player: testar loading, falha, ajuda, som, qualidade e dispose ao trocar de conteúdo; garantir recuperação sem tela branca onde suportado.
- [ ] Interface e interação: medir alvos de toque, foco, separação entre clique/arraste e `pointercancel`; revisar câmeras, raycast e limites por família, preservando vistas que precisam estar abaixo do objeto.
- [ ] Material e performance: inspecionar contratos e descarte dos módulos `procedural/{foliage,glass,materials}.js`; testar perfis e movimento reduzido, sem supor compatibilidade entre versões Three.js.
- [ ] Persistência e exportação: testar JSON inválido, versão antiga e falha de armazenamento onde disponíveis; verificar PNG real e mensagens de erro.

### Fase 1 — 68 cenas 3D

- [ ] Equipe de cenas: percorrer as entradas da seção 1 do inventário, começando por Lamelas e Teia de Aranha; dividir lotes por formato e família de código, com arquivos exclusivos por agente.
- [ ] Em cada cena verificar geometria, enquadramento, luz e materiais conforme assunto real; avaliar legibilidade sem painéis invasivos, cortes/macro apenas quando apropriados e funcionalidade das ações existentes.
- [ ] Validar cenas standalone, cenas com módulos e projetos com build separadamente; não editar apenas bundle se o projeto tiver fonte geradora identificada.
- [ ] QA: revisar cada lote com evidências de desktop e mobile e fazer regressão de integração. Registrar bloqueios antes de avançar qualquer item para concluído.

### Fase 2 — 47 ambientes avulsos

- [ ] Equipe de ambientes: aplicar o contrato de lote à seção 2; identificar jornada, ações, estados e requisitos de áudio de cada experiência antes de mexer.
- [ ] Priorizar acesso à atividade, respostas às ações e estabilidade, depois geometria, materiais e atmosfera coerentes com cada ambiente. Verificar orientação, toque e leitura de controles.
- [ ] QA: testar cada interação modificada, reset, pausa e retorno; registrar performance observada em dispositivo ou emulação identificados.

### Fase 3 — 15 projetos 3D

- [ ] Equipe de projetos: mapear para cada item gerenciador de pacotes, comandos reais de build/teste e fonte versus distribuição antes de alterar.
- [ ] Implementar melhorias por experiência preservando contratos e dados; rodar os testes existentes e build aplicável. Usar testes de regressão para lógica alterada.
- [ ] QA: abrir o artefato servido pelo launcher e verificar rota, assets, ações e layout; registrar eventual divergência entre desenvolvimento e build.

### Fase 4 — demais categorias

- [ ] Cobrir as 32 entradas restantes das seções 4 a 9, por famílias de interação, incluindo os dois itens removidos e o legado apenas em inventário e diagnóstico. Preservar o status definido pelo usuário.
- [ ] Adaptar o procedimento a adultos/marcas, expressão, kit, experiências e TCC; preservar conteúdo e objetivos de cada uma, sem pressupor eficácia clínica.

### Fase 5 — revisão e conclusão

- [ ] Rodar `node Launcher/scripts/verify-catalog.mjs` e `node Launcher/scripts/smoke-test.mjs`; comparar com o baseline e investigar regressões.
- [ ] Revisar inventário completo: cada item ativo com evidência de avaliação e validação; removidos e legado com status preservado e explicação. Verificar as dez frentes compartilhadas e seus testes.
- [ ] Entregar relatório de arquivos alterados, testes, evidências visuais, dispositivos/navegadores, limitações e pendências. Publicação é uma etapa separada e não está implícita nesta execução.

## Registro por item ou sistema

`ID | estado inicial e fonte | problema reproduzido | prioridade | ação e arquivos | teste/comando | evidência | resultado | limitações | responsável/revisor`

## Critérios de conclusão

Todos os itens ativos têm avaliação específica, melhorias apropriadas ou justificativa evidenciada para mantê-los, testes pertinentes e ausência de regressões conhecidas omitidas. As rotas, integrações e os dez sistemas têm resultados registrados. Alterações não validadas, renderização indisponível, trabalho parcial e tarefas bloqueadas permanecem explicitamente abertas.
