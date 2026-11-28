# S3D-063 — Agência de Investigação dos Pensamentos

## Evidência e cobertura

Pasta examinada **Jogos/3 - Expressao e Desenvolvimento/10-agencia-de-investigacao-dos-pensamentos/**. `src/game/content.ts` organiza um caso fictício. `tests/browser.mjs` contém classificação como Fato e criação de ligação no painel.

Abertura sem ocorrências registradas em 1366 × 768 e 390 × 844. Testes de regras: 5 aprovados.

**Verificações funcionais executadas.** WebGL2 inicializado · classificação e grafo de conexões · pausa congela simulação · exportação JSON voluntária · reinício exige confirmação · 1920×1080, 1280×720, 390×844, 360×640, tablet e paisagem · reload offline com cache local.

## Proposta · P1 UX, P2 ambiente

**Percurso sugerido.** Abrir um caso fictício → classificar observação, interpretação e lacuna → ligar duas hipóteses → rever sem pontuação.

**Ambiente e recursos.** Quadro de evidências com etiquetas e símbolos, foco no cartão atual e alternativas ao arraste. Móveis e luz devem apoiar a leitura.

**Arquivos para começar.** `src/game/content.ts`, `src/scene/experience.ts` e `src/ui/interface.ts`. As propostas dependem da reprodução do fluxo e preservam a mecânica original e o modo livre aplicável. Revisão em hardware físico pendente.

**Aceitação.** Classificar e conectar por teclado e toque, desfazer, reorganizar e fechar a revisão sem exigir texto pessoal nem penalizar hipóteses alternativas.

[Prompt mestre de implementação](PROMPT_MESTRE_IMPLEMENTACAO.md)
