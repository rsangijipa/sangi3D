# Ateliê dos Aromas 2.0

## 00 — Resumo executivo

A primeira entrega do 2.0 reforça o caminho que diferencia o jogo: cultivar, pesar, transformar, observar o lote e entregá-lo. A maior oportunidade é fazer cada estação transmitir uma decisão compreensível, com efeitos que apareçam no produto e no pedido seguinte.

O código já continha a oficina, a estufa, 50 fases, quatro modos abertos, 40 receitas e 15 módulos da Escola. A entrega atual corrige perdas de progresso e duplicidades de pagamento, melhora a leitura da bancada e acrescenta inspeção virtual temporizada, embalagem de presentes, atacado de dois lotes e uma fase de Correria. A bancada opera em vista superior contextual e a Oficina, a Horta e o Mercado têm cenários próprios. Escola, Receitas, Coleção e Almanaque têm páginas independentes, com 40 ilustrações de receita e arte derivada de cada lote salvo. A etapa seguinte continua a exigir personagens rigados, expansão do comércio e balanceamento jogado.

## 01 — Inventário técnico

| Área | Implementação atual |
| --- | --- |
| Entrada e distribuição | `index.html`, `src/main.js`, Vite 5.4.21, build em `dist/`, entrada `ateli-dos-aromas` no launcher |
| Cena | Quatro locais procedurais, câmera superior ortográfica com enquadramento por estação, Three.js 0.160.0, fallback Canvas, materiais e texturas procedurais |
| Física | Rapier para corpos e bancadas, partículas granulares próprias, navegação do avatar por grade e A*, ferramentas acionadas por plano de interação |
| Produção | Dosagem, moagem, peneiração, mistura, modelagem, cura e teste, com lotes paralelos e coleção |
| Conteúdo | 50 fases em 10 capítulos, 40 receitas, 15 módulos de Escola, 8 aulas legadas, 10 itens de equipamento declarados, 12 nomes de clientes e 10 suportes |
| Modos | Loja infinita, Criativo, Contemplativo, Laboratório, Campanha e Escola |
| Persistência e áudio | IndexedDB com espelho em localStorage, worker de cache offline, Web Audio sintetizado e ASMR |
| Referências visuais | Dez PNG em `src/character/`, cerca de 18,7 MB de referências locais. Personagens jogáveis ainda são procedurais |

Escopo da inspeção: fonte Vite, dados, testes, build e entrada do launcher. O HTML histórico em `legacy/` serviu de inventário. A auditoria considera as estações e modos como partes do mesmo jogo.

## 02 — Achados e decisões

| ID | Evidência e impacto | Situação e validação |
| --- | --- | --- |
| ARO-01 · P0 · Save | `SaveStore.ts` favorecia o IndexedDB mesmo quando o espelho guardava uma ação mais recente. O navegador perdeu uma semeadura ao recarregar imediatamente. | Corrigido. A leitura escolhe a gravação mais recente e a reprodução passou após a mudança. |
| ARO-02 · P0 · Tarefas | `garden.js`, `Greenhouse.ts`, `LessonManager.ts` e `LevelManager.ts` compartilhavam tarefas com callbacks efêmeros. Trocar de sessão ou recarregar podia deixar canteiros ou bandejas bloqueados. | Corrigido. Tarefas de cultivo têm descritores serializáveis, a Escola tem fila própria e a campanha restaura a fila da Loja. A migração libera reservas antigas órfãs. |
| ARO-03 · P1 · Fase e pedidos | `production.js` aceitava mutações após o término e pagava itens reprovados de pedidos compostos. `LevelManager.ts` tratava atacado como bônus de valor e paciência. | Oficina bloqueada ao encerrar a fase. Compostos e atacado liquidam uma vez quando todos os itens atendem ao pedido. Atacado novo exige dois lotes. Entregas e pagamento foram conferidos com estado de teste no navegador. |
| ARO-04 · P1 · Mercado | `ui/render.js` misturava a venda de ervas plantáveis com a de insumos externos. | O Mercado fornece bases, resinas, especiarias secas e suprimentos. Ervas plantáveis vêm da Horta. Oficina recebe, seca, mói e armazena. A origem ainda precisa de rastreamento por lote para objetivos mais específicos. |
| ARO-05 · P2 · Produção | `production.js` e `MaterialFX.ts` tinham hidratação genérica e conclusão imediata após ativar a brasa. | Faixa de hidratação por mistura, qualidade de mistura e forma, seis segundos de observação virtual, inspeção com causas e embalagem em estoque para presentes. Teste de navegador usou um lote pré-posicionado e tempo de observação real. |
| ARO-06 · P1 · Interação | Dez abas para nove atalhos. O painel era substituído durante a interação. Em paisagem emulada, ferramentas e painel se sobrepunham. | Atalho `0`, proteção de interação durante atualização periódica e cancelamento de gestos. O dia foi para o cabeçalho e os pedidos para a barra inferior, com cronômetros atualizados sem trocar o botão. A navegação foi agrupada em produção, acervo e Ajustes. A próxima melhoria é atualizar os medidores da horta em seus próprios elementos. |
| ARO-07 · P2 · Renderização | `threeRenderer.js` descartava e recriava geometrias a cada quadro. As texturas e a iluminação já forneciam uma base coerente para o estilo. | Reuso de malhas e buffers, ajustes de luz, bloom sob demanda e menos efeitos com movimento reduzido. Geometria procedural ainda produz coordenadas por quadro. Benefício em FPS requer medição. |
| ARO-08 · P1 · Distribuição | O worker original podia remover caches de outros jogos na mesma origem e dependia de completar o primeiro carregamento dos chunks. | Cache por escopo e revisão com manifesto gerado a partir do build. O jogo abriu offline no caminho aninhado do catálogo e preservou um cache de controle. |
| ARO-09 · P2 · Campanha | `data/levels.json` tinha regras de Correria definidas, porém nenhuma fase as ativava. O ritmo das fases era principalmente parametrizado por capítulo. | Correria aplicada na fase 15, atacado com estimativas de tempo, estoque e paciência atualizadas. A bateria matemática verifica as 50 fases. O ritmo de uma campanha completa requer playtest. |
| ARO-10 · P1 · Unidades | `data/recipes.json` alterna partes e gramas. Estoque e dosagem usam um número comum sem uma conversão explícita. | Aberto. Definir unidades de jogo com conversões por ingrediente e dados versionados. Aceitação: transferências conservam quantidade, e um save antigo mantém a capacidade de produzir as receitas antes disponíveis. |
| ARO-11 · P2 · Relógio | Cultivo, Rapier e partículas têm passo fixo. Cura, pedidos de campanha e inspeção usam timestamps. | O avatar passou ao relógio de simulação. Ainda é preciso explicitar o comportamento de pausa, aba em segundo plano e retomada para cada sistema. |
| ARO-12 · P2 · Escola e progressão | `LessonManager.ts` certifica conclusão de módulos por questionário. `LevelManager.ts` ainda carece de validação declarativa de pré-requisitos por estação. | Aberto. Vincular prática ao módulo de origem, preservar certificações antigas e validar estações com os requisitos de cada fase. |
| ARO-13 · P3 · Arte e expansão | `src/character/` guarda os PNG, enquanto `avatar.js` e `Customers.ts` desenham personagens procedurais. | Cenários centrais e ilustrações iniciais implementados. Personagens rigados, feira e expansão comercial permanecem para etapas seguintes. |
| ARO-14 · P2 · Espaço e acervo | A cena compartilhada dificultava localizar equipamentos e os quatro acervos usavam a mesma coluna estreita. | `locations.js` enquadra cada equipamento e troca o cenário de acordo com a atividade. `WorkshopPanels.ts` mostra recursos e estoque da estação. Os quatro acervos ocupam a área central, têm URLs próprias e consultam a mesma progressão do jogo. |

Os achados ARO-01, ARO-05, ARO-06 e ARO-08 têm reprodução em navegador. Os achados ARO-02, ARO-03, ARO-07 e ARO-09 têm evidência estática e regressões automatizadas nas partes alteradas. As propostas ARO-10 a ARO-13 dependem de implementação e validação próprias.

## 03 — Cobertura

| Área | Evidência disponível | Confiança |
| --- | --- | --- |
| Regras, campanha e dados | 128 testes cobrindo lógica, dados, balanceamento, persistência de sessão, produção, malhas e cronômetros. Rotas de presente e atacado executadas com fixtures. | Alta para as regressões cobertas. Média para o balanceamento, que usa tempos estimados. |
| Controles e interface | Chromium em desktop e emulação móvel, troca de abas, gestos, teclado e oficina. | Média. Leitor de tela, Safari e celulares físicos ainda exigem sessão própria. |
| Cena, materiais, animações e VFX | Inspeção da cena WebGL, testes de reuso de malhas, mudança de perfil e fallback forçado. | Média. Sem medição em GPU física ou validação artística com os retratos. |
| Áudio | Revisão dos controles, síntese e modo ASMR. | Média para a estrutura. Mixagem e reprodução em aparelhos não medidas. |
| Estabilidade e distribuição | Reload durante ação de cultivo, build, worker offline e verificação das rotas do launcher. | Alta para os cenários específicos. |
| Segurança de integração | Isolamento do cache conferido no navegador. Revisão de segurança ampla ficou fora do ensaio. | Limitada. |

Uma média numérica exigiria critérios comparáveis e cobertura maior de áudio, acessibilidade e desempenho. A tabela registra a qualidade da evidência disponível.

## 04 — Game design proposto

| Atividade | Próxima melhoria | Aceitação |
| --- | --- | --- |
| Estufa | Substratos e espécies com faixas de umidade distintas. Dar previsão ao jogador e permitir uma rega corretiva. | Uma planta bem cuidada rende mais, e a interface explica o rendimento antes da colheita. |
| Moagem e peneira | Relacionar textura inicial, cobertura dos movimentos e perda de grãos grossos. Permitir reprocessar a fração grossa. | A peneira produz fração fina e retorno ao pilão. O resultado independe do FPS e pode ser obtido pelos botões. |
| Mistura e modelagem | Usar coesão e homogeneidade para diferenciar prensa de cones, rolagem de varetas e acabamento de bolinhas. | Hidratação e trabalho deixam defeitos reconhecíveis no teste. Uma tentativa ruim oferece correção antes de comprometer o lote. |
| Cura e controle de qualidade | Associar posição, ventilação, formato e umidade a um histórico de secagem. Evoluir o relatório com comparação entre tentativas. | Levar dois lotes semelhantes a condições diferentes gera tempos e resultados previsíveis. |
| Embalagem, estoque e balcão | Expandir papel e caixa para etiquetas, kits, estoque de lotes aprovados e retirada parcial de pedidos maiores. | O estoque diminui uma única vez por entrega e rastreia origem, quantidade e qualidade. |
| Escola e laboratório | A aula dá uma prática com requisito observável. O laboratório compara duas misturas e explica por que o resultado variou. | O jogador consegue repetir o experimento com os mesmos parâmetros e consultar as duas fichas depois. |
| Campanha e narrativa | Dar a cada capítulo uma virada concreta, como assumir o primeiro varal, atender o primeiro kit ou organizar a feira. | A campanha ensina a mecânica antes de aplicá-la sob pressão. Clientes recorrentes reagem a entregas anteriores. |
| Contemplativo e Criativo | Separar inspeção livre de metas comerciais e permitir salvar misturas e vistas da oficina. | Cuidar da horta, observar a estação e sair sem comprometer pedidos de outro modo. |

## 05 — UI, UX e arte

- Dar a cada estação um enquadramento com ferramenta, recipiente e material no mesmo campo visual. A vista geral continua acessível por teclado, toque e mouse.
- Trocar listas longas e repetidas por cartão de lote ativo com receita, etapa, próximo passo e motivo de bloqueio. Nos pedidos, mostrar quantidade, embalagem e prazo junto da qualidade pedida.
- Usar verde profundo, latão e papel cru na interface. Madeira e cerâmica quentes na bancada, luz de janela ligeiramente fria na estufa e uma área mais escura ao redor da brasa criam contraste entre estações.
- Projetar retrato com painel recolhível e comandos de estação na área inferior. Em paisagem, preservar controles fora da lateral e testar com zoom de texto e teclado virtual.

## 06 — Física, gráficos e áudio

- Manter Rapier nos objetos rígidos e as partículas nos materiais soltos. Fazer da balança, da hidratação e do rendimento um estado determinístico. Grãos e gotas representam esse estado por amostragem.
- Amarrar o ponto de contato do pilão, o fluxo da jarra e a pressão da prensa à mesma intenção que alimenta a lógica. Registrar qualidade em escalas de 0 a 100 e duração da simulação em segundos. Pontuar casos de referência com entradas idênticas a 30 e 60 FPS.
- Melhorar fumaça com emissão na ponta, turbulência coerente e intensidade proporcional ao estado. Manter leitura por texto, brilho discreto e um perfil econômico para a mesma ação.
- Continuar com áudio por material. Separar ambiente, ferramentas e interface em canais e persistir ASMR. Calibrar pilão e peneira em sequência rápida e validar o balanço entre efeitos, narração e silêncio.

## 07 — Assets e ambientes

| Prioridade | Asset proposto | Direção e aceitação |
| --- | --- | --- |
| P2 | Kit da bancada | Pilão, peneira, jarra, prensa e balança. Usar juntas e pontos de interação nos lugares correspondentes. Visual e interação continuam legíveis fora do plano fechado. |
| P2 | Kit de estufa e varal | Canteiros, solo, bandejas, ventilação e três estágios vegetais visíveis. Reutilizar malhas onde houver repetição e variar folhas e tonalidade antes de aumentar a densidade. |
| P3 | Artesão e assistente GLB | Referenciar os PNG locais de artesão e jardineira. Preparar esqueleto reutilizável, ciclos de caminhada e trabalho e LOD simples. Validar escala frente à bancada e contato das mãos com as ferramentas. |
| P3 | Balcão, embalagem e feira | Papel, caixa, etiquetas, estantes e suportes de exposição. Estreia em um pedido completo de feira, depois testar um fluxo de múltiplas bancadas. |

Requisitos de asset: origem e direitos registrados, escala e pivôs documentados, materiais identificados e arquivos locais no build. As referências de retrato orientam silhueta e figurino. Nenhum GLB foi integrado nesta entrega.

## 08 — Mobile, acessibilidade e performance

Validar cada ação de precisão com alternativa de teclado ou botão, manter rótulos explícitos, tornar a sequência visível pelo DOM e evitar que painéis recolhidos permaneçam na ordem de foco. Ampliar controles de toque para 44 CSS px onde o arranjo permitir e verificar leitura em alto contraste, texto grande e movimento reduzido.

Medir `p50` e `p95` de tempo de quadro, chamadas de desenho e carregamento por 60 segundos nas cenas de oficina, atendimento e cura combinada. Metas iniciais propostas: `p95 ≤ 16,7 ms` em desktop de referência e `p95 ≤ 33,3 ms` em aparelho móvel de referência com perfil econômico. Registrar hardware, navegador, perfil e viewport. O teste atual com SwiftShader confirma o fluxo de renderização.

## 09 — Roadmap

| Ordem | Trabalho | Dependências e saída |
| --- | --- | --- |
| 1 · entregue | Save, sessões, fim de fase, bancada, embalagem, atacado, desempenho estrutural, offline | Testes de regressão e launcher atualizados. |
| 2 · P1 | Unidades, origem, relógio e transações de lote | Migração versionada, política de pausa e ensaio de conservação com saves antigos. |
| 3 · P2 | Refinar estufa, moagem, peneira, cura e feedback | Uma rota completa do plantio à entrega ensina o efeito de cada decisão. Medidores atualizam sem substituir controles. |
| 4 · P2 | Escola, personagens e acabamento visual | Uma prática vinculada ao módulo, um personagem rigado e o kit de bancada aprovados antes de ampliar a série. |
| 5 · P3 | Estoque de produtos, narrativa comercial, feira e campanha | Entrega de grandes pedidos com rastreabilidade, um capítulo de referência jogado por inteiro e então revisão dos 50 níveis. |

As quantidades, faixas de hidratação, duração de observação e custos de embalagem são parâmetros de design desta entrega. Reavaliar com sessões completas antes de travar o balanceamento comercial.

## 10 — Verificação executada

- `npm run release`: sete arquivos de teste, 128 testes aprovados, TypeScript e build Vite concluídos.
- Navegador Chromium com WebGL por software: boot, abas, atalho `0`, rotação, fallback Canvas, mudança de perfil, semeadura após reload, bloqueio de fase terminada, presente e atacado. Presentes e atacado partiram de lotes preparados para o ensaio.
- Viewports de 1366 × 768, 390 × 844 e 844 × 390. Toque emulado em 390 × 844. A sobreposição de 96 × 44 px observada em paisagem no build anterior passou a zero na condição testada.
- Worker de produção testado em HTTP local na URL aninhada do catálogo, sob controle do service worker e com rede desabilitada pelo navegador. O cache de controle de outro app foi preservado.
- O catálogo oficial foi gerado e validado com 169 entradas, zero avisos e zero erros. O smoke test respondeu HTTP 200 nas 169 rotas e nas duas rotas da API do catálogo.
- O arquivo de fases manteve o SHA-256 após regeneração com os mesmos dados. Hardware mobile, avaliação com leitor de tela, qualidade de mixagem e tempos completos de campanha ainda requerem teste. O CLI `game-dev` não estava no PATH. Os assets de referência continuam disponíveis localmente.

## 11 — Próxima implementação

Use `PROMPT_MESTRE_IMPLEMENTACAO.md` junto do projeto oficial para continuar a partir deste build. A prioridade é dar consistência às unidades, ao relógio e à movimentação de materiais antes de expandir o número de ambientes.
