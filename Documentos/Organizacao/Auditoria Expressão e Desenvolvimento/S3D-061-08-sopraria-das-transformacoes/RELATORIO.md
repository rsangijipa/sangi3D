# S3D-061 — Sopraria das Transformações

## Evidência e cobertura

Pasta examinada **Jogos/3 - Expressao e Desenvolvimento/08-sopraria-das-transformacoes/**. `tests/browser.mjs` contém cenários de aquecimento, expansão, pinça, resfriamento e exportação OBJ. O README descreve resistência e aparência por calor virtual.

Abertura sem ocorrências registradas em 1366 × 768 e 390 × 844. Testes de regras: 5 aprovados.


## Proposta · P2

**Percurso sugerido.** Aquecer com indicador claro → expandir → modelar uma borda → resfriar → rever o perfil ou exportar.

**Ambiente e recursos.** Contraste entre forno, vidro quente e bancada fria. Mostrar estado térmico com texto e silhueta, mantendo a borda visível em macro.

**Arquivos para começar.** `src/scene/experience.ts`, `src/game/rules.ts` e `tests/browser.mjs`. As propostas dependem da reprodução do fluxo e preservam a mecânica original e o modo livre aplicável. Revisão em hardware físico pendente.

**Aceitação.** A expansão muda o perfil virtual. O resfriamento conclui a peça, e o OBJ exportado abre com a geometria esperada. Validar controle de brilho sem perder contraste.

[Prompt mestre de implementação](PROMPT_MESTRE_IMPLEMENTACAO.md)
