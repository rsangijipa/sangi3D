# Baseline da reorganização Sangi3D

Data da coleta: 2026-11-30 (America/Manaus).

## Referência e preservação

- Branch ativa: `main`, alinhada a `origin/main` no início da coleta.
- Commit de referência: `841551bac9ef1ab60270eb39f25bf0ac1628b357`.
- A branch solicitada `codex/sangi3d-reorg-2026-11-30` não pôde ser criada: a área `.git` é somente leitura neste ambiente (`unable to create directory for .git/refs/heads/...`). Nenhum checkout ou reset foi feito.
- Antes da auditoria havia 51 caminhos com alterações locais (modificados, removidos ou não rastreados), incluindo conteúdo de jogos e catálogo. Foram preservados; os relatórios descrevem o snapshot do working tree e não apenas o commit de referência.
- `git ls-files`: 2.483 arquivos rastreados no início. A varredura do working tree encontrou 3.394 caminhos de arquivo, excluindo `.git`, `.git-antigo`, `.tmp`, dependências e diretórios de build conforme o script.
- O baseline registra a situação, não constitui uma cópia de recuperação. O commit informado é a referência disponível.

## Estrutura e instruções encontradas

- Diretórios de conteúdo: `Ambientes 3D/`, `Cenas 3D/`, `Novos/` e `historias-no-chao/`; aplicação de catálogo em `Launcher/`.
- `Launcher/scripts/lib/roots.mjs` declara `Ambientes 3D` e `Cenas 3D` em `CONTENT_ROOTS`.
- `Ambientes 3D/AGENTS.md` declara `Ambientes 3D` como fonte central e determina atualizar catálogo e executar verify/smoke após mudanças. Essa regra diverge do scanner atual, que já varre duas raízes.
- Foram encontrados dois `AGENTS.md` locais adicionais em demonstrações de jogos adultos. Devem continuar prevalecendo em seus escopos.
- Não há `package.json` na raiz ou no Launcher; há manifests pontuais de projetos em subpastas.

## Verificações executadas

- `node Launcher/scripts/verify-catalog.mjs`: passou; 143 entradas, 139 prontas, 4 conceitos, 0 arquivos ausentes, 0 avisos.
- `node Launcher/scripts/smoke-test.mjs`: passou; `/api/apps` e `/api/apps.json` responderam 200; 139 de 139 rotas executáveis válidas.
- `node Launcher/scripts/check-all-games.mjs --workers 2 --wait 1000`: não concluiu. A execução inicial expirou sem sumário; a repetição falhou conectando a `127.0.0.1:5299` (ETIMEDOUT). Isso é registrado como falha do runner/infraestrutura, sem classificar jogos como quebrados.
- Não foi executado `generate-catalog.mjs`, pois atualiza catálogo rastreado e a etapa baseline não deve sobrescrever alterações locais.
- Não foi executado build: não existe script de build raiz/Launcher.

## Inventário resumido

A contagem estática identificou 201 HTML, 1.277 prefixos de agrupamento (índice de diretórios, não contagem semântica de projetos), 235 grupos de arquivos idênticos por SHA-256, 3.342 referências locais extraídas e 2.025 candidatas a referência quebrada. A análise de referências usa extração regex leve e precisa de revisão: inclui falsos positivos e pode deixar passar referências construídas dinamicamente. Os números completos estão em `docs/audit/`.

Tamanho total dos arquivos não consolidado neste baseline; os tamanhos individuais e agregados por prefixo constam em `inventory.json`.
