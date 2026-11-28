# S3D-071 — Areias do Impermanente

## Evidência e cobertura

Pasta examinada **Jogos/3 - Expressao e Desenvolvimento/18-areias-do-impermanente/**. `tests/browser.mjs` contempla sulco, umidade e erosão inicialmente desativada. `src/game/rules.ts` e `src/scene/experience.ts` estão separados.

Abertura sem ocorrências registradas em 1366 × 768 e 390 × 844. Testes de regras: 5 aprovados.


## Proposta · P2

**Percurso sugerido.** Traçar sulco → acrescentar pedra e aplicar umidade local → comparar → optar pela transformação ou preservar o desenho.

**Ambiente e recursos.** Luz lateral para relevo, cor e textura distintas para areia úmida, câmera próxima à ferramenta com alternativa de vista superior.

**Arquivos para começar.** `src/game/rules.ts`, `src/scene/experience.ts` e `src/ui/interface.ts`. As propostas dependem da reprodução do fluxo e preservam a mecânica original e o modo livre aplicável. Revisão em hardware físico pendente.

**Aceitação.** Controles produzem sulcos e umidade local. A erosão permanece desligada por padrão e o usuário pode desfazer a alteração da área.

[Prompt mestre de implementação](PROMPT_MESTRE_IMPLEMENTACAO.md)
