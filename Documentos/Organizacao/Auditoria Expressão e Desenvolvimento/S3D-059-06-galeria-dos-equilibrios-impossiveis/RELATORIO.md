# S3D-059 — Galeria dos Equilíbrios Impossíveis

## Evidência e cobertura

Pasta examinada **Jogos/3 - Expressao e Desenvolvimento/06-galeria-dos-equilibrios-impossiveis/**. `src/game/rules.ts` expõe `calculatePhysics`, `stepPhysics` e posições em `HOLE_SLOTS`. O primeiro menu oferece Explorar Galeria e Escolher Atividade.

Abertura sem ocorrências registradas em 1366 × 768 e 390 × 844. Testes de regras: 5 aprovados.


## Proposta · P2

**Percurso sugerido.** Equilibrar um braço com massas iguais → mover o fulcro → conferir efeito de um submóbile → compor livremente.

**Ambiente e recursos.** Iluminação zenital suave e contraste entre latão, cerâmica e pedra. Mostrar sinais de inclinação e escala legíveis sob o móbile.

**Arquivos para começar.** `src/game/rules.ts` e `src/game/content.ts`. As propostas dependem da reprodução do fluxo e preservam a mecânica original e o modo livre aplicável. Revisão em hardware físico pendente.

**Aceitação.** Massas iguais em distâncias iguais resultam em inclinação próxima de zero. Alterar um braço por toque ou teclado muda o sinal esperado, e Desfazer restaura o estado.

[Prompt mestre de implementação](PROMPT_MESTRE_IMPLEMENTACAO.md)
