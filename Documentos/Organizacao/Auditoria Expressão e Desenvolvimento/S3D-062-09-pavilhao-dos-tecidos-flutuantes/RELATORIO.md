# S3D-062 — Pavilhão dos Tecidos Flutuantes

## Evidência e cobertura

Pasta examinada **Jogos/3 - Expressao e Desenvolvimento/09-pavilhao-dos-tecidos-flutuantes/**. O README registra a revisão de novembro, com tecidos PBR, Verlet, texturas e pós-processamento. `tests/browser.mjs` contém ações de vento e abertura.

Abertura sem ocorrências registradas em 1366 × 768 e 390 × 844. Testes de regras: 5 aprovados.

**Verificações funcionais executadas.** WebGL2 inicializado · vento e corte restrito ao painel · pausa congela simulação · exportação JSON voluntária · reinício exige confirmação · 1920×1080, 1280×720, 390×844, 360×640, tablet e paisagem · reload offline com cache local.

## Proposta · P2

**Percurso sugerido.** Observar tecido em repouso → ajustar apenas o vento → mudar um apoio → criar e desfazer uma abertura → modo livre.

**Ambiente e recursos.** Aproveitar tecidos e pavilhão já produzidos. Melhorar contraste do tecido selecionado e revisar feixes, bloom e lente por perfil.

**Arquivos para começar.** `src/scene/experience.ts`, `src/core/stage.ts` e `src/ui/interface.ts`. As propostas dependem da reprodução do fluxo e preservam a mecânica original e o modo livre aplicável. Revisão em hardware físico pendente.

**Aceitação.** Alterar vento sem perder a seleção, criar abertura na altura indicada e desfazer sem romper bordas. Comparar desempenho e leitura nos perfis com menor e maior qualidade.

[Prompt mestre de implementação](PROMPT_MESTRE_IMPLEMENTACAO.md)
