# S3D-066 — Central dos Planos Alternativos

## Evidência e cobertura

Pasta examinada **Jogos/3 - Expressao e Desenvolvimento/13-central-dos-planos-alternativos/**. `tests/browser.mjs` reúne bloqueio anunciado, troca de agulha e verificação de avanço. O README descreve uma maquete ferroviária.

Abertura sem ocorrências registradas em 1366 × 768 e 390 × 844. Testes de regras: 5 aprovados.


## Proposta · P2

**Percurso sugerido.** Traçar rota simples → apresentar bloqueio anunciado → comparar desvios → iniciar outra viagem livre.

**Ambiente e recursos.** Sinalização por forma, cor e texto. Câmera de mapa e câmera de maquete usam os mesmos marcos de rota.

**Arquivos para começar.** `src/scene/experience.ts`, `src/game/rules.ts` e `src/ui/interface.ts`. As propostas dependem da reprodução do fluxo e preservam a mecânica original e o modo livre aplicável. Revisão em hardware físico pendente.

**Aceitação.** Trecho bloqueado impede partida e informa o motivo. Escolher desvio válido muda o caminho, e o trem retoma viagem pelo novo trecho.

[Prompt mestre de implementação](PROMPT_MESTRE_IMPLEMENTACAO.md)
