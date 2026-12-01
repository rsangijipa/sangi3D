# AGENTS.md — Política de desenvolvimento

**O diretório Ambientes 3D é a fonte oficial e central da plataforma. Toda implementação nova, melhoria, correção, jogo, simulador, ambiente, asset, documentação ou alteração deverá ser integrada a esse projeto.**

Os agentes podem usar branches e worktrees temporárias para desenvolvimento isolado, mas nenhuma implementação concluída deve permanecer exclusivamente nesses ambientes.

Fluxo obrigatório:
Desenvolvimento isolado → revisão → testes → integração no projeto principal → atualização do catálogo → validação final.

Não crie cópias completas e permanentes da plataforma para desenvolver funcionalidades individuais.

## Regras práticas
- Estrutura oficial: jogos em `Jogos/<n> - .../<jogo>/`; sistema compartilhado em `Sistema/` (`shared/`, `test/`); o launcher, a API e os scripts ficam em `Launcher/` (`Launcher/scripts/`, `Launcher/api/apps.json`). Não use `01_Jogos_HTML/`, `launcher/` ou `shared/` na raiz.
- Imports compartilhados a partir de um jogo HTML: `../../../Sistema/shared/...`.
- Scripts e testes devem resolver caminhos a partir de `import.meta.url`, nunca do diretório atual.
- Antes de copiar arquivos de um worktree, compare com HEAD **e** com o ancestral comum: se a principal evoluiu, não sobrescreva — preserve as duas versões ou funda semanticamente.
- Depois de adicionar/alterar experiências: `node Launcher/scripts/generate-catalog.mjs` e `node Launcher/scripts/verify-catalog.mjs` (0 erros), e `node Launcher/scripts/smoke-test.mjs`.
- Implementações paralelas do mesmo jogo: registre em `DISTINCT_ENTRY_IDS` / `CONSOLIDATION_VARIANTS` (`Launcher/scripts/lib/catalog.mjs`).
- Sem `git reset --hard`, `git clean`, force push ou push sem autorização.
- Histórico da consolidação: `Documentos/Consolidacao/`.

## Economia de contexto (P0)
- Não leia HTML de jogo inteiro: use `grep -n` ou leitura por intervalo (`offset`/`limit`). Vários jogos passam de 1 MB, e alguns têm assets em base64 embutido.
- Não leia `*.backup.html`, `Documentos/Referencias/`, `*.glb`, `*.mp4` nem `vendor/` sem pedido explícito. As regras estão em `.claude/settings.json`.
- Não crie cópias de three.js. Use `Sistema/shared/vendor/` por caminho relativo.
- Antes de remover ou mover arquivos duplicados, confirme com o responsável; essas ações são de difícil reversão.
