# Prompt mestre — estabilização e refinamento do Ateliê dos Aromas

Você receberá o mesmo projeto-fonte do Ateliê dos Aromas que acompanha este prompt. O prompt não contém o código e não deve ser usado para inventar uma implementação substituta. Inspecione primeiro a revisão recebida, leia as instruções AGENTS.md aplicáveis e confira se os achados abaixo ainda existem.

## 1. Missão, identidade e limites

Implemente uma rodada de estabilização da oficina botânica 3D, seguida dos refinamentos P2 que forem mantidos no escopo. A primeira entrega deve resolver os P0/P1 abaixo antes de acrescentar conteúdo. Execute mudanças concretas e valide cada etapa; não encerre apenas com recomendações quando este prompt for usado como solicitação de implementação.

O jogo combina gestão casual, cultivo, fabricação virtual de incensos, estudo e experimentação. Seus pilares são trabalho artesanal, cultivo integrado à oficina e escolha entre comércio e ritmo livre. Público interessado em criação/gestão é uma hipótese, sem pesquisa de público disponível. Os valores, receitas, combustão e tempos representam regras de jogo; não alegue precisão química, benefício terapêutico ou eficácia pedagógica.

Preserve:

- As 40 receitas com IDs e fórmulas de origem, 50 fases em dez capítulos, 15 módulos da Escola, aulas legadas, coleção, estrelas e certificações existentes.
- As sete etapas: dosar, triturar, peneirar, misturar, modelar, curar, inspecionar. Mantenha Cone, Vareta e Bolinha, lotes simultâneos, presentes, compostos e atacado.
- Loja infinita, Criativo, Contemplativo, Laboratório, Campanha e Escola. Contemplativo continua sem pressão comercial. Não introduza ranking, inimigos, relógio competitivo ou penalidade por abandono nesse modo.
- Diorama visto de cima, ambiente botânico de madeira/cerâmica, câmera por estação, gestos com botões equivalentes, acervo em páginas próprias, distribuição offline e fallback Canvas 2D.
- Saves antigos, ID do catálogo `ateli-dos-aromas` e integração de launcher. Não renomeie IDs ou reorganize diretórios silenciosamente.

Não migre engine ou versão como efeito colateral. Não acrescente dependências externas, serviços, telemetria ou assets sem necessidade demonstrada. P3 é opcional e exige escopo próprio; não o use para adiar correções básicas.

## 2. Projeto e comandos reais

Stack identificada na auditoria: Three.js **0.160.0**, Rapier compat **0.14.0**, Vite **5.4.21**, TypeScript **5.6.3**, Vitest **2.1.9**, ESM. O pacote tem `allowJs: true` e `checkJs: false`. Não aplicar APIs de versões novas sem confirmar compatibilidade na documentação oficial da versão escolhida.

Estrutura recebida:

```text
index.html
package.json, package-lock.json, vite.config.ts, tsconfig.json
data/{recipes,ingredients,levels,school,lessons,equipment,customers}.json
src/main.js
src/core/{state.js,GameClock.ts,Quality.ts,EventBus.ts,InputManager.ts}
src/gameplay/{production.js,Batches.ts,Modes.ts,LevelManager.ts,Greenhouse.ts,
              Tools.ts,StationQuality.ts,orders.js,garden.js,Assistant.ts}
src/persistence/SaveStore.ts
src/ui/{render.js,widgets.js,hud.ts,WorkshopPanels.ts,school.ts,settings.ts,
        ArchiveRoute.ts,ArchiveLayout.ts,ArchivePages.ts,Illustrations.ts,recipeBook.ts}
src/environments/{workshop.js,locations.js}
src/rendering/{threeRenderer.js,canvasRenderer.js,DynamicMeshes.ts,
               MaterialLibrary.ts,RenderPipeline.ts,geometry.js,animated.js}
src/physics/{PhysicsWorld.ts,GranularSystem.ts,MaterialFX.ts,CuringPhysics.ts,Navigation.ts}
src/animations/{avatar.js,Customers.ts}
src/education/LessonManager.ts
src/audio/{Sound.ts,feedback.js}
src/styles/{main.css,archive.css}
src/pwa/sw.js
src/assets/recipe-art/{r01.webp...r40.webp,manifest.json}
src/character/ [dez PNG de referência e meninow.glb/vovo.glb]
public/{manifest.webmanifest,icon.svg}
tools/{offline-plugin.mjs,generate-levels.mjs,generate-recipe-art.py}
tests/ [oito arquivos Vitest existentes]
legacy/atelie-monolito.html
```

Comandos existentes no jogo:

```sh
npm run dev
npm run test
npm run typecheck
npm run build
npm run release
```

`release` executa testes e build. `npm run levels` reescreve dados de fases; não o rode como verificação inofensiva. Inspecione scripts antes de executar. Reutilize dependências instaladas quando disponíveis; não faça instalação automática de scripts desconhecidos.

A plataforma oficial é o repositório **Ambientes 3D**, com jogos em `Jogos/` e sistema em `Sistema/`. O catálogo recebido aponta este projeto em `Jogos/Ateliê dos Aromas`, URL `/Jogos/Ateli%C3%AA%20dos%20Aromas/dist/index.html`. A regra atual recomenda `Jogos/<n> - .../<jogo>/`; preserve a localização recebida durante correções locais e trate qualquer migração de pasta como tarefa explícita com aliases e compatibilidade.

## 3. Evidências e prioridades

Referência auditada: commit `f76f39a7ec4b6fb40f2d90cfa69002aabbaf1a4d`, com hashes adicionais dos arquivos presentes no inventário entregue. Pode haver evolução posterior: reproduza e resolva semanticamente as divergências, sem restaurar uma versão antiga por cima da atual.

### ARO-QA-01 — P0 condicional: boot bloqueado por save estruturalmente inválido

**Evidência:** `src/main.js` aceita o save se tiver stock, collection-array e recipe válida; depois aplica campos sem schema. Um contexto novo com `atelie-aromas-v1` contendo `{stock:{},collection:[],recipe:0,amount:null}` entra no caminho aceito e falha em `Object.values(G.S.amount)`, deixando painel vazio e zero botões de navegação. Confirmado com fixture de save sintético; não há evidência de geração espontânea desse registro.

**Implemente:** validar/migrar os candidatos IndexedDB e espelho separadamente; escolher o mais recente dentre os íntegros. Guardar o original inválido para exportação/diagnóstico local, sem imprimir conteúdo privado. Se ambos forem inválidos, mostrar recuperação utilizável com exportar registro, tentar recuperar e começar novo progresso mediante escolha explícita. Não sobrescreva o único registro antes dessa escolha. O jogo não pode depender de DevTools para se recuperar.

Valide recipe, amount, stock, arrays de lotes, collection, etapa, pontuações, campanha, reservas, números finitos/limites e referências. Use migrações idempotentes. Configurações de qualidade desconhecidas também precisam voltar a um perfil seguro.

**Arquivos:** `SaveStore.ts`, `main.js`; novo/proposto `src/persistence/SaveSchema.ts`. **Aceite:** fixture acima, JSON quebrado, candidato novo inválido + antigo íntegro, storage bloqueado e save antigo válido. Todos inicializam ou oferecem recuperação clara, sem perder silenciosamente o registro original.

### ARO-QA-02 — P1: origem da reserva precisa sobreviver à troca de modo

**Evidência:** `production.adjust()` consulta `unlimitedStock()` do modo global para debitar e estornar. Criativo +10 Carvão vegetal, depois Loja −10, elevou o estoque 24 → 34. `Batches.ts` não guarda origem/quantidade debitada.

**Implemente:** por lote, registre o material realmente debitado e a origem de cada reserva. Retirar material gratuito nunca devolve estoque pago; retirar material pago estorna apenas a reserva ainda existente. Troca de modo, snapshots e reload preservam essa classificação. Não confie apenas no modo global no momento do estorno.

**Arquivos:** `production.js`, `Modes.ts`, `Batches.ts`, schema; novo/proposto `src/gameplay/Inventory.ts` se uma fronteira pequena justificar. **Aceite:** repetição da sequência, múltiplos lotes e reload conservam estoque; não há duplicação, saldo negativo ou perda de dose paga. Documente tratamento conservador de lotes antigos sem origem.

### ARO-QA-03 — P1: ação repetida perde foco

**Evidência:** `widgets.section()` usa `replaceChildren`; dosagem/trabalho chama `render()` repetidamente. Enter no botão de adicionar Lavanda deixa `document.activeElement=BODY` após a dose.

**Implemente:** atualizar valores/medidores no lugar ou restaurar foco com uma chave semântica estável. Não substitua um controle com gesto/captura ativa. Dentro da etapa, foco permanece na mesma ação; ao avançar, vai ao título ou à próxima ação. Atualização de tempo ou estoque não move foco. Botões “−” recebem rótulo “Retirar [ingrediente]”. Mantenha scroll coerente.

**Arquivos:** `widgets.js`, `render.js`, `WorkshopPanels.ts`, integração de input se necessário. **Aceite:** dosar e trabalhar dez vezes só com teclado sem retabular a página; continuar entre as sete etapas; cronômetros não roubam foco e segurar para despejar continua cancelável.

### ARO-QA-04 — P1: Alto contraste piora botão claro

**Evidência:** `main.css`, `body.contrast button`, torna branco o texto de “Confirmar dosagem”, mantendo `#d5b47a`. Normal `#25251b`/`#d5b47a` ≈7,83:1; Alto contraste `#fff`/`#d5b47a` ≈1,97:1. Cores verificadas em execução.

**Implemente:** token específico de texto da ação primária; preservar texto escuro sobre ouro ou adotar fundo escuro. Rever selecionado, hover, foco e erro nas combinações com texto grande. Não corrigir botões escuros à custa dos claros.

**Aceite:** cores computadas de textos normais habilitados testados ≥4,5:1; texto grande segundo o critério correspondente; foco visível. Referência primária: [W3C, contraste mínimo](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html). Isso não constitui certificação de toda a aplicação.

### ARO-QA-05 — P1: expiração descarta somente lotes estacionados

**Evidência:** `Batches.dropLotsForOrder()` remove `S.batches` ligados ao pedido, mas somente limpa `S.active` do corrente; `LevelManager.levelTick()` usa isso na expiração. Com dois lotes de Lavanda 1 e estoque inicial 3, a rotina deixou estoque 1 e um único lote com 1. A transição foi testada diretamente; não se aguardou expiração natural dos clientes.

**Implemente:** pedido expirado perde pagamento, mas todos os seus lotes devem ser preservados e desvinculados como avulsos, selecionados ou estacionados. Avise “Pedido expirou; lote mantido para uso avulso”. Um descarte futuro deve ser ação explícita e consistente, com política documentada de materiais.

**Aceite:** expiração natural e chamada idempotente da transição conservam materiais/trabalho, não pagam pedido expirado e mantêm a mesma regra após reload e troca de lote.

### ARO-QA-06 — P1: definir unidades de estoque e conversões de jogo

**Evidência estática:** 20 receitas usam `g`, 20 usam `col.`. Estoque/colheita/mercado/maceração usam números comuns e `adjust()` subtrai diretamente a medida da ficha; não há conversão explícita. Inconsistência dimensional confirmada; seu impacto no balanceamento precisa ser medido.

**Implemente:** adotar uma unidade interna explícita de jogo, com conversões versionadas por ingrediente e unidade da receita. A ficha continua mostrando a fórmula original. Os coeficientes são convenções do simulador, não densidades químicas presumidas. Faça levantamento de estoque inicial, compras, cultivo, maceração, reserva, estorno e consumo antes de alterar os valores.

Migre para preservar capacidade de produção de saves existentes. Quando equivalência exata não for possível, registre a regra e compensação; não reduza silenciosamente recursos. Ao exibir a despensa, mostre unidade e equivalente compreensível.

**Aceite:** alternar fichas g/col., dosar/cancelar, trocar de modo/lote, recarregar e tentar dose insuficiente conserva equivalentes; saldo nunca fica negativo; as receitas antes possíveis continuam possíveis após migração documentada. Refaça testes de balanceamento afetados sem afrouxar limites só para aprovar.

### ARO-QA-07 — P2: pausa precisa incluir prazos e retomada

**Evidência:** `GameClock.paused` congela passos, enquanto `state.now()` usa `Date.now()` para campanha, cura e queima. Com paused=true e relógio civil deslocado 60 s, a fase perdeu 60 s. `P` recolhe painel; não é pausa de jogo.

**Implemente:** pausa explícita acessível por botão e teclado sem conflito com P existente. Política proposta: campanha, paciência, cura, observação e cultivo congelam; áudio de ambiente suspende; render pode manter quadro estático. Retomar não aplica catch-up indevido. Avanço offline de cultivo, se mantido, deve ser opção separada e explicada. Documente comportamento de fundo da aba e reload; trate alteração do relógio do sistema sem premiar/penalizar indevidamente.

Use duração restante ou relógio de sessão persistível; migre timestamps uma vez. Um aviso de pausa informa o que congela. Não basta só atribuir `clock.paused=true`.

**Aceite:** pausa real de 60 s, aba oculta, troca de modo, recarga e retomada mantêm os tempos conforme a política. O countdown exibido e a regra de `finish()` usam a mesma base.

### ARO-QA-08 — P2: um barramento de áudio deve controlar todos os tons

**Evidência estática:** `Sound.setVolume()` controla seu master privado; `feedback.tone()` cria `G.audio` com ganho fixo .055 diretamente em destination, ignorando volume e ASMR. Não houve escuta acústica na auditoria.

**Implemente:** uma infraestrutura de áudio, com ganhos para ambiente, ferramentas e interface. Encaminhe chamadas legadas `tone()` ao barramento correto; ASMR mantém materiais/ambiente e suprime sinais musicais. Volume geral zero elimina saída de todos os caminhos. Gesto válido inicializa/resume o contexto; pause/mute não acumula loops, nós ou timers. Preserve texto/legenda equivalente aos sinais.

**Aceite:** testar volume zero e intermediário, mute, ASMR, pausa/retomada, primeira ativação e 50 alternâncias. Medir sinal/grafo e ouvir em dispositivos reais, sem declarar mixagem aprovada só pela leitura do código.

### ARO-QA-09 — P2: prática da Escola com módulo de origem

**Evidência estática/oportunidade:** `school.ts` chama `newBatch(index,'lesson')` sem módulo. `finish()` grava só `lessons.pratica=true`; questionário em `LessonManager.ts` determina conclusão/certificação.

**Implemente:** carregar `moduleId` no lote e no resultado de prática, inclusive snapshots. Diário distingue quiz e prática; não exigir retrospectivamente uma prática que retire certificados existentes. Não transformar a oportunidade em mudança obrigatória de critérios de graduação. Evitar pagar a mesma recompensa do quiz pela prática/reload.

**Aceite:** duas práticas de módulos diferentes geram registros diferentes; lote retomado/recarregado mantém origem; conquistas antigas preservadas.

### ARO-QA-10 — P2: desafio de umidade com contrato de secagem

**Evidência estática:** `LevelManager` declara `humid` como secagem lenta, mas só `garden.humidity` entra na umidade do varal. `Batches.cureSeconds()` fixa 30/45 s por unidade da receita e não consulta desafio/condição.

**Implemente:** declare nos dados se umidade afeta varal, cura ou ambos. Uma regra simples e previsível é preferível a um novo motor de fluido. Exponha duração prevista e causa; use o mesmo cálculo no HUD e no bloqueio de retirada. Rebalanceie paciência/fase quando necessário, preservando IDs e estrelas existentes.

**Aceite:** lotes equivalentes em duas condições produzem previsão e duração diferentes quando a regra disser; trocar de lote e recarregar não reinicia progresso. Testar todos os desafios declarados e não só validar seus nomes.

### ARO-QA-11 — P3 opcional: piloto de personagem, sem assumir rig pronto

**Evidência:** `src/character/meninow.glb` tem ~11.528 triângulos, 763.880 bytes, zero skins/animações; `vovo.glb` ~36.081 triângulos, 2.397.956 bytes, zero skins/animações. Os dois não são importados pelo runtime examinado nem emitidos no build. Os dez PNG são referências. Avatar/clientes continuam procedurais. Aparência, pivô e licença dos GLB não foram validados.

Se essa expansão for autorizada, valide proveniência/licença, pivô, escala, texturas e estilo de um piloto antes de alterar todos os personagens. Rig/idle/caminhar/trabalhar são produção nova, não funcionalidade já disponível. Preserve fallback procedural e carregamento offline. Meta inicial para piloto protagonista: 15–25 mil triângulos e até 1,5 MB quando viável; revisar após profiling e fidelidade. Não imponha retopologia só por número.

### ARO-QA-12 — P2: puxador móvel de 32 px

**Evidência em toque emulado:** puxador “Ampliar painel” tem 32 CSS px de altura; botões de dose têm 44×44. Os resultados 40×40 da matriz com mouse não demonstram falha em toque.

**Implemente:** área acionável do puxador com pelo menos 44 px, espaçamento e rótulo. Ampliar/reduzir uma vez por toque; não disparar ferramenta da cena. Recalcular `--panel-top`/sceneBounds corretamente. A meta de 44 px é um objetivo de ergonomia; não a apresente como reprovação automática de qualquer alvo menor na WCAG.

### ARO-QA-13 — P2 investigação: linha de base de desempenho

Não foi confirmado gargalo nem FPS em hardware físico. Existem agrupamento estático, reuso de buffers dinâmicos, instancing de partículas, resolução adaptativa e perfis. Nenhuma dessas estruturas prova um frame budget.

Meça uma cena reproduzível com clientes, múltiplos lotes, cura e fumaça por 120 s após aquecimento. Registre dispositivo, GPU, sistema, navegador, viewport, DPR, perfil, p50/p95 de quadros, draw calls, triângulos e memória disponível. Diferencie intervalo rAF de tempo de render. Metas iniciais: p95 ≤16,7 ms em desktop capaz e ≤33,3 ms no aparelho econômico escolhido, sem comandos perdidos. Só alterar geração procedural, sombras, buffers ou arquitetura depois de medir o custo relevante.

## 4. Experiência e UI alvo

Jornada: abrir → continuar ou recuperar → identificar modo/objetivo → escolher receita/pedido → produzir → alternar lotes em espera → inspecionar → entregar/guardar → consultar resultado e coleção. Pausar/retomar deve estar disponível em todas as etapas. Resultado da entrega continua persistente até “Entendi”. Erros recuperáveis ficam visíveis com uma ação funcional.

Mantenha tokens existentes: fundo `#101b17`, painel `#1d2c24`, texto `#f4e8cb`, secundário `#b8bba4`, ouro `#d4ae6b`, verde `#819a65`. Ação clara `#d5b47a` com texto escuro `#25251b`. Georgia em títulos e fonte de sistema em controles; espaços 4/8/12/16/24 px; bordas/radius coerentes de 9–14 px. Não espalhar novos cartões ou efeitos de vidro sem função.

Desktop: painel lateral próximo de 340 px, cena ocupando a área restante, pedidos no rodapé e navegação agrupada. Um controle ativo mantém seu nó/foco; metadados de estoque/tempo atualizam no lugar. Ao trocar de etapa, anunciar o título de forma breve e focar o próximo ponto útil.

Celular retrato: navegação de produção + Mais; secundários em sheet; acervos em página central rolável; painel curto/ampliável. Em 360×640 o painel curto observado tinha 192 px, mostrando sobretudo título/instrução: reduza texto repetido e mantenha caminho claro até dosagem/ação por rolagem e ampliação. Não fixe tanto conteúdo que reste área impossível de usar. Puxador com área de 44 px; safe areas e `100dvh` mantidos.

Paisagem: validar 844×390 e transição de orientação; evitar painel, cabeçalho e rodapé sobre ação/ferramenta. Testar texto grande, zoom 200% e teclado virtual. Distinguir layout de viewport de ergonomia em dispositivo.

Foco e menus: Mais fecha por Escape/toque fora e retorna foco quando necessário; painel recolhido fica fora da navegação; erro/recovery tem título, foco e ações; controles de adicionar/retirar usam nome do ingrediente. Não mover foco em atualização passiva. Consulte a [documentação primária de ordem de foco](https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html) quando necessário.

Onboarding contextual: apresentar objetivo da etapa, gesto e botão equivalente. Ação → consequência → feedback devem concordar: adicionar muda quantidade/saldo, trabalho muda qualidade/medidor, expiração encerra pedido mas preserva lote, cura mostra previsão, inspeção explica os fatores fracos. Não depender só de cor ou som.

## 5. Sistemas e contratos

Arquitetura proporcional: mantenha `G.S` compatível enquanto introduz fronteiras pequenas. Novos/propostos `Inventory.ts` e `SaveSchema.ts` só se justificados. Não reescrever todo o jogo para corrigir fronteiras locais. Contratos mínimos:

- **Inventário:** unidade interna versionada, origem, quantidade disponível/reservada; reserva/consumo/estorno idempotentes.
- **Lote:** ID estável, receita/forma, quantidades, reserva e origem, progresso, relógio de cura, vínculo opcional com pedido/módulo. Snapshot deve conter todos os campos necessários.
- **Pedido:** expiração/liquidação uma vez, itens parciais, recompensa final; não ser proprietário destrutivo do lote.
- **Tempo:** sessão/duração restante e política de pausa documentadas; HUD/regra compartilham cálculo.
- **Persistência:** validar/migrar antes de escolher candidato; preservar backup e informar falha de gravação relevante.
- **UI:** atualiza controle ativo no lugar, preserva foco e emite mensagens úteis; não usa DOM como fonte da regra.
- **Áudio/render:** recebem estado/eventos; efeitos visuais não determinam o saldo material ou qualidade sem especificação explícita.

A física existente usa Rapier a `1/60`, gravidade −9,81, móveis aproximados e peças em cura; granulares a `1/120` e limite de acumulador. Preserve passo fixo e cancelamento de input. `MaterialFX` é visual/físico simplificado e independente da contabilidade; não diga que uma animação de pó comprova conservação de massa real.

Ferramentas continuam com gesto e botão. Manter separação de órbita com botão direito, toque simples, zoom com dois dedos e seleção de canteiro. Respeitar `pointercancel`, `lostpointercapture`, blur e visibilitychange. Nenhum toque na UI aciona ferramenta. Não acrescentar pointer lock ou controles de primeira pessoa.

Render: preservar ACES/sRGB, quatro locais procedurais, agrupamento por material e limites de partículas. Perfil Econômico: DPR 0,8, 30 FPS alvo, 150 partículas, sem sombras; Médio: DPR 1, 60 FPS alvo, 260 partículas; Alto/Ultra: DPR 1,5/2, 60 FPS alvo, 360 partículas e bloom. Essas são metas/configurações. Tratar perda de contexto com fallback visível/funcional e testar descarte. Não intensificar bloom/fumaça sem teste de leitura/estímulos.

Áudio e animação: ferramentas respondem sem bloquear comando; feedback curto de dose, mistura, cura e entrega; movimento reduzido evita transições incômodas. Sons locais de material permanecem; ambiente/UI têm ganhos distintos e mute comum. Legendas e mensagens persistem quando o som está desligado.

Combate, veículos, multiplayer, simulação de tecidos/fluidos completos e eficácia clínica são N/A para esta rodada. Não criar sistemas só para preencher disciplinas. IA pertinente já é navegação/rotinas de clientes/assistente; não substituir por agentes generativos.

## 6. Assets e ambientes

Não são necessários novos assets para P0/P1. Aproveite:

| Recurso | Arquivo/estado | Requisitos e alternativa |
| --- | --- | --- |
| Ilustrações de receita | `src/assets/recipe-art/r01.webp` a `r40.webp`, 512×320 RGB, manifesto | Preservar IDs, SHA/proveniência declarada e precache; texto equivalente quando imagem falhar. Não mascarar ausência silenciosamente por arte de receita errada |
| Ilustrações de lote | `Illustrations.ts`, Canvas procedural | Manter metadados originais; histórico incompleto mostra “não registrado” |
| Cenários | `workshop.js`, `locations.js` | Bancada para produção; Oficina para secagem/cura/despensa; Horta para cultivo; Mercado para insumos externos. Escala nominal em metros, ferramentas legíveis |
| Personagens atuais | `avatar.js`, `Customers.ts` | Procedurais; manter fallback e escala de navegação |
| GLB existentes | `meninow.glb`, `vovo.glb`, não integrados | Origem/licença N/V, sem rig/animação nos metadados. Validar antes de usar |
| PNG de referência | Dez arquivos `src/character/` | São referência; não tratar como malha/rig. Não carregam na cena atual |
| Áudio | Síntese em `Sound.ts`/`feedback.js` | Sem download externo; validar canais e desligamento |

Para todo asset novo autorizado, registrar ID, função, caminho, origem/licença, dimensão/escala/pivô, formato/material, animação, colisor/LOD, orçamento e teste de carregamento. Não enviar código ou assets privados a serviços externos sem autorização. Se um modelo falhar, manter personagem procedural e mensagem diagnóstica adequada.

P3 opcional apropriado: comparação de duas tentativas na Coleção, usando ingredientes, forma, hidratação/inspeção registrados. Entrada selecionar dois lotes → comparação textual/visual → mostrar etapa que mudou e diferença de qualidade. Históricos sem campos não recebem números inventados. Não construir um novo ambiente ou um mercado complexo para entregar essa comparação.

## 7. Plano de execução e integração

Trabalhe individualmente e em sequência; não há autorização implícita para lançar agentes paralelos. Se surgirem instruções explícitas posteriores de delegação, divida arquivos exclusivos e mantenha integração/QA independentes, sem confundir plano de agentes com execução real.

1. **Reproduzir e congelar baseline:** conferir estado do Git, executar testes/build e reproduzir os achados na revisão recebida. Usar contexto de navegador novo; nunca limpar dados reais do usuário para testar.
2. **Recuperação e schema:** ARO-QA-01, com fixtures antigos/válidos/inválidos e fallback entre armazenamentos. Saída: boot recuperável e migração sem descarte.
3. **Acesso e continuidade:** ARO-QA-03/04/12. Saída: teclado repetido, contraste e layout/toque aprovados antes de ampliar UI.
4. **Economia e lotes:** desenhar ARO-QA-02/05/06 juntos e implementar incrementalmente. Saída: conservação de equivalentes/reservas, origem preservada e expiração simétrica.
5. **Tempo e som:** ARO-QA-07/08, com prazos, pausa e canais. Saída: relógios consistentes, volume zero universal, contexto único e loops limpos.
6. **Conteúdo explicável:** ARO-QA-09/10, preservando certificados/IDs. Saída: prática vinculada e desafio de secagem observável e balanceado.
7. **Profiling e QA:** ARO-QA-13 em dispositivos definidos; corrigir somente gargalos medidos. P3 fica separado se não solicitado.
8. **Revisão e integração oficial:** mudanças revisadas, testes aprovados, build integrado no projeto principal, catálogo atualizado e validação final.

Se usar branch/worktree, use isolamento temporário sem cópia permanente da plataforma. Antes de copiar qualquer arquivo de volta, compare com HEAD **e com o ancestral comum**; se a principal evoluiu, funda semanticamente. Nenhuma entrega concluída pode ficar exclusivamente na worktree. Branches seguem `codex/` salvo orientação diferente. Sem reset destrutivo, git clean, force push ou push sem autorização.

Scripts/testes novos resolvem arquivos a partir de `import.meta.url`, nunca do diretório atual. Compartilhados ficam em `Sistema/shared/`; importação de jogo HTML na estrutura canônica usa `../../../Sistema/shared/...`. Não criar `launcher/`, `shared/` ou `01_Jogos_HTML/` na raiz.

Após alterar experiência e integrar, executar da raiz oficial:

```sh
node Sistema/scripts/generate-catalog.mjs
node Sistema/scripts/verify-catalog.mjs
node Sistema/scripts/smoke-test.mjs
```

Verificação do catálogo precisa terminar com zero erros. Preservar ID `ateli-dos-aromas`, capa e rota; registrar variantes reais em `DISTINCT_ENTRY_IDS`/`CONSOLIDATION_VARIANTS` se forem criadas, não para um simples refino do mesmo jogo. Histórico de consolidação pertence a `Documentos/Consolidacao/`.

## 8. Testes obrigatórios e limites da baseline

Baseline auditada: **135 testes** Vitest em oito arquivos; build/typecheck aprovados; Chrome **158.0.8127.37** headless em Windows. Catálogo tinha **169 entradas** sem erros/avisos; smoke HTTP **169/169**, o que não é playtest de todos os jogos.

O ciclo de r01 foi acionado por botões após doses preparadas pelo módulo; cura deslocada artificialmente em 61 s e observação de queima de pelo menos seis segundos. A coleção persistiu após reload. Presente e atacado foram testados com lotes prontos por fixture, não com produção integral humana. Campanha restaurou lote livre e HUD retomou lote estacionado. Horta atualizou solo/estágio/previsão; não reintroduzir o diagnóstico antigo de medidores estáticos.

O build abriu offline em caminho aninhado com worker por escopo e cache de controle preservado; `window.__atelie` não apareceu em produção. Forçar perda WebGL ativou Canvas. Atualização entre versões do worker, restauração repetida de WebGL, mobile físico, escuta, leitor de tela e performance real ainda são N/V.

Converta os critérios de ARO-QA-01 a 10 em testes relevantes nas fronteiras alteradas. Arquivos de teste novos são propostas, não comandos já existentes. Não crie testes que apenas espelhem funções sem verificar comportamento.

Matriz mínima de regressão:

| Caso | Resultado esperado |
| --- | --- |
| Boot limpo/save válido/antigo/inválido | Inicializa ou recupera; registro original preservado; sem tela vazia |
| Reserva e unidades | Estoque pago não cresce no Criativo/estorno; conversões conservam equivalente; sem negativos |
| Produção completa | Sete etapas, três formatos, erro e correção de hidratação; ações por botão e gesto equivalente |
| Dois lotes + expiração | Preservação e retomada coerentes; nenhuma liquidação duplicada |
| Simples/presente/composto/atacado | Forma/qualidade/receita respeitadas; embalagem consumida uma vez; pagamento parcial/final correto |
| Campanha | Entrar/sair restaura estoque, lotes e tarefas; fim de fase bloqueia mutações; desafios e pré-requisitos declarados têm teste |
| Escola | Origem de prática preservada, quiz sem recompensa duplicada, certificados antigos mantidos |
| Pausa/fundo/reload | Mesma política de tempo para UI/regra; áudio sem loops duplicados; sem catch-up indevido |
| Teclado e acessibilidade | Foco preservado nas repetições, transição útil, rótulos por ingrediente, contraste, leitura textual sem som/cor |
| Viewport e toque | 360×640, 390×844, 768×1024, 844×390 e 1366×768; 200% zoom/texto grande; Mais, rolagem, orientação e teclado virtual |
| Input cancelado | Pointercancel/lostcapture/blur interrompem despejo/pressão; UI não aciona cena |
| Offline/WebGL | Carga inicial, offline, update de worker, cache alheio preservado, perda/restauração gráfica e fallback |
| Áudio | Volume zero, mute, ASMR, pausa, primeira ativação e alternância repetida com captura/escuta |
| Performance | Cena/dispositivo/duração definidos; p50/p95 e contagens registrados; sessões prolongadas sem crescimento indevido |

Registrar para cada ensaio revisão/build, navegador/dispositivo, viewport, dados/fixtures usados, passos, esperado, observado e captura/log. Viewport emulado não é teste de celular físico. Metas não podem aparecer como números alcançados. Um teste com estado preparado não prova a jornada humana completa.

## 9. Definição de pronto e entrega

Entregue mudanças integradas ao projeto principal com resumo do problema e comportamento após correção, arquivos alterados, migrações, comandos reais e resultados. Documente como executar e como recuperar saves. Mostre o que foi implementado, parcial e adiado.

Primeira entrega concluída exige ARO-QA-01 a 06 resolvidos e testes correspondentes aprovados, nenhuma ação essencial inerte, estoque/coleção preservados, teclado contínuo, contraste corrigido e build funcional. P2 fora do escopo deve ser identificado, sem alegar pausa/áudio/mobile completos. P3 não bloqueia a estabilização.

Para declarar produção, todos os critérios essenciais de plataforma, recuperação, acessibilidade e suporte prometido precisam de verificação real. Não usar média numérica, compilação, resposta HTTP ou screenshot como substituto desses critérios. Não afirmar que um problema foi corrigido sem reproduzir seu teste de aceitação na versão final.
