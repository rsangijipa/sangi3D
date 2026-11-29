# Estabilização do Ateliê dos Aromas

Rodada de 29/11/2026, em resposta ao prompt de implementação anexado. O trabalho preserva Three.js 0.160.0, Rapier, os quatro locais, as sete etapas, os dados e a integração do catálogo. Não houve migração de engine, serviço externo, produção de novos assets, deploy ou push.

## Comportamentos alterados

| Achado | Resultado implementado |
| --- | --- |
| ARO-QA-01 | Validação antes de escolher o save mais recente; candidato inválido não mascara uma cópia íntegra. Registros malformados são preservados e exportáveis. Se não houver cópia íntegra, uma tela de recuperação precede a inicialização e exige escolha explícita para começar novamente. Configurações inválidas usam valores seguros. |
| ARO-QA-02 | Lotes registram quantidades pagas/gratuitas. O estorno usa a origem da dose, inclusive após troca de modo, estacionamento e reload. Não é possível converter material gratuito em estoque pago. |
| ARO-QA-03 | Dosagem e trabalho restauram foco pela identidade do controle. Mudanças de etapa/rota acionadas dentro do painel focam o título. Botões de retirar nomeiam o ingrediente. |
| ARO-QA-04 | Alto contraste mantém texto escuro na ação principal dourada; combinação de cores aproximadamente 7,83:1, em vez dos 1,97:1 anteriores. |
| ARO-QA-05 | Expiração desvincula os lotes do pedido e os preserva como avulsos, selecionados ou estacionados. A regra também se aplica à virada do dia da Loja. |
| ARO-QA-06 | Estoque em unidades virtuais, com tabela de equivalências por ingrediente e versão explícita. A primeira versão mantém todas as quantidades, fórmulas e preços históricos. |
| ARO-QA-07 | Relógio de sessão persistente, independente de alterações do relógio civil. Botão Pausar/tecla K; cultivo, pedidos, cura e inspeção param em segundo plano. A escolha de pausa sobrevive ao reload. |
| ARO-QA-08 | Um contexto Web Audio com ganho geral e ganhos de ambiente, ferramentas e interface. Volume zero, ASMR, mute e pausa seguem o mesmo caminho. Narração respeita o volume e é cancelada ao silenciar. |
| ARO-QA-09 | Novas práticas registram módulo, receita, qualidade e dia no diário. Certificações anteriores são mantidas e a prática não repete a recompensa do questionário. |
| ARO-QA-10 | Desafio úmido declara cura ×1,25 e varal ×1,15. A duração da cura fica no lote e a previsão da ficha considera a fase. A paciência da fase 43 foi aumentada após o teste de balanceamento detectar insuficiência. |
| ARO-QA-11 | P3 opcional: personagens GLB, rig e novas artes não foram incluídos. Não são necessários para as correções desta rodada; origem/licença e adequação visual continuam pendentes. |
| ARO-QA-12 | Puxador móvel com 44 CSS px e painel/estoque posicionados a partir da altura real do cabeçalho. |
| ARO-QA-13 | Ferramenta reproduzível de profiling e duas coletas locais headless de 120 s, após cinco segundos de aquecimento. Não houve otimização gráfica especulativa nem certificação em hardware móvel. |

Na validação após a integração, a revisão do precache também foi tornada determinística: o gerador ordena os nomes dos artefatos antes de calcular o hash. Duas regressões verificam independência da ordem e invalidação por conteúdo. O corpo do worker e seus recursos permanecem os mesmos.

## Contratos e migrações

`SaveSchema.ts` valida o estado carregado e migra para schema 2. São examinados dosagem, estoque, lotes e IDs, quantidades finitas, versões, pedidos, tarefas, campanha, backup da oficina livre, coleção, Escola, equipamentos e resultados. `SaveStore.ts` escolhe a cópia íntegra mais recente e preserva o material inválido no arquivo de recuperação local ou no IndexedDB; a exportação usa JSON e não envia dados à rede. Se não for possível consultar um armazenamento e não houver cópia íntegra, a sessão permanece temporária e não substitui registros que não puderam ser lidos. A interface informa essa limitação.

O estoque versão 1 usa **u.v.**: uma marca de medida da ficha, seja em `g` ou `col.`, consome uma unidade virtual por ingrediente. É uma equivalência explícita do jogo, escolhida para conservar exatamente capacidade de produção e custos de saves antigos. Não representa uma densidade nem uma conversão física entre gramas e colheres. Futuras equivalências diferentes exigem nova versão e migração, sem alterar silenciosamente essa tabela.

Uma reserva guarda as parcelas paga/gratuita; a retirada consome primeiro a parcela gratuita e só estorna a parcela efetivamente paga. As reservas acompanham o lote e o backup da Campanha. Em lotes livres antigos sem proveniência, as doses permanecem utilizáveis; uma mensagem informa que a retirada histórica não credita estoque pago. Essa decisão conservadora evita inventar a origem de material antigo.

O relógio persistido usa a coordenada de tempo da sessão e não aplica avanço offline. Timestamps antigos são interpretados em relação ao instante do último save; prazos não consomem o intervalo em que o jogo ficou fechado. O contador, a cura e a inspeção usam a mesma base. `P` continua recolhendo o painel; `K` controla a pausa. A documentação de execução está no README.

## Testes e evidências

Os testes de regressão ficam em `tests/stabilization.test.ts`; o modelo de balanceamento também considera as novas condições de secagem. O runner `tools/verify-stabilization.mjs` usa Chrome instalado e Playwright já disponível no ambiente, em contextos novos, sem acessar o perfil pessoal. Grava passos aprovados/falhos, erros e capturas em [qa-navegador.json](qa-navegador.json).

Cobertura do runner: teclado repetido e foco de rota, segurar/soltar dosagem, origem de materiais, lotes expirados, produção de cone com cura/observação naturais, pausa/reload/alteração do relógio civil, inspeção retomada sem reiniciar a contagem, Vareta/Bolinha com estado inicial preparado, liquidação de presente/composto/atacado, práticas, recuperação e escolha entre cópias, armazenamento bloqueado, oito viewports, toque emulado, texto grande/contraste, perda de WebGL e build offline em caminho aninhado.

Os lotes de encomendas e os formatos alternativos usam fixtures declaradas; não são uma campanha integral jogada. Apenas o ciclo principal de cone usa a duração natural de cura e observação nessa bateria. Toque emulado e capturas não provam ergonomia, áudio ouvido ou desempenho em celular físico.

Resultado final: **169 testes unitários aprovados, build/typecheck aprovados, 24 verificações funcionais no navegador e um ensaio adicional do worker offline aprovados; catálogo com zero erros/avisos e 177/177 rotas no smoke test**. Detalhes em [VALIDACAO.md](VALIDACAO.md). A validação do catálogo/smoke não substitui playtest de cada experiência da plataforma.

## Desempenho medido e seus limites

Coletas sequenciais em Vite de desenvolvimento, Chrome headless 158.0.8127.37 em Windows, viewport 1366×768, DPR 1, perfil Médio, resolução adaptativa desligada, seed 529, três clientes, dois lotes em cura e um em queima. O navegador reportou ANGLE/Intel UHD Graphics por Direct3D11. Houve 120 s de coleta após cinco de aquecimento em cada execução. São ensaios de uma iteração anterior aos últimos ajustes de recuperação/retomada; não foi registrado um hash integral dessa iteração. Nenhuma alteração gráfica ocorreu depois. Esses números são diagnósticos de desenvolvimento, não um benchmark certificado do build final.

| Métrica | Base anterior | Candidato |
| --- | --- | --- |
| Amostras | 1.090 | 3.180 |
| Intervalo entre quadros renderizados, p50 | 108,4 ms | 41,5 ms |
| Intervalo entre quadros renderizados, p95 | 174,9 ms | 41,8 ms |
| Envio de desenho, CPU p95 | 1,1 ms | 1,1 ms |
| Chamadas WebGL por quadro, p95, incluindo passes de sombra | 72 | 72 |
| Triângulos submetidos, p95, incluindo passes | 36.456 | 36.596 |
| Callback rAF completo, CPU p95 | Não coletado nessa versão do instrumento | 1,5 ms |

Arquivos brutos: [base](performance-baseline-headless.json) e [candidato](performance-candidato-headless.json). O instrumento do candidato passou a registrar também o callback rAF completo; o valor de CPU de desenho não inclui geração procedural nem é tempo de execução na GPU. Não usar memória de heap como memória total de GPU.

**As metas de 16,7 ms em desktop e 33,3 ms em móvel não foram atingidas nesse ensaio headless.** A diferença de cadência entre as duas coletas não foi isolada como efeito de uma mudança específica: a cena/renderizador foram preservados e há variação de agendamento/ambiente. Não é uma alegação de ganho de FPS causado por esta rodada. O próximo diagnóstico deve medir GPU/composição e agendamento em sessão interativa controlada, antes de reduzir efeitos ou reescrever a cena. Não concluir gargalo de CPU a partir do intervalo total de quadros.

O CLI `game-dev` não está instalado. Não foram instalados programas, configuradas credenciais, contratados provedores ou emitidos comprovantes desse CLI. O profiling acima foi realizado com ferramentas locais já disponíveis, não com o pipeline de captura GPU do Game Development Studio.

## Revisão e integração

As mudanças foram desenvolvidas em uma cópia temporária apenas deste jogo. A revisão usa os eixos de correção, legibilidade, arquitetura, entrada/saída de dados e performance da skill Code Review and Quality. A execução foi individual; não houve revisão por agente independente.

Antes da integração, foram comparados hashes locais com o snapshot inicial e blobs do HEAD com o ancestral comum. O repositório avançou em paralelo; o código dos outros jogos foi preservado. O registro de arquivos integrados e revisões está em [integracao.json](integracao.json). A área temporária foi removida após a integração; o resultado está no projeto oficial. A validação global também recebeu uma capa real para uma entrada concorrente sem miniatura, conforme detalhado no registro de validação.

## Pendências explícitas

- Performance em sessão interativa controlada e em Android/iOS físicos; as metas continuam abertas.
- Escuta em hardware, mixagem e conforto, apesar dos testes do grafo de áudio.
- Leitor de tela, zoom real do navegador, teclado virtual, multitouch físico e validação de ergonomia.
- Campanha humana integral, balanceamento por público, sessão prolongada de jogo e concorrência de saves entre janelas.
- Atualização do worker entre duas versões, restauração repetida de contexto e inspeção física controlada a 30/60 FPS.
- Personagens rigados, proveniência dos GLB e expansões P3.

Esta é uma entrega de estabilização com evidências limitadas às condições descritas. Não representa certificação de produção ou conformidade integral de acessibilidade.
