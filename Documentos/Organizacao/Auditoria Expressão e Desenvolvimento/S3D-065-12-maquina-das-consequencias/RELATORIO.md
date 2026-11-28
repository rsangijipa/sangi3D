# S3D-065 — Máquina das Consequências

## Evidência e cobertura

Pasta examinada **Jogos/3 - Expressao e Desenvolvimento/12-maquina-das-consequencias/**. `tests/browser.mjs` espera resultado 0/1 em duas rotas e identifica Rapier. `src/main.ts` monta a cena em `Stage` e sinaliza a revisão.

Abertura sem ocorrências registradas em 1366 × 768 e 390 × 844. Testes de regras: 5 aprovados.

**Verificações funcionais executadas.** WebGL2 inicializado · Rapier: chegada A, reset e chegada B · pausa congela simulação · exportação JSON voluntária · reinício exige confirmação · 1920×1080, 1280×720, 390×844, 360×640, tablet e paisagem · reload offline com cache local.

## Proposta · P1 teste causal, P2 arte

**Percurso sugerido.** Prever rota A → liberar e observar a chegada → trocar a bifurcação → testar B → confrontar as duas tentativas.

**Ambiente e recursos.** Iluminar trilhos e receptores com contraste, traço discreto da rota e câmera que mantém ambos visíveis. Legendar A/B além das cores.

**Arquivos para começar.** `src/scene/experience.ts`, `src/game/rules.ts` e `tests/browser.mjs`. As propostas dependem da reprodução do fluxo e preservam a mecânica original e o modo livre aplicável. Revisão em hardware físico pendente.

**Aceitação.** A previsão persiste até a chegada, A e B funcionam em tentativas independentes e a pausa congela a esfera. Em alternativa visual, os resultados permanecem observáveis.

[Prompt mestre de implementação](PROMPT_MESTRE_IMPLEMENTACAO.md)
