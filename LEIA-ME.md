# 3D — pasta principal

- `Ambientes 3D/` — jogos HTML, projetos e recursos (`Jogos/`, `Sistema/shared`).
- `Cenas 3D/` — cenas 3D (`Jogos/7 - Cenas 3D`) e projetos de cena.
- `Launcher/` — tudo do launcher: `server.mjs`, `web/` (telas), `scripts/` (catálogo e publicação), `api/apps.json`.
- `Abrir Launcher.cmd` — inicia o launcher local (precisa de Node.js).
- `vercel.json`, `.vercelignore` — deploy na Vercel.

## Comandos (a partir desta pasta)
- Atualizar catálogo: `node Launcher/scripts/generate-catalog.mjs` e `node Launcher/scripts/verify-catalog.mjs`
- Teste de rotas: `node Launcher/scripts/smoke-test.mjs`
- Montar publicação: `node Launcher/scripts/prepare-online-build.mjs --install-deps` (gera `Launcher/publicacao/`)
- Deploy: `npx vercel --prod` nesta pasta.

Nova pasta de conteúdo? Inclua o nome em `CONTENT_ROOTS` em `Launcher/scripts/lib/roots.mjs`.
