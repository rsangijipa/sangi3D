# Sangi3D — Expressão e Desenvolvimento

## 00 — Resumo executivo

Os 15 jogos executáveis abriram em desktop e em retrato emulado. O melhor próximo investimento é tornar a primeira ação de cada jogo mais clara e aprofundar atividades que já existem. Três pilotos cobrem necessidades diferentes: **Máquina das Consequências** para física e leitura de percurso, **Agência de Investigação dos Pensamentos** para interação narrativa acessível e **Pavilhão dos Tecidos Flutuantes** para gráficos, toque e qualidade adaptativa.

A auditoria abrange 17 fichas, das quais duas são briefs de projetos canônicos em outra coleção. As informações do pacote serviram como referência. A entrega desta etapa é documentação e evidência de teste.

## 01 — Inventário e stack

- A pasta anexada contém 17 relatórios e 17 prompts. No workspace há 15 projetos com `index.html`, `package.json`, `src/`, suíte de regras e `dist/index.html`. A dependência declarada de Three.js nas 15 entradas é 0.183.2. A estrutura usa TypeScript e Vite.
- O catálogo estático aponta para os 15 `dist/index.html`. A API dinâmica retorna os mesmos 15 IDs com rota `/play/`. O teste inicial abriu os builds estáticos existentes via HTTP local, com `--no-prebuild`.
- **Oficina dos Gestos Compartilhados** e **Ateliê das Máscaras Emocionais** têm briefs em `Jogos/3 - Expressao e Desenvolvimento/`. Os executáveis catalogados estão em `Jogos/2 - Projetos/oficina-dos-gestos-compartilhados-projeto/` e `Jogos/2 - Projetos/ateliemascaras/`. A mecânica desses dois projetos fica para auditoria dedicada.
- A [lista por jogo](Índice%20de%20jogos.md) inclui a evidência local, a proposta de fases, as especificações de arte e os prompts de implementação. O [CSV](Inventário%20e%20prioridades.csv) permite ordenar por prioridade.

## 02 — Achados

| Achado | Evidência e impacto | Mudança e aceite |
| --- | --- | --- |
| EXP-01 · P1 · Trilha e fontes offline | `02-trilha-do-mestre-mandou/index.html:10–12` solicita Fredoka e Nunito externamente. Em ambos os tamanhos a requisição foi bloqueada, com canvas presente e sem overflow detectado. | Usar fontes locais com licença verificada ou uma pilha de fallback deliberada. Repetir o ensaio com rede externa bloqueada e comparar quebra de linha e tamanho dos controles. |
| EXP-02 · P1 · Testes dependem da pasta atual | Os 12 `tests/rules.test.mjs` de 07 a 18 não resolveram `src/game/rules.ts` na execução a partir da raiz. Cada suíte passou quando executada dentro do projeto. | Resolver caminhos de teste a partir de `import.meta.url` ou documentar agregador que escolha `cwd` explícito. A mesma validação deve funcionar a partir da raiz e por jogo. |
| EXP-03 · P2 · Interface duplicada | Comparação SHA-256 mostrou `src/main.ts` e `src/ui/interface.ts` idênticos em 07 e 10–18. Sopraria e Pavilhão divergiram. `src/core/stage.ts` coincide em 08 e 10–18, com variantes em 07 e 09. | Validar uma melhoria de foco e entrada em Agência e Máquina. Aplicar aos projetos compatíveis apenas após passar a matriz. Preservar as variantes de cena e o empacotamento independente. |
| EXP-04 · P1 · Cobertura de QA | A checagem de abertura confirma HTTP, canvas e ausência de overflow horizontal no estado inicial. A maior parte dos fluxos precisa de um teste próprio de interação. | Acrescentar verificação que completa uma ação real por jogo e repeti-la em iframe, inclusive pausa, retomada e recuperação. Usar `tests/browser.mjs` existentes como base. |
| EXP-05 · P2 · Curadoria de briefs | Oficina e Máscaras já têm entrada canônica em Projetos. A estrutura desta coleção os descreve em briefs separados. | Documentar o vínculo de cada brief no catálogo de trabalho. Validar os executáveis antes de abrir uma nova implementação ou alterar identidade, ID e rota. |
| EXP-06 · P2 · Ferramentas em retrato | Na captura de 390 × 844 da Agência, a última ferramenta aparece cortada no rodapé. No Pavilhão, o painel de vento cobre boa parte do tecido. São observações do estado capturado, mesmo com largura total do documento dentro do viewport. | Testar a faixa de ferramentas em teclado e toque, indicar quando há opções fora da área visível e manter a ação principal acessível sem cortar seu rótulo. Para o Pavilhão, revisar altura do painel e garantir uma janela útil para o tecido. |
| EXP-07 · P1 · Asserção instável em Kintsugi | `05-atelie-das-reconstrucoes-kintsugi/tests/browser.mjs:186` lê eventos imediatamente após clicar em Retomar. A suíte falhou nessa etapa. Três repetições com espera observaram `resume` em todas, e uma leitura imediata chegou antes do evento. | Aguardar `resume` com timeout antes de comparar a sequência. Executar pelo menos três vezes contra o mesmo build para verificar a estabilidade do teste. |

## 03 — Cobertura e confiança

| Critério | Resultado | Limite |
| --- | --- | --- |
| Abertura | 30/30 combinações responderam HTTP 200 e exibiram canvas. 28/30 ficaram sem ocorrências registradas. | Chrome 158 headless em 1366 × 768 e 390 × 844, com toque emulado no retrato e rede externa bloqueada. |
| Largura do documento inicial | 30/30 sem overflow horizontal detectável. | Abrir ferramentas, modais e painéis exige verificação funcional própria. |
| Regras | 74 testes aprovados nas 15 suítes, com o diretório de cada projeto como `cwd`. | Cobertura dos casos de cada suíte. |
| Fluxos dos três pilotos | Pavilhão, Agência e Máquina passaram em 7 verificações cada. | Chrome headless em SwiftShader. O ensaio acionou as mecânicas, pausa, exportação, reinício com confirmação, redimensionamento e recarga sem rede após cache. |
| Suíte funcional de Kintsugi | Passou pelas interações de bancada, persistência, exportação, perfis de qualidade e fallback WebGL. A suíte terminou com falha na asserção imediata de `resume`. | Três repetições isoladas receberam o evento ao aguardá-lo, incluindo uma em que a primeira leitura ainda não o via. |
| Arte, áudio e desempenho | Revisão estática e evidências selecionadas. | FPS, GPU, escuta e hardware físico requerem ensaio próprio. |

Sem média global de qualidade. A cobertura de abertura e das regras tem confiança alta. A avaliação de conforto, diversidade de fases e realismo varia conforme a análise de cada jogo.

## 04 — Design de fases

- **Percursos e exploração**. Começar com um marco e uma ação demonstrada. Na Trilha, aprender a sequência antes de propor uma própria. No Navegador, aprender vento, vela e âncora antes de ampliar o percurso.
- **Ateliês e simulação**. Introduzir uma variável de cada vez e mostrar o efeito no objeto. Na Sopraria, agir sobre o perfil e verificar o resultado. Na Galeria, mover o fulcro e revisar a inclinação. Na Máquina, usar duas tentativas comparáveis.
- **Contextos reflexivos e sensoriais**. Usar casos e frases fictícios como opções iniciais. A pessoa pode organizar, rever, silenciar, pausar e sair. A Agência beneficia-se de uma lista navegável de evidências. No Farol, o objetivo pode ser identificado por descrição, com movimento reduzido disponível.

## 05 — UI, UX e direção de arte

A primeira ação de cada experiência deve ser visível e ter retorno imediato. Preserve exploração livre e ofereça saída do percurso guiado. Em retrato, deixe ferramenta, feedback e ação no mesmo painel rolável sem ocluir todo o canvas. No desktop, use o espaço lateral para leitura e comparação. Em menus modais, gerencie foco, Escape e retorno ao acionador. Verifique toque simples, pinça e arraste sem acionamentos acidentais.

Antes de aumentar a densidade gráfica, use câmera e contraste para mostrar o que mudou. A trilha e seu ponto seguro precisam de marcos distinguíveis. Na Agência, a superfície legível do quadro determina a iluminação. No Pavilhão, preserve a família de tecidos e o detalhe já produzido e priorize contraste na seleção.

## 06 — Física, gráficos e áudio

- A Galeria já calcula torque e inclinação em `src/game/rules.ts`. Use seus resultados como retorno observável e preserve as regras de massa e posição. Na Máquina, reutilize o movimento atual da esfera e valide os receptores A e B. Em Areias, preserve erosão voluntária e o estado local de umidade.
- O Pavilhão já tem uma revisão visual e física recente. Compare sombras, tecidos e pós-processamento com uma cena fixa entre perfis. Comece por enquadramento, contraste e estabilidade da seleção antes de criar novos objetos ou materiais.
- Preserve ativação explícita de áudio, silêncio durante a pausa e equivalentes visuais para sinal, frase e ação. Conteúdo pessoal deve ter gravação e exportação voluntárias. As experiências não devem atribuir escore clínico às escolhas.

## 07 — Manifesto de recursos para os pilotos

| Piloto | Reaproveitar | Incremento proposto |
| --- | --- | --- |
| Máquina | Trilhos, esfera, agulha, receptores e regras | Marcadores A/B legíveis por forma e texto, trilho ativo e câmera comparativa. |
| Agência | Cartões, links, quadro de evidências e caso fictício | Foco visível, alternativa em lista, marcador por tipo e revisão sem oclusão no retrato. |
| Pavilhão | Pavilhão existente, tecidos, anéis, vento e perfis | Indicador de seleção, enquadramento de comparação e calibração leve dos efeitos por perfil. |

Registrar proveniência, licença, função, custo e escala quando algum asset for acrescentado. Para texturas e geometria já procedurais, manter os geradores existentes como base.

## 08 — Mobile, acessibilidade e desempenho

Matriz inicial com 360 × 640, 390 × 844, 844 × 390 e 1366 × 768. Complete o loop usando teclado e toque, alterne orientação com a atividade em andamento, e verifique movimento reduzido, rolagem dos painéis, foco, saída e recuperação gráfica. Em dispositivos físicos, incluir um Android e um iPhone disponíveis.

Para medir renderização, fixar câmera e cena e coletar 30 s após aquecer por 5 s. Registrar hardware, navegador, resolução, DPR, perfil, tempo até interação e tempo de quadro p95. Metas propostas para os pilotos: p95 até 33,3 ms no perfil leve em celular, até 20 ms no desktop-alvo. Relacionar cada efeito adicionado ao custo observado.

## 09 — Ordem de implementação

1. **Base · 2–4 dias.** Reproduzir a primeira ação por jogo, estabilizar fontes na Trilha e criar comando reproduzível para as suítes. Saída com baseline capturada e catálogo conferido.
2. **Pilotos · 1–2 semanas.** Revisar em paralelo de planejamento a leitura da Máquina, o teclado e a privacidade da Agência e o equilíbrio visual do Pavilhão. Cada piloto deve ter um percurso completo verificado e capturas antes/depois.
3. **Propagação por família · lotes de 3–5 jogos.** Reusar apenas controles e testes que funcionaram em mais de um piloto. Aplicar as propostas individuais da triagem e validar cada entrega antes de seguir.
4. **Integração · 2–4 dias.** Validar fallback, launcher, saída repetida, dispositivos físicos, orçamento de renderização e a documentação final. As faixas são estimativas para uma pessoa e dependem da evidência obtida nos pilotos.

## 10 — Aceitação e verificação

- Abrir por rota direta e cartão do launcher, interagir, pausar, retomar e voltar ao catálogo. Verificar a imagem e os controles. Registrar erros de script, HTTP e rede separadamente.
- Conferir WebGL indisponível quando houver fallback e documentar o que ele permite fazer. Repetir a abertura com conexão externa bloqueada e testar recarga offline separadamente se houver cache.
- Executar `npm test` na pasta de cada jogo. Testar as mudanças de cena e estado dos três pilotos pelos seus prompts. A suíte de navegador é complementada por revisão de imagens com mesma câmera e ação.
- Consultar [abertura por rota](Evidência%20de%20abertura.json) e [resultados de regras](Evidência%20de%20testes%20de%20regras.json). Os testes de abertura usaram os builds já existentes, sem recompilar.
- As evidências de [fluxos selecionados](Evidência%20de%20fluxos%20selecionados.json) vêm da suíte existente do Pavilhão, executada para 09, 10 e 12 com a saída redirecionada para um diretório temporário. A revisão visual usou as capturas de [vento no Pavilhão](Capturas/Pavilhão%20-%20vento%20em%20retrato.png), [fatos na Agência](Capturas/Agência%20-%20fatos%20em%20retrato.png) e [esfera na Máquina](Capturas/Máquina%20-%20teste%20da%20esfera.png).

## 11 — Implementação

O [prompt mestre da coleção](PROMPT_MESTRE_EXPRESSAO.md) cobre as mudanças transversais e a ordem dos pilotos. O [índice](Índice%20de%20jogos.md) abre os 17 relatórios e seus prompts individuais.
