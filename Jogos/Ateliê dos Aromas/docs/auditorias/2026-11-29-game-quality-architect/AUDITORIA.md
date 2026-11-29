# Ateliê dos Aromas — Game Quality Architect

Data: 29/11/2026, America/Manaus. Escopo: `/audit`, um jogo e seus modos. Referência do repositório: `f76f39a7ec4b6fb40f2d90cfa69002aabbaf1a4d`. Os hashes dos arquivos efetivamente presentes estão em [inventario.json](inventario.json); o commit sozinho não identifica arquivos locais não rastreados.

## 00 — Resumo executivo

O Ateliê dos Aromas é uma oficina botânica 3D com gestão, cultivo e fabricação virtual em sete etapas. Tem conteúdo e sistemas suficientes para um produto funcional: 40 receitas, 50 fases, Escola com 15 módulos, lotes paralelos, quatro ambientes e distribuição offline. A maturidade observada é **alfa funcional**: o ciclo principal funciona, mas ainda há falhas de recuperação, economia e acessibilidade que impedem recomendar uma versão de produção.

Os três pilares a preservar são o trabalho artesanal com materiais, o cultivo ligado à oficina e a liberdade de alternar comércio, estudo e experimentação. O público provável é interessado em jogos casuais de gestão e criação; não há pesquisa de público disponível. O conteúdo é uma simulação estilizada, sem validação química, clínica ou pedagógica.

Principais prioridades:

1. Recuperar saves estruturalmente inválidos sem deixar a aplicação vazia: o cenário sintético testado bloqueou a interface.
2. Impedir que ingredientes gratuitos do Criativo sejam devolvidos como estoque pago da Loja.
3. Preservar foco após dosagem e trabalho; corrigir o botão claro do modo Alto contraste.
4. Preservar lotes estacionados quando seu pedido expira e explicitar unidades e regras de tempo.

**Verificado nesta sessão:** 135 testes automatizados aprovados, typecheck e build aprovados, 21 verificações diagnósticas no Chrome, catálogo com 169 entradas sem erros/avisos e smoke de 169/169 rotas. Os diagnósticos do navegador incluem reproduções intencionais de falhas; “21 verificações” não significa “21 critérios de produto aprovados”.

**Limites:** não houve campanha jogada integralmente, avaliação auditiva, profiling em dispositivo físico, Safari, leitor de tela, teste prolongado ou multitouch físico. Não foram alterados arquivos de implementação. O build regenerou `dist/`; os relatórios anteriores foram preservados. Documentação e evidências novas ficam nesta pasta do projeto oficial. Não houve deploy, push ou execução de agentes paralelos.

## 01 — Inventário técnico

| Área | Evidência atual |
| --- | --- |
| Entrada | `index.html` → `src/main.js`; DOM para controles; Canvas 2D para reserva; WebGL para cena |
| Stack instalada | Three.js **0.160.0**, Rapier compat **0.14.0**, Vite **5.4.21**, TypeScript **5.6.3**, Vitest **2.1.9**, Node utilizado **26.5.0** |
| Tipagem | `allowJs: true`, `checkJs: false`; o núcleo ainda inclui JS sem checagem estrita |
| Loop | `GameClock.ts`, intervalo + atualização pelo frame; lógica em passos fixos; renderização com limite por perfil |
| Produção | `production.js`, `Batches.ts`, `Tools.ts`, `StationQuality.ts`; dosar → triturar → peneirar → misturar → modelar → curar → inspecionar |
| Cultivo | `Greenhouse.ts`, `garden.js`, tarefas serializáveis, umidade, rendimento, secagem e maceração |
| Campanha | `LevelManager.ts`, 10 capítulos/50 fases; pedidos simples, presentes, compostos, expressos e atacado conforme configuração |
| Modos | Loja infinita, Criativo, Contemplativo, Laboratório; Campanha e Escola em fluxos próprios |
| Render | `threeRenderer.js`, `DynamicMeshes.ts`, `MaterialLibrary.ts`, `RenderPipeline.ts`; materiais procedurais, agrupamento de geometria, sombras e bloom por perfil |
| Física | Rapier para móveis e peças em cura; partículas próprias em `GranularSystem.ts`; navegação por grade/A* |
| Acervo | Escola, Receitas, Coleção e Almanaque têm rotas hash; a navegação por toque até `#receitas` foi executada |
| Persistência | IndexedDB `atelie-dos-aromas`, store `saves`, slot `slot-1`; espelho `atelie-aromas-v1`; configurações `atelie-settings` |
| Distribuição | Vite com `base: './'`, plugin de precache com hash, worker por escopo, manifesto e ícone locais |
| Integração oficial | `Sistema/api/apps.json`: ID `ateli-dos-aromas`, URL `/Jogos/Ateli%C3%AA%20dos%20Aromas/dist/index.html` |

Cobertura do inventário:

- Foram enumerados **107 arquivos em `src/`**, incluindo **54 arquivos JS/TS/CSS**, 40 WebP, um manifesto de arte, dez PNG de referência e dois GLB.
- Houve leitura integral ou focal de **39 arquivos de código**, listados em `inventario.json`. Isso não equivale a revisar linha a linha todos os 54 arquivos.
- Os sete JSON de `data/` foram inventariados e processados. Foram executados os oito arquivos de teste; `data.test.ts`, `balance.test.ts` e `workshop-session.test.ts` também receberam leitura focal.
- Configurações, entrada, README, relatórios anteriores e scripts de distribuição foram inspecionados. Os relatórios antigos serviram de histórico, sem reaproveitar suas alegações de aprovação como testes atuais.
- `legacy/atelie-monolito.html` é uma versão histórica do mesmo jogo; foi enumerada, mas não executada nem auditada integralmente. Não foi tratada como segundo jogo.
- `node_modules/` foi excluído da revisão de código; foram lidas as versões dos pacotes. `dist/` foi gerado e executado. Caches e arquivos de outros jogos ficaram fora da revisão funcional.
- GLB: cabeçalhos/JSON internos examinados; malhas, UVs, pivôs, aparência e licenças não validados visualmente. As dez referências PNG não receberam revisão artística individual.

O catálogo já reconhece o jogo. Seu caminho atual, diretamente em `Jogos/Ateliê dos Aromas`, antecede a estrutura recomendada `Jogos/<n> - .../<jogo>/`. Uma futura reorganização deverá preservar ID, URL/alias e saves; não mover a pasta como efeito colateral de correções locais.

## 02 — Auditoria completa

Legenda: **E** = confirmado em execução, **S** = confirmado estaticamente, **I** = investigação; alta/média referem-se à confiança no achado, não à cobertura de toda a disciplina. Os esforços são faixas de trabalho técnico, sem compromisso de calendário.

### ARO-QA-01 — Recuperação de save não valida a estrutura interna

- **Tipo/prioridade:** defeito, **P0 no cenário de recuperação**; E/S, confiança alta. Estimativa: 1–3 dias, maior incerteza nas migrações.
- **Evidência:** `src/main.js:41` aceita `stock`, `collection` e `recipe`, mas faz merge de outros campos sem validá-los. Em `main.js:101`, `Object.values(G.S.amount)` falha se `amount` for `null`. Em contexto isolado, o save sintético `{stock:{},collection:[],recipe:0,amount:null}` produziu `Cannot convert undefined or null to object`, zero botões de navegação e painel vazio. Não há evidência de que esse save tenha sido gerado naturalmente pelo jogo.
- **Impacto:** quem possui um registro inválido pode ficar impedido de iniciar e sem recuperação pela interface. JSON válido não significa estado de jogo válido.
- **Solução/escopo:** validar/migrar cada candidato de `SaveStore.read()` antes de escolher o mais recente. Validar objetos, arrays, IDs, etapas, quantidades finitas, lotes e campanha. Quarentenar o original; usar o candidato íntegro alternativo; oferecer exportação e recuperação se ambos forem inválidos. Novo/proposto: `src/persistence/SaveSchema.ts`.
- **Dependências/risco:** compatibilidade com saves antigos, IndexedDB e espelho. Não sobrescrever o único registro danificado antes de permitir cópia/recuperação. Tratar também configurações com perfil desconhecido.
- **Aceitação:** o fixture acima mostra aviso e permite jogar; um espelho inválido mais novo não mascara um banco válido; migração é idempotente; quantidades e progresso de um save válido permanecem iguais após reload.

### ARO-QA-02 — Estorno entre modos cria estoque

- **Tipo/prioridade:** defeito de economia, **P1**; E/S, alta. Estimativa: 1–3 dias.
- **Evidência:** `production.js:80–91`, `Modes.ts:24–39` e `Batches.ts:10`. A sequência Criativo → adicionar dez unidades de Carvão vegetal → Loja → retirar dez elevou o estoque **24 → 34**, sem custo. `adjust()` decide debitar/estornar pelo modo global atual; o lote não registra a origem da reserva.
- **Solução:** guardar por lote a quantidade realmente debitada e a origem paga/criativa, incluindo snapshots. Remover uma dose gratuita nunca pode creditar o estoque da Loja. Trocar de modo deve preservar a reserva original, inclusive após salvar.
- **Dependências/risco:** ARO-QA-06 e saves antigos. Evitar duplicação e perda ao migrar reservas sem proveniência; aplicar regra conservadora documentada para lotes antigos.
- **Aceitação:** repetir a sequência com zero e dez unidades, trocar de lote, recarregar e mudar de modo duas vezes; o estoque pago nunca aumenta por estorno de material gratuito. Dose paga cancelada retorna exatamente o que foi reservado.

### ARO-QA-03 — Atualizar o painel remove o foco de teclado

- **Tipo/prioridade:** defeito de interação/acessibilidade, **P1**; E/S, alta. Estimativa: 0,5–2 dias.
- **Evidência:** `src/ui/widgets.js:9` usa `replaceChildren`; `production.js` chama `render()` em cada dose/trabalho. Focar o primeiro botão “Adicionar…” e pressionar Enter adicionou Lavanda, mas `document.activeElement` passou para `BODY`.
- **Solução:** atualizar os valores e medidores no lugar durante ações repetidas ou restaurar foco por identificador semântico estável. Após mudar de etapa, focar o título ou a próxima ação. Nomear “Retirar [ingrediente]” em vez de apresentar vários botões “−” indistinguíveis.
- **Dependências/risco:** `render.js`, `WorkshopPanels.ts` e gestos de segurar/despejar. Não substituir um alvo com captura ativa. Evitar restauração de foco em atualizações passivas.
- **Aceitação:** dosar e triturar dez vezes só com teclado sem retabular a página; a ação seguinte recebe foco após transição; rolagem e leitura não saltam durante cronômetros. O HUD já preserva seus botões e deve continuar assim.

### ARO-QA-04 — Alto contraste reduz a legibilidade da ação principal

- **Tipo/prioridade:** defeito visual/acessibilidade, **P1**; E/S, alta. Estimativa: 0,25–1 dia.
- **Evidência:** `src/styles/main.css:247`, regra `body.contrast button`. “Confirmar dosagem” muda de texto `#25251b` sobre `#d5b47a` para branco sobre o mesmo fundo. Cores computadas em execução; contraste calculado: **7,83:1 → 1,97:1**.
- **Solução:** token específico para texto da ação principal em Alto contraste, preservando texto escuro ou escurecendo o fundo. Rever selecionado, foco, erro e desabilitado com suas combinações reais.
- **Dependências/risco:** CSS e combinações com texto grande; evitar uma regra global que corrija botões escuros e danifique botões claros.
- **Aceitação:** todo texto normal habilitado testado alcança ao menos 4,5:1; texto grande segue o critério correspondente. Não basta verificar só o seletor de Ajustes. Referência: [W3C, contraste mínimo](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html).

### ARO-QA-05 — Expirar um pedido descarta lotes de maneira assimétrica

- **Tipo/prioridade:** defeito de preservação de trabalho, **P1**; E/S, alta para a transição testada. Estimativa: 1–2 dias.
- **Evidência:** `Batches.ts:116` filtra lotes estacionados pelo pedido e apenas desvincula o lote corrente. `LevelManager.ts:139–145` chama esse caminho ao expirar. Com dois lotes contendo uma unidade de Lavanda cada e estoque inicial três, chamar a transição para ambos deixou estoque um e somente o lote corrente com uma unidade; a unidade do estacionado deixou de estar representada em estoque ou lote.
- **Limite:** a reprodução chamou a rotina de remoção diretamente; não aguardou dois prazos reais de clientes. Perda ao falhar pode ser uma regra deliberada, mas não está expressa e difere conforme o lote estiver selecionado.
- **Solução:** desligar o vínculo de todos os lotes do pedido expirado, preservando-os como avulsos, e explicar a consequência. Se descarte for uma regra escolhida posteriormente, aplicá-lo explicitamente e de forma simétrica, com confirmação apropriada e registro.
- **Dependências/risco:** reservas de ARO-QA-02/06, coleção, campanha e receitas. Não permitir nova recompensa do pedido expirado.
- **Aceitação:** expirar com um lote corrente e outro estacionado conserva materiais/trabalho segundo a mesma regra; reload e expiração duplicada não duplicam nem destroem valores adicionais.

### ARO-QA-06 — Estoque comum é apresentado como gramas e colheres

- **Tipo/prioridade:** inconsistência de modelo/risco, **P1**; S, alta para a estrutura, média para efeito no balanceamento. Estimativa: 2–5 dias.
- **Evidência:** há **20 receitas em `g` e 20 em `col.`** em `data/recipes.json`. `fresh()` cria números sem unidade por ingrediente; `production.adjust()` subtrai diretamente a dose; maceração acrescenta unidades em `Greenhouse.ts`. A ficha muda o rótulo para `R().unit`, sem conversão explícita. O relatório anterior também registrava esse tema, ainda aberto.
- **Impacto:** uma unidade de despensa representa medidas diferentes conforme a receita. Não há base para interpretar isso como conversão química ou conservação de massa física.
- **Solução:** uma unidade interna de jogo explícita, com conversões versionadas por ingrediente e medidas de receita. Preservar a capacidade de produzir de saves existentes; manter a fórmula original na ficha. Conversões são convenções do simulador, sem inventar densidades reais.
- **Dependências/risco:** ARO-QA-02/05, mercado, colheita, receitas, UI, saves e balanceamento. Auditar todas as entradas/saídas antes de mudar valores.
- **Aceitação:** uma mesma quantidade conserva seu equivalente ao dosar/cancelar e alternar fichas; estoque insuficiente não fica negativo; um save antigo continua produzindo as receitas que produzia antes ou recebe compensação explícita documentada.

### ARO-QA-07 — Não existe política única de pausa e retomada

- **Tipo/prioridade:** limitação de UX/tempo, **P2**; E/S, alta para divergência dos relógios. Estimativa: 1–3 dias.
- **Evidência:** `GameClock.ts:17–33` pausa a simulação; `state.js:10` fornece tempo civil a campanha, cura e inspeção. Com `clock.paused=true`, avançar `Date.now()` em um minuto reduziu a fase **300 → 240 segundos**. É um teste de relógio sintético, não um minuto real em segundo plano. Não foi encontrado botão de pausa; `P` apenas recolhe o painel. `maxCatchUp=5` limita simulação, não prazos civis.
- **Solução:** definir pausa explícita. Recomendação: campanha, pedidos, cura e inspeção congelam com o jogador; cultivo também, exceto avanço offline optativo e explicado. Modelar durações e retomada persistente, sem depender apenas de bloquear `GameClock`.
- **Dependências/risco:** save/schema, atualização de HUD, cultivo e áudio. Migrar deadlines para tempo restante uma vez; tratar alteração do relógio do sistema.
- **Aceitação:** pausar por 60 s conserva o tempo de todos os sistemas conforme a política exibida; trocar de modo e recarregar não reinicia nem consome prazo indevido; o tempo do HUD corresponde ao aceito pela entrega.

### ARO-QA-08 — Tons de interface contornam o volume central

- **Tipo/prioridade:** defeito estrutural de áudio, **P2**; S, alta. Estimativa: 0,5–2 dias.
- **Evidência:** `src/audio/Sound.ts:17–18` controla `master` do contexto privado. `src/audio/feedback.js:7` cria outro `G.audio`, com ganho fixo `.055` ligado diretamente a `destination`. A função também não consulta ASMR. Assim, o caminho de ganho dos tons não passa pelo volume de Ajustes. Não houve escuta nem medição de nível acústico.
- **Solução:** encaminhar `feedback.tone()` ao mesmo barramento de interface do sistema central. Manter mute geral, separar ambiente/ferramentas/interface e respeitar ASMR na categoria de sinal musical. Suspender loops na pausa definida.
- **Dependências/risco:** chamadas numerosas de `tone`, gesto de ativação, compatibilidade Web Audio. Não criar um contexto por evento nem mudar os sinais textuais.
- **Aceitação:** volume geral zero deixa todos os caminhos de saída sem sinal; ASMR mantém materiais/ambiente e elimina tons de confirmação; 50 alternâncias de mute não acumulam loops. Validar por captura/grafo e por escuta em hardware.

### ARO-QA-09 — Prática da Escola não registra módulo de origem

- **Tipo/prioridade:** oportunidade de rastreabilidade, **P2**; S, alta. Estimativa: 1–3 dias.
- **Evidência:** `school.ts:105` inicia `newBatch(index,'lesson')` sem ID de módulo; `production.js:218` marca somente `lessons.pratica=true`. `LessonManager.ts:68–80` registra questionários e certifica pela lista de módulos concluídos.
- **Solução:** registrar `moduleId` no lote e diário com ação/resultado de prática. Distinguir “questionário concluído” de “prática realizada”, sem retirar certificados já obtidos. Tornar a prática obrigatória seria mudança de design separada, não correção inferida desta auditoria.
- **Dependências/risco:** snapshots de lote, migração de saves e UI da Escola. Não pagar a recompensa de questionário repetidamente por praticar.
- **Aceitação:** praticar dois módulos registra entradas distintas; retomar lote e recarregar preserva o vínculo; certificações anteriores permanecem válidas.

### ARO-QA-10 — Desafio de umidade não altera a cura final

- **Tipo/prioridade:** inconsistência de conteúdo/regra, **P2**; S, alta. Estimativa: 1–3 dias.
- **Evidência:** `LevelManager.ts` declara `humid` como desafio de secagem lenta, mas não trata esse valor; só copia `garden.humidity`. `Greenhouse.humidity()` afeta varal. `Batches.ts:35–36` usa apenas unidade da receita para fixar **45 ou 30 s** de cura. A declaração do desafio e a mecânica final não têm contrato comum.
- **Solução:** explicitar se a regra vale para varal, cura ou ambos. Recomenda-se um multiplicador de jogo nos dados com previsão visível e cálculo único para HUD/regra de retirada. Não transformar isso em simulação climática cara.
- **Dependências/risco:** ARO-QA-07, testes de balanceamento e dados de fases. Aumentar cura sem rever paciência pode tornar a fase inviável.
- **Aceitação:** dois lotes equivalentes em condições distintas exibem e cumprem os tempos previstos; carregamento e troca de lote não reiniciam cura; testes cobrem `humid` e demais desafios declarados.

### ARO-QA-11 — Assets de personagens existem, mas não estão prontos para animação

- **Tipo/prioridade:** oportunidade de arte e pendência de proveniência, **P3**; S, alta para metadados; aparência/licença N/V. Estimativa: 2–6 dias para um piloto, alta incerteza em rig e direitos.
- **Evidência:** `src/character/meninow.glb`: 763.880 bytes, uma malha, cerca de 11.528 triângulos; `vovo.glb`: 2.397.956 bytes, uma malha, cerca de 36.081 triângulos. Ambos têm **zero skins e zero animações** nos metadados. Não foi encontrado carregador/import desses modelos na cena; avatar e clientes usam `drawPerson`. Não há impacto comprovado desses arquivos no carregamento atual: eles não aparecem no build gerado.
- **Solução:** manifestar origem/licença e validar escala/pivô/texturas de um piloto; depois decidir entre usar como personagem estático, criar rig ou manter procedural. Não prometer reprodução exata dos retratos com arquivos sem rig.
- **Dependências/risco:** QA visual, direitos e profiling antes da integração. Novo/proposto, se adotado: manifesto `src/character/manifest.json` e módulo de carregamento específico.
- **Aceitação:** personagem mantém escala e ponto de contato, alterna idle/caminhar/trabalhar se houver rig aprovado, tem fallback procedural quando faltar arquivo e não reduz o orçamento de frame acordado.

### ARO-QA-12 — Puxador do painel móvel é menor que o alvo de toque proposto

- **Tipo/prioridade:** refinamento de ergonomia, **P2**; E/S, alta para dimensão, ergonomia física N/V. Estimativa: 0,25–1 dia.
- **Evidência:** `main.css:232` e contexto com toque emulado: puxador de **32 CSS px de altura**. Os dez botões de quantidade medidos nesse contexto têm **44×44 px** graças à regra coarse. Os 40×40 px registrados na matriz de viewport eram de mouse, não evidência de falha no toque.
- **Solução:** ampliar área acionável do puxador para pelo menos 44 px sem sobrepor ferramenta importante; manter legenda e estado expandido. Validar em paisagem e com texto grande.
- **Dependências/risco:** `measureScene()`, posição `--panel-top` e área livre de câmera. Não confundir a meta de 44 px com uma declaração de desconformidade automática à WCAG por medir 32 px.
- **Aceitação:** toque no puxador abre/reduz uma única vez, não aciona a cena e mantém a ação principal alcançável por rolagem.

### ARO-QA-13 — Falta uma linha de base de desempenho reproduzível

- **Tipo/prioridade:** investigação, **P2**; I, sem gargalo confirmado. Estimativa: 0,5–2 dias por matriz inicial, sem incluir correções.
- **Evidência:** há perfis, escala adaptativa e contador suavizado de FPS, além de testes de reuso de buffers. Nenhum desses itens mede p50/p95, custo por sistema ou comportamento térmico em aparelho físico. `DynamicMeshes` agrupa materiais, mas a geração procedural ainda fornece coordenadas a cada frame.
- **Solução:** medir antes de alterar arquitetura. Cena com clientes, múltiplos lotes, cura e fumaça, 120 s após aquecimento; registrar dispositivo/GPU, navegador, viewport, perfil, frametimes, draw calls, triângulos e memória disponível. Só então escolher a otimização.
- **Dependências/risco:** cena determinística e saves de teste, separação de rAF e tempo efetivo de render. Evitar concluir “60 FPS” de uma média do contador ou da execução headless.
- **Aceitação:** baseline e candidato nas mesmas condições, p95 comparável, zero perda de interação e números identificados como medidos. Meta inicial: p95 ≤16,7 ms em desktop capaz e ≤33,3 ms no perfil móvel econômico escolhido; são metas, não resultados desta sessão.

## 03 — Scorecard e cobertura

Rubrica editorial: 0–2 bloqueado; 3–4 falhas relevantes; 5–6 básico funcional com limitações; 7–8 bom no critério testado; 9 excelente; 10 somente com todos os critérios definidos verificados. Peso 2 para núcleo/acesso e peso 1 para apoio. Notas limitadas ao critério indicado, sem inferir desempenho ou experiência geral de uma captura.

| Categoria | Critério | Atual | Meta proposta | Peso | Evidência/confiança/cobertura |
| --- | --- | --- | --- | --- | --- |
| Game design | Ritmo e decisões ao longo dos capítulos | N/V | Playtest de capítulo | 2 | Dados e regras lidos; ritmo humano não testado |
| Gameplay | Sete etapas em receitas/formatos e condições variadas | N/V | Matriz de receitas/formatos | 2 | Um lote r01 aprovado; insuficiente para nota abrangente |
| Funcionalidades | Todos os modos e fluxos declarados | N/V | Completar matriz | 2 | Loja/produção e fixtures; modos não percorridos integralmente |
| Interface | Hierarquia, controles principais e estados visíveis | 6 | 7 | 2 | Capturas, DOM, resultado persistente; foco/contraste falham; média/focal |
| UX | Continuidade do fluxo principal e recuperação | 5 | 7 | 2 | Produzir/recarregar funciona; save inválido e descarte assimétrico; média/focal |
| Direção de arte | Consistência em todos os locais e referências | N/V | Revisão dos quatro locais | 1 | Diorama coerente nas capturas; cobertura artística incompleta |
| Assets | Integridade, qualidade e direitos do conjunto | N/V | Manifesto completo | 1 | Metadados e arte de receitas; GLB/retratos sem validação visual/licença |
| Ambientes | Circulação, composição e função dos quatro locais | N/V | Playtest espacial | 1 | Câmeras e mapeamento lidos; circulação não percorrida integralmente |
| Física | Estabilidade, colisão e independência de FPS | N/V | Ensaio 30/60 FPS | 1 | Rapier iniciou; sem ensaio físico controlado |
| Animações | Transições e continuidade de todos os personagens | N/V | Matriz de estados | 1 | Procedural identificado; sem avaliação sistemática |
| VFX | Leitura e intensidade em todos os perfis | N/V | Comparar perfis | 1 | Sistemas lidos; efeitos não avaliados sistematicamente |
| Áudio | Volume, mixagem, ASMR e conforto | N/V | Grafo + escuta | 1 | Roteamento duplicado confirmado; escuta não executada |
| Controles | Ativar/repetir ações por teclado e menus por toque | 5 | 7 | 2 | Ação funciona, foco se perde; toque emulado em menu; média/focal |
| Progressão | Desbloqueio e balanceamento jogados | N/V | Capítulos 1/2 e amostra tardia | 2 | 100 testes matemáticos não substituem playtest |
| Responsividade | Contêineres e rolagem nos cinco viewports | 7 | 8 | 2 | Sem overflow horizontal no estado testado; puxador menor; média/focal |
| Experiência mobile | Ergonomia, sistema operacional e ciclo de vida | N/V | Android/iOS físicos | 2 | Toque emulado não confirma aparelho |
| Performance | Frame budget e estabilidade prolongada | N/V | ARO-QA-13 | 2 | Sem profiling em hardware definido |
| Arquitetura | Separação, contratos e testabilidade inspecionados | 6 | 7 | 1 | Módulos/testes úteis; estado global e fronteiras sem schema; média/39 arquivos focais |
| Estabilidade | Boot, save, reload, offline e perda de WebGL | 4 | 7 | 2 | Casos nominais passam; recuperação de save bloqueia; alta para os casos registrados |
| Acessibilidade | Foco, rótulos e contraste das ações examinadas | 4 | 7 | 2 | ARO-QA-03/04; sem leitor de tela; alta para falhas, cobertura focal |
| Segurança | Estado hostil, armazenamento e dependências | N/V | Revisão específica | 1 | Cache isolado examinado; não houve auditoria de segurança abrangente |
| Completude | Todos os critérios de produção | N/V | Resolver P0/P1 e matriz obrigatória | 2 | Requisitos essenciais ainda pendentes |

**Média apenas dos critérios pontuados:** `soma(nota × peso) / soma(pesos incluídos) = 68/13 = 5,2/10`, **provisória**. **Cobertura ponderada: `13/35 = 37,1%`**. Não é nota total do jogo; os N/V não foram transformados em zero. Uma média parcial não autoriza release. Sistemas de combate, veículos, multiplayer, forças complexas e eficácia clínica são N/A por não pertencerem à proposta e não entram nas 22 categorias.

## 04 — Game Design 2.0

O próximo salto é tornar o trabalho já existente previsível, explicável e recuperável. Preservar as sete etapas, lotes simultâneos e rotas de acervo; não adicionar competição ao Contemplativo.

| Refinamento/expansão | Entrada → estado → consequência → feedback | Integração e aceitação |
| --- | --- | --- |
| Reserva rastreável, P1 | +/− ou despejar → reserva com origem → baixa/estorno correto → unidade e saldo claros | ARO-QA-02/06; qualquer mudança de modo conserva estoque pago |
| Recuperação de pedido, P1 | Prazo esgota → pedido encerrado/lotes avulsos → perde recompensa, preserva produção → aviso “Pedido expirou; lote mantido” | ARO-QA-05; mesmos efeitos selecionado ou estacionado |
| Pausa explícita, P2 | Pausar → sessão suspensa → prazos e tarefas congelam → painel “Pausado” com retomar | ARO-QA-07; nenhuma penalidade invisível durante a pausa |
| Diário por módulo, P2 | Praticar → lote associado → resultado arquivado → “Prática de [módulo] concluída” | ARO-QA-09; não altera certificados existentes |
| Cura com condição visível, P2 | Colocar lote → duração calculada com condição → retirada no prazo → previsão e causa | ARO-QA-10/07; duas condições produzem tempos observáveis distintos |
| Comparar tentativas, P3 opcional | Selecionar dois lotes da Coleção → comparação → entender etapa mais fraca → diferenças textuais de dosagem, hidratação e qualidade | Novo/proposto em `ArchivePages.ts`; usar dados de `collection`, sem novas fórmulas científicas |

A comparação de tentativas reforça criação/estudo com custo aproximado de 1–3 dias. Depende de unidades estáveis e de lotes com metadados; para históricos incompletos, mostrar “dado não registrado”, sem inventar medições. Feira ampliada, novos cenários e personagens rigados ficam depois da estabilização.

## 05 — UI, UX e direção de arte

**Jornada proposta:** abrir → continuar ou recuperar save → ver objetivo de hoje/modo → aceitar pedido ou escolher receita → executar etapas com ação primária clara → esperar/alternar lotes → inspecionar → ver resultado persistente → consultar Coleção. Acesso a Pausa/Ajustes em qualquer etapa; reset somente após explicação e escolha explícita.

**Tokens:** manter fundo `#101b17`, superfície `#1d2c24`, texto `#f4e8cb`, secundário `#b8bba4`, ouro `#d4ae6b` e verde `#819a65`. Ação primária clara `#d5b47a` com texto escuro `#25251b`; não sobrescrever seu texto para branco. Espaçamentos 4/8/12/16/24 px; raios 9–14 px; Georgia nos títulos e fonte de sistema nos controles. Os tokens existentes já combinam com madeira, vegetação e cerâmica.

**Desktop:** preservar painel lateral de aproximadamente 340 px e rodapé de pedidos/navegação; cabeçalho compacto. Valores e medidores mudam sem reconstruir botões. Resultado permanece até “Entendi”. Alertas de erro têm texto/ação de recuperação e não apenas toast de 2,6 s.

**Celular:** manter navegação de produção + Mais, acervo em página e painel ampliável. No teste 360×640, o painel inicial tinha 192 px e mostrava sobretudo título/instrução; permitir rolar e ampliar continua essencial. A melhoria proposta é um resumo curto e ação contextual alcançável, sem fixar tantos elementos que escondam os ingredientes. O puxador precisa da área de 44 px e foco coerente. Em 844×390 o painel passa ao layout lateral; rever com texto grande e teclado virtual antes de aprovar mobile.

**Estados:** carregando → conteúdo → vazio/instrução → ação em andamento → concluído/erro; `aria-disabled`/disabled coerente, rótulos específicos e estado pressionado quando aplicável. Transição de etapa leva foco ao novo título/ação; mudança de contador não move foco. Navegação de Mais fecha no toque fora/Escape e devolve foco quando necessário. Referência de comportamento: [W3C, ordem de foco](https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html).

**Arte:** manter diorama estilizado visto de cima, luz quente e materiais legíveis. A câmera próxima da bancada deve priorizar boca do pilão, peneira e prensa. Reforçar diferenças de material e silhueta com o que já existe; não há evidência que justifique trocar engine, impor fotorrealismo ou aumentar bloom. Personagens realistas só entram após comparar sua coerência com o ambiente.

## 06 — Física, gráficos e áudio

**Existente:** Rapier com gravidade `-9,81` e passo `1/60`; granulares próprios com `1/120`, limite do acumulador e 150/260/360 partículas conforme perfil. Móveis são caixas; peças em cura usam cilindros como aproximação, inclusive quando a forma visual é Cone/Bolinha. Essa aproximação pode ser suficiente para leitura visual; não foi provada uma necessidade de colisores mais caros.

`MaterialFX.ts` declara efeitos independentes da lógica do lote. Portanto, partículas peneiradas não são uma contabilidade material completa; são física simplificada/visual. A qualidade de produção vem de regras e escores, não de química nem de transferência física de cada grão. Preservar esse limite técnico e só vincular a física à qualidade se houver uma especificação testável e alternativa por botão.

**Proposta física:** definir escala nominal de cenário em metros; testar queda de peças sobre prateleiras, limites de ferramentas e estabilidade em 30/60 FPS. Usar o mesmo tempo de jogo para ações que afetam produção. Uma peneira pode gerar fração fina/grossa em regra agregada sem simular cada grão, caso a expansão seja adotada; conservação tem de vir do estado, não do número de partículas visíveis.

**Render:** já existem ACES, sRGB, ambiente procedural, geometria estática agrupada, buffers dinâmicos reutilizados e instancing para partículas. A perda de contexto WebGL ativou Canvas 2D (`G.three=false`, um canvas, opacidade 1). A perda/restauração repetida e descarte completo de texturas/materiais requerem ensaio adicional. O fallback é funcional; não há promessa de aparência idêntica.

**Animações/VFX:** preservar antecipação curta de ferramenta e efeitos de material, sem atrasar comandos. Respostas: dose → pó/quantidade; trabalho → ferramenta/medidor; cura → progresso/previsão; inspeção → brasa/relatório; entrega → resumo visual e sinal opcional. Conservar opção de movimento reduzido e limites de partículas; avaliar sensorialmente antes de intensificar efeitos.

**Áudio:** a síntese local dispensa arquivos de som. Unificar os dois contextos, criar ganhos para ambiente/ferramentas/UI e manter aviso visual equivalente. Inicialização por gesto; pause/mute encerra ou suspende loops; retorno não duplica ambiente. Música e voz gravada são opcionais; fala sintética de demonstração deve ter controle e legenda. Qualidade perceptiva permanece N/V.

## 07 — Assets e ambientes

| ID/status | Recurso e caminho | Formato/aparência/escala | Animação/colisor/LOD | Origem/licença, orçamento e aceitação |
| --- | --- | --- | --- | --- |
| ART-REC, existente | `src/assets/recipe-art/r01.webp` a `r40.webp` + `manifest.json` | 40 WebP RGB, 512×320; ilustrações botânicas de receitas | Sem animação/colisor/escala 3D | Manifesto declara arte procedural original; arquivos de 7,22–11,14 kB no build. Verificar SHA e presença de todos; fallback atual r01 não deve mascarar lacunas futuras |
| ART-LOT, existente | `src/ui/Illustrations.ts` | Canvas 512×320 derivado do lote | Sem colisor/LOD | Procedural local; validar nomes e dados ausentes; alternativa textual da inspeção sempre disponível |
| ENV-4, existente | `src/environments/workshop.js`, `locations.js` | Oficina, bancada, horta, mercado; madeira/cerâmica/vegetação | Móveis estáticos aproximados, vistas por estação | Geometria local; direitos globais do projeto não revisados juridicamente. Orçamento medido pendente; preservar legibilidade antes de aumentar detalhe |
| CHAR-PROC, existente | `avatar.js`, `Customers.ts` | Artesão/clientes procedurais com paletas | Caminhar/trabalhar/reações; navegação própria | Fallback atual; limitar população ao máximo do cenário e medir custo |
| CHAR-MEN, existente não integrado | `src/character/meninow.glb` | GLB 2, 0,764 MB, ~11,5 mil triângulos, duas imagens embutidas | Sem skin/animação; colisor/LOD não identificado | Origem/licença N/V; revisar pivô/escala e aparência antes de distribuir |
| CHAR-VOV, existente não integrado | `src/character/vovo.glb` | GLB 2, 2,398 MB, ~36,1 mil triângulos, uma imagem | Sem skin/animação; colisor/LOD não identificado | Origem/licença N/V; não assumir animação pronta |
| CHAR-REF, existente | Dez PNG em `src/character/` | Referências de figurino/personagem, cerca de 18,74 MB no total | Não são personagens jogáveis | Não importadas pelo runtime examinado; validar direitos. Não atribuir seu peso à rede do jogo atual |
| UI-ICON, existente | `public/icon.svg` e fontes de sistema | Ícone local e texto nativo | N/A | Conferir identidade/proveniência; sem download de fonte externa necessário |
| SFX-SYN, existente | `src/audio/Sound.ts`, `feedback.js` | Web Audio sintetizado | Envelopes curtos e ambiente em loop | Sem asset externo; aceitação por controle de volume, repetição e pausa |
| CHAR-PILOT, novo/proposto P3 | Piloto posterior com manifesto em `src/character/manifest.json` | GLB coerente com diorama; escala validada por bancada | Rig e idle/caminhar/trabalhar apenas se aprovados; cápsula de navegação | Meta inicial por protagonista: 15–25 mil triângulos e até 1,5 MB quando viável; é orçamento proposto. Usar procedural se licença, rig ou carga falhar |

Nenhum novo asset é necessário para os P0/P1. As origens declaradas nos manifestos não equivalem a uma auditoria jurídica de direitos.

Função dos espaços preservada: Bancada concentra sete enquadramentos; Oficina recebe secagem, cura e despensa; Horta produz ingredientes plantáveis; Mercado repõe bases, resinas e suprimentos. Não expandir área só para aumentar metragem. Um futuro laboratório pode ser uma apresentação comparativa da Coleção antes de exigir uma sala nova.

## 08 — Mobile, acessibilidade e performance

| Plataforma/caso | Executado | Limite |
| --- | --- | --- |
| Chrome 158.0.8127.37 headless em Windows | Boot WebGL, interação por botões, persistência, fallback, offline | Não mede experiência de GPU física ou áudio ouvido |
| 360×640, 390×844, 768×1024, 844×390, 1366×768 | Capturas e bounds; sem overflow horizontal no estado de bancada testado | Não cobre todas as telas, zoom, texto grande ou teclado virtual |
| Toque emulado 390×844, DPR 2 | Mais → Receitas, retorno programático à bancada, alvos de dose 44×44 | Não cobre gestos de ferramenta, pinch ou ergonomia física |
| Android/iOS físicos, Safari, leitor de tela | N/V | Necessários antes de declarar suporte validado |
| Background, restauração de contexto, sessão longa | N/V integral | Relógios testados com mudança sintética de data, não suspensão real do SO |

Acessibilidade imediata: ARO-QA-03/04, nomes distintos dos botões de retirar, foco de recuperação e pausa. Conservar texto grande, contraste, legenda de demonstração e equivalentes por botões. Testar navegação sem hover, zoom 200%, foco no painel recolhido e abertura/fechamento de Mais. Não houve certificação WCAG.

O build total enumerado contém **3.343.039 bytes sem compressão**. Chunks principais: aplicação 233,13 kB, Three 666,70 kB, Rapier 2.058,23 kB; gzip informado pelo build: 82,32/172,44/761,59 kB. Não são medições de rede em dispositivo. O precache completo inclui Rapier; iniciar a física sob demanda não elimina esse download da instalação offline.

Perfis existentes: Econômico DPR 0,8/30 FPS/150 partículas/sem sombras; Médio DPR 1/60 FPS/260 partículas/sombras; Alto DPR 1,5/60 FPS/360 partículas/bloom; Ultra DPR 2/60 FPS/360 partículas/bloom. São configurações/metas, não desempenho confirmado. Executar ARO-QA-13 antes de recomendar retopologia, workers, novas compressões ou reescrita do renderizador.

## 09 — Roadmap de implementação

Execução individual e sequencial; não foram solicitados agentes paralelos. Os limites abaixo representam esforço de engenharia com incerteza explícita, não um cronograma aprovado.

| Etapa/achados | Entrega observável | Arquivos existentes e novos/propostos | Dependência/risco | Esforço e saída |
| --- | --- | --- | --- | --- |
| 1 — ARO-QA-01 | Boot com schema, migração e recuperação | `SaveStore.ts`, `main.js`; novo `SaveSchema.ts` | Preservar candidatos originais | 1–3 dias; fixture inválido recuperável e saves válidos intactos |
| 2 — ARO-QA-03/04/12 | Teclado contínuo, contraste e puxador amplo | `widgets.js`, `render.js`, `main.css` | Não quebrar captura/rolagem | 1–3 dias; teclado e matriz de layouts aprovados |
| 3 — ARO-QA-02/05/06 | Reservas e unidade interna, lotes preservados | `production.js`, `Batches.ts`, `Modes.ts`, `Greenhouse.ts`, mercado/dados/save; novo `Inventory.ts` se necessário | Depende de schema; maior risco econômico | 3–7 dias; conservação e migração sem duplicações |
| 4 — ARO-QA-07/08 | Pausa explícita e áudio em barramento comum | `GameClock.ts`, `LevelManager.ts`, `Batches.ts`, `Sound.ts`, `feedback.js`, UI | Relógios/migração; gesto de áudio | 2–5 dias; pausa/reload/volume zero verificáveis |
| 5 — ARO-QA-09/10 | Prática rastreada e desafio com previsão | `school.ts`, `LessonManager.ts`, `Batches.ts`, `LevelManager.ts`, dados/testes | Depende de lotes/relógio; balanceamento | 2–5 dias; diário por módulo e cura coerente |
| 6 — ARO-QA-13 e QA | Baseline, aparelhos reais e regressões | Instrumentação diagnóstica nova/proposta + testes | Hardware/cenas definidos | 1–3 dias iniciais, não inclui corrigir gargalos desconhecidos |
| 7 — ARO-QA-11/opcionais | Um piloto visual e comparação de tentativas | Manifesto/carregador novos; `ArchivePages.ts` | Só após P0/P1; origem/rig aprovados | Escopo próprio; não bloqueia estabilização |
| 8 — Integração oficial | Build e catálogo consistentes | Projeto principal e `Sistema/` somente no necessário | Comparar HEAD e ancestral comum se houver worktree | Release e scripts da plataforma aprovados, sem regressão de ID/URL |

Contratos: estoque tem unidade e origem; lote tem ID/reserva e vínculo opcional a pedido/módulo; pedido expirado não significa apagar lote; tempo usa política explícita; UI lê estado sem reconstruir controle ativo; áudio recebe evento/categoria e passa pelo ganho comum; save versiona e migra esses contratos. Criar arquivos novos somente quando uma fronteira clara justificar.

## 10 — QA e critérios de aceitação

Evidências atuais: [JSON de navegador](evidencias-navegador.json), [inventário e hashes](inventario.json), [runner diagnóstico](verificar-navegador.mjs), [validação de comandos](VALIDACAO.md).

| Teste executado | Ambiente/passos | Esperado e observado | Situação |
| --- | --- | --- | --- |
| Unitários/dados | `npm run test` | Oito arquivos, **135/135** | Aprovado |
| Compilação | `npm run build` | Typecheck + 117 módulos; `dist/` gerado | Aprovado |
| Boot | Chrome desktop, contexto novo | WebGL ativo, Rapier com nove corpos/colisores no instante da coleta | Aprovado no caso |
| Sete etapas | Receita r01, doses preparadas pelo módulo; botões para etapas; cura deslocada em 61 s por fixture | Bloqueio inicial da cura/teste, observação real de pelo menos seis segundos, lote 100% na coleção e resumo | Aprovado; não mede duração natural da cura nem habilidade humana |
| Reload | Recarregar após concluir | Contagem concluída **1 → 1** | Aprovado |
| Foco | Focar + e Enter | Dose muda; foco deveria permanecer, foi a BODY | **Falhou, ARO-QA-03** |
| Modos/estoque | Criativo adiciona dez, Loja remove dez | Não criar estoque; ocorreu **24 → 34** | **Falhou, ARO-QA-02** |
| Campanha/backup | Lote livre com Lavanda 2, etapa 3, água 52; iniciar/editar/sair | Valores livres restaurados | Aprovado com fixture |
| HUD/lotes | Dois clientes/lotes, selecionar ticket do estacionado | Retomou batch 2, pedido 101 | Aprovado; suspeita inicial descartada |
| Expiração | Rotina de remoção de dois pedidos com lotes corrente/estacionado | Regra simétrica; um lote desaparece, outro fica avulso | **Falhou, ARO-QA-05** |
| Relógios | Pausado + `Date.now` deslocado | Política futura de pausa deveria congelar prazos; prazo atual reduz 60 s | Divergência confirmada; não há pausa completa no produto |
| Contraste | Ler estilos normal/contraste de Confirmar dosagem | Modo de ajuda não deve piorar leitura; 7,83 → 1,97 | **Falhou, ARO-QA-04** |
| Save malformado | Contexto novo com `amount:null` | Recuperação utilizável; painel/nav vazios e erro | **Falhou, ARO-QA-01** |
| Presente | Lote pronto/qualidade por fixture, caixa selecionada, `finish()` | Uma caixa consumida, 100 → 158 moedas, pedido removido | Aprovado na liquidação; não é produção integral do presente |
| Atacado | Dois lotes prontos por fixture | Primeiro paga zero, segundo liquida; 100 → 100 → 152 | Aprovado na liquidação |
| Horta em atualização | Semear/concluir tarefa por fixture, avançar crescimento e relógio | Solo/estágio/previsão mudam sem novo gesto | Aprovado; não registrar como medidor obsoleto |
| Layout/toque | Cinco viewports + contexto coarse | Sem overflow; alvos de dose 44×44 no toque; puxador 32 | Parcial; ARO-QA-12 |
| Contexto WebGL | `WEBGL_lose_context` | Ativou Canvas, um canvas remanescente | Aprovado no caso de perda |
| Produção offline | Build em `/jogos/atelie/`, cache-controle antes da instalação, offline/reload | Título/menu disponíveis, worker controla, cache-controle preservado, debug ausente | Aprovado na instalação/carga; atualização entre duas versões N/V |
| Catálogo | Script oficial de verificação | 169 entradas, zero erros/avisos | Aprovado |
| Smoke oficial | Script da raiz da plataforma | APIs HTTP 200 e **169/169** rotas válidas | Aprovado; HTTP não é playtest de cada jogo |

O runner usa contextos temporários novos e não acessa o perfil real do usuário. Usa Chrome instalado e Playwright disponível no ambiente, sem nova dependência do jogo. É um coletor diagnóstico, não uma suíte com assertions de aprovação. Primeiras tentativas da ferramenta falharam por ausência do Chromium empacotado/acesso ao servidor; o runner final inicia Vite internamente e usa `channel: 'chrome'`. Um deslocamento inicial de cura de 31 s foi insuficiente para r01 em gramas (45 s); foi corrigido para 61 s. O arquivo JSON final contém a rodada concluída, sem erro do runner, sem pageerror/aviso no contexto principal. O erro de save é intencional e fica no caso isolado.

Testes propostos ainda necessários: cobertura das migrações com ambos os armazenamentos corrompidos/bloqueados; expiração pela passagem natural do prazo; produção integral de presente/atacado/composto; cada formato; curso e capítulo jogados; perda/restauração repetida de WebGL; atualização do worker entre releases; zoom/texto grande; leitor de tela; gesto cancelado, pinch e orientação; pausa/suspensão real do SO; áudio/ASMR/volume; profiling e sessão de 20 minutos em dispositivos definidos.

**Definição de pronto para a próxima implementação:** resolver ARO-QA-01 a 06; não introduzir migração destrutiva; reproduzir e aprovar cada cenário alterado; manter sete etapas, modos, dados e ID/URL; build offline com recuperação; publicar resultados reais de teclado/toque e dispositivos declarados; aplicar os scripts oficiais após alterações de experiência. Itens P2/P3 adiados devem aparecer explicitamente como pendências. Não chamar de produção enquanto recuperação, acessibilidade básica ou matriz de suporte essencial estiverem pendentes.

## 11 — Prompt mestre de implementação

O texto integral autocontido está em [PROMPT_MESTRE_IMPLEMENTACAO.md](PROMPT_MESTRE_IMPLEMENTACAO.md). Copie-o para o implementador junto do mesmo projeto. Ele contém evidências, ordem de execução, contratos, preservação de saves e critérios de aceite; o prompt não substitui o código-fonte.

Esta entrega aplica o [Game Quality Architect](plugin://game-quality-architect@created-by-me-remote), invocado pelo usuário. O relatório e o prompt permanecem utilizáveis com o projeto-fonte, sem exigir acesso aos arquivos internos do plugin.
