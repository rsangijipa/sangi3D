# S3D-069 — Vale dos Balões Passageiros

## Evidência e cobertura

Pasta examinada **Jogos/3 - Expressao e Desenvolvimento/16-vale-dos-baloes-passageiros/**. `tests/browser.mjs` verifica texto fictício e caminhar sem remover entidades. O README apresenta associação voluntária de palavras.

Abertura sem ocorrências registradas em 1366 × 768 e 390 × 844. Testes de regras: 5 aprovados.


## Proposta · P1 privacidade, P2 ambiente

**Percurso sugerido.** Observar balões → escolher texto fictício ou pular → caminhar mantendo balões → contemplar ou encerrar.

**Ambiente e recursos.** Aumentar leitura dos balões em profundidade e manter a trilha visível. Oferecer velocidade reduzida e rótulo legível fora do movimento.

**Arquivos para começar.** `src/game/content.ts`, `src/game/state.ts` e `src/scene/experience.ts`. As propostas dependem da reprodução do fluxo e preservam a mecânica original e o modo livre aplicável. Revisão em hardware físico pendente.

**Aceitação.** A atividade avança sem digitar. Os balões permanecem presentes e qualquer texto opcional tem saída e descarte explícitos.

[Prompt mestre de implementação](PROMPT_MESTRE_IMPLEMENTACAO.md)
