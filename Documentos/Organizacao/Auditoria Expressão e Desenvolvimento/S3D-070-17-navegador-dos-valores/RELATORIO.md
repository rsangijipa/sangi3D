# S3D-070 — Navegador dos Valores

## Evidência e cobertura

Pasta examinada **Jogos/3 - Expressao e Desenvolvimento/17-navegador-dos-valores/**. `tests/browser.mjs` altera vela e leme, mede avanço e verifica estado de velocidade ao ancorar. O README descreve direção e vento.

Abertura sem ocorrências registradas em 1366 × 768 e 390 × 844. Testes de regras: 5 aprovados.


## Proposta · P2

**Percurso sugerido.** Observar vento → ajustar vela e leme → navegar até um marco curto → ancorar, retomar ou explorar livremente.

**Ambiente e recursos.** Sinal de vento no barco e no HUD, marcos costeiros contrastados e horizonte estável. Efeitos da água entram no orçamento de renderização.

**Arquivos para começar.** `src/scene/experience.ts` e `src/game/rules.ts`. As propostas dependem da reprodução do fluxo e preservam a mecânica original e o modo livre aplicável. Revisão em hardware físico pendente.

**Aceitação.** Mesmo vento e comandos produzem resposta consistente. Ancorar zera a velocidade, e o horizonte permanece visível em ambos os formatos.

[Prompt mestre de implementação](PROMPT_MESTRE_IMPLEMENTACAO.md)
