# S3D-060 — Sala das Cadeiras Possíveis

## Evidência e cobertura

Pasta examinada **Jogos/3 - Expressao e Desenvolvimento/07-sala-das-cadeiras-possiveis/**. `README.md` descreve câmera a partir de cadeiras. A suíte `tests/browser.mjs` seleciona a ferramenta `organize` e contém asserções de adicionar/desfazer/refazer.

Abertura sem ocorrências registradas em 1366 × 768 e 390 × 844. Testes de regras: 5 aprovados.


## Proposta · P2

**Percurso sugerido.** Escolher um assento → modificar uma distância → trocar ponto de vista → alternar entre duas disposições.

**Ambiente e recursos.** Usar tapete e mobiliário para evidenciar escala e circulação. Exibir pegadas da câmera sem sobrepor a cadeira selecionada.

**Arquivos para começar.** `src/scene/experience.ts` e `src/ui/interface.ts`. As propostas dependem da reprodução do fluxo e preservam a mecânica original e o modo livre aplicável. Revisão em hardware físico pendente.

**Aceitação.** Com teclado e toque, reposicionar cadeira preserva passagem e a vista pode voltar ao assento de origem. Desfazer restaura a disposição.

[Prompt mestre de implementação](PROMPT_MESTRE_IMPLEMENTACAO.md)
