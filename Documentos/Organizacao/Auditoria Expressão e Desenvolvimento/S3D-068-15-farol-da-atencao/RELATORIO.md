# S3D-068 — Farol da Atenção

## Evidência e cobertura

Pasta examinada **Jogos/3 - Expressao e Desenvolvimento/15-farol-da-atencao/**. `tests/browser.mjs` aciona rotação do feixe e marcação de um barco. Há menu de som na abertura e controles por descrições na documentação.

Abertura sem ocorrências registradas em 1366 × 768 e 390 × 844. Testes de regras: 5 aprovados.


## Proposta · P1 conforto, P2 luz

**Percurso sugerido.** Buscar um barco por descrição → marcar o alvo → ajustar o número de estímulos → rever a busca livremente.

**Ambiente e recursos.** Preservar horizonte e fundos escuros legíveis. Reduzir dispersão do feixe e dar rótulo correspondente ao barco, com modo estático.

**Arquivos para começar.** `src/scene/experience.ts`, `src/game/content.ts` e `src/ui/interface.ts`. As propostas dependem da reprodução do fluxo e preservam a mecânica original e o modo livre aplicável. Revisão em hardware físico pendente.

**Aceitação.** Localizar um barco por teclado usando a descrição e confirmar a marcação com redução de movimento e áudio desligado.

[Prompt mestre de implementação](PROMPT_MESTRE_IMPLEMENTACAO.md)
