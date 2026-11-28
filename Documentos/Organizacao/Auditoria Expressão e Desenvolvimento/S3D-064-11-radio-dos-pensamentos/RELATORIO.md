# S3D-064 — Rádio dos Pensamentos

## Evidência e cobertura

Pasta examinada **Jogos/3 - Expressao e Desenvolvimento/11-radio-dos-pensamentos/**. `tests/browser.mjs` manipula a sintonia e uma segunda atividade. `src/audio/sound.ts` existe, e a abertura expõe Som inicialmente desligado.

Abertura sem ocorrências registradas em 1366 × 768 e 390 × 844. Testes de regras: 5 aprovados.


## Proposta · P1 acesso, P2 cenário

**Percurso sugerido.** Experimentar sintonia com frase fictícia → silenciar ou mudar intensidade → continuar tarefa visual → rever a experiência.

**Ambiente e recursos.** Usar dial de alto contraste e legenda da frase. Manter ruído e voz sob comando do usuário e a bancada legível em retrato.

**Arquivos para começar.** `src/audio/sound.ts`, `src/scene/experience.ts` e `src/ui/interface.ts`. As propostas dependem da reprodução do fluxo e preservam a mecânica original e o modo livre aplicável. Revisão em hardware físico pendente.

**Aceitação.** Completar a tarefa com som desligado, mantendo a frase disponível em texto. Pausar, voltar e silenciar sem sons residuais.

[Prompt mestre de implementação](PROMPT_MESTRE_IMPLEMENTACAO.md)
