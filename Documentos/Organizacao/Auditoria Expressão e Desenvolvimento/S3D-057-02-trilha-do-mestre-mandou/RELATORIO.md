# S3D-057 — Trilha do Mestre Mandou

## Evidência e cobertura

Pasta examinada **Jogos/3 - Expressao e Desenvolvimento/02-trilha-do-mestre-mandou/**. `src/game/content.ts` define `TARGETS_CATALOG` e `DEFAULT_TRAIL_SEQUENCE`. A interface inicial mostra Repetir e Minha vez de propor.

Abriu nas duas larguras com bloqueio de fontes externas. Testes de regras: 4 aprovados.


## Proposta · P1 fontes, P2 percurso

**Percurso sugerido.** Começar junto ao sino → demonstrar dois marcos com instrução repetível → montar uma sequência própria → voltar ao Ponto Seguro.

**Ambiente e recursos.** Reforçar trilha, contraste da ponte e silhuetas dos marcos. Dar equivalentes visuais ao sino e ao tambor.

**Arquivos para começar.** `src/game/content.ts`, `src/ui/hud.ts` e `index.html`. As propostas dependem da reprodução do fluxo e preservam a mecânica original e o modo livre aplicável. Revisão em hardware físico pendente.

**Aceitação.** Depois de seguir dois marcos, trocar para Minha vez de propor, confirmar ordem e retornar ao Ponto Seguro com progresso preservado. Testar fonte local ou fallback no retrato sem rede.

[Prompt mestre de implementação](PROMPT_MESTRE_IMPLEMENTACAO.md)
