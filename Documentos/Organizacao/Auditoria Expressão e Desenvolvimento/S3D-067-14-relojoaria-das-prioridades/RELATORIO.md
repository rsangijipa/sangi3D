# S3D-067 — Relojoaria das Prioridades

## Evidência e cobertura

Pasta examinada **Jogos/3 - Expressao e Desenvolvimento/14-relojoaria-das-prioridades/**. `tests/browser.mjs` ajusta duração da atividade e observa o relógio virtual. O README descreve um mostrador de 24 horas.

Abertura sem ocorrências registradas em 1366 × 768 e 390 × 844. Testes de regras: 5 aprovados.


## Proposta · P2

**Percurso sugerido.** Posicionar um bloco → ajustar duração e intervalo → comparar dois arranjos → acionar o relógio opcional.

**Ambiente e recursos.** Diferenciar mostrador, blocos e ponteiros por forma e contraste. Expor uma lista dos horários como equivalente à manipulação circular.

**Arquivos para começar.** `src/game/rules.ts`, `src/scene/experience.ts` e `src/ui/interface.ts`. As propostas dependem da reprodução do fluxo e preservam a mecânica original e o modo livre aplicável. Revisão em hardware físico pendente.

**Aceitação.** Editar a duração via teclado e verificar as extremidades do bloco. Sobreposição ou falta de intervalo deve ter retorno legível e reversível.

[Prompt mestre de implementação](PROMPT_MESTRE_IMPLEMENTACAO.md)
