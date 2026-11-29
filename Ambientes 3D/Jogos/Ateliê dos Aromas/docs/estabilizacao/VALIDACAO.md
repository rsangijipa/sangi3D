# Validação final — estabilização do Ateliê dos Aromas

Data editorial: 29/11/2026, America/Manaus. Ambiente: Windows, Node 26.5.0, Chrome 158.0.8127.37 headless. Dados dos testes são sintéticos e os contextos de navegador são isolados do perfil do usuário.

## Resultados

| Verificação | Resultado real |
| --- | --- |
| `npm run release` na área isolada | Aprovado antes da integração: 167 testes e build/typecheck |
| `node tools/verify-stabilization.mjs` na área isolada | **24/24 aprovados**, zero pageerrors na rodada final |
| Integração de fontes | 35 arquivos novos/alterados integrados; comparação prévia com snapshot local, HEAD e ancestral comum, sem conflitos |
| Remoção da área temporária | Concluída, com validação do caminho e ausência de links. Não foi removida uma cópia oficial do jogo |
| `npm run release` no projeto principal | **169/169 testes**, dez arquivos de teste, typecheck e build aprovados; inclui duas regressões acrescentadas para o hash offline |
| `node tools/verify-stabilization.mjs --only=production-offline` no principal | Aprovado após a correção do hash: build offline em rota aninhada, cache alheio preservado e debug ausente |
| Repetição de build | `sw.js` idêntico após duas compilações; SHA-256 `284297b1297cd86cb361603c7fcb167147dd8551116f654d2b6e83f41f19820d` |
| `node Sistema/scripts/generate-catalog.mjs` | Catálogo oficial atualizado com 177 entradas existentes no momento da integração |
| `node Sistema/scripts/verify-catalog.mjs` | **Zero erros e zero avisos**, 177 entradas, zero arquivos ausentes |
| `node Sistema/scripts/smoke-test.mjs` | **177/177 rotas válidas**, APIs `/api/apps` e `/api/apps.json` com HTTP 200 |

As fontes de runtime e os artefatos compilados, exceto a revisão intencional do worker, correspondem byte a byte ao candidato submetido aos 24 testes funcionais. Depois da integração foram alterados apenas o gerador de revisão offline, suas duas regressões e o nome do arquivo de saída das execuções focadas do runner. O corpo do worker e a lista de precache correspondem ao template e aos artefatos testados. O novo worker recebeu ensaio offline específico no principal. [integracao.json](integracao.json) registra os hashes e essas exceções.

## Correções encontradas durante QA

- O modelo de balanceamento passou a incluir secagem úmida e detectou paciência insuficiente na fase 43. O parâmetro da fase e seu gerador foram ajustados; a exigência do teste foi mantida.
- A advertência de armazenamento bloqueado era substituída por uma mensagem temporária em cada render. O status passou a refletir a indisponibilidade real. Se uma fonte não puder ser consultada e não houver cópia íntegra, o jogo não sobrescreve registros desconhecidos com um progresso novo.
- Retomar uma inspeção após reload revelou uma confusão entre “pausado” e “turno encerrado”. As condições foram separadas, e a inspeção retoma a contagem, sem reiniciar a observação.
- A migração de timestamps de plantas antigas passou a usar o instante salvo, evitando crescimento offline na primeira migração.
- Builds com os mesmos artefatos podiam produzir revisões de cache distintas pela ordem de inserção do bundle. O gerador agora ordena os nomes antes de calcular o hash; testes verificam ordem e mudança de conteúdo.

As falhas intermediárias foram corrigidas antes do resultado acima. A bateria completa final está em [qa-navegador.json](qa-navegador.json), e o ensaio adicional do worker em [qa-production-offline.json](qa-production-offline.json).

## Catálogo e alterações concorrentes

O repositório avançou durante o trabalho. Os arquivos oficiais do jogo foram comparados com `f76f39a7ec4b6fb40f2d90cfa69002aabbaf1a4d` e com o HEAD/ancestral comum antes de copiar. O HEAD no momento da integração era `211d714a80b3b8f7fc9783f1f075d7ad17d5232a`. Não houve sobrescrita de código de outros jogos, reset, clean, commit ou push executado por esta tarefa.

A cópia temporária própria tinha sido incluída em snapshots concorrentes do repositório; sua remoção pode aparecer como exclusão de arquivos sob `.work-stabilizacao/`. Ela contém apenas a área isolada criada para este trabalho; o código final está no caminho oficial.

A primeira validação global encontrou uma entrada adicionada em paralelo, `7-cenas-3d-24-praia-de-rio-selfie`, sem capa. Foi feita uma captura real da própria cena, usando seu modo `capture`, após `__scene3dReady`, e a imagem foi inspecionada. A captura foi adicionada a `Sistema/launcher/capas/7-cenas-3d-24-praia-de-rio-selfie.png`; o código dessa cena não foi alterado. Após regenerar o catálogo, a verificação terminou com zero erros. A cópia de evidência está em [capa-praia-de-rio.png](capa-praia-de-rio.png).

O Ateliê mantém ID `ateli-dos-aromas` e URL `/Jogos/Ateli%C3%AA%20dos%20Aromas/dist/index.html`. Nenhuma variante paralela do jogo foi criada. O aumento de 169 para 177 entradas em relação à auditoria anterior reflete as adições concorrentes da plataforma, não oito jogos criados nesta tarefa.

## Revisão e limites

Revisão individual, usando os eixos da skill Code Review and Quality:

- Correção: regressões de save, reservas, expiração, pausa, inspeção e liquidação; falhas reproduzidas foram corrigidas.
- Legibilidade/arquitetura: schema, inventário, tempo, foco e recuperação têm módulos pequenos; preservado o restante da arquitetura e a versão da engine.
- Entrada/saída: dados carregados são validados, exportação usa texto/JSON, saves inválidos são preservados e não há envio externo ou dependência nova de produção.
- Performance: não foram feitas otimizações gráficas sem causalidade identificada. A pausa suspende simulação/áudio e o descarte dos nós transitórios foi tratado. As medições headless e suas limitações constam no relatório.
- Verificação: fontes e artefatos comparados por SHA-256, testes/build no principal e scripts oficiais da plataforma concluídos.

Não houve revisão por outro agente nem certificação de produção. Metas de desempenho, aparelhos físicos, escuta e leitor de tela continuam pendentes, conforme [IMPLEMENTACAO.md](IMPLEMENTACAO.md). O CLI `game-dev` não está instalado; não houve instalação, uso de provedor pago ou captura pelo pipeline desse CLI.
