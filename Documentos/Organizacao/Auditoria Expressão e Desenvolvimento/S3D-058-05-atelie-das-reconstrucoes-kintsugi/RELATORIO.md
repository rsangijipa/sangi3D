# S3D-058 — Ateliê das Reconstruções

## Evidência e cobertura

Pasta examinada **Jogos/3 - Expressao e Desenvolvimento/05-atelie-das-reconstrucoes-kintsugi/**. `src/game/rules.ts` usa `jointAvailable`, `coverage` e `dispatch` para encaixe, laca e pigmento. `src/storage.ts` existe. Há três presets de cerâmica na documentação.

Abertura sem ocorrências registradas em 1366 × 768 e 390 × 844. Testes de regras: 5 aprovados.

**Ensaio funcional.** Bancada, encaixe, desfazer/refazer, IndexedDB, exportação, perfis de qualidade e fallback WebGL passaram. A suíte encerrou com falha na leitura imediata do evento resume na linha 186. Repetição focada recebeu o evento em 3/3 execuções quando aguardado, e a leitura imediata se antecipou ao evento em uma delas.

## Proposta · P2

**Percurso sugerido.** Encaixar um fragmento sinalizado → aplicar laca → pigmento na mesma junta → revisão opcional ou composição livre.

**Ambiente e recursos.** Luz rasante na junta, contraste entre cerâmica e laca, reflexo do dourado restrito ao acabamento. Guiar câmera sem tapar a bancada.

**Arquivos para começar.** `src/game/rules.ts`, `src/ui/layout.ts` e `src/storage.ts`. As propostas dependem da reprodução do fluxo e preservam a mecânica original e o modo livre aplicável. Revisão em hardware físico pendente.

**Aceitação.** Completar uma junta nas duas modalidades de input, desfazer/refazer e conferir que encaixe, laca e pigmento retornam de forma independente.

[Prompt mestre de implementação](PROMPT_MESTRE_IMPLEMENTACAO.md)
